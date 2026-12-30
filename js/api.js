import { rpc, dbSelect, changeEntries, reportError } from './supabase.js';
export const SCHEDULE_COLS =
  'id,user_id,team_lead_id,date,start_time,end_time,note,status,reviewer_note,reviewed_by,reviewed_at,created_at,type,is_to,pending_delete,pending_change';

export const bulkReviewSchedules = (ids, status, _reviewer, note = null) =>
  changeEntries(ids, status, null, note);
export async function reviewScheduleChange(id, approve, note = null) {
  try {
    await rpc('review_schedule_change', { p_id: id, p_approve: approve, p_note: note });
    return true;
  } catch (e) {
    reportError(e);
    return false;
  }
}
export async function saveScheduleDays(userId, userName, days) {
  try {
    const rows = await rpc('save_schedule_days', {
      p_user_id: userId,
      p_user_name: userName,
      p_days: days,
    });
    return { rows, error: null };
  } catch (e) {
    return { rows: null, error: e.message };
  }
}
export const fetchTeamScheduleSettings = () =>
  dbSelect('team_schedule_settings', 'select=*&order=lead_id.asc', { strict: true });
export async function saveTeamScheduleSettings(leadId, settings) {
  try {
    const row = await rpc('set_team_schedule_settings', {
      p_lead_id: leadId,
      p_schedule_enabled: settings.schedule_enabled,
      p_collect_enabled: settings.collect_enabled,
      p_allow_change_after_approve: settings.allow_change_after_approve,
    });
    return { row: Array.isArray(row) ? row[0] : row, error: null };
  } catch (e) {
    return { row: null, error: e.message };
  }
}
export const remindScheduleMissing = (ids, month) =>
  rpc('remind_schedule_missing', { p_user_ids: ids, p_month: month });
