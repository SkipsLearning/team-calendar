import { Check, Clock, Crown, MapPin } from 'lucide-react';
import { P, F, alpha } from '../../../data.js';
import { PENDING_COLOR, calcTotalHours, cellBg, cellKey, cellDisplayText, cellTextColor, fmtMonth, hasPendingEntry, isWeekend, renderCellIcon } from './helpers.jsx';
import { pad2 } from '../../../lib/dates.js';

const EMPTY = [];

export function monthHours(entries) {
    const byDate = new Map();
    for (const e of entries) {
        if (!byDate.has(e.date)) byDate.set(e.date, []);
        byDate.get(e.date).push(e);
    }
    let total = 0;
    for (const day of byDate.values()) total += calcTotalHours(day);
    return total;
}

export function MemberRow({
    member, isLead, entriesByMember, entriesByCell, dayNumbers, viewMonth, intervalView,
    multiMode, selectedCells, toggleCell, setModal, markedDays, rowH, readOnly = false,
    showMetro = false, cellW = 30,
    tableMode = false, rowIdx = 0, copyRange = null, beginCopy = null, extendCopy = null,
}) {
    const MARK_COLOR = '#f59e0b';
    const inCopyRange = (c) => !!copyRange && rowIdx >= copyRange.r1 && rowIdx <= copyRange.r2 && c >= copyRange.c1 && c <= copyRange.c2;
    const nameSelected = tableMode && inCopyRange(-1);
    const memberEntries = entriesByMember.get(member.id) || EMPTY;
    const uniqDates = (filterFn) => new Set(memberEntries.filter(filterFn).map((s) => s.date)).size;
    const workDays = uniqDates((s) => s.type === 'work' && s.status === 'approved');
    const totalHours = monthHours(memberEntries.filter((s) => s.type === 'work' && s.status === 'approved'));
    const toCount = memberEntries.filter((s) => s.is_to && s.status === 'approved').length;
    const absentCount = uniqDates((s) => s.type === 'absent');

    return (
        <tr style={{ height: rowH, background: isLead ? alpha(P.accent, '12') : 'transparent' }}>
            <td
                onMouseDown={tableMode && beginCopy ? (e) => beginCopy(rowIdx, -1, e) : undefined}
                onMouseEnter={tableMode && extendCopy ? () => extendCopy(rowIdx, -1) : undefined}
                title={tableMode ? 'Клик — выделить для копирования в Excel' : undefined}
                style={{
                position: 'sticky', left: 0, zIndex: 1,
                height: rowH, boxSizing: 'border-box',
                background: nameSelected ? alpha(P.accent, '40')
                    : isLead ? `linear-gradient(${alpha(P.accent, '1f')}, ${alpha(P.accent, '1f')}), ${P.bg}` : P.bg,
                padding: '0 8px 0 20px',
                whiteSpace: 'nowrap', overflow: 'hidden',
                borderLeft: isLead ? `3px solid ${P.accent}` : 'none',
                borderBottom: `1px solid ${P.border}`,
                cursor: tableMode ? 'cell' : undefined,
                userSelect: tableMode ? 'none' : undefined,
            }}>
                <div style={{ fontSize: 12, fontWeight: isLead ? 900 : 700, color: isLead ? P.accent : P.white, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {isLead && <Crown size={12} strokeWidth={1.75} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4 }} />}
                    {member.name}
                </div>
                <div style={{ fontSize: 10, color: P.muted, fontFamily: F, marginTop: 2 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, verticalAlign: 'middle' }}>
                        <Clock size={11} strokeWidth={1.75} /> РБ {Math.round(totalHours)}/{workDays}
                    </span>
                    {toCount > 0 && <span style={{ color: P.accent, marginLeft: 6 }}>· ТО {toCount}</span>}
                    {absentCount > 0 && <span style={{ color: P.red, marginLeft: 6 }}>· П {absentCount}</span>}
                </div>
                {showMetro && (
                    <div
                        title={member.metro || 'Метро не указано'}
                        style={{
                            display: 'flex', alignItems: 'center', gap: 3, marginTop: 2,
                            fontSize: 10, color: member.metro ? P.muted : alpha(P.muted, '80'),
                            whiteSpace: 'nowrap', overflow: 'hidden',
                        }}
                    >
                        <MapPin size={10} strokeWidth={1.75} style={{ flexShrink: 0 }} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {member.metro || '—'}
                        </span>
                    </div>
                )}
            </td>
            {dayNumbers.map((d, colIdx) => {
                const dateStr = `${fmtMonth(viewMonth.year, viewMonth.month)}-${pad2(d)}`;
                const entries = entriesByCell.get(`${member.id}|${dateStr}`) || EMPTY;
                const weekend = isWeekend(viewMonth.year, viewMonth.month, d);
                const hasMultiple = entries.length > 1;
                const isSelected = selectedCells.has(cellKey(member.id, dateStr));
                const marked = markedDays && markedDays.has(dateStr);
                const pending = hasPendingEntry(entries);
                const cellSelected = tableMode && inCopyRange(colIdx);
                return (
                    <td
                        key={d}
                        onMouseDown={tableMode && beginCopy ? (e) => beginCopy(rowIdx, colIdx, e) : undefined}
                        onMouseEnter={tableMode && extendCopy ? () => extendCopy(rowIdx, colIdx) : undefined}
                        style={{
                            textAlign: 'center', padding: '4px 1px',
                            background: marked ? alpha(MARK_COLOR, '1f') : undefined,
                            borderBottom: `1px solid ${P.border}`,
                            cursor: tableMode ? 'cell' : undefined,
                        }}>
                        {tableMode ? (
                            <div
                                onDoubleClick={readOnly ? undefined : () => setModal({ userId: member.id, userName: member.name, userMetro: member.metro || '', date: dateStr, entries })}
                                title={[`${Math.round(calcTotalHours(entries))} ч`, pending && 'Ждёт согласования', ...entries.map((e) => `${e.start_time || ''}–${e.end_time || ''} (${e.type})`)].filter(Boolean).join('\n')}
                                style={{
                                    maxWidth: cellW + 12, height: 30, borderRadius: 6, margin: '0 auto', padding: '0 2px',
                                    boxSizing: 'border-box',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    background: cellSelected ? alpha(P.accent, '45') : cellBg(entries, weekend),
                                    border: pending ? `1.5px dashed ${PENDING_COLOR}` : `1px solid ${cellSelected ? P.accent : 'transparent'}`,
                                    fontSize: 12, fontWeight: 800, color: cellTextColor(entries),
                                    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'clip',
                                    fontVariantNumeric: 'tabular-nums', userSelect: 'none', lineHeight: 1,
                                }}
                            >
                                {cellDisplayText(entries)}
                            </div>
                        ) : (
                        <button
                            disabled={readOnly}
                            onClick={() => {
                                if (readOnly) return;
                                if (multiMode) toggleCell(member.id, dateStr);
                                else setModal({ userId: member.id, userName: member.name, userMetro: member.metro || '', date: dateStr, entries });
                            }}
                            style={{
                                width: cellW, height: 30, borderRadius: 6, margin: '0 auto', padding: 0,
                                border: multiMode && isSelected ? `2px solid ${P.accent}`
                                    : pending ? `1.5px dashed ${PENDING_COLOR}` : 'none',
                                cursor: readOnly ? 'default' : 'pointer',
                                background: multiMode && isSelected ? alpha(P.accent, '40') : cellBg(entries, weekend),
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                position: 'relative',
                            }}
                            title={[pending && 'Ждёт согласования', ...entries.map((e) => `${e.start_time || ''}–${e.end_time || ''} (${e.type})`)].filter(Boolean).join('\n')}
                        >
                            {multiMode ? (
                                <div style={{
                                    width: 14, height: 14, borderRadius: 3,
                                    border: `1px solid ${isSelected ? P.accent : P.muted}`,
                                    background: isSelected ? P.accent : 'transparent',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                }}>
                                    {isSelected && <Check size={9} strokeWidth={3} color="#fff" />}
                                </div>
                            ) : (readOnly && entries.length === 0 ? null : renderCellIcon(entries, intervalView))}
                            {!multiMode && hasMultiple && (
                                <span style={{
                                    position: 'absolute', top: -4, right: -4,
                                    background: P.accent, color: P.onAccent,
                                    fontSize: 8, fontWeight: 800,
                                    width: 14, height: 14, borderRadius: 7,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                }}>{entries.length}</span>
                            )}
                            {!multiMode && entries.some((e) => e.is_to) && (
                                <span style={{
                                    position: 'absolute', bottom: -3, right: -3,
                                    background: P.accent, color: P.onAccent,
                                    fontSize: 7, fontWeight: 800,
                                    padding: '1px 3px', borderRadius: 3,
                                }}>ТО</span>
                            )}
                        </button>
                        )}
                    </td>
                );
            })}
        </tr>
    );
}
