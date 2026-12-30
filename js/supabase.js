import { createClient } from '@supabase/supabase-js';
const origin = import.meta.env.VITE_CALENDAR_URL;
const key = import.meta.env.VITE_CALENDAR_KEY;
export const client = createClient(origin, key, {
  auth: { storageKey: 'calendar.session.v1', detectSessionInUrl: false, storage: sessionStorage },
});

export async function rpc(name, params = {}) {
  const { data, error } = await client.rpc(name, params);
  if (error) throw new Error(error.message);
  return data;
}

export function reportError(error) {
  const message = error?.message || 'Нет связи с календарём. Повторите действие.';
  window.dispatchEvent(new CustomEvent('calendar:error', { detail: message }));
}

export async function dbSelect(table, query, { strict = false } = {}) {
  if (
    !['schedules', 'schedule_history', 'profiles', 'team_schedule_settings', 'notifications'].includes(
      table,
    )
  )
    throw new Error('Неизвестный источник');
  try {
    const {
      data: { session },
    } = await client.auth.getSession();
    if (!session) throw new Error('Войдите заново');
    const res = await fetch(`${origin}/rest/v1/${table}?${query}`, {
      headers: { apikey: key, Authorization: `Bearer ${session.access_token}` },
      cache: 'no-store',
      redirect: 'error',
    });
    if (!res.ok) throw new Error('Не удалось загрузить данные календаря');
    return await res.json();
  } catch (e) {
    reportError(e);
    if (strict) throw e;
    return null;
  }
}

export async function changeEntries(ids, action, change = null, note = null) {
  if (!ids.length) return 0;
  return rpc('change_entries', { p_ids: ids, p_action: action, p_change: change, p_note: note });
}
export async function dbDeleteIn(table, field, ids) {
  if (table !== 'schedules' || field !== 'id') throw new Error('Неверный запрос');
  try {
    return await changeEntries(ids, 'remove');
  } catch (error) {
    reportError(error);
    throw error;
  }
}
export async function dbUpdateIn(table, field, ids, patch) {
  if (table !== 'schedules' || field !== 'id') throw new Error('Неверный запрос');
  const action = patch.reviewed_by
    ? patch.status
    : patch.pending_change
      ? 'request_change'
      : patch.pending_delete
        ? 'request_delete'
        : 'withdraw';
  try {
    return await changeEntries(ids, action, patch.pending_change ?? null, patch.reviewer_note ?? null);
  } catch (error) {
    reportError(error);
    return 0;
  }
}
export function dbUpdate(table, where, patch) {
  return dbUpdateIn(table, 'id', [where.id], patch);
}
