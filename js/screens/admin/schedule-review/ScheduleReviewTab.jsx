import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Toast, Spinner } from '../../../components/Toast.jsx';
import { cellKey, fmtMonth, shiftSignature, shiftSortRank, monthShiftKey, isEffectiveEntry, cellCopyText, SHIFT_FILTER_KEYS } from './helpers.jsx';
import { pad2 } from '../../../lib/dates.js';
import { useScheduleData, useTeamFilters, useScheduleActions, useProcessedRequests } from './hooks.js';
import { exportScheduleXls } from './exportXls.js';
import { ScheduleHeader } from './ScheduleHeader.jsx';
import { ScheduleGrid } from './ScheduleGrid.jsx';
import { PendingRequestsList } from './PendingRequestsList.jsx';
import { ScheduleDayModal } from './ScheduleDayModal.jsx';
import { RejectModal } from './RejectModal.jsx';
import { primaryLeadId, myLeadIds } from '../../../lib/scope.js';
import { ScheduleSettingsModal } from './ScheduleSettingsModal.jsx';
import { useScheduleSettingsAll } from '../../../hooks/useScheduleSettings.js';
import { settingsForLead } from '../../../lib/scheduleSettings.js';
import { Notice } from '../../../components/schedule/ScheduleModal.jsx';
import { hasAdminAccess } from '../../../utils.js';
import { copyText } from '../../../lib/clipboard.js';
import { monthNorm } from '../../../lib/workNorm.js';
import { MissingSchedulesBar } from './MissingSchedulesBar.jsx';
import { useIsDesktop } from '../../../hooks/useIsDesktop.js';

const MIN_STAFF_KEY = 'schedule.minStaff';
const TABLE_MODE_KEY = 'schedule.tableMode';
const readMinStaff = () => {
    try { return Number(localStorage.getItem(MIN_STAFF_KEY)) || 0; } catch { return 0; }
};
const readTableMode = () => {
    try { return localStorage.getItem(TABLE_MODE_KEY) === '1'; } catch { return false; }
};

const ADMIN_HEADER_H = 48;

const NOOP = () => {};

