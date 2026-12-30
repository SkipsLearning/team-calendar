import { useState } from 'react';
import { Calendar, ClipboardList, Inbox, Copy, EyeOff, ArrowDownUp, Settings, SlidersHorizontal, ChevronDown } from 'lucide-react';
import { P, alpha } from '../../../data.js';
import { SearchSelect } from '../../../components/SearchSelect.jsx';
import { monthLabel, SHIFT_PRESETS, OTHER_SHIFT_KEY } from './helpers.jsx';
import { pressable } from '../../../lib/a11y.js';

function Toggle({ checked, onChange, label }) {
    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div {...pressable(onChange, { role: 'switch', checked: !!checked, label })} style={{
                width: 42, height: 22, borderRadius: 11,
                background: checked ? P.accent : P.border,
                position: 'relative', cursor: 'pointer', transition: '0.3s',
            }}>
                <div style={{
                    width: 18, height: 18, borderRadius: 9, background: '#fff',
                    position: 'absolute', top: 2, left: checked ? 22 : 2, transition: '0.3s',
                }} />
            </div>
            <div style={{ fontSize: 12, fontWeight: 700, color: checked ? P.accent : P.muted }}>{label}</div>
        </div>
    );
}

export function ScheduleHeader({
    innerRef, adminHeaderH, sticky = true, isMobile = false,
    viewMonth, navMonth, onExport,
    subTab, setSubTab, pendingCount,
    showFilters, leadOptions, memberOptions,
    filterLeadId, setFilterLeadId, filterMemberId, setFilterMemberId,
    multiMode, setMultiMode, selectedCells, setSelectedCells,
    intervalView, setIntervalView, onMassDelete, onMassFillClick,
    hidePast, setHidePast, markedCount, onClearMarked,
    hiddenCount, onShowHidden,
    inShiftOnly, setInShiftOnly, shiftCount, onCopyShift,
    refDateLabel, refDateMarked,
    shiftFilter, onToggleShiftFilter, onClearShiftFilter, shiftCounts,
    sortByShift, setSortByShift,
    shiftScope = 'day', setShiftScope,
    readOnly = false,
    norm, minStaff = 0, setMinStaff, extra,
    tableMode = false, onToggleTableMode,
    copySelInfo = null, onCopySelection, onClearSelection,
    onOpenSettings = null,
}) {
    const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
    const activeMobileFilters =
        (filterLeadId && filterLeadId !== 'all' ? 1 : 0)
        + (filterMemberId && filterMemberId !== 'all' ? 1 : 0)
        + (inShiftOnly ? 1 : 0)
        + (shiftFilter?.size || 0)
        + (sortByShift ? 1 : 0)
        + (minStaff > 0 ? 1 : 0)
        + (multiMode ? 1 : 0)
        + (tableMode ? 1 : 0);
    const showControls = !isMobile || mobileFiltersOpen;

    return (
        <div ref={innerRef} style={{ ...(sticky ? { position: 'sticky', top: adminHeaderH, zIndex: 9 } : null), background: P.bg, paddingBottom: 8 }}>
          <div style={{ maxWidth: 1280, margin: '0 auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: isMobile ? '10px 12px 0' : '10px 20px 0', gap: 8 }}>
                <button onClick={() => navMonth(-1)} style={{
                    background: P.border, border: 'none', color: P.white,
                    width: 36, height: 36, borderRadius: 10, cursor: 'pointer', fontSize: 18,
                }}>‹</button>
                <div style={{ flex: 1, textAlign: 'center' }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: P.white, textTransform: 'capitalize' }}>
                        {monthLabel(viewMonth.year, viewMonth.month)}
                    </div>
                    {norm && (
                        <div title="Норма рабочего времени по производственному календарю (40-часовая неделя)" style={{ fontSize: 11, color: P.muted, marginTop: 1 }}>
                            норма {norm.exact ? '' : '≈'}{norm.hours} ч · {norm.days} раб. дн.
                        </div>
                    )}
                </div>
                {!readOnly && <button onClick={onExport} title="Скачать график (.xls)" style={{
                    background: alpha(P.accent, '22'), border: `1px solid ${alpha(P.accent, '50')}`, color: P.accent,
                    height: 36, padding: '0 12px', borderRadius: 10, cursor: 'pointer',
                    fontSize: 12, fontWeight: 800, whiteSpace: 'nowrap',
                }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Inbox size={12} strokeWidth={1.75} /> Скачать</span></button>}
                {onOpenSettings && (
                    <button onClick={onOpenSettings} title="Настройки графика команды" aria-label="Настройки графика" style={{
                        background: P.border, border: 'none', color: P.white,
                        width: 36, height: 36, borderRadius: 10, cursor: 'pointer',
                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    }}><Settings size={16} strokeWidth={1.75} /></button>
                )}
                <button onClick={() => navMonth(1)} style={{
                    background: P.border, border: 'none', color: P.white,
                    width: 36, height: 36, borderRadius: 10, cursor: 'pointer', fontSize: 18,
                }}>›</button>
            </div>

            <div style={{ display: 'flex', gap: 6, padding: isMobile ? '10px 12px 0' : '12px 20px 0', alignItems: 'center', flexWrap: 'wrap' }}>
                {[
                    ['grid', Calendar, 'График'],
                    ...(readOnly ? [] : [['requests', ClipboardList, `Заявки${pendingCount > 0 ? ` (${pendingCount})` : ''}`]]),
                ].map(([k, Icon, label]) => (
                    <button key={k} onClick={() => setSubTab(k)} style={{
                        padding: '8px 14px', borderRadius: 10, border: 'none',
                        background: subTab === k ? alpha(P.accent, '22') : P.card,
                        color: subTab === k ? P.white : P.muted,
                        fontSize: 12, fontWeight: 700, cursor: 'pointer',
                        outline: subTab === k ? `1px solid ${alpha(P.accent, '50')}` : 'none',
                    }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Icon size={14} strokeWidth={1.75} /> {label}</span></button>
                ))}
                {isMobile && (
                    <button
                        type="button"
                        onClick={() => setMobileFiltersOpen((v) => !v)}
                        aria-expanded={mobileFiltersOpen}
                        style={{
                            marginLeft: 'auto',
                            padding: '8px 12px', borderRadius: 10,
                            border: `1px solid ${mobileFiltersOpen || activeMobileFilters > 0 ? alpha(P.accent, '60') : P.border}`,
                            background: mobileFiltersOpen || activeMobileFilters > 0 ? alpha(P.accent, '1A') : P.card,
                            color: mobileFiltersOpen || activeMobileFilters > 0 ? P.accent : P.muted,
                            fontSize: 12, fontWeight: 700, cursor: 'pointer',
                            display: 'inline-flex', alignItems: 'center', gap: 6,
                        }}
                    >
                        <SlidersHorizontal size={13} strokeWidth={2} />
                        <span>Фильтры{activeMobileFilters > 0 ? ` (${activeMobileFilters})` : ''}</span>
                        <ChevronDown size={14} strokeWidth={2} style={{ transform: `rotate(${mobileFiltersOpen ? 180 : 0}deg)`, transition: 'transform 0.18s' }} />
                    </button>
                )}
            </div>

            {showControls && showFilters && (
                <div style={{ padding: isMobile ? '10px 12px 0' : '12px 20px 0', display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                    <SearchSelect label="Тимлид" options={leadOptions} value={filterLeadId} onChange={setFilterLeadId} placeholder="Все тимлиды" />
                    <SearchSelect label="Пользователь" options={memberOptions} value={filterMemberId} onChange={setFilterMemberId} placeholder="Все пользователи" />
                </div>
            )}

            {showControls && subTab === 'grid' && (
                <div style={{ padding: isMobile ? '10px 12px 0' : '12px 20px 0', display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                    {!readOnly && (
                        <Toggle
                            checked={multiMode}
                            onChange={() => { setMultiMode(!multiMode); if (multiMode) setSelectedCells(new Set()); }}
                            label="Мультивыбор"
                        />
                    )}
                    <Toggle checked={intervalView} onChange={() => setIntervalView(!intervalView)} label="Интервал" />
                    <Toggle checked={hidePast} onChange={() => setHidePast(!hidePast)} label="Скрыть прошедшие" />
                    <Toggle checked={inShiftOnly} onChange={() => setInShiftOnly(!inShiftOnly)} label="В смене" />
                    <Toggle checked={tableMode} onChange={onToggleTableMode} label="Таблица" />

                    {tableMode && copySelInfo && (
                        <>
                            <button onClick={onCopySelection} title="Скопировать выделенные ячейки для вставки в Excel (Ctrl+C)" style={{
                                display: 'inline-flex', alignItems: 'center', gap: 6,
                                padding: '6px 12px', borderRadius: 8, background: P.accent,
                                color: P.onAccent, border: 'none',
                                fontSize: 12, fontWeight: 700, cursor: 'pointer',
                            }}><Copy size={13} strokeWidth={2} /> Копировать выделенное ({copySelInfo.rows}×{copySelInfo.cols})</button>
                            <button onClick={onClearSelection} style={{
                                padding: '6px 12px', borderRadius: 8, background: 'transparent',
                                color: P.muted, border: `1px solid ${P.border}`,
                                fontSize: 12, fontWeight: 700, cursor: 'pointer',
                            }}>Снять выделение</button>
                            <div style={{ fontSize: 11, fontWeight: 600, color: P.muted }}>
                                выделяйте ячейки мышью{readOnly ? '' : ' · двойной клик — редактировать'} · Ctrl+C — копировать
                            </div>
                        </>
                    )}

                    {!readOnly && <button onClick={onCopyShift} title="Скопировать список пользователей в смене" style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6,
                        padding: '6px 12px', borderRadius: 8, background: alpha(P.accent, '18'),
                        color: P.accent, border: `1px solid ${alpha(P.accent, '50')}`,
                        fontSize: 12, fontWeight: 700, cursor: 'pointer',
                    }}><Copy size={13} strokeWidth={2} /> Копировать{shiftCount > 0 ? ` (${shiftCount})` : ''}</button>}

                    <div style={{
                        fontSize: 11, fontWeight: 700,
                        color: refDateMarked ? '#f59e0b' : P.muted,
                        display: 'inline-flex', alignItems: 'center', gap: 4,
                    }}>
                        {refDateMarked ? `Смена на ${refDateLabel}` : `Смена: ${refDateLabel} · кликните столбец, чтобы выбрать дату`}
                    </div>

                    {markedCount > 0 && (
                        <button onClick={onClearMarked} style={{
                            padding: '6px 12px', borderRadius: 8, background: '#f59e0b22',
                            color: '#f59e0b', border: '1px solid #f59e0b80',
                            fontSize: 12, fontWeight: 700, cursor: 'pointer',
                        }}>Снять метки ({markedCount})</button>
                    )}

                    {hiddenCount > 0 && (
                        <button onClick={onShowHidden} title="Вернуть скрытые столбцы дат" style={{
                            display: 'inline-flex', alignItems: 'center', gap: 6,
                            padding: '6px 12px', borderRadius: 8, background: P.card,
                            color: P.muted, border: `1px solid ${P.border}`,
                            fontSize: 12, fontWeight: 700, cursor: 'pointer',
                        }}><EyeOff size={13} strokeWidth={2} /> Показать скрытые ({hiddenCount})</button>
                    )}

                    {multiMode && selectedCells.size > 0 && (
                        <div style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
                            <button onClick={onMassDelete} style={{
                                padding: '6px 14px', borderRadius: 8, background: 'transparent',
                                color: P.red, border: `1px solid ${P.red}`,
                                fontSize: 12, fontWeight: 700, cursor: 'pointer',
                            }}>Удалить ({selectedCells.size})</button>
                            <button onClick={onMassFillClick} style={{
                                padding: '6px 14px', borderRadius: 8, background: P.accent, color: P.onAccent,
                                fontSize: 12, fontWeight: 700, border: 'none', cursor: 'pointer',
                            }}>Заполнить ({selectedCells.size})</button>
                        </div>
                    )}
                </div>
            )}

            {showControls && subTab === 'grid' && (
                <div style={{ padding: isMobile ? '10px 12px 0' : '10px 20px 0', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div role="radiogroup" aria-label="Период графика" style={{
                        display: 'inline-flex', padding: 2, borderRadius: 999,
                        background: P.card, border: `1px solid ${P.border}`,
                    }}>
                        {[['day', `На ${refDateLabel}`], ['month', 'Весь месяц']].map(([key, label]) => {
                            const on = shiftScope === key;
                            return (
                                <button key={key} role="radio" aria-checked={on} onClick={() => setShiftScope(key)}
                                    title={key === 'month'
                                        ? 'Пользователь попадает в фильтр, только если ВСЕ его смены за месяц — один и тот же интервал'
                                        : 'График на выбранную дату (клик по столбцу меняет дату)'}
                                    style={{
                                        padding: '5px 12px', borderRadius: 999, border: 'none',
                                        background: on ? alpha(P.accent, '22') : 'transparent',
                                        color: on ? P.accent : P.muted,
                                        fontSize: 11, fontWeight: 800, cursor: 'pointer',
                                        textTransform: 'uppercase', letterSpacing: 0.4,
                                    }}>{label}</button>
                            );
                        })}
                    </div>
                    {[
                        ...SHIFT_PRESETS.map((p) => [p.key, p.label]),
                        [OTHER_SHIFT_KEY, shiftScope === 'month' ? 'Смешанный' : 'Иной график'],
                    ].map(([key, label]) => {
                        const on = shiftFilter.has(key);
                        const cnt = shiftCounts?.[key] || 0;
                        const title = shiftScope === 'month'
                            ? (key === OTHER_SHIFT_KEY
                                ? `За месяц смены разные или интервал не ${SHIFT_PRESETS.map((p) => p.label).join(' / ')}`
                                : `Все смены за месяц — только ${label}`)
                            : (key === OTHER_SHIFT_KEY
                                ? `Смена есть, но интервал не ${SHIFT_PRESETS.map((p) => p.label).join(' / ')}`
                                : `Только пользователи с графиком ${label} на ${refDateLabel}`);
                        return (
                            <button key={key} onClick={() => onToggleShiftFilter(key)}
                                aria-pressed={on}
                                title={title}
                                style={{
                                    padding: '6px 12px', borderRadius: 999,
                                    background: on ? alpha(P.accent, '22') : P.card,
                                    color: on ? P.accent : cnt ? P.white : P.muted,
                                    border: `1px solid ${on ? alpha(P.accent, '70') : P.border}`,
                                    fontSize: 12, fontWeight: 700, cursor: 'pointer',
                                    display: 'inline-flex', alignItems: 'center', gap: 6,
                                }}>
                                {label}
                                <span style={{ fontSize: 11, fontWeight: 800, color: on ? P.accent : P.muted }}>{cnt}</span>
                            </button>
                        );
                    })}

                    {shiftFilter.size > 0 && (
                        <button onClick={onClearShiftFilter} style={{
                            padding: '6px 12px', borderRadius: 999, background: 'transparent',
                            color: P.muted, border: `1px solid ${P.border}`,
                            fontSize: 12, fontWeight: 700, cursor: 'pointer',
                        }}>Сбросить</button>
                    )}

                    {setMinStaff && (
                        <label title="Подсветить в шапке дни, где в каком-то 2-часовом слоте меньше людей. 0 — не подсвечивать"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: minStaff ? P.red : P.muted }}>
                            Мин. в слоте
                            <input type="number" min={0} max={99} value={minStaff}
                                onChange={(e) => setMinStaff(Math.max(0, Math.min(99, Number(e.target.value) || 0)))}
                                style={{
                                    width: 48, padding: '5px 6px', borderRadius: 8, border: `1px solid ${P.border}`,
                                    background: P.card, color: P.white, fontSize: 12, fontWeight: 700, fontFamily: 'inherit',
                                }} />
                        </label>
                    )}

                    <button onClick={() => setSortByShift(!sortByShift)}
                        title={shiftScope === 'month' ? 'Сгруппировать пользователей по графику за месяц' : 'Сгруппировать пользователей по графику выбранной даты'}
                        style={{
                            marginLeft: 4, padding: '6px 12px', borderRadius: 999,
                            background: sortByShift ? alpha(P.accent, '22') : P.card,
                            color: sortByShift ? P.accent : P.muted,
                            border: `1px solid ${sortByShift ? alpha(P.accent, '70') : P.border}`,
                            fontSize: 12, fontWeight: 700, cursor: 'pointer',
                            display: 'inline-flex', alignItems: 'center', gap: 6,
                        }}><ArrowDownUp size={13} strokeWidth={2} /> Сорт. по графику</button>
                </div>
            )}
            {extra}
          </div>
        </div>
    );
}
