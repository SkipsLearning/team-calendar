import { useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer, useWindowVirtualizer } from '@tanstack/react-virtual';
import { Users } from 'lucide-react';
import { P, alpha } from '../../../data.js';
import { MemberRow } from './MemberRow.jsx';
import { getDayName, isToday, isWeekend, fmtMonth, computeSlotStats } from './helpers.jsx';
import { pad2 } from '../../../lib/dates.js';
import { SlotAnalysisModal } from './SlotAnalysisModal.jsx';
import { pressable } from '../../../lib/a11y.js';

const MARK_COLOR = '#f59e0b';
const ROW_H = 48;
const ROW_H_METRO = 62;
const NAME_W = 180;
const NAME_W_MIN = 130;
const DAY_W = 40;
const DAY_W_MIN = 26;
const DAY_W_COMPACT = 34;
const CELL_W = 30;
const DAY_W_MAX = 60;
const COL_W = 1280;

export function ScheduleGrid({
    orderedMembers, dayNumbers, viewMonth, schedules,
    intervalView, multiMode, selectedCells, toggleCell, setModal, readOnly = false,
    markedDays, toggleMarkedDay, setMarkedRange,
    hiddenCount, onHideDays, onShowAllDays,
    scrollHeight, stickyTop = 0, isMobile = false, onPageModeChange, now, minStaff = 0,
    tableMode = false, copyRange = null, setCopySel = null,
}) {
    const gridScrollRef = useRef(null);
    const tbodyRef = useRef(null);
    const useGridVirtual = orderedMembers.length > 50;
    const [slotAnalysisDate, setSlotAnalysisDate] = useState(null);

    const [gridW, setGridW] = useState(0);
    useEffect(() => {
        const el = gridScrollRef.current;
        if (!el) return;
        const measure = () => setGridW(el.clientWidth);
        measure();
        if (typeof ResizeObserver === 'undefined') return;
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    }, []);
    const { dayW: standardDayW, nameW } = useMemo(() => {
        const n = dayNumbers.length;
        if (!n || !gridW) return { dayW: DAY_W, nameW: NAME_W };
        const colW = Math.min(gridW, COL_W);
        const free = colW - NAME_W;
        if (free >= n * DAY_W_MIN) {
            const w = Math.min(DAY_W_MAX, Math.floor(free / n));
            const rest = w < DAY_W_MAX ? free - n * w : 0;
            return { dayW: w, nameW: NAME_W + rest };
        }
        const nameW = Math.max(NAME_W_MIN, colW - n * DAY_W_MIN);
        const w = Math.max(DAY_W_MIN, Math.floor((colW - nameW) / n));
        return { dayW: w, nameW: Math.max(nameW, colW - n * w) };
    }, [gridW, dayNumbers.length]);
    const precise = useMemo(() => schedules.some(s => (intervalView || s.status === 'pending')
        && [s.start_time,s.end_time].some(t => t && t.slice(3,5) !== '00')), [schedules, intervalView]);
    const dayW = precise ? Math.max(standardDayW, 74) : standardDayW;
    const tableW = nameW + dayNumbers.length * dayW;
    const compact = dayW < DAY_W_COMPACT;
    const cellW = precise ? dayW - 2 : Math.min(CELL_W, dayW - 2);

    const [pageMode, setPageMode] = useState(true);
    useEffect(() => {
        if (!gridW) return;
        setPageMode((prev) => (prev ? tableW <= gridW : tableW <= gridW - 24));
    }, [tableW, gridW]);
    useEffect(() => { if (onPageModeChange) onPageModeChange(pageMode); }, [pageMode, onPageModeChange]);

    const visibleDates = useMemo(
        () => dayNumbers.map((d) => `${fmtMonth(viewMonth.year, viewMonth.month)}-${pad2(d)}`),
        [dayNumbers, viewMonth.year, viewMonth.month]
    );

    const [colDragging, setColDragging] = useState(false);
    const colDragAnchor = useRef(null);
    useEffect(() => {
        const up = () => setColDragging(false);
        window.addEventListener('mouseup', up);
        return () => window.removeEventListener('mouseup', up);
    }, []);

    // Выделение ячеек мышью в режиме «Таблица» (как в Excel)
    const [copyDragging, setCopyDragging] = useState(false);
    useEffect(() => {
        if (!tableMode) return undefined;
        const up = () => setCopyDragging(false);
        window.addEventListener('mouseup', up);
        return () => window.removeEventListener('mouseup', up);
    }, [tableMode]);
    const beginCopy = (r, c, e) => {
        if (!setCopySel) return;
        if (e && e.button !== 0) return;
        if (e) e.preventDefault();
        setCopySel({ anchor: { r, c }, focus: { r, c } });
        setCopyDragging(true);
    };
    const extendCopy = (r, c) => {
        if (!copyDragging || !setCopySel) return;
        setCopySel((prev) => (prev ? { ...prev, focus: { r, c } } : prev));
    };
    const beginColDrag = (dateStr, e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        colDragAnchor.current = dateStr;
        setColDragging(true);
        toggleMarkedDay(dateStr, e);
    };
    const extendColDrag = (dateStr) => {
        if (!colDragging) return;
        const a = visibleDates.indexOf(colDragAnchor.current);
        const b = visibleDates.indexOf(dateStr);
        if (a < 0 || b < 0 || a === b) return;
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        setMarkedRange(visibleDates.slice(lo, hi + 1));
    };

    const [colCtxMenu, setColCtxMenu] = useState(null);
    const onColContextMenu = (dateStr, e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!markedDays.has(dateStr)) setMarkedRange([dateStr]);
        setColCtxMenu({ x: e.clientX, y: e.clientY });
    };
    useEffect(() => {
        if (!colCtxMenu) return;
        const close = () => setColCtxMenu(null);
        const onKey = (e) => { if (e.key === 'Escape') close(); };
        window.addEventListener('click', close);
        window.addEventListener('contextmenu', close);
        window.addEventListener('keydown', onKey);
        return () => {
            window.removeEventListener('click', close);
            window.removeEventListener('contextmenu', close);
            window.removeEventListener('keydown', onKey);
        };
    }, [colCtxMenu]);

    const { entriesByMember, entriesByCell } = useMemo(() => {
        const byMember = new Map();
        const byCell = new Map();
        const seen = new Set();
        for (const s of schedules) {
            const dupKey = `${s.user_id}|${s.date}|${s.type}|${s.start_time || ''}|${s.end_time || ''}|${s.status}`;
            if (seen.has(dupKey)) continue;
            seen.add(dupKey);
            let m = byMember.get(s.user_id);
            if (!m) { m = []; byMember.set(s.user_id, m); }
            m.push(s);
            const ck = `${s.user_id}|${s.date}`;
            let c = byCell.get(ck);
            if (!c) { c = []; byCell.set(ck, c); }
            c.push(s);
        }
        return { entriesByMember: byMember, entriesByCell: byCell };
    }, [schedules]);

    const coveredByDate = useMemo(() => {
        const memberIds = new Set(orderedMembers.map(({ user }) => user.id));
        const byDate = new Map();
        for (const s of schedules) {
            if (!memberIds.has(s.user_id)) continue;
            if ((s.type !== 'work' && s.type !== 'extra') || s.status === 'rejected' || s.status === 'pending') continue;
            if (!s.start_time || !s.end_time) continue;
            let set = byDate.get(s.date);
            if (!set) { set = new Set(); byDate.set(s.date, set); }
            set.add(s.user_id);
        }
        return byDate;
    }, [schedules, orderedMembers]);

    const understaffByDate = useMemo(() => {
        const map = new Map();
        if (!minStaff || orderedMembers.length === 0) return map;
        for (const dateStr of visibleDates) {
            const short = computeSlotStats(dateStr, orderedMembers, entriesByCell).slots.filter((sl) => sl.covered < minStaff);
            if (short.length) map.set(dateStr, short);
        }
        return map;
    }, [minStaff, visibleDates, orderedMembers, entriesByCell]);

    const showMetro = useMemo(() => orderedMembers.some((m) => m.user?.metro), [orderedMembers]);
    const rowH = showMetro ? ROW_H_METRO : ROW_H;

    const useWindowScroll = pageMode || isMobile;

    const virtualizer = useVirtualizer({
        count: !useWindowScroll && useGridVirtual ? orderedMembers.length : 0,
        getScrollElement: () => gridScrollRef.current,
        estimateSize: () => rowH,
        overscan: 15,
    });

    const [listTop, setListTop] = useState(0);
    useEffect(() => {
        if (!useWindowScroll || !useGridVirtual) return;
        const measure = () => {
            const el = tbodyRef.current;
            if (el) setListTop(Math.round(el.getBoundingClientRect().top + window.scrollY));
        };
        measure();
        window.addEventListener('resize', measure);
        if (typeof ResizeObserver === 'undefined') return () => window.removeEventListener('resize', measure);
        const ro = new ResizeObserver(measure);
        ro.observe(document.body);
        return () => { ro.disconnect(); window.removeEventListener('resize', measure); };
    }, [useWindowScroll, useGridVirtual]);
    const windowVirtualizer = useWindowVirtualizer({
        count: useWindowScroll && useGridVirtual ? orderedMembers.length : 0,
        estimateSize: () => rowH,
        overscan: 15,
        scrollMargin: listTop,
    });

    useEffect(() => {
        virtualizer.measure();
        windowVirtualizer.measure();
    }, [rowH, virtualizer, windowVirtualizer]);

    if (orderedMembers.length === 0) {
        return (
            <div ref={gridScrollRef} style={useWindowScroll ? undefined : { overflow: 'auto', height: scrollHeight }}>
                <div style={{ textAlign: 'center', padding: '40px 20px', color: P.muted, fontSize: 13 }}>
                    <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12, color: P.muted }}>
                        <Users size={36} strokeWidth={1.5} />
                    </div>
                    Нет пользователей в команде
                </div>
            </div>
        );
    }

    const rowVirtualizer = useWindowScroll ? windowVirtualizer : virtualizer;
    const virtualItems = rowVirtualizer.getVirtualItems();
    const lastVirtualItem = virtualItems[virtualItems.length - 1];
    const vOffset = useWindowScroll ? listTop : 0;
    const theadTop = isMobile ? 0 : (pageMode ? stickyTop : 0);

    const rowProps = {
        entriesByMember, entriesByCell, dayNumbers, viewMonth, intervalView,
        multiMode, selectedCells, toggleCell, setModal, markedDays, rowH, readOnly, showMetro, cellW,
        tableMode, copyRange, beginCopy, extendCopy,
    };

    const wrapperStyle = isMobile
        ? { overflowX: 'auto', overflowY: 'visible', WebkitOverflowScrolling: 'touch' }
        : pageMode
            ? undefined
            : { overflow: 'auto', height: scrollHeight, WebkitOverflowScrolling: 'touch' };

    return (
        <div ref={gridScrollRef} style={wrapperStyle}>
            <table style={{
                borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed',
                width: nameW + dayNumbers.length * dayW, margin: '0 auto', fontSize: 11,
                userSelect: tableMode ? 'none' : undefined,
            }}>
                <colgroup>
                    <col style={{ width: nameW }} />
                    {dayNumbers.map((d) => <col key={d} style={{ width: dayW }} />)}
                </colgroup>
                <thead>
                    <tr>
                        <th style={{
                            position: 'sticky', top: theadTop, left: 0, zIndex: 5,
                            background: P.bg, padding: '6px 8px 6px 20px',
                            textAlign: 'left', color: P.muted, fontWeight: 700,
                            fontSize: 10, whiteSpace: 'nowrap',
                            borderBottom: `1px solid ${P.border}`,
                        }}>ДАТА</th>
                        {dayNumbers.map((d) => {
                            const today = isToday(viewMonth, d, now);
                            const weekend = isWeekend(viewMonth.year, viewMonth.month, d);
                            const dateStr = `${fmtMonth(viewMonth.year, viewMonth.month)}-${pad2(d)}`;
                            const marked = markedDays.has(dateStr);
                            return (
                                <th key={d}
                                    onMouseDown={(e) => beginColDrag(dateStr, e)}
                                    onMouseEnter={() => extendColDrag(dateStr)}
                                    onContextMenu={(e) => onColContextMenu(dateStr, e)}
                                    title={'Клик — отметить столбец, Shift — диапазон, зажать и вести — несколько.\nПКМ — скрыть выделенные столбцы.'}
                                    style={{
                                        position: 'sticky', top: theadTop, zIndex: 3,
                                        padding: '4px 1px', textAlign: 'center', cursor: 'pointer',
                                        color: today ? P.accent : weekend ? P.red : P.muted,
                                        fontWeight: today ? 900 : 700,
                                        borderBottom: marked ? `2px solid ${MARK_COLOR}` : `1px solid ${P.border}`,
                                        background: marked ? alpha(MARK_COLOR, '33') : P.bg,
                                    }}>
                                    <div style={{ fontSize: 9, color: marked ? MARK_COLOR : weekend ? P.red : P.muted }}>
                                        {getDayName(viewMonth.year, viewMonth.month, d)}
                                    </div>
                                    <div style={{
                                        fontSize: 12,
                                        color: marked ? MARK_COLOR : today ? P.accent : weekend ? '#ef444480' : P.white,
                                        fontWeight: 800,
                                    }}>{String(d).padStart(2, '0')}</div>
                                    {(() => {
                                        const covered = coveredByDate.get(dateStr)?.size || 0;
                                        const total = orderedMembers.length;
                                        const pct = total ? covered / total : 0;
                                        const loadColor = covered === 0 ? P.muted
                                            : pct >= 0.7 ? P.green
                                            : pct >= 0.4 ? P.orange
                                            : P.red;
                                        return (
                                            <div
                                                onMouseDown={(e) => e.stopPropagation()}
                                                {...pressable((e) => { e.stopPropagation(); setSlotAnalysisDate(dateStr); }, { label: 'Анализ загрузки по слотам' })}
                                                title={`Анализ загрузки по слотам: ${covered} (${Math.round(pct * 100)}%)`}
                                                aria-label={understaffByDate.has(dateStr) ? `Не хватает людей в ${understaffByDate.get(dateStr).length} слотах` : undefined}
                                                style={{ marginTop: 2, cursor: 'pointer' }}
                                            >
                                                <div style={{ fontSize: 9, fontWeight: 800, color: loadColor, lineHeight: 1, display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 2 }}>
                                                    <span>{covered}</span>
                                                    {!compact && <span style={{ fontSize: 8, opacity: 0.85 }}>{Math.round(pct * 100)}%</span>}
                                                </div>
                                                <div style={{ height: 3, borderRadius: 2, background: P.border, margin: '2px 4px 0', overflow: 'hidden' }}>
                                                    <div style={{ height: '100%', width: `${Math.round(pct * 100)}%`, background: loadColor, borderRadius: 2 }} />
                                                </div>
                                                {understaffByDate.has(dateStr) && (
                                                    <div
                                                        title={`Меньше ${minStaff} чел.:\n${understaffByDate.get(dateStr).map((sl) => `${parseInt(sl.start, 10)}–${parseInt(sl.end, 10)}: ${sl.covered}`).join('\n')}`}
                                                        style={{
                                                            margin: '3px auto 0', width: 'fit-content', padding: '0 4px', borderRadius: 4,
                                                            background: P.red, color: P.onRed, fontSize: 8, fontWeight: 900, lineHeight: '12px',
                                                        }}>{compact ? '!' : `−${understaffByDate.get(dateStr).length}`}</div>
                                                )}
                                            </div>
                                        );
                                    })()}
                                </th>
                            );
                        })}
                    </tr>
                </thead>
                <tbody ref={tbodyRef}>
                    {useGridVirtual ? (
                        <>
                            {virtualItems.length > 0 && (
                                <tr><td style={{ height: virtualItems[0].start - vOffset, padding: 0, border: 'none' }} /></tr>
                            )}
                            {virtualItems.map((vItem) => {
                                const { user, isLead } = orderedMembers[vItem.index];
                                return <MemberRow key={user.id} member={user} isLead={isLead} rowIdx={vItem.index} {...rowProps} />;
                            })}
                            {virtualItems.length > 0 && (
                                <tr><td style={{ height: rowVirtualizer.getTotalSize() - (lastVirtualItem.end - vOffset), padding: 0, border: 'none' }} /></tr>
                            )}
                        </>
                    ) : (
                        orderedMembers.map(({ user, isLead }, rowIdx) => (
                            <MemberRow key={user.id} member={user} isLead={isLead} rowIdx={rowIdx} {...rowProps} />
                        ))
                    )}
                </tbody>
            </table>
            {colCtxMenu && (
                <div
                    onClick={(e) => e.stopPropagation()}
                    onContextMenu={(e) => e.preventDefault()}
                    style={{
                        position: 'fixed', left: colCtxMenu.x, top: colCtxMenu.y, zIndex: 100,
                        background: P.card, border: `1px solid ${P.border}`, borderRadius: 10,
                        boxShadow: '0 8px 30px rgba(0,0,0,.45)', overflow: 'hidden',
                        minWidth: 220, fontSize: 12,
                    }}>
                    <button
                        onClick={() => { onHideDays([...markedDays]); setColCtxMenu(null); }}
                        disabled={markedDays.size === 0}
                        style={{
                            display: 'block', width: '100%', textAlign: 'left', padding: '10px 14px',
                            border: 'none', background: 'transparent', fontWeight: 600,
                            color: markedDays.size ? P.white : P.muted,
                            cursor: markedDays.size ? 'pointer' : 'default',
                        }}>
                        Скрыть столбец{markedDays.size > 1 ? 'ы' : ''}{markedDays.size ? ` (${markedDays.size})` : ''}
                    </button>
                    <button
                        onClick={() => { onShowAllDays(); setColCtxMenu(null); }}
                        disabled={!hiddenCount}
                        style={{
                            display: 'block', width: '100%', textAlign: 'left', padding: '10px 14px',
                            border: 'none', borderTop: `1px solid ${P.border}`, background: 'transparent', fontWeight: 600,
                            color: hiddenCount ? P.white : P.muted,
                            cursor: hiddenCount ? 'pointer' : 'default',
                        }}>
                        Показать все скрытые{hiddenCount ? ` (${hiddenCount})` : ''}
                    </button>
                </div>
            )}
            {slotAnalysisDate && (
                <SlotAnalysisModal
                    date={slotAnalysisDate}
                    stats={computeSlotStats(slotAnalysisDate, orderedMembers, entriesByCell)}
                    onClose={() => setSlotAnalysisDate(null)}
                />
            )}
        </div>
    );
}
