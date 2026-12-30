import { useEffect, useSyncExternalStore } from 'react';
import { canReview } from './perm.js';

// Настройки графика команды (миграция 0132). Команда = тимлид (lead_id).
// Нет строки — всё включено. Руководителей флаги не ограничивают:
// так же решает сервер (guard_schedule_review, save_schedule_days, RLS).

export const DEFAULT_SCHEDULE_SETTINGS = Object.freeze({
    schedule_enabled: true,
    collect_enabled: true,
    allow_change_after_approve: true,
});

export const isScheduleManager = canReview;

export function settingsForLead(rows, leadId) {
    const row = leadId ? (rows || []).find((r) => r.lead_id === leadId) : null;
    return row ? { ...DEFAULT_SCHEDULE_SETTINGS, ...row } : { ...DEFAULT_SCHEDULE_SETTINGS, lead_id: leadId || null };
}

// Что сотруднику разрешено со своим графиком.
//   visible   — график вообще показывается;
//   canEdit   — можно добавлять/менять/удалять несогласованные смены;
//   canRequest — можно подавать заявки на изменение согласованных смен;
//   known     — настройки уже загружены (иначе всё false, чтобы не мелькать).
export function scheduleAccess(profile, rows) {
    if (!profile || isScheduleManager(profile)) return { visible: true, canEdit: true, canRequest: true, known: true };
    // Настройки ещё не пришли (первый вход без кэша) — не мелькаем графиком.
    if (rows == null) return { visible: false, canEdit: false, canRequest: false, known: false };
    const s = settingsForLead(rows, profile.team_lead_id);
    const visible = !!s.schedule_enabled;
    const canEdit = visible && !!s.collect_enabled;
    return { visible, canEdit, canRequest: canEdit && !!s.allow_change_after_approve, known: true };
}

// ---- store: все строки таблицы (их по одной на команду, немного) ----
const CACHE_KEY = 'cached_team_schedule_settings';

const readCache = () => {
    try {
        const raw = JSON.parse(localStorage.getItem(CACHE_KEY));
        return Array.isArray(raw) ? raw : null;
    } catch {
        return null;
    }
};

let rows = readCache();
let inflight = null;
let version = 0;
let loadedAt = 0;
const listeners = new Set();
const REFRESH_MS = 60 * 1000;

function setRows(next, { persist = true } = {}) {
    rows = next;
    if (persist) {
        try { localStorage.setItem(CACHE_KEY, JSON.stringify(next)); } catch {}
    }
    listeners.forEach((cb) => cb());
}

export function loadScheduleSettings(fetcher, { force = false } = {}) {
    if (!force && Date.now() - loadedAt < REFRESH_MS) return Promise.resolve();
    if (force || !inflight) {
        const id = ++version;
        let raw;
        try { raw = fetcher(); } catch (e) { raw = Promise.reject(e); }
        const p = Promise.resolve(raw)
            .then((data) => { if (id !== version) return; loadedAt = Date.now(); setRows(Array.isArray(data) ? data : []); })
            .catch((e) => {
                if (id !== version) return;
                console.warn('team schedule settings load failed', e);
                // При сбое ждём проверенные настройки вместо открытия доступа по умолчанию.
            })
            .finally(() => { if (inflight === p) inflight = null; });
        inflight = p;
    }
    return inflight;
}

export function hydrateScheduleSettings(nextRows) {
    version++;
    inflight = null;
    loadedAt = Date.now();
    setRows(Array.isArray(nextRows) ? nextRows : []);
}

export function putScheduleSettingsRow(row) {
    if (!row?.lead_id) return;
    version++;
    inflight = null;
    const list = (rows || []).filter((r) => r.lead_id !== row.lead_id);
    setRows([...list, row]);
}

export function clearScheduleSettingsCache() {
    version++;
    inflight = null;
    rows = null;
    loadedAt = 0;
    try { localStorage.removeItem(CACHE_KEY); } catch {}
}

const subscribe = (cb) => { listeners.add(cb); return () => listeners.delete(cb); };
const getSnapshot = () => rows;

// rows === null — ещё не загружено и нет кэша.
export function useScheduleSettingsRows(fetcher) {
    const snap = useSyncExternalStore(subscribe, getSnapshot);
    useEffect(() => {
        if (!fetcher) return undefined;
        loadScheduleSettings(fetcher);
        const onVisible = () => { if (document.visibilityState === 'visible') loadScheduleSettings(fetcher); };
        document.addEventListener('visibilitychange', onVisible);
        return () => document.removeEventListener('visibilitychange', onVisible);
    }, [fetcher]);
    return snap;
}
