import { useState, useEffect, useMemo, useRef } from 'react';
import { P, S, alpha } from '../data.js';
import { pressable } from '../lib/a11y.js';

export function SearchSelect({ label, options, value, onChange, placeholder = 'Поиск...' }) {
    const [query, setQuery] = useState('');
    const [open, setOpen] = useState(false);
    const ref = useRef(null);

    const selected = options.find(o => o.id === value);

    useEffect(() => {
        const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        return q ? options.filter(o => o.label.toLowerCase().includes(q)) : options;
    }, [options, query]);

    const handleSelect = (id) => {
        onChange(id);
        setQuery('');
        setOpen(false);
    };

    return (
        <div ref={ref} style={{ position: 'relative', minWidth: 180, flex: 1 }}>
            {label && (
                <div style={{ fontSize: 11, color: P.muted, marginBottom: 5, textTransform: 'uppercase', letterSpacing: 0.8 }}>
                    {label}
                </div>
            )}
            <div
                {...pressable(() => setOpen(o => !o), { expanded: open, label })}
                style={{
                    padding: '9px 12px', borderRadius: 10,
                    border: `1.5px solid ${open ? P.accent : P.border}`,
                    background: P.card, color: P.white,
                    fontFamily: S, fontSize: 13, cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
                    transition: 'border 0.15s',
                    userSelect: 'none',
                }}
            >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {selected ? selected.label : <span style={{ color: P.muted }}>{placeholder}</span>}
                </span>
                <span style={{ color: P.muted, fontSize: 10, flexShrink: 0 }}>{open ? '▲' : '▼'}</span>
            </div>

            {open && (
                <div style={{
                    position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 100,
                    background: P.card, border: `1.5px solid ${P.accent}`, borderRadius: 10,
                    boxShadow: '0 8px 24px rgba(0,0,0,0.4)', overflow: 'hidden',
                }}>
                    <div style={{ padding: '8px 10px', borderBottom: `1px solid ${P.border}` }}>
                        <input
                            autoFocus
                            value={query}
                            onChange={e => setQuery(e.target.value)}
                            placeholder="Поиск..."
                            style={{
                                width: '100%', padding: '6px 10px', borderRadius: 7,
                                border: `1px solid ${P.border}`, background: P.bg,
                                color: P.white, fontFamily: S, fontSize: 13, outline: 'none',
                                boxSizing: 'border-box',
                            }}
                        />
                    </div>
                    <div style={{ maxHeight: 220, overflowY: 'auto' }}>
                        {filtered.length === 0 ? (
                            <div style={{ padding: '10px 14px', color: P.muted, fontSize: 13 }}>Не найдено</div>
                        ) : filtered.map(o => (
                            <div
                                key={o.id}
                                onMouseDown={() => handleSelect(o.id)}
                                style={{
                                    padding: '9px 14px', fontSize: 13, fontFamily: S,
                                    color: o.id === value ? P.white : P.muted,
                                    background: o.id === value ? alpha(P.accent, '22') : 'transparent',
                                    cursor: 'pointer', transition: 'background 0.1s',
                                    borderLeft: o.id === value ? `3px solid ${P.accent}` : '3px solid transparent',
                                }}
                                onMouseEnter={e => e.currentTarget.style.background = alpha(P.accent, '11')}
                                onMouseLeave={e => e.currentTarget.style.background = o.id === value ? alpha(P.accent, '22') : 'transparent'}
                            >
                                {o.label}
                                {o.sub && <span style={{ marginLeft: 6, fontSize: 11, color: P.muted }}>{o.sub}</span>}
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
