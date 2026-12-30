import { useState, useEffect, useMemo } from 'react';
import { BookOpen, CalendarPlus, CalendarClock, Lock } from 'lucide-react';
import { P, F, alpha } from '../data.js';
import { dbSelect, dbDeleteIn, dbUpdateIn } from '../supabase.js';
import { ymd, monthRange } from '../lib/dates.js';
import { Toast, Spinner } from './Toast.jsx';
import { ScheduleInstructionModal } from './ScheduleInstructionModal.jsx';
import { SCHEDULE_COLS, saveScheduleDays } from '../api.js';
import { hhmm } from '../screens/admin/schedule-review/helpers.jsx';
import { pressable } from '../lib/a11y.js';
import { toDayPayload, mergeSavedDays, monthToFill } from '../lib/scheduleDays.js';
import { monthNorm } from '../lib/workNorm.js';
import { hasRequest, isLockedEntry, monthTotals } from './schedule/entryState.js';
import { ScheduleCalendar } from './schedule/ScheduleCalendar.jsx';
import { ScheduleEditDayModal } from './schedule/ScheduleEditDayModal.jsx';
import { ScheduleViewDayModal } from './schedule/ScheduleViewDayModal.jsx';
import { ScheduleTemplateModal } from './schedule/ScheduleTemplateModal.jsx';
import { MonthPickerModal } from './schedule/MonthPickerModal.jsx';
import { useScheduleAccess } from '../hooks/useScheduleSettings.js';

const periodsKey = (rows) => rows
    .filter((r) => r.start_time && r.end_time)
    .map((r) => `${hhmm(r.start_time)}-${hhmm(r.end_time)}`)
    .sort()
    .join(',');

const sameDay = (locked, change) =>
    locked[0].type === change.type &&
    locked.some((e) => e.is_to) === change.is_to &&
    periodsKey(locked) === periodsKey(change.periods);

const monthLabel = (y, m) => new Date(y, m, 1).toLocaleString('ru-RU', { month: 'long', year: 'numeric' });
const monthName = (y, m) => new Date(y, m, 1).toLocaleString('ru-RU', { month: 'long' });
const isLive = (s) => s.status !== 'rejected';

function Switch({ checked, onToggle, label }) {
    return (
        <div {...pressable(onToggle, { role: 'switch', checked })} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', padding: '0 4px' }}>
            <div style={{ width: 36, height: 20, borderRadius: 10, background: checked ? P.accent : P.border, position: 'relative', transition: '0.3s' }}>
                <div style={{ width: 16, height: 16, borderRadius: 8, background: '#fff', position: 'absolute', top: 2, left: checked ? 18 : 2, transition: '0.3s' }} />
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, color: checked ? P.accent : P.muted }}>{label}</div>
        </div>
    );
}

function useMonthEmpty(userId, target, refreshKey) {
    const [empty, setEmpty] = useState(false);
    useEffect(() => {
        let cancelled = false;
        const [from, to] = monthRange(target.year, target.month);
        dbSelect('schedules', `select=id&user_id=eq.${userId}&date=gte.${from}&date=lte.${to}&status=not.in.(deleted,rejected)&limit=1`)
            .then((rows) => { if (!cancelled) setEmpty(Array.isArray(rows) && rows.length === 0); });
        return () => { cancelled = true; };
    }, [userId, target.year, target.month, refreshKey]);
    return empty;
}

export function ScheduleTab({ profile }) {
    const access = useScheduleAccess(profile);
    if (!access.known) return <div style={{ textAlign: 'center', padding: 40 }}><Spinner /></div>;
    if (!access.visible) {
        return (
            <div style={{ padding: '40px 20px', textAlign: 'center', color: P.muted, fontSize: 14 }}>
                График в вашей команде отключён
            </div>
        );
    }
    return <ScheduleTabInner profile={profile} access={access} />;
}

