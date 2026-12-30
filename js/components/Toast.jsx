import { useEffect } from 'react';
import { Check, AlertCircle, Info } from 'lucide-react';
import { P, S, alpha } from '../data.js';

export function Toast({ text, tone = 'success' }) {
    if (!text) return null;
    const toneColor = tone === 'error' ? P.red : tone === 'info' ? P.accent : P.green;
    const Icon = tone === 'error' ? AlertCircle : tone === 'info' ? Info : Check;
    return (
        <div
            role="status"
            aria-live="polite"
            style={{
                position: 'fixed',
                top: 'calc(68px + env(safe-area-inset-top))',
                left: '50%',
                transform: 'translateX(-50%)',
                padding: '10px 16px',
                borderRadius: 10,
                background: P.card,
                color: P.white,
                border: `1px solid ${alpha(toneColor, '40')}`,
                fontWeight: 600,
                fontSize: 13,
                fontFamily: S,
                boxShadow: P.shadowLg,
                zIndex: 1000,
                animation: 'fadeIn 0.2s ease-out',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                maxWidth: 'calc(100vw - 32px)',
            }}
        >
            <Icon size={16} strokeWidth={2.25} style={{ color: toneColor, flexShrink: 0 }} />
            <span>{text}</span>
        </div>
    );
}

export function Spinner() {
    return (
        <div
            style={{
                width: 18,
                height: 18,
                border: `2px solid ${alpha(P.muted, '40')}`,
                borderTopColor: P.white,
                borderRadius: '50%',
                animation: 'spin 0.6s linear infinite',
                display: 'inline-block',
            }}
        />
    );
}

export function ConfirmModal({
    message,
    detail,
    onConfirm,
    onCancel,
    confirmLabel = 'Удалить',
    confirmColor = P.red,
    cancelLabel = 'Отмена',
}) {
    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape') onCancel?.();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onCancel]);

    return (
        <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => { if (e.target === e.currentTarget) onCancel?.(); }}
            style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(11, 13, 20, 0.52)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 1000,
                padding: 16,
            }}
        >
            <div
                style={{
                    background: P.card,
                    padding: 20,
                    borderRadius: 14,
                    border: `1px solid ${P.borderStrong}`,
                    boxShadow: P.shadowLg,
                    width: '100%',
                    maxWidth: 380,
                    textAlign: 'left',
                    animation: 'fadeUp 0.16s ease-out',
                }}
            >
                <div style={{ fontWeight: 700, fontSize: 15, color: P.white, lineHeight: 1.35 }}>
                    {message}
                </div>
                {detail && (
                    <div style={{ marginTop: 6, fontSize: 13, color: P.muted, lineHeight: 1.45 }}>
                        {detail}
                    </div>
                )}
                <div style={{ display: 'flex', gap: 10, marginTop: 18, justifyContent: 'flex-end' }}>
                    <button
                        type="button"
                        onClick={onCancel}
                        className="ui-btn"
                        style={{
                            minHeight: 40,
                            padding: '0 14px',
                            background: 'transparent',
                            border: `1px solid ${P.borderStrong}`,
                            color: P.white,
                            fontSize: 13.5,
                        }}
                    >
                        {cancelLabel}
                    </button>
                    <button
                        type="button"
                        onClick={onConfirm}
                        className="ui-btn"
                        style={{
                            minHeight: 40,
                            padding: '0 16px',
                            background: confirmColor,
                            border: 'none',
                            color: '#fff',
                            fontSize: 13.5,
                        }}
                    >
                        {confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}
