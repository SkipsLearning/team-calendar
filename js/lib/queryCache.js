import { useCallback, useEffect, useRef, useState } from 'react';

const DEFAULT_TTL_MS = 5 * 60 * 1000;

const entries = new Map();
const listeners = new Map();

export function peekQuery(key, ttl = DEFAULT_TTL_MS) {
    const e = entries.get(key);
    if (!e || e.ts === undefined) return undefined;
    if (Date.now() - e.ts > ttl) return undefined;
    return e.data;
}

let syncFetchingKey = null;

export function fetchQuery(key, fetcher, { ttl = DEFAULT_TTL_MS, force = false } = {}) {
    if (syncFetchingKey === key) {
        throw new Error(
            `fetchQuery: фетчер ключа "${key}" сам вызывает fetchQuery с тем же ключом — ` +
            `промис ждал бы сам себя. Передавайте сырую функцию запроса, а не кэширующую обёртку.`
        );
    }
    const e = entries.get(key);
    if (!force) {
        if (e?.promise) return e.promise;
        if (e && e.ts !== undefined && Date.now() - e.ts <= ttl) return Promise.resolve(e.data);
    }
    const promise = Promise.resolve()
        .then(() => {
            syncFetchingKey = key;
            try {
                return fetcher();
            } finally {
                syncFetchingKey = null;
            }
        })
        .then((data) => {
            if (entries.get(key)?.promise === promise) entries.set(key, { data, ts: Date.now() });
            return data;
        })
        .catch((err) => {
            const prev = entries.get(key);
            if (prev?.promise !== promise) throw err;
            if (prev.ts !== undefined) entries.set(key, { data: prev.data, ts: prev.ts });
            else entries.delete(key);
            throw err;
        });
    entries.set(key, { ...(e || {}), promise });
    return promise;
}

export function invalidateQuery(prefix) {
    for (const key of [...entries.keys()]) {
        if (key === prefix || key.startsWith(prefix + ':')) entries.delete(key);
    }
    for (const [key, set] of listeners) {
        if (key === prefix || key.startsWith(prefix + ':')) set.forEach((cb) => cb());
    }
}

const clearListeners = new Set();
export function onQueryCacheClear(cb) {
    clearListeners.add(cb);
    return () => clearListeners.delete(cb);
}

let epoch = 0;
export const queryEpoch = () => epoch;

export function clearQueryCache() {
    epoch++;
    entries.clear();
    // On logout old subscribers must never refetch under the next identity.
    for (const set of listeners.values()) set.forEach((cb) => cb(true));
    for (const cb of [...clearListeners]) cb();
}

// H6: обычное обновление админки — сбрасывает кэш и запускает перезагрузку
// активных подписчиков useQuery (сохраняя прежние data до прихода ответа/ошибки).
export function invalidateAllQueries() {
    epoch++;
    entries.clear();
    for (const set of listeners.values()) set.forEach((cb) => cb(false));
    for (const cb of [...clearListeners]) cb();
}

function subscribe(key, cb) {
    let set = listeners.get(key);
    if (!set) { set = new Set(); listeners.set(key, set); }
    set.add(cb);
    return () => {
        set.delete(cb);
        if (set.size === 0) listeners.delete(key);
    };
}

export function useQuery(key, fetcher, { ttl = DEFAULT_TTL_MS, enabled = true } = {}) {
    const fetcherRef = useRef(fetcher);
    fetcherRef.current = fetcher;

    const [state, setState] = useState(() => {
        const hit = enabled ? peekQuery(key, ttl) : undefined;
        return { data: hit, loading: enabled && hit === undefined, error: null };
    });

    const request = useRef(0);
    const cancel = useCallback(() => { request.current++; }, []);
    const aliveRef = useRef(true);
    useEffect(() => {
        aliveRef.current = true;
        return () => { aliveRef.current = false; };
    }, []);

    const run = useCallback((force) => {
        const id = ++request.current;
        if (!enabled) return Promise.resolve(undefined);
        const hit = force ? undefined : peekQuery(key, ttl);
        if (hit !== undefined) {
            setState({ data: hit, loading: false, error: null });
            return Promise.resolve(hit);
        }
        setState((s) => ({ ...s, loading: true }));
        return fetchQuery(key, fetcherRef.current, { ttl, force })
            .then((data) => {
                if (aliveRef.current && id === request.current) setState({ data, loading: false, error: null });
                return data;
            })
            .catch((error) => {
                if (aliveRef.current && id === request.current) setState((s) => ({ data: s.data, loading: false, error }));
                return undefined;
            });
    }, [key, ttl, enabled]);

    useEffect(() => {
        if (!enabled) return undefined;
        run(false);
        const unsubscribe = subscribe(key, (reset) => {
            if (!reset) return run(true);
            request.current++;
            setState({ data: undefined, loading: false, error: null });
        });
        return () => { cancel(); unsubscribe(); };
    }, [key, enabled, run, cancel]);

    return { data: state.data, loading: state.loading, error: state.error, refetch: () => run(true) };
}
