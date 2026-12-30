import { useMemo } from 'react';
import { fetchTeamScheduleSettings } from '../api.js';
import { scheduleAccess, useScheduleSettingsRows } from '../lib/scheduleSettings.js';

export function useScheduleSettingsAll() {
    return useScheduleSettingsRows(fetchTeamScheduleSettings);
}

// Права сотрудника на собственный график: { visible, canEdit, canRequest }.
export function useScheduleAccess(profile) {
    const rows = useScheduleSettingsAll();
    return useMemo(() => scheduleAccess(profile, rows), [profile, rows]);
}
