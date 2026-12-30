import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { P, alpha } from '../../data.js';
import { SHIFT_PRESETS } from '../../screens/admin/schedule-review/helpers.jsx';
import { periodsOverlap } from '../../lib/scheduleDays.js';

export const START_TIMES = ['09:00', '11:00', '13:00', '15:00', '17:00', '19:00', '21:00'];
export const END_TIMES = ['11:00', '13:00', '15:00', '17:00', '19:00', '21:00', '23:00'];
const PRESETS = SHIFT_PRESETS.map((p) => p.raw.split('-'));
const fmtH = (t) => String(parseInt(t, 10));

export const periodsError = (periods) => {
    if (periods.some((p) => !p.start_time || !p.end_time || p.start_time >= p.end_time)) return 'Конец смены должен быть позже начала';
    if (periodsOverlap(periods)) return 'Интервалы пересекаются';
    return null;
};

export const SELECT_STYLE = {
    width: '100%', padding: '10px 12px', border: `1px solid ${P.border}`, borderRadius: 8,
    fontSize: 15, color: P.white, background: P.sh, boxSizing: 'border-box', fontFamily: 'inherit',
};

const nextFree = (periods) => {
    const lastEnd = periods.map((p) => p.end_time).sort().pop();
    const start = START_TIMES.find((t) => t >= lastEnd);
    if (!start) return null;
    return { start_time: start, end_time: END_TIMES.find((t) => t > start) };
};

export function PeriodsEditor({ periods, onChange }) {
    const [precise, setPrecise] = useState(() => periods.some(p => !START_TIMES.includes(p.start_time) || !END_TIMES.includes(p.end_time)));
    const single = periods.length === 1;
    const update = (idx, field, value) => onChange(periods.map((p, i) => (i === idx ? { ...p, [field]: value } : p)));
    const remove = (idx) => onChange(periods.filter((_, i) => i !== idx));
    const extra = nextFree(periods);
    const error = periodsError(periods);

    return (
        <div style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                {PRESETS.map(([s, e]) => {
                    const active = single && periods[0].start_time === s && periods[0].end_time === e;
                    return (
                        <button key={s + e} type="button" aria-pressed={active}
                            onClick={() => onChange([{ start_time: s, end_time: e }])}
                            style={{
                                padding: '6px 12px', borderRadius: 20, cursor: 'pointer',
                                border: `1px solid ${active ? P.accent : P.border}`,
                                background: active ? alpha(P.accent, '18') : 'transparent',
                                color: active ? P.accent : P.muted,
                                fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
                            }}>{fmtH(s)}–{fmtH(e)}</button>
                    );
                })}
            </div>

            <label style={{display:'flex',alignItems:'center',gap:8,fontSize:13,marginBottom:12}}>
                <input type="checkbox" checked={precise} onChange={e=>setPrecise(e.target.checked)}/>Указать время с минутами
            </label>
            {periods.map((p, idx) => (
                <div key={idx} style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'flex-end' }}>
                    <label style={{ flex: 1 }}>
                        <div style={{ fontSize: 11, color: P.muted, marginBottom: 4 }}>Начало</div>
                        {precise ? <input type="time" step="60" value={p.start_time || ''} onChange={e=>update(idx,'start_time',e.target.value)} style={SELECT_STYLE}/> :
                        <select value={p.start_time || ''} onChange={(e) => update(idx, 'start_time', e.target.value)} style={SELECT_STYLE}>
                            {[...new Set([...START_TIMES,p.start_time].filter(Boolean))].sort().map((t) => <option key={t} value={t} disabled={t >= p.end_time}>{t}</option>)}
                        </select>}
                    </label>
                    <label style={{ flex: 1 }}>
                        <div style={{ fontSize: 11, color: P.muted, marginBottom: 4 }}>Конец</div>
                        {precise ? <input type="time" step="60" value={p.end_time || ''} onChange={e=>update(idx,'end_time',e.target.value)} style={SELECT_STYLE}/> :
                        <select value={p.end_time || ''} onChange={(e) => update(idx, 'end_time', e.target.value)} style={SELECT_STYLE}>
                            {[...new Set([...END_TIMES,p.end_time].filter(Boolean))].sort().map((t) => <option key={t} value={t} disabled={t <= p.start_time}>{t}</option>)}
                        </select>}
                    </label>
                    {!single && (
                        <button type="button" aria-label="Убрать интервал" onClick={() => remove(idx)} style={{
                            width: 40, height: 42, flexShrink: 0, borderRadius: 8, cursor: 'pointer',
                            border: `1px solid ${P.border}`, background: 'transparent', color: P.muted,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                        }}><X size={16} strokeWidth={1.75} /></button>
                    )}
                </div>
            ))}

            {extra && (
                <button type="button" onClick={() => onChange([...periods, extra])} style={{
                    display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 2px',
                    border: 'none', background: 'transparent', color: P.accent,
                    fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
                }}><Plus size={14} strokeWidth={2} /> Добавить интервал</button>
            )}
            {error && <div role="alert" style={{ fontSize: 12, color: P.red, marginTop: 4 }}>{error}</div>}
        </div>
    );
}
