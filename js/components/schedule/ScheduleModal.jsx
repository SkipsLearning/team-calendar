import { X } from 'lucide-react';
import { P, alpha } from '../../data.js';
import { useDialog } from '../../hooks/useDialog.js';

export const fmtLongDate = (d) =>
    new Date(d + 'T00:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'long' });

export const PRIMARY_BTN = {
    flex: 1, padding: '12px 18px', borderRadius: 8, border: 'none',
    background: P.accent, color: P.onAccent, fontWeight: 700, fontSize: 14, cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontFamily: 'inherit',
};

export const SECONDARY_BTN = {
    ...PRIMARY_BTN, background: 'transparent', color: P.white, border: `1px solid ${P.border}`,
};

export function ScheduleModal({ label, title, subtitle, titleExtra, onClose, children, maxWidth = 380 }) {
    const dialog = useDialog(onClose, { label });
    return (
        <div onClick={onClose} style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)',
            zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
        }}>
            <div {...dialog} onClick={(e) => e.stopPropagation()} style={{
                background: P.card, color: P.white, border: `1px solid ${P.border}`,
                borderRadius: 16, padding: 24, width: '100%', maxWidth,
                maxHeight: 'calc(100dvh - 40px)', overflowY: 'auto', boxSizing: 'border-box',
                boxShadow: P.shadowLg, animation: 'slideUp 0.25s ease',
            }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        <div style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.3 }}>{title}</div>
                        {titleExtra}
                    </div>
                    <button aria-label="Закрыть" onClick={onClose} style={{
                        background: 'transparent', border: 'none', color: P.muted, flexShrink: 0,
                        width: 28, height: 28, borderRadius: 8, cursor: 'pointer', padding: 0,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}><X size={18} strokeWidth={1.75} /></button>
                </div>
                {subtitle && (
                    <div style={{ fontSize: 13, color: P.muted, marginBottom: 16, textTransform: 'capitalize' }}>{subtitle}</div>
                )}
                {children}
            </div>
        </div>
    );
}

export function Notice({ tone = 'info', title, children }) {
    const color = { info: P.cyan, danger: P.red, warning: P.orange }[tone];
    return (
        <div style={{
            fontSize: 12, lineHeight: 1.45, color: P.white,
            background: alpha(color, '1a'),
            border: `1px solid ${alpha(color, '59')}`,
            borderRadius: 8, padding: '8px 10px', marginBottom: 16,
        }}>
            {title && <div style={{ fontSize: 11, fontWeight: 700, color, marginBottom: 3 }}>{title}</div>}
            {children}
        </div>
    );
}
