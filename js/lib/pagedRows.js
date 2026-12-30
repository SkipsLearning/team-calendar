const CAP_STEP = 1000;

export async function collectPagedRows(fetchPage, { pageSize = 1000, batch = 4, dedupeBy = null, firstPage = undefined } = {}) {
    const all = [];
    const seen = dedupeBy ? new Set() : null;
    const take = (page) => {
        if (!dedupeBy) { all.push(...page); return; }
        for (const row of page) {
            const k = dedupeBy(row);
            if (seen.has(k)) continue;
            seen.add(k);
            all.push(row);
        }
    };

    const first = firstPage !== undefined ? firstPage : await fetchPage(0, pageSize);
    if (!Array.isArray(first)) return [];
    take(first);
    if (first.length === pageSize) {
        await rest(fetchPage, pageSize, pageSize, batch, take, all);
        return all;
    }
    if (first.length === 0 || first.length % CAP_STEP !== 0) return all;
    await rest(fetchPage, first.length, first.length, batch, take, all, 1);
    return all;
}

export async function collectKeysetRows(
    fetchPage,
    getCursor,
    { pageSize = 1000, dedupeBy = null, maxPages = 1000, maxRows = null } = {},
) {
    if (maxRows != null && maxRows <= 0) return [];
    const all = [];
    const seen = dedupeBy ? new Set() : null;
    const take = (page) => {
        if (!dedupeBy) { all.push(...page); return; }
        for (const row of page) {
            const k = dedupeBy(row);
            if (seen.has(k)) continue;
            seen.add(k);
            all.push(row);
        }
    };

    let cursor = null;
    let prevKey = null;
    for (let pageIdx = 0; pageIdx < maxPages; pageIdx++) {
        const takeLimit = maxRows != null ? Math.min(pageSize, maxRows - all.length) : pageSize;
        if (takeLimit <= 0) return all.slice(0, maxRows);
        const page = await fetchPage(cursor, takeLimit);
        if (!Array.isArray(page)) {
            if (pageIdx === 0) return [];
            throw new Error(`[keyset] страница ${pageIdx} пришла не массивом — выборка была бы неполной`);
        }
        take(page);
        if (maxRows != null && all.length >= maxRows) return all.slice(0, maxRows);
        if (page.length === 0 || page.length < takeLimit) return all;

        const nextCursor = getCursor(page[page.length - 1]);
        const nextKey = nextCursor == null ? null : JSON.stringify(nextCursor);
        if (nextKey == null || nextKey === prevKey) {
            throw new Error('[keyset] курсор не продвинулся — остановлено во избежание зацикливания');
        }
        cursor = nextCursor;
        prevKey = nextKey;
    }
    throw new Error(`[keyset] превышен лимит страниц (${maxPages})`);
}

async function rest(fetchPage, startOffset, size, batch, take, all, firstBatch = batch) {
    let n = firstBatch;
    for (let offset = startOffset; ; offset += size * n, n = batch) {
        const pages = await Promise.all(
            Array.from({ length: n }, (_, i) => fetchPage(offset + i * size, size))
        );
        for (const page of pages) {
            if (!Array.isArray(page)) {
                throw new Error(`[paged] страница с offset ${offset} пришла не массивом — выборка была бы неполной`);
            }
            take(page);
            if (page.length < size) return all;
        }
    }
}
