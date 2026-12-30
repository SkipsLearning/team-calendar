import { useState, useEffect } from 'react';
import { History, ChevronDown } from 'lucide-react';
import { dbSelect } from '../supabase.js';
import { P, alpha } from '../data.js';

const ACTION_META = {
    insert: { label: 'Создано', color: P.green },
    update: { label: 'Изменено', color: P.cyan },
    delete: { label: 'Удалено',  color: P.red },
};

const TYPE_LABEL = {
    work: 'Рабочий день', absent: 'Выходной', sick: 'Отсутствие',
    vacation: 'Отпуск', extra: 'Доп. смена',
};
const STATUS_LABEL = { pending: 'ждёт', approved: 'утв.', rejected: 'откл.' };

function describeSnapshot(d) {
    if (!d) return '—';
    const parts = [];
    parts.push(TYPE_LABEL[d.type] || d.type || '?');
    if (d.type === 'work' && d.start_time && d.end_time) {
        parts.push(`${String(d.start_time).slice(0, 5)}–${String(d.end_time).slice(0, 5)}`);
    }
    if (d.is_to) parts.push('ТО');
    if (d.status && STATUS_LABEL[d.status]) parts.push(STATUS_LABEL[d.status]);
    return parts.join(' · ');
}

function fmtWhen(ts) {
    try {
        return new Date(ts).toLocaleString('ru-RU', {
            day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
        });
    } catch { return ts; }
}

export function ScheduleHistory({ userId, date }) {
    const [open, setOpen] = useState(false);
    const [rows, setRows] = useState(null);
    const [loading, setLoading] = useState(false);

    const load = async () => {
        setLoading(true);
        const data = await dbSelect(
            'schedule_history',
            `target_user_id=eq.${userId}&date=eq.${date}&order=changed_at.asc`
        );
        setRows(data || []);
        setLoading(false);
    };

    useEffect(() => {
        if (open && rows === null) load();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    return (
        <div style={{ marginTop: 4, marginBottom: 14, borderTop: `1px solid ${P.border}`, paddingTop: 12 }}>
            <button
                onClick={() => setOpen(o => !o)}
                style={{
                    display: 'flex', alignItems: 'center', gap: 8, width: '100%',
                    background: 'transparent', border: 'none', padding: 0, cursor: 'pointer',
                    color: P.muted, fontSize: 13, fontWeight: 700, fontFamily: 'inherit',
                }}
            >
                <History size={15} strokeWidth={1.75} />
                <span>История изменений</span>
                <ChevronDown
                    size={15} strokeWidth={2}
                    style={{ marginLeft: 'auto', transition: '0.2s', transform: open ? 'rotate(180deg)' : 'none' }}
                />
            </button>

            {open && (
                <div style={{ marginTop: 10 }}>
                    {loading && <div style={{ fontSize: 12, color: P.muted }}>Загрузка…</div>}
                    {!loading && rows && rows.length === 0 && (
                        <div style={{ fontSize: 12, color: P.muted }}>
                            Изменений пока нет (история ведётся с момента включения).
                        </div>
                    )}
                    {!loading && rows && rows.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {rows.map((r) => {
                                const meta = ACTION_META[r.action] || { label: r.action, color: P.muted };
                                const snap = r.action === 'delete' ? r.old_data : r.new_data;
                                return (
                                    <div key={r.id} style={{
                                        padding: '8px 10px', borderRadius: 8, background: P.sh,
                                        borderLeft: `3px solid ${meta.color}`,
                                    }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                                            <span style={{
                                                fontSize: 10, fontWeight: 800, padding: '2px 7px', borderRadius: 5,
                                                background: alpha(meta.color, '1f'), color: meta.color,
                                            }}>{meta.label}</span>
                                            <span style={{ fontSize: 11, color: P.muted, marginLeft: 'auto' }}>
                                                {fmtWhen(r.changed_at)}
                                            </span>
                                        </div>
                                        <div style={{ fontSize: 12, color: P.white, fontWeight: 600 }}>
                                            {describeSnapshot(snap)}
                                        </div>
                                        {r.action === 'update' && r.old_data && (
                                            <div style={{ fontSize: 11, color: P.muted, marginTop: 2 }}>
                                                было: {describeSnapshot(r.old_data)}
                                            </div>
                                        )}
                                        <div style={{ fontSize: 11, color: P.muted, marginTop: 3 }}>
                                            {r.changed_by_name || 'Система'}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
