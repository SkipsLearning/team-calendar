import { ArrowRight, Clock, X } from 'lucide-react';
import { P, alpha } from '../../../data.js';
import { ym } from '../../../lib/dates.js';

export const fmtMonth = ym;
export const cellKey = (uid, dateStr) => `${uid}|${dateStr}`;

export const monthLabel = (y, m) =>
    new Date(y, m, 1).toLocaleString('ru-RU', { month: 'long', year: 'numeric' });

export const getDayName = (y, m, day) =>
    new Date(y, m, day).toLocaleString('ru-RU', { weekday: 'short' }).slice(0, 2).toUpperCase();

export const isWeekend = (y, m, day) => {
    const d = new Date(y, m, day);
    return d.getDay() === 0 || d.getDay() === 6;
};

export const isToday = (viewMonth, day, now) =>
    viewMonth.year === now.getFullYear() &&
    viewMonth.month === now.getMonth() &&
    day === now.getDate();

export const isEffectiveEntry = (e) =>
    e.status === 'approved' || (e.status === 'pending' && (!!e.pending_change || !!e.pending_delete));

export const activeEntries = (entries) =>
    (entries || []).filter((e) => e.status !== 'rejected' && e.status !== 'deleted');

export const PENDING_COLOR = '#f59e0b';

export const hhmm = (t) => (t ? String(t).slice(0, 5) : t);

const DAY_TYPE_LABEL = { absent: 'Выходной', sick: 'Отсутствие', vacation: 'Отпуск' };
export const fmtHour = (t) => !t ? '' : hhmm(t).endsWith(':00') ? String(parseInt(t, 10)) : hhmm(t);

const describeDay = (type, periods) => {
    if (DAY_TYPE_LABEL[type]) return DAY_TYPE_LABEL[type];
    const list = (periods || []).filter((p) => p.start_time && p.end_time);
    if (list.length === 0) return 'Рабочий день';
    return list.map((p) => `${fmtHour(p.start_time)}–${fmtHour(p.end_time)}`).join(', ');
};

export const scheduleChangeSummary = (s) => ({
    from: describeDay(s.type, [s]),
    to: describeDay(s.pending_change?.type, s.pending_change?.periods),
});

export function ScheduleChangeLine({ schedule, size = 15 }) {
    const { from, to } = scheduleChangeSummary(schedule);
    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: size, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
            <span style={{ color: P.muted, textDecoration: 'line-through' }}>{from}</span>
            <ArrowRight size={size - 2} strokeWidth={2.25} color={P.muted} />
            <span style={{ color: P.cyan }}>{to}</span>
        </div>
    );
}

const minutesOf = (t) => {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
};

export const calcTotalHours = (entries) => {
    const periods = activeEntries(entries)
        .filter((e) => e.start_time && e.end_time)
        .map((e) => [minutesOf(e.start_time), minutesOf(e.end_time)])
        .filter(([from, to]) => to > from)
        .sort((a, b) => a[0] - b[0]);
    let total = 0;
    let cur = null;
    for (const [from, to] of periods) {
        if (cur && from <= cur[1]) {
            if (to > cur[1]) cur[1] = to;
            continue;
        }
        if (cur) total += cur[1] - cur[0];
        cur = [from, to];
    }
    if (cur) total += cur[1] - cur[0];
    return total / 60;
};

export const cellBg = (entries, weekend) => {
    if (!entries || entries.length === 0) return weekend ? '#ef444408' : 'transparent';
    const active = activeEntries(entries);
    if (active.length === 0) return '#ef444415';
    const e = active[0];
    if (active.some((x) => x.status === 'pending')) return alpha(PENDING_COLOR, '1f');
    if (e.type === 'absent') return alpha(P.red, '18');
    if (e.type === 'sick') return '#f59e0b18';
    if (e.type === 'vacation') return alpha(P.cyan, '25');
    if (e.type === 'extra') return '#3b82f625';
    return alpha(P.accent, '25');
};

