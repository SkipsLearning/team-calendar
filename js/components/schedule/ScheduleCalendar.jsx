import { Check } from 'lucide-react';
import { P, alpha } from '../../data.js';
import { ym, pad2 } from '../../lib/dates.js';
import { hhmm, fmtHour as fmtH } from '../../screens/admin/schedule-review/helpers.jsx';
import { dayHours, dayStatus } from './entryState.js';

const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const LETTER = { absent: ['В', P.red], sick: ['Н', P.orange], vacation: ['О', P.cyan] };
const STATUS_DOT = { pending: P.orange, rejected: P.red, approved: P.green };


function shiftColor(entries) {
    if (entries[0].type === 'extra') return P.cyan;
    const iv = entries.filter((x) => x.start_time && x.end_time);
    if (iv.length === 1 && hhmm(iv[0].start_time) === '09:00' && hhmm(iv[0].end_time) === '21:00') return P.green;
    if (iv.some((x) => hhmm(x.end_time) === '23:00')) return P.orange;
    return P.white;
}

function DayContent({ entries, intervalView }) {
    const first = entries[0];
    if (!first) return <span style={{ fontSize: 16, color: P.muted, opacity: 0.5 }}>+</span>;
    if (LETTER[first.type]) {
        const [text, color] = LETTER[first.type];
        return <span style={{ fontSize: 15, fontWeight: 800, color }}>{text}</span>;
    }
    const hours = Number(dayHours(entries).toFixed(2));
    if (hours <= 0) return null;
    const color = shiftColor(entries);
    if (!intervalView) return <span style={{ fontSize: 15, fontWeight: 800, color }}>{hours}ч</span>;
    return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, fontSize: 10, fontWeight: 800, color, lineHeight: 1.15 }}>
            {entries
                .filter((x) => x.start_time && x.end_time)
                .sort((a, b) => a.start_time.localeCompare(b.start_time))
                .map((x) => <span key={x.id ?? x.start_time}>{fmtH(x.start_time)}–{fmtH(x.end_time)}</span>)}
        </div>
    );
}

export function ScheduleCalendar({ year, month, entriesByDate, todayStr, intervalView, multiMode, selectedDates, onDayClick }) {
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const offset = (new Date(year, month, 1).getDay() + 6) % 7;
    const cells = Array.from({ length: offset }, (_, i) => <div key={`pad-${i}`} style={{ aspectRatio: '1 / 1.15' }} />);

    for (let d = 1; d <= daysInMonth; d++) {
        const dateStr = `${ym(year, month)}-${pad2(d)}`;
        const entries = entriesByDate.get(dateStr) || [];
        const wd = new Date(year, month, d).getDay();
        const weekend = wd === 0 || wd === 6;
        const today = dateStr === todayStr;
        const selected = multiMode && selectedDates.has(dateStr);
        const status = dayStatus(entries);
        cells.push(
            <button key={d} onClick={() => onDayClick(dateStr, entries)}
                aria-label={`${d} число${entries.length ? '' : ', не заполнено'}`}
                aria-pressed={multiMode ? selected : undefined}
                style={{
                    aspectRatio: '1 / 1.15', minHeight: intervalView ? 42 + entries.length * 24 : undefined, display: 'flex', flexDirection: 'column',
                    alignItems: 'stretch', justifyContent: 'space-between', padding: '4px 4px 5px',
                    borderRadius: 10, position: 'relative', overflow: 'hidden', cursor: 'pointer',
                    border: today || selected ? `2px solid ${P.accent}` : `1px solid ${P.border}`,
                    background: selected ? alpha(P.accent, '22') : weekend ? alpha(P.red, '08') : P.card,
                    fontFamily: 'inherit', transition: 'background 0.15s',
                }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', lineHeight: 1 }}>
                    <span style={{ fontSize: 12, fontWeight: 800, color: today ? P.accent : weekend ? P.red : P.white }}>{d}</span>
                    {status && <span style={{ width: 6, height: 6, borderRadius: 3, background: STATUS_DOT[status], flexShrink: 0 }} />}
                </div>
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1 }}>
                    {multiMode ? (
                        <div style={{
                            width: 18, height: 18, borderRadius: 4,
                            border: `1.5px solid ${selected ? P.accent : P.muted}`,
                            background: selected ? P.accent : 'transparent',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', color: P.onAccent,
                        }}>{selected && <Check size={11} strokeWidth={3} />}</div>
                    ) : <DayContent entries={entries} intervalView={intervalView} />}
                </div>
                <div style={{ height: 6, display: 'flex', justifyContent: 'center' }}>
                    {!multiMode && entries.some((e) => e.is_to) && (
                        <span style={{ fontSize: 7, fontWeight: 800, padding: '1px 4px', borderRadius: 3, background: P.accent, color: P.onAccent, lineHeight: 1 }}>ТО</span>
                    )}
                </div>
            </button>
        );
    }

    return (
        <div style={{ padding: '0 12px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, marginBottom: 6, padding: '0 2px' }}>
                {WEEKDAYS.map((wd, i) => (
                    <div key={wd} style={{
                        fontSize: 10, fontWeight: 700, textAlign: 'center', color: i >= 5 ? P.red : P.muted,
                        textTransform: 'uppercase', letterSpacing: 0.5, paddingBottom: 4,
                    }}>{wd}</div>
                ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>{cells}</div>
        </div>
    );
}
