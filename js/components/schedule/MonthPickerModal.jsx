import { P, alpha } from '../../data.js';
import { useDialog } from '../../hooks/useDialog.js';

const MONTHS_BACK = 6;
const MONTHS_AHEAD = 3;

const fmt = (y, m) => new Date(y, m, 1).toLocaleString('ru-RU', { month: 'long', year: 'numeric' });

export function MonthPickerModal({ current, onClose, onPick }) {
    const dialog = useDialog(onClose, { label: 'Выбор месяца' });
    const now = new Date();
    const months = [];
    for (let offset = MONTHS_AHEAD; offset >= -MONTHS_BACK; offset--) {
        const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
        months.push({ year: d.getFullYear(), month: d.getMonth() });
    }

    return (
        <div onClick={onClose} style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)',
            zIndex: 250, display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
        }}>
            <div {...dialog} onClick={(e) => e.stopPropagation()} style={{
                background: P.card, color: P.white, width: '100%', maxWidth: 480,
                borderRadius: '16px 16px 0 0', padding: '10px 0 calc(20px + env(safe-area-inset-bottom))',
                maxHeight: '70vh', overflowY: 'auto', animation: 'slideUp 0.25s ease',
            }}>
                <div style={{ width: 38, height: 4, background: P.muted, opacity: 0.4, borderRadius: 2, margin: '6px auto 12px' }} />
                <div style={{ padding: '0 20px 10px', fontSize: 13, fontWeight: 800, color: P.muted, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                    Выберите месяц
                </div>
                {months.map(({ year, month }) => {
                    const isCurrent = year === current.year && month === current.month;
                    return (
                        <button key={`${year}-${month}`} onClick={() => onPick(year, month)} aria-current={isCurrent || undefined} style={{
                            width: '100%', textAlign: 'left', padding: '14px 20px',
                            background: isCurrent ? alpha(P.accent, '20') : 'transparent',
                            border: 'none', borderBottom: `1px solid ${P.border}`,
                            color: isCurrent ? P.accent : P.white, fontSize: 15, fontWeight: isCurrent ? 800 : 600,
                            textTransform: 'capitalize', cursor: 'pointer', fontFamily: 'inherit',
                        }}>{fmt(year, month)}{isCurrent && <span style={{ marginLeft: 8, fontSize: 11 }}>✓</span>}</button>
                    );
                })}
            </div>
        </div>
    );
}