const SLOTS = [
    ['09:00', '11:00'], ['11:00', '13:00'], ['13:00', '15:00'],
    ['15:00', '17:00'], ['17:00', '19:00'], ['19:00', '21:00'], ['21:00', '23:00'],
];

export function computeSlotStats(dateStr, members, entriesByCell) {
    const total = members.length;
    const stats = SLOTS.map(([start, end]) => ({ start, end, covered: 0 }));
    let dayCovered = 0;
    for (const { user } of members) {
        const entries = entriesByCell.get(`${user.id}|${dateStr}`) || [];
        const workEntries = entries.filter((e) =>
            (e.type === 'work' || e.type === 'extra') && isEffectiveEntry(e) &&
            e.start_time && e.end_time
        );
        if (workEntries.length > 0) dayCovered += 1;
        for (const stat of stats) {
            if (workEntries.some((e) => e.start_time <= stat.start && e.end_time >= stat.end)) {
                stat.covered += 1;
            }
        }
    }
    const maxCovered = Math.max(1, ...stats.map((s) => s.covered));
    const slots = stats.map((s) => ({
        ...s,
        total,
        pct: total ? Math.round((s.covered / total) * 100) : 0,
        relPct: Math.round((s.covered / maxCovered) * 100),
    }));
    return {
        slots, total, dayCovered,
        dayPct: total ? Math.round((dayCovered / total) * 100) : 0,
    };
}

const PENDING_TEXT = '#d97706';

export const hasPendingEntry = (entries) => activeEntries(entries).some((e) => e.status === 'pending');

const displayEntries = (active) => {
    const change = active.find((x) => x.status === 'pending' && x.pending_change)?.pending_change;
    if (!change) return active;
    const periods = (change.periods || []).filter((p) => p.start_time && p.end_time);
    if (periods.length === 0) return [{ type: change.type, status: 'pending' }];
    return periods.map((p) => ({ type: change.type, start_time: p.start_time, end_time: p.end_time, status: 'pending' }));
};

const TYPE_CODE = { absent: 'В', sick: 'Н', vacation: 'О' };

// Текст ячейки для режима «Таблица» и для копирования в Excel:
// только часы (длительность смены): «12», «6»; типы дня — В/Н/О; пусто — ''
export const cellDisplayText = (entries) => {
    if (!entries || entries.length === 0) return '';
    const active = activeEntries(entries);
    if (active.length === 0) return '';
    const shown = displayEntries(active);
    if (TYPE_CODE[shown[0].type]) return TYPE_CODE[shown[0].type];
    const total = calcTotalHours(shown);
    return total > 0 ? String(Number(total.toFixed(2))) : '';
};

// Текст для копирования/выгрузки в Excel: «В» (выходной) не копируется —
// ячейка остаётся пустой, чтобы не мешать суммам и табелю
export const cellCopyText = (entries) => {
    const text = cellDisplayText(entries);
    return text === TYPE_CODE.absent ? '' : text;
};

// Цвет текста ячейки (те же правила, что у иконок в обычном режиме)
export const cellTextColor = (entries) => {
    if (!entries || entries.length === 0) return P.muted;
    const active = activeEntries(entries);
    if (active.length === 0) return P.red;
    const pending = active.some((x) => x.status === 'pending');
    const shown = displayEntries(active);
    const e = shown[0];
    const typeColor = (c) => (pending ? PENDING_TEXT : c);
    if (e.type === 'absent') return typeColor(P.red);
    if (e.type === 'sick') return typeColor('#f59e0b');
    if (e.type === 'vacation') return typeColor(P.cyan);
    if (calcTotalHours(shown) <= 0) return pending ? PENDING_TEXT : P.muted;
    if (pending) return PENDING_TEXT;
    if (e.type === 'extra') return '#3b82f6';
    const is12h = shown.length === 1 && hhmm(shown[0].start_time) === '09:00' && hhmm(shown[0].end_time) === '21:00';
    const ends23 = shown.some((x) => hhmm(x.end_time) === '23:00');
    if (is12h) return P.green;
    if (ends23) return P.orange;
    return P.muted;
};