export function ScheduleReviewTab({ profile, allUsers, readOnly = false, mentorIds = null }) {
    const isDesktop = useIsDesktop();
    const now = useMemo(() => new Date(), []);
    const [viewMonth, setViewMonth] = useState({ year: now.getFullYear(), month: now.getMonth() });
    const [subTab, setSubTab] = useState('grid');
    const [toast, setToast] = useState(null);
    const [modal, setModal] = useState(null);
    const [rejectModal, setRejectModal] = useState(null);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [intervalView, setIntervalView] = useState(false);
    const [multiMode, setMultiMode] = useState(false);
    const [selectedCells, setSelectedCells] = useState(new Set());
    const [massModal, setMassModal] = useState(null);
    const [hidePast, setHidePast] = useState(true);
    const [markedDays, setMarkedDays] = useState(new Set());
    const [hiddenDays, setHiddenDays] = useState(new Set());
    const [inShiftOnly, setInShiftOnly] = useState(false);
    const [shiftFilter, setShiftFilter] = useState(() => new Set());
    const [sortByShift, setSortByShift] = useState(false);
    const [shiftScope, setShiftScope] = useState('day');
    const [gridPageMode, setGridPageMode] = useState(true);
    const [tableMode, setTableModeState] = useState(readTableMode);
    const [copySel, setCopySel] = useState(null);
    const setTableMode = (v) => {
        setTableModeState(v);
        try { localStorage.setItem(TABLE_MODE_KEY, v ? '1' : '0'); } catch {}
        if (v) { setMultiMode(false); setSelectedCells(new Set()); }
        else setCopySel(null);
    };
    const setMultiModeSafe = (v) => {
        setMultiMode(v);
        if (v) { setTableModeState(false); setCopySel(null); }
        else setSelectedCells(new Set());
    };
    const [minStaff, setMinStaffState] = useState(readMinStaff);
    const setMinStaff = (n) => {
        setMinStaffState(n);
        try { localStorage.setItem(MIN_STAFF_KEY, String(n)); } catch {}
    };

    const isAdmin = hasAdminAccess(profile);
    const isTeamLead = profile.role === 'team_lead' || profile.role === 'srkp';
    const scopedUsers = useMemo(() => {
        if (!Array.isArray(mentorIds)) return allUsers;
        const ids = new Set(mentorIds);
        return allUsers.filter((u) => ids.has(u.id));
    }, [allUsers, mentorIds]);

    const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(null), 2500); };

    const nameOf = useMemo(() => {
        const byId = new Map((allUsers || []).map((u) => [u.id, u.name]));
        return (uid) => byId.get(uid) || '—';
    }, [allUsers]);

    const { schedules, setSchedules, loading, setLoading, reload } = useScheduleData(viewMonth);
    const filters = useTeamFilters(scopedUsers);
    const actions = useScheduleActions({ profile, schedules, setSchedules, setLoading, reload, showToast });
    const { processed, loading: processedLoading, reload: reloadProcessed } = useProcessedRequests(viewMonth, { enabled: !readOnly && subTab !== 'grid' });

    useEffect(() => {
        if (!isTeamLead) return;
        const ownLeadId = primaryLeadId(profile);
        if (ownLeadId) filters.setFilterLeadId(ownLeadId);
    }, [isTeamLead]); // eslint-disable-line react-hooks/exhaustive-deps

    const navMonth = (dir) => setViewMonth((prev) => {
        let m = prev.month + dir, y = prev.year;
        if (m < 0) { m = 11; y--; }
        if (m > 11) { m = 0; y++; }
        return { year: y, month: m };
    });

    const daysInMonth = new Date(viewMonth.year, viewMonth.month + 1, 0).getDate();
    const allDayNumbers = Array.from({ length: daysInMonth }, (_, i) => i + 1);

    const todayMidnight = useMemo(() => {
        const d = new Date(now);
        d.setHours(0, 0, 0, 0);
        return d.getTime();
    }, [now]);
    const dayNumbers = useMemo(() => {
        let days = allDayNumbers;
        if (hidePast) days = days.filter((d) => new Date(viewMonth.year, viewMonth.month, d).getTime() >= todayMidnight);
        if (hiddenDays.size) {
            const monthStr = fmtMonth(viewMonth.year, viewMonth.month);
            days = days.filter((d) => !hiddenDays.has(`${monthStr}-${pad2(d)}`));
        }
        return days;
    }, [hidePast, allDayNumbers, viewMonth.year, viewMonth.month, todayMidnight, hiddenDays]);

    const visibleDates = useMemo(
        () => dayNumbers.map((d) => `${fmtMonth(viewMonth.year, viewMonth.month)}-${pad2(d)}`),
        [dayNumbers, viewMonth.year, viewMonth.month]
    );

    const hiddenInMonth = useMemo(() => {
        const monthStr = fmtMonth(viewMonth.year, viewMonth.month);
        return [...hiddenDays].filter((d) => d.startsWith(`${monthStr}-`));
    }, [hiddenDays, viewMonth.year, viewMonth.month]);

    const refDate = useMemo(() => {
        if (markedDays.size > 0) return [...markedDays].pop();
        const inCurrentMonth = viewMonth.year === now.getFullYear() && viewMonth.month === now.getMonth();
        const day = inCurrentMonth ? now.getDate() : (dayNumbers[0] || 1);
        return `${fmtMonth(viewMonth.year, viewMonth.month)}-${pad2(day)}`;
    }, [markedDays, viewMonth, now, dayNumbers]);

    const refDateLabel = useMemo(() => {
        const [y, m, d] = refDate.split('-').map(Number);
        return new Date(y, m - 1, d).toLocaleString('ru-RU', { day: 'numeric', month: 'short' });
    }, [refDate]);

    const IN_SHIFT_TYPES = useMemo(() => new Set(['work', 'extra']), []);
    const isShiftEntry = (s) =>
        s.date === refDate && IN_SHIFT_TYPES.has(s.type) && isEffectiveEntry(s) &&
        s.start_time && s.end_time;

    const inShiftIds = useMemo(() => {
        const ids = new Set();
        for (const s of schedules) if (isShiftEntry(s)) ids.add(s.user_id);
        return ids;
    }, [schedules, refDate]); // eslint-disable-line react-hooks/exhaustive-deps

    const shiftKeyByUser = useMemo(() => {
        const entriesByUserDay = new Map();
        for (const s of schedules) {
            if (shiftScope === 'day' && s.date !== refDate) continue;
            let byDay = entriesByUserDay.get(s.user_id);
            if (!byDay) { byDay = new Map(); entriesByUserDay.set(s.user_id, byDay); }
            let arr = byDay.get(s.date);
            if (!arr) { arr = []; byDay.set(s.date, arr); }
            arr.push(s);
        }
        const keys = new Map();
        for (const [uid, byDay] of entriesByUserDay) {
            const key = monthShiftKey([...byDay.values()].map(shiftSignature));
            if (key) keys.set(uid, key);
        }
        return keys;
    }, [schedules, refDate, shiftScope]);

    const shiftCounts = useMemo(() => {
        const counts = Object.fromEntries(SHIFT_FILTER_KEYS.map((k) => [k, 0]));
        for (const { user } of filters.orderedMembers) {
            const key = shiftKeyByUser.get(user.id);
            if (key) counts[key] += 1;
        }
        return counts;
    }, [filters.orderedMembers, shiftKeyByUser]);

    const toggleShiftFilter = (key) => setShiftFilter((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key); else next.add(key);
        return next;
    });

    const gridMembers = useMemo(() => {
        let list = filters.orderedMembers;
        if (inShiftOnly) list = list.filter(({ user }) => inShiftIds.has(user.id));
        if (shiftFilter.size) list = list.filter(({ user }) => shiftFilter.has(shiftKeyByUser.get(user.id)));
        if (sortByShift) {
            list = list
                .map((m, i) => [m, i])
                .sort((a, b) => {
                    const ra = shiftSortRank(shiftKeyByUser.get(a[0].user.id) ?? null);
                    const rb = shiftSortRank(shiftKeyByUser.get(b[0].user.id) ?? null);
                    return ra - rb || a[1] - b[1];
                })
                .map(([m]) => m);
        }
        return list;
    }, [inShiftOnly, filters.orderedMembers, inShiftIds, shiftFilter, shiftKeyByUser, sortByShift]);

    // Прямоугольник выделенных ячеек в режиме «Таблица»
    const copyRange = useMemo(() => {
        if (!copySel) return null;
        const { anchor, focus } = copySel;
        return {
            r1: Math.min(anchor.r, focus.r), r2: Math.max(anchor.r, focus.r),
            c1: Math.min(anchor.c, focus.c), c2: Math.max(anchor.c, focus.c),
        };
    }, [copySel]);

    const copySelInfo = useMemo(() => {
        if (!copyRange) return null;
        return { rows: copyRange.r2 - copyRange.r1 + 1, cols: copyRange.c2 - copyRange.c1 + 1 };
    }, [copyRange]);

    const entriesByCellSimple = useMemo(() => {
        const map = new Map();
        for (const s of schedules) {
            const key = `${s.user_id}|${s.date}`;
            let arr = map.get(key);
            if (!arr) { arr = []; map.set(key, arr); }
            arr.push(s);
        }
        return map;
    }, [schedules]);

    const handleCopySelection = useCallback(async () => {
        if (!copyRange) return;
        const lines = [];
        for (let r = copyRange.r1; r <= copyRange.r2; r++) {
            const { user } = gridMembers[r] || {};
            if (!user) continue;
            const cells = [];
            for (let c = copyRange.c1; c <= copyRange.c2; c++) {
                if (c === -1) cells.push(user.name);
                else {
                    const entries = entriesByCellSimple.get(`${user.id}|${visibleDates[c]}`) || [];
                    cells.push(cellCopyText(entries));
                }
            }
            lines.push(cells.join('\t'));
        }
        if (lines.length === 0) return;
        await copyText(lines.join('\n'));
        showToast(`Скопировано для Excel: ${copySelInfo.rows} стр. × ${copySelInfo.cols} кол.`);
    }, [copyRange, gridMembers, entriesByCellSimple, visibleDates, copySelInfo]);

    useEffect(() => {
        if (!tableMode) return undefined;
        const onKey = (e) => {
            if (e.key === 'Escape') { setCopySel(null); return; }
            if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'c' && copyRange) {
                const tag = e.target?.tagName;
                if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
                e.preventDefault();
                handleCopySelection();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [tableMode, copyRange, handleCopySelection]);

    const handleCopyShift = async () => {
        const fmtH = (t) => String(parseInt(t, 10));
        const lines = [];
        for (const { user } of filters.orderedMembers) {
            if (!inShiftIds.has(user.id)) continue;
            const intervals = schedules
                .filter((s) => s.user_id === user.id && isShiftEntry(s))
                .sort((a, b) => (a.start_time || '').localeCompare(b.start_time || ''))
                .map((e) => `${fmtH(e.start_time)}-${fmtH(e.end_time)}`)
                .join(', ');
            lines.push(`${user.name} ${intervals}`);
        }
        if (lines.length === 0) { showToast('Нет пользователей в смене'); return; }
        await copyText(lines.join('\n'));
        showToast(`Скопировано (${lines.length})`);
    };

    const settingsRows = useScheduleSettingsAll();
    const teamSettings = useCallback((leadId) => settingsForLead(settingsRows || [], leadId), [settingsRows]);

    // Команды, которые текущий пользователь может настраивать.
    const canConfigure = !readOnly && (isAdmin || isTeamLead);
    const settingsLeads = useMemo(() => {
        if (!canConfigure) return [];
        const nameById = new Map((allUsers || []).map((u) => [u.id, u.name]));
        const ids = isAdmin
            ? filters.leadOptions.filter((o) => o.id !== 'all').map((o) => o.id)
            : myLeadIds(profile);
        return ids.map((id) => ({ id, label: nameById.get(id) || 'Команда' }));
    }, [canConfigure, isAdmin, filters.leadOptions, profile, allUsers]);

    // Видимые команды, где график отключён или его сбор закрыт.
    const restrictedTeams = useMemo(() => {
        const leadIds = filters.filterLeadId !== 'all'
            ? [filters.filterLeadId]
            : (isAdmin ? settingsLeads.map((l) => l.id) : myLeadIds(profile));
        const nameById = new Map((allUsers || []).map((u) => [u.id, u.name]));
        const off = [];
        const readonlyTeams = [];
        for (const id of leadIds) {
            const s = teamSettings(id);
            if (!s.schedule_enabled) off.push(nameById.get(id) || 'Команда');
            else if (!s.collect_enabled) readonlyTeams.push(nameById.get(id) || 'Команда');
        }
        return { off, readonlyTeams };
    }, [filters.filterLeadId, isAdmin, settingsLeads, profile, allUsers, teamSettings]);

    const isPlanningMonth = viewMonth.year * 12 + viewMonth.month >= now.getFullYear() * 12 + now.getMonth();
    const missingMembers = useMemo(() => {
        if (readOnly || !isPlanningMonth) return [];
        const filled = new Set(schedules.filter((s) => s.status !== 'rejected').map((s) => s.user_id));
        return filters.orderedMembers
            .filter(({ user, isLead }) => {
                if (isLead || filled.has(user.id)) return false;
                const s = teamSettings(user.team_lead_id);
                return s.schedule_enabled && s.collect_enabled;
            })
            .map(({ user }) => user);
    }, [readOnly, isPlanningMonth, schedules, filters.orderedMembers, teamSettings]);

    const norm = monthNorm(viewMonth.year, viewMonth.month);

    const handleCopyName = async (name) => {
        showToast(await copyText(name) ? 'ФИО скопировано' : 'Не удалось скопировать');
    };

    const markAnchorRef = useRef(null);
    const toggleMarkedDay = (dateStr, e) => {
        if (e && e.shiftKey && markAnchorRef.current) {
            const a = visibleDates.indexOf(markAnchorRef.current);
            const b = visibleDates.indexOf(dateStr);
            if (a >= 0 && b >= 0) {
                const [lo, hi] = a <= b ? [a, b] : [b, a];
                setMarkedDays((prev) => new Set([...prev, ...visibleDates.slice(lo, hi + 1)]));
                return;
            }
        }
        markAnchorRef.current = dateStr;
        setMarkedDays((prev) => {
            const next = new Set(prev);
            if (next.has(dateStr)) next.delete(dateStr); else next.add(dateStr);
            return next;
        });
    };

    const setMarkedRange = (dates) => {
        markAnchorRef.current = dates[0] ?? null;
        setMarkedDays(new Set(dates));
    };

    const hideDays = (dates) => {
        if (!dates || dates.length === 0) return;
        setHiddenDays((prev) => new Set([...prev, ...dates]));
        setMarkedDays((prev) => {
            const next = new Set(prev);
            for (const d of dates) next.delete(d);
            return next;
        });
        markAnchorRef.current = null;
        showToast(dates.length === 1 ? 'Столбец скрыт' : `Скрыто столбцов: ${dates.length}`);
    };

    const showAllHiddenDays = () => setHiddenDays((prev) => {
        if (hiddenInMonth.length === 0) return prev;
        const next = new Set(prev);
        for (const d of hiddenInMonth) next.delete(d);
        return next;
    });

    const pendingSchedules = schedules.filter((s) => {
        if (s.status !== 'pending') return false;
        const noFilter = filters.filterLeadId === 'all' && filters.filterMemberId === 'all';
        if (isAdmin && noFilter) return true;
        return filters.teamMembers.some((u) => u.id === s.user_id);
    });

    const processedRequests = processed.filter((r) => {
        const uid = r.old_data?.user_id;
        const noFilter = filters.filterLeadId === 'all' && filters.filterMemberId === 'all';
        if (isAdmin && noFilter) return true;
        return filters.teamMembers.some((u) => u.id === uid);
    });

    const withHistoryReload = (fn) => async (...args) => { await fn(...args); reloadProcessed(); };
    const approveWithHistory = withHistoryReload(actions.approve);
    const approveAllWithHistory = withHistoryReload(actions.approveAll);
    const rejectAllWithHistory = withHistoryReload(actions.rejectAll);

    const stickyControlsRef = useRef(null);
    const gridAreaRef = useRef(null);
    const [gridTop, setGridTop] = useState(ADMIN_HEADER_H + 232);
    const [headerH, setHeaderH] = useState(ADMIN_HEADER_H);
    useEffect(() => {
        const update = () => {
            const hdr = document.querySelector('[data-admin-header]');
            if (hdr) setHeaderH(hdr.offsetHeight);
            if (gridAreaRef.current) {
                const rect = gridAreaRef.current.getBoundingClientRect();
                setGridTop(Math.round(rect.top + window.scrollY));
            }
        };
        update();
        const ro = new ResizeObserver(update);
        if (stickyControlsRef.current) ro.observe(stickyControlsRef.current);
        window.addEventListener('resize', update);
        return () => { ro.disconnect(); window.removeEventListener('resize', update); };
    }, [subTab, loading, multiMode, selectedCells.size, markedDays.size, hiddenInMonth.length, shiftFilter.size, isAdmin, isTeamLead, missingMembers.length]);

    const toggleCell = (uid, dateStr) => {
        const key = cellKey(uid, dateStr);
        const next = new Set(selectedCells);
        if (next.has(key)) next.delete(key); else next.add(key);
        setSelectedCells(next);
    };

    const handleMassDelete = async () => {
        await actions.massDelete(selectedCells);
        setSelectedCells(new Set());
        setMultiMode(false);
    };

    const handleMassSave = async (periods, type, isToFlag) => {
        await actions.massSave(selectedCells, allUsers, periods, type, isToFlag);
        setSelectedCells(new Set());
        setMultiMode(false);
        setMassModal(null);
    };

    const handleExport = async () => {
        await exportScheduleXls({ viewMonth, dayNumbers: allDayNumbers, orderedMembers: gridMembers, schedules });
        showToast('График скачан');
    };

    return (
        <div style={{ padding: isDesktop && subTab === 'grid' && !loading && !gridPageMode ? 0 : '0 0 60px' }}>
            <ScheduleHeader
                innerRef={stickyControlsRef}
                adminHeaderH={headerH}
                sticky={isDesktop && !(subTab === 'grid' && gridPageMode)}
                isMobile={!isDesktop}
                viewMonth={viewMonth} navMonth={navMonth} onExport={handleExport}
                subTab={readOnly ? 'grid' : subTab} setSubTab={setSubTab} pendingCount={pendingSchedules.length}
                readOnly={readOnly}
                showFilters={isAdmin || isTeamLead}
                leadOptions={filters.leadOptions} memberOptions={filters.memberOptions}
                filterLeadId={filters.filterLeadId} setFilterLeadId={filters.setFilterLeadId}
                filterMemberId={filters.filterMemberId} setFilterMemberId={filters.setFilterMemberId}
                multiMode={multiMode} setMultiMode={setMultiModeSafe}
                selectedCells={selectedCells} setSelectedCells={setSelectedCells}
                intervalView={intervalView} setIntervalView={setIntervalView}
                hidePast={hidePast} setHidePast={setHidePast}
                inShiftOnly={inShiftOnly} setInShiftOnly={setInShiftOnly}
                shiftCount={inShiftIds.size} onCopyShift={handleCopyShift}
                refDateLabel={refDateLabel} refDateMarked={markedDays.size > 0}
                shiftFilter={shiftFilter} onToggleShiftFilter={toggleShiftFilter}
                onClearShiftFilter={() => setShiftFilter(new Set())}
                shiftCounts={shiftCounts}
                sortByShift={sortByShift} setSortByShift={setSortByShift}
                shiftScope={shiftScope} setShiftScope={setShiftScope}
                markedCount={markedDays.size} onClearMarked={() => setMarkedDays(new Set())}
                hiddenCount={hiddenInMonth.length} onShowHidden={showAllHiddenDays}
                onMassDelete={handleMassDelete}
                onMassFillClick={() => setMassModal(true)}
                norm={norm}
                minStaff={minStaff} setMinStaff={setMinStaff}
                tableMode={tableMode} onToggleTableMode={() => setTableMode(!tableMode)}
                copySelInfo={copySelInfo}
                onCopySelection={handleCopySelection}
                onClearSelection={() => setCopySel(null)}
                onOpenSettings={canConfigure && settingsLeads.length > 0 ? () => setSettingsOpen(true) : null}
                extra={!loading && (
                    <>
                        {(restrictedTeams.off.length > 0 || restrictedTeams.readonlyTeams.length > 0) && (
                            <div style={{ padding: '10px 20px 0' }}>
                                <div style={{ marginBottom: -16 }}>
                                    <Notice tone="warning">
                                        {restrictedTeams.off.length > 0 && (
                                            <div>График отключён: {restrictedTeams.off.join(', ')} — пользователи его не видят.</div>
                                        )}
                                        {restrictedTeams.readonlyTeams.length > 0 && (
                                            <div>Сбор графика закрыт: {restrictedTeams.readonlyTeams.join(', ')} — заполняет только руководитель.</div>
                                        )}
                                    </Notice>
                                </div>
                            </div>
                        )}
                        <MissingSchedulesBar members={missingMembers} viewMonth={viewMonth} showToast={showToast} />
                    </>
                )}
            />

            {loading ? (
                <div style={{ textAlign: 'center', padding: 40 }}><Spinner /></div>
            ) : (readOnly || subTab === 'grid') ? (
                <div ref={gridAreaRef} style={{ paddingTop: 12 }}>
                    <ScheduleGrid
                        orderedMembers={gridMembers}
                        dayNumbers={dayNumbers}
                        viewMonth={viewMonth}
                        schedules={schedules}
                        intervalView={intervalView}
                        multiMode={!readOnly && multiMode}
                        selectedCells={selectedCells}
                        toggleCell={toggleCell}
                        markedDays={markedDays}
                        toggleMarkedDay={toggleMarkedDay}
                        setMarkedRange={setMarkedRange}
                        hiddenCount={hiddenInMonth.length}
                        onHideDays={hideDays}
                        onShowAllDays={showAllHiddenDays}
                        setModal={readOnly ? NOOP : setModal}
                        readOnly={readOnly}
                        scrollHeight={`max(240px, calc(100dvh - ${gridTop + 12}px))`}
                        stickyTop={headerH}
                        isMobile={!isDesktop}
                        onPageModeChange={setGridPageMode}
                        now={now}
                        minStaff={minStaff}
                        tableMode={tableMode}
                        copyRange={copyRange}
                        setCopySel={setCopySel}
                    />
                </div>
            ) : (
                <div style={{ maxWidth: 1280, margin: '0 auto' }}>
                    <PendingRequestsList
                        pendingSchedules={pendingSchedules}
                        processedRequests={processedRequests}
                        processedLoading={processedLoading}
                        actionLoading={actions.actionLoading}
                        nameOf={nameOf}
                        onCopyName={handleCopyName}
                        onApprove={approveWithHistory}
                        onRejectClick={(s) => setRejectModal(s)}
                        onApproveAll={approveAllWithHistory}
                        onRejectAll={rejectAllWithHistory}
                    />
                </div>
            )}

            {modal && (
                <ScheduleDayModal
                    modal={modal}
                    allowExtra={isAdmin || isTeamLead}
                    onClose={() => setModal(null)}
                    onSave={async (periods, type, isToFlag) => {
                        const ok = await actions.saveDay(modal.userId, modal.userName, modal.date, periods, type, isToFlag);
                        if (ok) setModal(null);
                    }}
                    onDelete={modal.entries && modal.entries.length > 0 ? async () => {
                        await actions.deleteDay(modal.userId, modal.date);
                        setModal(null);
                    } : null}
                    onCopyName={handleCopyName}
                    onApprove={async (items) => {
                        for (const item of items) await actions.approve(item);
                        reloadProcessed();
                        setModal(null);
                    }}
                    onReject={(items) => {
                        setRejectModal({ ...items[0], batch: items });
                        setModal(null);
                    }}
                />
            )}

            {massModal && (
                <ScheduleDayModal
                    modal={{ date: 'Выбрано ячеек: ' + selectedCells.size, entries: [], userName: 'Массовое заполнение' }}
                    allowExtra={isAdmin || isTeamLead}
                    onClose={() => setMassModal(null)}
                    onSave={handleMassSave}
                    massMode
                />
            )}

            {rejectModal && (
                <RejectModal
                    schedule={rejectModal}
                    userName={nameOf(rejectModal.user_id)}
                    busy={actions.actionLoading === rejectModal.id}
                    onClose={() => setRejectModal(null)}
                    onConfirm={async (note) => {
                        const items = rejectModal.batch || [rejectModal];
                        for (const item of items) await actions.reject(item, note);
                        reloadProcessed();
                        setRejectModal(null);
                    }}
                />
            )}

            {settingsOpen && (
                <ScheduleSettingsModal
                    leads={settingsLeads}
                    initialLeadId={filters.filterLeadId !== 'all' ? filters.filterLeadId : primaryLeadId(profile)}
                    onClose={() => setSettingsOpen(false)}
                    onSaved={({ turnedOff }) => { if (turnedOff) { reload(); reloadProcessed(); } }}
                    showToast={showToast}
                />
            )}

            <Toast text={toast} />
        </div>
    );
}