function ScheduleTabInner({ profile, access }) {
    const { canEdit, canRequest } = access;
    const now = useMemo(() => new Date(), []);
    const todayStr = ymd(now);
    const fillTarget = useMemo(() => monthToFill(now), [now]);
    const [viewMonth, setViewMonth] = useState({ year: now.getFullYear(), month: now.getMonth() });
    const [schedules, setSchedules] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modal, setModal] = useState(null);
    const [toast, setToast] = useState(null);
    const [multiMode, setMultiMode] = useState(false);
    const [selectedDates, setSelectedDates] = useState(new Set());
    const [massModal, setMassModal] = useState(false);
    const [showInstruction, setShowInstruction] = useState(false);
    const [intervalView, setIntervalView] = useState(false);
    const [monthPicker, setMonthPicker] = useState(false);
    const [templateOpen, setTemplateOpen] = useState(false);
    const [version, setVersion] = useState(0);
    const targetEmpty = useMonthEmpty(profile.id, fillTarget, version);

    const loadSchedules = async () => {
        setLoading(true);
        const [from, to] = monthRange(viewMonth.year, viewMonth.month);
        const data = await dbSelect('schedules', `select=${SCHEDULE_COLS}&user_id=eq.${profile.id}&date=gte.${from}&date=lte.${to}&status=neq.deleted&order=date.asc,start_time.asc`);
        setSchedules(data || []);
        setLoading(false);
        setVersion((v) => v + 1);
    };

    useEffect(() => { loadSchedules(); }, [viewMonth, profile.id]); // eslint-disable-line react-hooks/exhaustive-deps

    const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(null), 2500); };

    const entriesByDate = useMemo(() => {
        const map = new Map();
        for (const s of schedules) {
            if (!map.has(s.date)) map.set(s.date, []);
            map.get(s.date).push(s);
        }
        return map;
    }, [schedules]);

    const saveFreeDays = async (days) => {
        const { rows, error } = await saveScheduleDays(profile.id, profile.name, days);
        if (error) {
            showToast(error);
            await loadSchedules();
            return false;
        }
        setSchedules((prev) => mergeSavedDays(prev, profile.id, days.map((d) => d.date), rows));
        setVersion((v) => v + 1);
        return true;
    };

    const cancelRequest = async (dateStr) => {
        const ids = schedules.filter((s) => s.date === dateStr && hasRequest(s)).map((s) => s.id);
        const ok = await dbUpdateIn('schedules', 'id', ids, { status: 'approved', pending_change: null, pending_delete: false });
        await loadSchedules();
        showToast(ok ? 'Заявка отозвана' : 'Не удалось отозвать заявку');
        return ok > 0;
    };

    const requestDayChange = async (dateStr, existing, change, { quiet = false } = {}) => {
        const locked = existing.filter(isLockedEntry);
        const target = locked.find((e) => e.pending_change) || locked.find((e) => e.pending_delete) || locked[0];
        if (sameDay(locked, change)) {
            if (hasRequest(target)) return cancelRequest(dateStr);
            if (!quiet) showToast('Изменений нет');
            return true;
        }
        await dbDeleteIn('schedules', 'id', existing.filter((e) => !isLockedEntry(e)).map((e) => e.id));
        const ok = await dbUpdateIn('schedules', 'id', [target.id], { status: 'pending', pending_delete: false, pending_change: change });
        if (!quiet) {
            await loadSchedules();
            showToast(ok ? 'Заявка на изменение отправлена' : 'Не удалось отправить заявку — попробуйте ещё раз');
        }
        return ok > 0;
    };

    const changeOf = (periods, type, isTo, note) => {
        const { periods: clean, is_to, note: cleanNote } = toDayPayload(null, { periods, type, isTo, note });
        return { type, periods: clean, is_to, note: cleanNote };
    };

    const handleSaveDay = async (dateStr, periods, type, isTo, note) => {
        let existing;
        try {
            existing = await dbSelect('schedules', `select=${SCHEDULE_COLS}&user_id=eq.${profile.id}&date=eq.${dateStr}&status=neq.deleted`, { strict: true }) || [];
        } catch {
            showToast('Не удалось загрузить день — попробуйте ещё раз');
            return false;
        }
        if (existing.some(isLockedEntry)) return requestDayChange(dateStr, existing, changeOf(periods, type, isTo, note));
        const ok = await saveFreeDays([toDayPayload(dateStr, { periods, type, isTo, note })]);
        if (ok) showToast('Заявка отправлена на проверку');
        return ok;
    };

    const requestDelete = async (rows) => {
        const locked = rows.filter(isLockedEntry);
        const rest = rows.filter((s) => !isLockedEntry(s));
        if (rest.length) await dbDeleteIn('schedules', 'id', rest.map((s) => s.id));
        if (locked.length) {
            await dbUpdateIn('schedules', 'id', locked.map((s) => s.id), { status: 'pending', pending_delete: true, pending_change: null });
        }
        return locked.length > 0;
    };

    const handleDeleteDay = async (dateStr) => {
        const requested = await requestDelete(entriesByDate.get(dateStr) || []);
        await loadSchedules();
        showToast(requested ? 'Запрос на удаление отправлен' : 'Записи удалены');
    };

    const exitMulti = () => { setSelectedDates(new Set()); setMultiMode(false); };

    const toggleDate = (dateStr) => setSelectedDates((prev) => {
        const next = new Set(prev);
        if (next.has(dateStr)) next.delete(dateStr); else next.add(dateStr);
        return next;
    });

    const handleMassDelete = async () => {
        if (!confirm(`Удалить записи за выбранные дни (${selectedDates.size})?`)) return;
        setLoading(true);
        const picked = schedules.filter((s) => selectedDates.has(s.date));
        const lockedDays = new Set(picked.filter(isLockedEntry).map((s) => s.date));
        const rows = canRequest ? picked : picked.filter((s) => !lockedDays.has(s.date));
        const requested = await requestDelete(rows);
        exitMulti();
        showToast(!canRequest && lockedDays.size
            ? `Удалено. Утверждённые дни (${lockedDays.size}) меняет только руководитель`
            : requested ? 'Запрос на удаление отправлен' : 'Записи удалены');
        loadSchedules();
    };

    const handleMassSave = async (periods, type, isTo, note) => {
        const dates = [...selectedDates];
        const lockedDates = dates.filter((d) => (entriesByDate.get(d) || []).some(isLockedEntry));
        const freeDates = dates.filter((d) => !lockedDates.includes(d));
        let ok = true;
        if (freeDates.length) {
            ok = await saveFreeDays(freeDates.map((d) => toDayPayload(d, { periods, type, isTo, note })));
        }
        if (canRequest) {
            for (const d of lockedDates) {
                ok = (await requestDayChange(d, entriesByDate.get(d), changeOf(periods, type, isTo, note), { quiet: true })) && ok;
            }
        }
        setMassModal(false);
        exitMulti();
        await loadSchedules();
        if (ok) {
            showToast(!lockedDates.length ? 'Заявки отправлены на проверку'
                : canRequest ? 'Заявки отправлены, утверждённые дни — на изменение'
                : `Отправлено. Утверждённые дни (${lockedDates.length}) меняет только руководитель`);
        }
    };

    const handleTemplate = async (days) => {
        const ok = await saveFreeDays(days);
        if (ok) showToast(`Отправлено на проверку: ${days.length} дн.`);
        return ok;
    };

    const openTemplate = (target) => {
        if (target && (target.year !== viewMonth.year || target.month !== viewMonth.month)) setViewMonth(target);
        setTemplateOpen(true);
    };

    const onDayClick = (dateStr, entries) => {
        if (multiMode) { toggleDate(dateStr); return; }
        if (!canEdit && entries.length === 0) return;
        setModal({ date: dateStr, entries, mode: entries.length > 0 ? 'view' : 'edit' });
    };

    const totals = monthTotals(schedules);
    const norm = monthNorm(viewMonth.year, viewMonth.month);
    const filledDates = useMemo(() => new Set(schedules.filter(isLive).map((s) => s.date)), [schedules]);
    const firstAllowedDate = todayStr;

    return (
        <div style={{ padding: multiMode && selectedDates.size > 0 ? '0 0 90px' : '0 0 60px' }}>
            <div style={{ padding: '10px 20px 0' }}>
                {canEdit && targetEmpty && (
                    <div role="status" style={{
                        display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14, padding: '12px 14px',
                        borderRadius: 14, background: alpha(P.orange, '14'), border: `1px solid ${alpha(P.orange, '40')}`,
                    }}>
                        <CalendarClock size={22} strokeWidth={1.75} style={{ color: P.orange, flexShrink: 0 }} />
                        <div style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 700 }}>
                            График на {monthName(fillTarget.year, fillTarget.month)} не заполнен
                            <div style={{ fontSize: 11, color: P.muted, fontWeight: 600, marginTop: 2 }}>Шаблон заполнит месяц за минуту</div>
                        </div>
                        <button onClick={() => openTemplate(fillTarget)} style={{
                            padding: '8px 12px', borderRadius: 10, border: 'none', background: P.orange, color: P.onOrange,
                            fontSize: 12, fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap', fontFamily: 'inherit',
                        }}>Заполнить</button>
                    </div>
                )}

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
                    <button onClick={() => setMonthPicker(true)} style={{
                        flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
                        background: P.card, border: `1px solid ${P.border}`, color: P.white, height: 40, padding: '0 14px',
                        borderRadius: 10, cursor: 'pointer', fontSize: 14, fontWeight: 700, textTransform: 'capitalize', fontFamily: 'inherit',
                    }}>
                        <span>{monthLabel(viewMonth.year, viewMonth.month)}</span>
                        <span style={{ fontSize: 12, color: P.muted, lineHeight: 1 }}>▾</span>
                    </button>
                    {canEdit && <Switch checked={multiMode} onToggle={() => (multiMode ? exitMulti() : setMultiMode(true))} label="Мульти" />}
                    <Switch checked={intervalView} onToggle={() => setIntervalView(!intervalView)} label="Интервал" />
                </div>

                {!canEdit && (
                    <div role="status" style={{
                        display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, padding: '10px 14px',
                        borderRadius: 12, background: P.card, border: `1px solid ${P.border}`, fontSize: 13, color: P.muted,
                    }}>
                        <Lock size={16} strokeWidth={1.75} style={{ flexShrink: 0 }} />
                        Сбор графика закрыт руководителем. График доступен только для просмотра.
                    </div>
                )}
                {canEdit && !canRequest && (
                    <div style={{ fontSize: 12, color: P.muted, margin: '-4px 0 12px', lineHeight: 1.4 }}>
                        Утверждённые смены меняет только руководитель.
                    </div>
                )}

                {canEdit && <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                    <button onClick={() => openTemplate(null)} style={{
                        flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, height: 36,
                        borderRadius: 10, border: `1px solid ${alpha(P.accent, '50')}`, background: alpha(P.accent, '14'),
                        color: P.accent, fontSize: 12, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit',
                    }}><CalendarPlus size={14} strokeWidth={1.75} /> Заполнить по шаблону</button>
                    <button onClick={() => setShowInstruction(true)} style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6, height: 36, padding: '0 12px',
                        borderRadius: 10, border: `1px solid ${P.border}`, background: 'transparent',
                        color: P.muted, fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
                    }}><BookOpen size={14} strokeWidth={1.75} /> Как заполнить</button>
                </div>}
            </div>

            {showInstruction && <ScheduleInstructionModal onClose={() => setShowInstruction(false)} />}
            {monthPicker && (
                <MonthPickerModal current={viewMonth} onClose={() => setMonthPicker(false)}
                    onPick={(y, m) => { setViewMonth({ year: y, month: m }); setMonthPicker(false); }} />
            )}

            {!loading && (
                <div style={{ padding: '0 20px 12px' }}>
                    <div style={{
                        background: P.card, border: `1px solid ${P.border}`, borderRadius: 12, padding: '10px 14px',
                        display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center',
                    }}>
                        <div style={{ fontSize: 12, color: P.muted, fontFamily: F }}
                            title={`Норма по производственному календарю: ${norm.days} раб. дн., ${norm.hours} ч${norm.exact ? '' : ' (приблизительно)'}`}>
                            <span style={{ color: P.white, fontWeight: 800, fontSize: 14 }}>{Math.round(totals.hours)}ч</span>
                            <span style={{ marginLeft: 4 }}>из {norm.exact ? '' : '≈'}{norm.hours} · {totals.workDays} дн.</span>
                        </div>
                        {totals.toCount > 0 && <div style={{ fontSize: 12, color: P.accent, fontWeight: 700 }}>ТО · {totals.toCount}</div>}
                        {totals.absent > 0 && <div style={{ fontSize: 12, color: P.red, fontWeight: 700 }}>В · {totals.absent}</div>}
                        {totals.sick > 0 && <div style={{ fontSize: 12, color: P.orange, fontWeight: 700 }}>Н · {totals.sick}</div>}
                        {totals.vacation > 0 && <div style={{ fontSize: 12, color: P.cyan, fontWeight: 700 }}>О · {totals.vacation}</div>}
                    </div>
                </div>
            )}

            {loading ? (
                <div style={{ textAlign: 'center', padding: 40 }}><Spinner /></div>
            ) : (
                <ScheduleCalendar year={viewMonth.year} month={viewMonth.month} entriesByDate={entriesByDate}
                    todayStr={todayStr} intervalView={intervalView} multiMode={multiMode}
                    selectedDates={selectedDates} onDayClick={onDayClick} />
            )}

            {modal?.mode === 'view' && (
                <ScheduleViewDayModal date={modal.date} entries={modal.entries}
                    canEdit={canEdit} canRequest={canRequest}
                    onClose={() => setModal(null)}
                    onEdit={() => setModal({ ...modal, mode: 'edit' })}
                    onCancelRequest={async () => { await cancelRequest(modal.date); setModal(null); }}
                    onDelete={async () => { await handleDeleteDay(modal.date); setModal(null); }} />
            )}
            {canEdit && modal && modal.mode !== 'view' && (
                <ScheduleEditDayModal date={modal.date} entries={modal.entries}
                    onClose={() => setModal(null)}
                    onSave={async (periods, type, isTo, note) => {
                        if (await handleSaveDay(modal.date, periods, type, isTo, note)) setModal(null);
                    }} />
            )}
            {massModal && (
                <ScheduleEditDayModal date={`Выбрано дней: ${selectedDates.size}`} massMode
                    onClose={() => setMassModal(false)} onSave={handleMassSave} />
            )}
            {templateOpen && !loading && (
                <ScheduleTemplateModal userId={profile.id} year={viewMonth.year} month={viewMonth.month}
                    filledDates={filledDates} firstAllowedDate={firstAllowedDate}
                    onClose={() => setTemplateOpen(false)} onApply={handleTemplate} />
            )}

            {multiMode && selectedDates.size > 0 && (
                <div style={{
                    position: 'fixed', left: 0, right: 0, bottom: 0, background: P.card, borderTop: `1px solid ${P.border}`,
                    padding: '12px 16px calc(12px + env(safe-area-inset-bottom))', display: 'flex', gap: 10, zIndex: 100,
                    boxShadow: P.shadow,
                }}>
                    <button onClick={handleMassDelete} style={{
                        flex: 1, height: 44, borderRadius: 10, background: 'transparent', color: P.red,
                        border: `1px solid ${P.red}`, fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
                    }}>Удалить ({selectedDates.size})</button>
                    <button onClick={() => setMassModal(true)} style={{
                        flex: 1, height: 44, borderRadius: 10, background: P.accent, color: P.onAccent,
                        border: 'none', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
                    }}>Заполнить ({selectedDates.size})</button>
                </div>
            )}

            <Toast text={toast} />
        </div>
    );
}
