import { useEffect, useMemo, useState, useCallback } from 'react';
import { dbSelect, dbDeleteIn } from '../../../supabase.js';
import { toDayPayload, mergeSavedDays } from '../../../lib/scheduleDays.js';
import { useBulkScheduleReview } from '../../../hooks/useBulkScheduleReview.js';
import { monthRange } from '../../../lib/dates.js';
import { collectPagedRows } from '../../../lib/pagedRows.js';
import { SCHEDULE_COLS, saveScheduleDays } from '../../../api.js';
import { reviewScheduleRequest, reviewToast } from '../../../lib/scheduleReview.js';
import { useAdminRefreshKey } from '../../../lib/adminRefresh.js';

export function useScheduleData(viewMonth) {
    const refreshKey = useAdminRefreshKey();
    const [schedules, setSchedules] = useState([]);
    const [loading, setLoading] = useState(true);

    const load = useCallback(async () => {
        setLoading(true);
        const [from, to] = monthRange(viewMonth.year, viewMonth.month);
        try {
            const rows = await collectPagedRows(
                (offset, limit) => dbSelect(
                    'schedules',
                    `select=${SCHEDULE_COLS}&date=gte.${from}&date=lte.${to}&status=neq.deleted`
                    + `&order=date.asc,start_time.asc,id.asc&limit=${limit}&offset=${offset}`,
                    { strict: true }
                ),
                { pageSize: 1000, batch: 2, dedupeBy: (r) => String(r.id) }
            );
            setSchedules(rows);
        } catch (e) {
            console.error('schedules month load failed', e);
        } finally {
            setLoading(false);
        }
    }, [viewMonth]);

    useEffect(() => { load(); }, [load, refreshKey]);

    return { schedules, setSchedules, loading, setLoading, reload: load };
}

export function useProcessedRequests(viewMonth, { enabled = true } = {}) {
    const refreshKey = useAdminRefreshKey();
    const [processed, setProcessed] = useState([]);
    const [loading, setLoading] = useState(false);

    const load = useCallback(async () => {
        if (!enabled) return;
        setLoading(true);
        const [from, to] = monthRange(viewMonth.year, viewMonth.month);
        const rows = await dbSelect(
            'schedule_history',
            `action=eq.update&old_data->>status=eq.pending&date=gte.${from}&date=lte.${to}&order=changed_at.desc&limit=500`
        );
        setProcessed(rows || []);
        setLoading(false);
    }, [viewMonth, enabled]);

    useEffect(() => { if (enabled) load(); }, [load, refreshKey, enabled]);

    return { processed, loading, reload: load };
}

export function useTeamFilters(allUsers) {
    const [filterLeadId, setFilterLeadId] = useState('all');
    const [filterMemberId, setFilterMemberId] = useState('all');

    useEffect(() => { setFilterMemberId('all'); }, [filterLeadId]);

    const allLeads = useMemo(() =>
        allUsers
            .filter((u) => u.role === 'team_lead' && !u.disabled && u.verified)
            .sort((a, b) => a.name.localeCompare(b.name, 'ru')),
        [allUsers]
    );

    const leadOptions = useMemo(() => [
        { id: 'all', label: 'Все тимлиды' },
        ...allLeads.map((l) => {
            const cnt = allUsers.filter((x) => x.verified && !x.disabled && x.team_lead_id === l.id).length;
            return { id: l.id, label: l.name, sub: `${cnt} чел.` };
        }),
    ], [allLeads, allUsers]);

    const teamMembers = useMemo(() => allUsers.filter((u) => {
        if (u.disabled || !u.verified) return false;
        if (!['agent', 'team_lead', 'outsource'].includes(u.role)) return false;
        if (filterLeadId !== 'all' && !(u.id === filterLeadId || u.team_lead_id === filterLeadId)) return false;
        if (filterMemberId !== 'all' && u.id !== filterMemberId) return false;
        return true;
    }), [allUsers, filterLeadId, filterMemberId]);

    const memberPool = useMemo(() => allUsers
        .filter((u) => {
            if (u.disabled || !u.verified) return false;
            if (!['agent', 'team_lead', 'outsource'].includes(u.role)) return false;
            if (filterLeadId !== 'all') return u.id === filterLeadId || u.team_lead_id === filterLeadId;
            return true;
        })
        .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ru')),
        [allUsers, filterLeadId]
    );

    const memberOptions = useMemo(() => [
        { id: 'all', label: 'Все пользователи' },
        ...memberPool.map((u) => ({ id: u.id, label: u.name })),
    ], [memberPool]);

    const orderedMembers = useMemo(() => {
        const byName = (a, b) => (a.name || '').localeCompare(b.name || '', 'ru');
        const leads = teamMembers.filter((u) => u.role === 'team_lead').sort(byName);
        const reports = teamMembers.filter((u) => u.role !== 'team_lead');
        const result = [];
        const used = new Set();
        for (const lead of leads) {
            result.push({ user: lead, isLead: true });
            used.add(lead.id);
            const team = reports.filter((r) => r.team_lead_id === lead.id).sort(byName);
            for (const r of team) { result.push({ user: r, isLead: false }); used.add(r.id); }
        }
        const orphans = reports.filter((r) => !used.has(r.id)).sort(byName);
        for (const r of orphans) result.push({ user: r, isLead: false });
        return result;
    }, [teamMembers]);

    return {
        filterLeadId, setFilterLeadId,
        filterMemberId, setFilterMemberId,
        leadOptions, memberOptions,
        teamMembers, orderedMembers,
    };
}

