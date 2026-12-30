import { useSyncExternalStore } from 'react';
import { invalidateAllQueries } from './queryCache.js';

let epoch = 0;
const listeners = new Set();
const cacheClearers = new Set();

export function onAdminRefresh(clear) {
    cacheClearers.add(clear);
    return () => cacheClearers.delete(clear);
}

export async function triggerAdminRefresh(reloadShared) {
    invalidateAllQueries();
    cacheClearers.forEach((clear) => clear());
    try {
        await reloadShared();
    } finally {
        epoch += 1;
        listeners.forEach((cb) => cb());
    }
}

function subscribe(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
}

const getEpoch = () => epoch;

export function useAdminRefreshKey() {
    return useSyncExternalStore(subscribe, getEpoch, getEpoch);
}
