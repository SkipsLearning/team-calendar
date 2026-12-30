import { useState } from 'react';
import { BellRing, ChevronDown, UserX } from 'lucide-react';
import { P, alpha } from '../../../data.js';
import { remindScheduleMissing } from '../../../api.js';
import { ym } from '../../../lib/dates.js';
import { pressable } from '../../../lib/a11y.js';

export function MissingSchedulesBar({ members, viewMonth, showToast }) {
    const [open, setOpen] = useState(false);
    const [sending, setSending] = useState(false);
    if (members.length === 0) return null;
    const month = new Date(viewMonth.year, viewMonth.month, 1).toLocaleString('ru-RU', { month: 'long' });

    const remind = async () => {
        setSending(true);
        try {
            const sent = await remindScheduleMissing(members.map((u) => u.id), `${ym(viewMonth.year, viewMonth.month)}-01`);
            showToast(sent ? `Напоминание отправлено: ${sent}` : 'Всем уже напомнили за последние 12 часов');
        } catch {
            showToast('Не удалось отправить напоминание');
        }
        setSending(false);
    };

    return (
        <div style={{ padding: '10px 20px 0' }}>
            <div style={{ border: `1px solid ${alpha(P.orange, '40')}`, background: alpha(P.orange, '10'), borderRadius: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', flexWrap: 'wrap' }}>
                    <div {...pressable(() => setOpen(!open), { expanded: open })} style={{
                        display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 200, cursor: 'pointer',
                        fontSize: 13, fontWeight: 700,
                    }}>
                        <UserX size={16} strokeWidth={1.75} style={{ color: P.orange }} />
                        Не подали график на {month}: {members.length}
                        <ChevronDown size={14} strokeWidth={2} style={{ color: P.muted, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
                    </div>
                    <button onClick={remind} disabled={sending} style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 8,
                        border: 'none', background: P.orange, color: P.onOrange, fontSize: 12, fontWeight: 800,
                        cursor: sending ? 'default' : 'pointer', fontFamily: 'inherit',
                    }}><BellRing size={13} strokeWidth={2} />{sending ? '…' : 'Напомнить всем'}</button>
                </div>
                {open && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '0 12px 10px' }}>
                        {members.map((u) => (
                            <span key={u.id} style={{
                                fontSize: 12, padding: '3px 8px', borderRadius: 999,
                                background: P.card, border: `1px solid ${P.border}`,
                            }}>{u.name}</span>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
