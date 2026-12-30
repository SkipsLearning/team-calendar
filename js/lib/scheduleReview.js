import { dbUpdate } from '../supabase.js';
import { reviewScheduleChange } from '../api.js';

export const requestKind = (s) => (s.pending_change ? 'change' : s.pending_delete ? 'delete' : 'new');

const REVIEW_TOAST = {
    change: ['Изменение одобрено', 'Изменение отклонено'],
    delete: ['Удаление одобрено', 'Удаление отклонено'],
    new: ['Одобрено', 'Отклонено'],
};

export const reviewToast = (kind, approve) => REVIEW_TOAST[kind][approve ? 0 : 1];

const nextStatus = (kind, approve) => {
    if (kind === 'delete') return approve ? 'deleted' : 'approved';
    return approve ? 'approved' : 'rejected';
};

export async function reviewScheduleRequest(s, approve, reviewerId, note = null) {
    const kind = requestKind(s);
    const reviewerNote = approve ? null : (note?.trim() || null);
    const status = nextStatus(kind, approve);
    const ok = kind === 'change'
        ? await reviewScheduleChange(s.id, approve, reviewerNote)
        : !!(await dbUpdate('schedules', { id: s.id }, {
            status, pending_delete: false, reviewed_by: reviewerId,
            reviewed_at: new Date().toISOString(), reviewer_note: reviewerNote,
        }));
    return { ok, kind, status, reviewerNote };
}
