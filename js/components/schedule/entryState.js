import { calcTotalHours } from '../../screens/admin/schedule-review/helpers.jsx';

export const hasRequest = (e) => !!e.pending_change || !!e.pending_delete;
export const isLockedEntry = (e) => e.status === 'approved' || hasRequest(e);

const STATUS_RANK = { rejected: 0, pending: 1, approved: 2 };

export function dayStatus(entries) {
    if (!entries || entries.length === 0) return null;
    if (entries.some(hasRequest)) return 'pending';
    return entries.reduce((worst, e) =>
        (STATUS_RANK[e.status] ?? 2) < (STATUS_RANK[worst] ?? 2) ? e.status : worst, entries[0].status);
}

export const dayHours = (entries) => calcTotalHours((entries || []).filter((e) => e.type === 'work' || e.type === 'extra'));

export function monthTotals(schedules) {
    const locked = schedules.filter(isLockedEntry);
    const byDate = new Map();
    for (const s of locked) {
        if (!byDate.has(s.date)) byDate.set(s.date, []);
        byDate.get(s.date).push(s);
    }
    let hours = 0;
    let workDays = 0;
    for (const entries of byDate.values()) {
        const h = dayHours(entries);
        hours += h;
        if (h > 0) workDays += 1;
    }
    const datesOf = (type) => new Set(schedules.filter((s) => s.type === type).map((s) => s.date)).size;
    return {
        hours, workDays,
        toCount: locked.filter((s) => s.is_to).length,
        absent: datesOf('absent'), sick: datesOf('sick'), vacation: datesOf('vacation'),
    };
}
