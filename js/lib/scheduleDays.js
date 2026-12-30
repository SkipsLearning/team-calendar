const SHIFT_TYPES = new Set(['work', 'extra']);

const hhmm = (t) => (t ? String(t).slice(0, 5) : t);

export const isShiftType = (type) => SHIFT_TYPES.has(type);

export function toDayPayload(date, { periods = [], type, isTo = false, note = null }) {
    return {
        date, type, is_to: !!isTo, note: note?.trim() || null,
        periods: isShiftType(type)
            ? periods.map((p) => ({ start_time: hhmm(p.start_time), end_time: hhmm(p.end_time) }))
            : [],
    };
}

const byDateAndStart = (a, b) =>
    a.date.localeCompare(b.date) || (a.start_time || '').localeCompare(b.start_time || '');

export function mergeSavedDays(prev, userId, dates, created) {
    const replaced = new Set(dates);
    return [
        ...prev.filter((s) => !(s.user_id === userId && replaced.has(s.date))),
        ...created,
    ].sort(byDateAndStart);
}

export function periodsOverlap(periods) {
    const sorted = periods
        .map((p) => [hhmm(p.start_time), hhmm(p.end_time)])
        .sort((a, b) => a[0].localeCompare(b[0]));
    return sorted.some(([start], i) => i > 0 && start < sorted[i - 1][1]);
}

export const REMIND_FROM_DAY = 20;

export function monthToFill(now = new Date()) {
    const d = now.getDate() >= REMIND_FROM_DAY
        ? new Date(now.getFullYear(), now.getMonth() + 1, 1)
        : new Date(now.getFullYear(), now.getMonth(), 1);
    return { year: d.getFullYear(), month: d.getMonth() };
}
