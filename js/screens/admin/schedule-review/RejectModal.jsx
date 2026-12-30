import { useState } from 'react';
import { X } from 'lucide-react';
import { P, inputStyle, alpha } from '../../../data.js';
import { Spinner } from '../../../components/Toast.jsx';
import { useDialog } from '../../../hooks/useDialog.js';

export function RejectModal({ schedule, userName, busy, onClose, onConfirm }) {
    const [note, setNote] = useState('');
    const dialog = useDialog(onClose, { label: 'Отклонить смену' });

    return (
        <div onClick={onClose} style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
            zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
        }}>
            <div {...dialog} onClick={(e) => e.stopPropagation()} style={{
                background: P.card, borderRadius: 20, padding: 24,
                width: '100%', maxWidth: 360, border: `1px solid ${alpha(P.red, '40')}`,
            }}>
                <div style={{ fontSize: 16, fontWeight: 800, color: P.white, marginBottom: 6 }}>
                    Отклонить заявку
                </div>
                <div style={{ fontSize: 12, color: P.muted, marginBottom: 16 }}>
                    {userName} · {schedule.date}
                </div>
                <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Причина отклонения (необязательно)"
                    rows={3}
                    autoFocus
                    style={{ ...inputStyle, resize: 'none', fontSize: 13, padding: '11px 14px', lineHeight: 1.5, marginBottom: 16, width: '100%' }}
                />
                <div style={{ display: 'flex', gap: 10 }}>
                    <button onClick={onClose} style={{
                        flex: 1, padding: 12, borderRadius: 12,
                        background: P.border, border: 'none',
                        color: P.muted, fontWeight: 700, fontSize: 13, cursor: 'pointer',
                    }}>Отмена</button>
                    <button onClick={() => onConfirm(note)} disabled={busy} style={{
                        flex: 2, padding: 12, borderRadius: 12,
                        background: alpha(P.red, '25'), border: `1px solid ${alpha(P.red, '50')}`,
                        color: P.red, fontWeight: 800, fontSize: 13, cursor: 'pointer',
                    }}>{busy ? <Spinner /> : (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <X size={12} strokeWidth={2} /> Отклонить
                        </span>
                    )}</button>
                </div>
            </div>
        </div>
    );
}