export function useScheduleActions({ profile, schedules, setSchedules, setLoading, reload, showToast }) {
    const [actionLoading, setActionLoading] = useState(null);

    const review = async (s, approve, note = null) => {
        setActionLoading(s.id);
        const { ok, kind, status, reviewerNote } = await reviewScheduleRequest(s, approve, profile.id, note);
        if (!ok) showToast('Ошибка');
        else {
            showToast(reviewToast(kind, approve));
            if (kind === 'change') reload();
            else if (status === 'deleted') setSchedules((prev) => prev.filter((x) => x.id !== s.id));
            else setSchedules((prev) => prev.map((x) => x.id === s.id
                ? { ...x, status, pending_delete: false, reviewer_note: reviewerNote } : x));
        }
        setActionLoading(null);
    };

    const approve = (s) => review(s, true);
    const reject = (s, note) => review(s, false, note);

    const applyBulkResult = useCallback((ids, status, note) => {
        const idSet = new Set(ids);
        setSchedules((prev) => prev.map((s) => {
            if (!idSet.has(s.id)) return s;
            return status === 'rejected' ? { ...s, status, reviewer_note: note } : { ...s, status };
        }));
    }, [setSchedules]);

    const { approveAll, rejectAll } = useBulkScheduleReview({
        profile, showToast, setActionLoading, applyResult: applyBulkResult, onError: reload,
    });

    const saveDays = async (userId, userName, days) => {
        const { rows, error } = await saveScheduleDays(userId, userName, days);
        if (error) {
            showToast(error);
            reload();
            return false;
        }
        setSchedules((prev) => mergeSavedDays(prev, userId, days.map((d) => d.date), rows));
        return true;
    };

    const saveDay = async (userId, userName, dateStr, periods, type, isTo) => {
        const ok = await saveDays(userId, userName, [toDayPayload(dateStr, { periods, type, isTo })]);
        if (ok) showToast('Сохранено');
        return ok;
    };

    const deleteDay = async (userId, dateStr) => {
        const existing = schedules.filter((s) => s.user_id === userId && s.date === dateStr);
        await dbDeleteIn('schedules', 'id', existing.map((s) => s.id));
        setSchedules((prev) => prev.filter((s) => !(s.user_id === userId && s.date === dateStr)));
        showToast('Записи удалены');
    };

    const massDelete = async (selectedCells) => {
        if (selectedCells.size === 0) return;
        if (!confirm(`Удалить записи в выбранных ячейках (${selectedCells.size})?`)) return;
        setLoading(true);
        const toDelete = schedules.filter((s) => selectedCells.has(`${s.user_id}|${s.date}`));
        await dbDeleteIn('schedules', 'id', toDelete.map((s) => s.id));
        setLoading(false);
        showToast('Записи удалены');
        reload();
    };

    const massSave = async (selectedCells, allUsers, periods, type, isTo) => {
        setLoading(true);
        const datesByUser = new Map();
        for (const key of selectedCells) {
            const [uid, dateStr] = key.split('|');
            if (!datesByUser.has(uid)) datesByUser.set(uid, []);
            datesByUser.get(uid).push(dateStr);
        }
        let failed = 0;
        for (const [uid, dates] of datesByUser) {
            const member = allUsers.find((u) => u.id === uid);
            if (!member) continue;
            const days = dates.map((d) => toDayPayload(d, { periods, type, isTo }));
            if (!(await saveDays(uid, member.name, days))) failed += 1;
        }
        setLoading(false);
        if (!failed) showToast('Сохранено');
    };

    return { actionLoading, approve, reject, approveAll, rejectAll, saveDay, deleteDay, massDelete, massSave };
}