export function renderCellIcon(entries, intervalView) {
    if (!entries || entries.length === 0)
        return <span style={{ color: P.muted, fontSize: 16, lineHeight: 1 }}>+</span>;
    const active = activeEntries(entries);
    if (active.length === 0)
        return <span style={{ display: 'inline-flex', color: P.red }}><X size={14} strokeWidth={2} /></span>;
    const pending = active.some((x) => x.status === 'pending');
    const pendingDelete = active.some((x) => x.status === 'pending' && x.pending_delete);
    const shown = displayEntries(active);
    const e = shown[0];
    const strike = pendingDelete ? { textDecoration: 'line-through' } : null;
    const textColor = cellTextColor(entries);
    if (TYPE_CODE[e.type]) return <span style={{ fontSize: 12, color: textColor, fontWeight: 800, ...strike }}>{TYPE_CODE[e.type]}</span>;

    const totalHours = calcTotalHours(shown);
    if (totalHours <= 0)
        return <span style={{ display: 'inline-flex', color: textColor }}><Clock size={16} strokeWidth={1.75} /></span>;

    if (intervalView || pending) {
        const fmtH = fmtHour;
        return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 1, lineHeight: 1, color: textColor, fontWeight: 800, fontSize: 9, letterSpacing: -0.2, whiteSpace: 'nowrap', ...strike }}>
                {shown.filter((x) => x.start_time && x.end_time).map((x, i) => (
                    <span key={i}>{fmtH(x.start_time)}-{fmtH(x.end_time)}</span>
                ))}
            </div>
        );
    }
    return <span style={{ fontSize: 13, fontWeight: 800, color: textColor }}>{Number(totalHours.toFixed(2))}</span>;
}

export const SHIFT_PRESETS = [
    { key: '9-21', label: '9–21', raw: '09:00-21:00' },
    { key: '11-23', label: '11–23', raw: '11:00-23:00' },
    { key: '15-21', label: '15–21', raw: '15:00-21:00' },
    { key: '9-15', label: '9–15', raw: '09:00-15:00' },
    { key: '17-23', label: '17–23', raw: '17:00-23:00' },
];
export const OTHER_SHIFT_KEY = 'other';
export const SHIFT_FILTER_KEYS = [...SHIFT_PRESETS.map((p) => p.key), OTHER_SHIFT_KEY];

const rawByKey = new Map(SHIFT_PRESETS.map((p) => [p.raw, p.key]));

const isWorkEntry = (e) =>
    (e.type === 'work' || e.type === 'extra') && isEffectiveEntry(e) &&
    e.start_time && e.end_time;

export function shiftSignature(entries) {
    const periods = (entries || []).filter(isWorkEntry)
        .map((e) => [e.start_time.slice(0, 5), e.end_time.slice(0, 5)])
        .sort((a, b) => a[0].localeCompare(b[0]));
    if (periods.length === 0) return '';
    const merged = [periods[0].slice()];
    for (const [start, end] of periods.slice(1)) {
        const last = merged[merged.length - 1];
        if (start <= last[1]) { if (end > last[1]) last[1] = end; }
        else merged.push([start, end]);
    }
    return merged.map(([s, e]) => `${s}-${e}`).join(',');
}

export function shiftKeyOf(signature) {
    if (!signature) return null;
    return rawByKey.get(signature) || OTHER_SHIFT_KEY;
}

export function monthShiftKey(signatures) {
    const keys = new Set(signatures.filter(Boolean).map(shiftKeyOf));
    if (keys.size === 0) return null;
    if (keys.size > 1) return OTHER_SHIFT_KEY;
    return [...keys][0];
}

export const shiftLabel = (signature) => signature
    .split(',')
    .map((p) => p.split('-').map(fmtHour).join('–'))
    .join(', ');

export const shiftSortRank = (key) => {
    if (key === null) return SHIFT_PRESETS.length + 1;
    if (key === OTHER_SHIFT_KEY) return SHIFT_PRESETS.length;
    return SHIFT_PRESETS.findIndex((p) => p.key === key);
};
