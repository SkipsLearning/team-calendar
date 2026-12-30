import { useEffect, useMemo, useState } from 'react';
import { P, alpha } from '../../data.js';
import { dbSelect } from '../../supabase.js';
import { SCHEDULE_COLS } from '../../api.js';
import { monthRange } from '../../lib/dates.js';
import { TEMPLATES, buildTemplateDays } from '../../lib/scheduleTemplates.js';
import { toDayPayload } from '../../lib/scheduleDays.js';
import { isEffectiveEntry } from '../../screens/admin/schedule-review/helpers.jsx';
import { PeriodsEditor, periodsError, SELECT_STYLE } from './PeriodsEditor.jsx';
import { ScheduleModal, Notice, PRIMARY_BTN } from './ScheduleModal.jsx';

const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

function usePrevMonthEntries(userId, year, month, enabled) {
    const [entries, setEntries] = useState(null);
    useEffect(() => {
        if (!enabled || entries) return;
        const prev = new Date(year, month - 1, 1);
        const [from, to] = monthRange(prev.getFullYear(), prev.getMonth());
        dbSelect('schedules', `select=${SCHEDULE_COLS}&user_id=eq.${userId}&date=gte.${from}&date=lte.${to}&status=neq.deleted`)
            .then((rows) => setEntries((rows || []).filter(isEffectiveEntry)));
    }, [enabled, entries, userId, year, month]);
    return entries;
}

function PlanPreview({ year, month, plan, skipped }) {
    const byDate = new Map(plan.map((p) => [p.date, p]));
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const offset = (new Date(year, month, 1).getDay() + 6) % 7;
    const cells = [];
    for (let i = 0; i < offset; i++) cells.push(<div key={`pad-${i}`} />);
    for (let d = 1; d <= daysInMonth; d++) {
        const date = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const p = byDate.get(date);
        const isSkipped = skipped.has(date);
        const bg = isSkipped ? 'transparent' : p?.work ? alpha(P.accent, '30') : p ? alpha(P.red, '18') : 'transparent';
        const color = isSkipped ? P.muted : p?.work ? P.accent : p ? P.red : P.muted;
        cells.push(
            <div key={d} style={{
                height: 26, borderRadius: 6, background: bg, color, fontSize: 11, fontWeight: 700,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                border: `1px solid ${isSkipped ? P.border : 'transparent'}`, opacity: isSkipped ? 0.6 : 1,
                textDecoration: isSkipped ? 'line-through' : 'none',
            }}>{d}</div>
        );
    }
    return (
        <div aria-hidden style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 3, marginBottom: 12 }}>
            {WEEKDAYS.map((w) => <div key={w} style={{ fontSize: 9, color: P.muted, textAlign: 'center', fontWeight: 700 }}>{w}</div>)}
            {cells}
        </div>
    );
}

export function ScheduleTemplateModal({ userId, year, month, filledDates, firstAllowedDate, onClose, onApply }) {
    const [template, setTemplate] = useState('5/2');
    const [periods, setPeriods] = useState([{ start_time: '09:00', end_time: '21:00' }]);
    const [startDay, setStartDay] = useState(1);
    const [markOff, setMarkOff] = useState(true);
    const [saving, setSaving] = useState(false);
    const tpl = TEMPLATES.find((t) => t.key === template);
    const prevEntries = usePrevMonthEntries(userId, year, month, template === 'prev');
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const { plan, skipped } = useMemo(() => {
        const all = buildTemplateDays({ template, year, month, startDay, periods, prevEntries: prevEntries || [] });
        const skip = new Set(all.filter((p) => filledDates.has(p.date) || p.date < firstAllowedDate).map((p) => p.date));
        return { plan: all.filter((p) => !skip.has(p.date) && (p.work || markOff)), skipped: skip };
    }, [template, year, month, startDay, periods, prevEntries, filledDates, firstAllowedDate, markOff]);

    const workCount = plan.filter((p) => p.work).length;
    const offCount = plan.length - workCount;
    const usesPeriods = template !== 'prev';
    const prevEmpty = template === 'prev' && (!prevEntries || prevEntries.length === 0);
    const invalid = (usesPeriods && periodsError(periods)) || prevEmpty || plan.length === 0;
    const monthName = new Date(year, month, 1).toLocaleString('ru-RU', { month: 'long', year: 'numeric' });

    const handleApply = async () => {
        setSaving(true);
        const days = plan.map((p) => toDayPayload(p.date, { type: p.work ? 'work' : 'absent', periods: p.periods }));
        const ok = await onApply(days);
        setSaving(false);
        if (ok) onClose();
    };

    return (
        <ScheduleModal label="Заполнить по шаблону" title="Заполнить по шаблону" subtitle={monthName} onClose={onClose} maxWidth={420}>
            <div role="radiogroup" aria-label="Шаблон" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                {TEMPLATES.map((t) => {
                    const on = t.key === template;
                    return (
                        <button key={t.key} role="radio" aria-checked={on} onClick={() => setTemplate(t.key)} style={{
                            padding: '7px 12px', borderRadius: 999, cursor: 'pointer', fontFamily: 'inherit',
                            border: `1px solid ${on ? P.accent : P.border}`,
                            background: on ? alpha(P.accent, '18') : 'transparent',
                            color: on ? P.accent : P.white, fontSize: 13, fontWeight: 700,
                        }}>{t.label}</button>
                    );
                })}
            </div>
            <div style={{ fontSize: 12, color: P.muted, marginBottom: 14 }}>{tpl.hint}</div>

            {tpl.cycle && (
                <label style={{ display: 'block', marginBottom: 14 }}>
                    <div style={{ fontSize: 11, color: P.muted, marginBottom: 4 }}>Первый рабочий день цикла</div>
                    <select value={startDay} onChange={(e) => setStartDay(Number(e.target.value))} style={SELECT_STYLE}>
                        {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                </label>
            )}

            {usesPeriods && <PeriodsEditor periods={periods} onChange={setPeriods} />}
            {template === 'prev' && prevEntries && prevEntries.length === 0 && (
                <Notice tone="warning">В прошлом месяце нет согласованных смен — копировать нечего.</Notice>
            )}

            <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, marginBottom: 14, cursor: 'pointer' }}>
                <input type="checkbox" checked={markOff} onChange={(e) => setMarkOff(e.target.checked)}
                    style={{ width: 18, height: 18, accentColor: 'var(--accent)' }} />
                Остальные дни отметить выходными
            </label>

            <PlanPreview year={year} month={month} plan={plan} skipped={skipped} />

            <div style={{ fontSize: 12, color: P.muted, marginBottom: 16, lineHeight: 1.5 }}>
                Рабочих: <b style={{ color: P.white }}>{workCount}</b> · выходных: <b style={{ color: P.white }}>{offCount}</b>
                {skipped.size > 0 && <> · пропущено {skipped.size} (уже заполнены или прошли)</>}
                <br />Заполненные дни не меняются. Новые дни уйдут руководителю на согласование.
            </div>

            <button onClick={handleApply} disabled={saving || !!invalid} style={{
                ...PRIMARY_BTN, width: '100%',
                opacity: invalid ? 0.5 : 1, cursor: invalid || saving ? 'default' : 'pointer',
            }}>{saving ? '…' : `Отправить ${plan.length} дн.`}</button>
        </ScheduleModal>
    );
}
