import { useCallback } from 'react';
import { bulkReviewSchedules, reviewScheduleChange } from '../api.js';

const MASS_REJECT_NOTE = 'Массовое отклонение';

const splitRequests = (items) => ({
    changeIds: items.filter((s) => s.pending_change).map((s) => s.id),
    delIds: items.filter((s) => !s.pending_change && s.pending_delete).map((s) => s.id),
    normIds: items.filter((s) => !s.pending_change && !s.pending_delete).map((s) => s.id),
});

async function reviewChanges(ids, approve, note) {
    let ok = true;
    for (const id of ids) ok = (await reviewScheduleChange(id, approve, note)) && ok;
    return ok;
}

export function useBulkScheduleReview({ profile, showToast, setActionLoading, applyResult, onError }) {
    const approveAll = useCallback(async (uid, items) => {
        setActionLoading(`all-${uid}`);
        try {
            const { changeIds, delIds, normIds } = splitRequests(items);
            let ok = true;
            if (normIds.length) ok = (await bulkReviewSchedules(normIds, 'approved', profile.id, null)) === normIds.length;
            if (ok && delIds.length) ok = (await bulkReviewSchedules(delIds, 'deleted', profile.id, null)) === delIds.length;
            if (ok && changeIds.length) ok = await reviewChanges(changeIds, true, null);
            if (ok) {
                if (delIds.length || changeIds.length) onError();
                else applyResult(normIds, 'approved', null);
                showToast('Все заявки одобрены');
            } else { showToast('Некоторые заявки не удалось одобрить'); onError(); }
        } catch (e) {
            showToast('Ошибка: ' + (e?.message || 'сеть'));
            onError();
        } finally {
            setActionLoading(null);
        }
    }, [profile.id, showToast, setActionLoading, applyResult, onError]);

    const rejectAll = useCallback(async (uid, items) => {
        if (!confirm(`Вы уверены, что хотите отклонить все заявки (${items.length}) пользователя?`)) return;
        setActionLoading(`all-rej-${uid}`);
        try {
            const { changeIds, delIds, normIds } = splitRequests(items);
            let ok = true;
            if (normIds.length) ok = (await bulkReviewSchedules(normIds, 'rejected', profile.id, MASS_REJECT_NOTE)) === normIds.length;
            if (ok && delIds.length) ok = (await bulkReviewSchedules(delIds, 'approved', profile.id, MASS_REJECT_NOTE)) === delIds.length;
            if (ok && changeIds.length) ok = await reviewChanges(changeIds, false, MASS_REJECT_NOTE);
            if (ok) {
                if (delIds.length || changeIds.length) onError();
                else applyResult(normIds, 'rejected', MASS_REJECT_NOTE);
                showToast('Все заявки отклонены');
            } else { showToast('Ошибка при отклонении'); onError(); }
        } catch (e) {
            showToast('Ошибка: ' + (e?.message || 'сеть'));
            onError();
        } finally {
            setActionLoading(null);
        }
    }, [profile.id, showToast, setActionLoading, applyResult, onError]);

    return { approveAll, rejectAll };
}
