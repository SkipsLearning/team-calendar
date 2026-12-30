import { X, BarChart2 } from 'lucide-react';
import { P } from '../../../data.js';
import { useDialog } from '../../../hooks/useDialog.js';

const fmtDate = (d) => new Date(d + 'T00:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'long' });

const barColor = (pct) => {
    if (pct >= 70) return P.green;
    if (pct >= 40) return P.orange;
    return P.red;
};

export function SlotAnalysisModal({ date, stats, onClose }) {
    const { slots, total, dayCovered, dayPct } = stats;
    const maxSlot = slots.reduce((a, b) => (b.covered > a.covered ? b : a), slots[0]);
    const minSlot = slots.reduce((a, b) => (b.covered < a.covered ? b : a), slots[0]);
    const gap = maxSlot.covered - minSlot.covered;
    const dialog = useDialog(onClose, { label: 'Анализ загрузки по слотам' });

    return (
        <div onClick={onClose} style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
            zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
        }}>
            <div {...dialog} onClick={(e) => e.stopPropagation()} style={{
                background: P.card, color: P.white,
                borderRadius: 16, padding: 24,
                width: '100%', maxWidth: 420,
                border: `1px solid ${P.border}`,
                fontFamily: 'system-ui, -apple-system, sans-serif',
            }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 16, fontWeight: 800 }}>
                        <BarChart2 size={16} strokeWidth={2} style={{ color: P.accent }} />
                        Загрузка по слотам
                    </div>
                    <button aria-label="Закрыть" onClick={onClose} style={{
                        background: 'transparent', border: 'none', color: P.muted,
                        width: 28, height: 28, borderRadius: 8, cursor: 'pointer', padding: 0,
                    }}><X size={14} strokeWidth={1.75} /></button>
                </div>
                <div style={{ fontSize: 13, color: P.muted, marginBottom: 14, textTransform: 'capitalize' }}>
                    {fmtDate(date)}
                </div>

                <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    background: P.bg, border: `1px solid ${P.border}`, borderRadius: 10,
                    padding: '10px 12px', marginBottom: 18,
                }}>
                    <span style={{ fontSize: 12, color: P.muted, fontWeight: 700 }}>Вывод от штата</span>
                    <span style={{ fontSize: 15, fontWeight: 800, color: barColor(dayPct) }}>
                        {dayCovered}/{total} · {dayPct}%
                    </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
                    {slots.map((s) => (
                        <div key={s.start}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 3 }}>
                                <span style={{ fontWeight: 700, color: P.white }}>
                                    {parseInt(s.start, 10)}–{parseInt(s.end, 10)}
                                </span>
                                <span style={{ color: P.muted }}>
                                    {s.covered}/{s.total} · <span style={{ fontWeight: 800, color: barColor(s.pct) }}>{s.pct}%</span>
                                </span>
                            </div>
                            <div style={{ height: 8, borderRadius: 4, background: P.border, overflow: 'hidden' }}>
                                <div style={{
                                    height: '100%', width: `${s.pct}%`,
                                    background: barColor(s.pct), borderRadius: 4,
                                    transition: 'width 0.2s',
                                }} />
                            </div>
                        </div>
                    ))}
                </div>

                {total > 0 && (
                    <div style={{
                        fontSize: 12, color: P.muted, background: P.bg,
                        border: `1px solid ${P.border}`, borderRadius: 10, padding: '10px 12px', lineHeight: 1.5,
                    }}>
                        {gap === 0 ? (
                            <>Все слоты загружены одинаково — перекоса нет.</>
                        ) : (
                            <>
                                Пик — <span style={{ color: P.white, fontWeight: 700 }}>{parseInt(maxSlot.start, 10)}–{parseInt(maxSlot.end, 10)}</span> ({maxSlot.covered} чел.),
                                {' '}провал — <span style={{ color: barColor(minSlot.pct), fontWeight: 700 }}>{parseInt(minSlot.start, 10)}–{parseInt(minSlot.end, 10)}</span> ({minSlot.covered} чел.).
                                {' '}Разница {gap} чел. ({Math.round((gap / total) * 100)} п.п.) — {gap / total > 0.25 ? 'заметный перекос смен.' : 'в пределах нормы.'}
                            </>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
