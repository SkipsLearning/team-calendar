import { useState } from 'react';
import { BookOpen, Check, ChevronDown, Copy, History, MessageCircle, User, X } from 'lucide-react';
import { P, F, alpha } from '../../../data.js';
import { pressable } from '../../../lib/a11y.js';
import { ScheduleChangeLine } from './helpers.jsx';

const fmtDate = (d) => new Date(d + 'T00:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', weekday: 'short' });
const fmtWhen = (iso) => {
    try {
        return new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    } catch { return iso; }
};
const TYPE_LABEL = { absent: 'Выходной', sick: 'Отсутствие', vacation: 'Отпуск', extra: 'Доп. смена', work: 'Рабочий день' };

function describeOutcome(r) {
    const wasDelete = r.old_data?.pending_delete === true;
    const wasChange = !!r.old_data?.pending_change;
    const newStatus = r.new_data?.status;
    if (wasChange) {
        return newStatus === 'deleted'
            ? { label: 'ИЗМЕНЕНИЕ ОДОБРЕНО', color: P.green }
            : { label: 'ИЗМЕНЕНИЕ ОТКЛОНЕНО', color: P.red };
    }
    if (wasDelete) {
        return newStatus === 'deleted'
            ? { label: 'УДАЛЕНИЕ ОДОБРЕНО', color: P.red }
            : { label: 'УДАЛЕНИЕ ОТКЛОНЕНО', color: P.green };
    }
    return newStatus === 'approved'
        ? { label: 'ОДОБРЕНО', color: P.green }
        : { label: 'ОТКЛОНЕНО', color: P.red };
}

export function PendingRequestsList({
    pendingSchedules, processedRequests = [], processedLoading,
    actionLoading, nameOf, onCopyName, onApprove, onRejectClick, onApproveAll, onRejectAll,
}) {
    const [expanded, setExpanded] = useState(new Set());
    const [histOpen, setHistOpen] = useState(false);
    const [expandedHist, setExpandedHist] = useState(new Set());

    const groups = {};
    pendingSchedules.forEach((s) => {
        if (!groups[s.user_id]) groups[s.user_id] = { name: nameOf(s.user_id), items: [] };
        groups[s.user_id].items.push(s);
    });

    const histGroups = {};
    processedRequests.forEach((r) => {
        const uid = r.old_data?.user_id;
        if (!uid) return;
        if (!histGroups[uid]) histGroups[uid] = { name: nameOf(uid), items: [] };
        histGroups[uid].items.push(r);
    });

    const toggle = (uid) => {
        const next = new Set(expanded);
        if (next.has(uid)) next.delete(uid); else next.add(uid);
        setExpanded(next);
    };

    const toggleHist = (uid) => {
        const next = new Set(expandedHist);
        if (next.has(uid)) next.delete(uid); else next.add(uid);
        setExpandedHist(next);
    };

    const massBusy = actionLoading && String(actionLoading).startsWith('all-');

    return (
        <div style={{ padding: '12px 20px 0' }}>
            {pendingSchedules.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px 20px', color: P.muted, fontSize: 13 }}>
                    <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12, color: P.green }}>
                        <Check size={36} strokeWidth={2} />
                    </div>
                    Новых заявок нет
                </div>
            ) : (
                Object.entries(groups).map(([uid, group]) => {
                    const isExp = expanded.has(uid);
                    return (
                        <div key={uid} style={{ marginBottom: 12, borderRadius: 16, border: `1px solid ${P.border}`, background: P.card, overflow: 'hidden' }}>
                            <div {...pressable(() => toggle(uid), { expanded: isExp })} style={{
                                padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                cursor: 'pointer', background: isExp ? alpha(P.accent, '10') : 'transparent',
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                    <div style={{ width: 32, height: 32, borderRadius: 10, background: alpha(P.accent, '15'), color: P.accent, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                        <User size={14} strokeWidth={1.75} />
                                    </div>
                                    <div>
                                        <div style={{ fontSize: 13, fontWeight: 800, color: P.white }}>{group.name}</div>
                                        <div style={{ fontSize: 10, color: P.muted, fontWeight: 700 }}>{group.items.length} заявки</div>
                                    </div>
                                    <button onClick={(e) => { e.stopPropagation(); onCopyName(group.name); }}
                                        title="Скопировать ФИО"
                                        style={{
                                            display: 'inline-flex', alignItems: 'center', gap: 5,
                                            padding: '5px 10px', borderRadius: 8,
                                            background: alpha(P.accent, '14'), color: P.accent,
                                            border: `1px solid ${alpha(P.accent, '40')}`,
                                            fontSize: 11, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap',
                                        }}><Copy size={12} strokeWidth={2} /> Копировать ФИО</button>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                    <div style={{ display: 'flex', gap: 6 }}>
                                        <button onClick={(e) => { e.stopPropagation(); onApproveAll(uid, group.items); }}
                                            disabled={massBusy}
                                            style={{
                                                padding: '6px 10px', borderRadius: 8, border: 'none',
                                                background: '#22c55e', color: '#fff',
                                                fontSize: 10, fontWeight: 800, cursor: 'pointer',
                                                boxShadow: '0 2px 8px rgba(34,197,94,0.3)',
                                            }}>{actionLoading === `all-${uid}` ? '…' : 'ОДОБРИТЬ ВСЕ'}</button>
                                        <button onClick={(e) => { e.stopPropagation(); onRejectAll(uid, group.items); }}
                                            disabled={massBusy}
                                            style={{
                                                padding: '6px 10px', borderRadius: 8, border: 'none',
                                                background: P.red, color: P.onRed,
                                                fontSize: 10, fontWeight: 800, cursor: 'pointer',
                                                boxShadow: `0 2px 8px ${alpha(P.red, '40')}`,
                                            }}>{actionLoading === `all-rej-${uid}` ? '…' : 'ОТКЛОНИТЬ ВСЕ'}</button>
                                    </div>
                                    <div style={{ fontSize: 18, color: P.muted, transform: `rotate(${isExp ? 180 : 0}deg)`, transition: '0.2s' }}>▾</div>
                                </div>
                            </div>

                            {isExp && (
                                <div style={{ padding: '12px 12px', borderTop: `1px solid ${P.border}` }}>
                                    {group.items.map((s) => (
                                        <div key={s.id} style={{
                                            background: P.bg, border: `1px solid ${P.border}`,
                                            borderRadius: 12, padding: 12, marginBottom: 8,
                                        }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                                                <div style={{ flex: 1 }}>
                                                    <div style={{ fontSize: 12, fontWeight: 700, color: P.white, marginBottom: 2 }}>
                                                        {fmtDate(s.date)} · {TYPE_LABEL[s.type] || s.type}
                                                        {s.pending_change ? (
                                                            <span style={{ marginLeft: 6, fontSize: 9, fontWeight: 800, padding: '1px 6px', borderRadius: 4, background: alpha(P.cyan, '20'), color: P.cyan }}>ИЗМЕНЕНИЕ</span>
                                                        ) : s.pending_delete && (
                                                            <span style={{ marginLeft: 6, fontSize: 9, fontWeight: 800, padding: '1px 6px', borderRadius: 4, background: alpha(P.red, '20'), color: P.red }}>УДАЛЕНИЕ</span>
                                                        )}
                                                    </div>
                                                    {s.pending_change ? (
                                                        <div style={{ marginBottom: s.pending_change.note ? 6 : 0 }}><ScheduleChangeLine schedule={s} size={16} /></div>
                                                    ) : s.start_time && s.end_time && (
                                                        <div style={{ fontSize: 16, fontWeight: 800, fontFamily: F, color: P.accent, marginBottom: s.note ? 6 : 0 }}>
                                                            {s.start_time} — {s.end_time}
                                                        </div>
                                                    )}
                                                    {s.is_to && <div style={{ fontSize: 10, color: P.accent, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}><BookOpen size={10} strokeWidth={1.75} /> ТО</div>}
                                                    {(s.pending_change ? s.pending_change.note : s.note) && <div style={{ fontSize: 11, color: P.muted, marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}><MessageCircle size={11} strokeWidth={1.75} /> {s.pending_change ? s.pending_change.note : s.note}</div>}
                                                </div>
                                                <div style={{ display: 'flex', gap: 6 }}>
                                                    <button onClick={(e) => { e.stopPropagation(); onApprove(s); }} disabled={actionLoading === s.id} style={{
                                                        width: 32, height: 32, borderRadius: 8, border: 'none',
                                                        background: '#22c55e', color: '#fff',
                                                        fontSize: 12, cursor: 'pointer',
                                                    }} title="Одобрить">{actionLoading === s.id ? '…' : <Check size={14} strokeWidth={2.5} />}</button>
                                                    <button onClick={(e) => { e.stopPropagation(); onRejectClick(s); }} disabled={actionLoading === s.id} style={{
                                                        width: 32, height: 32, borderRadius: 8, border: 'none',
                                                        background: P.red, color: P.onRed,
                                                        fontSize: 12, cursor: 'pointer',
                                                    }} title="Отклонить"><X size={14} strokeWidth={2} /></button>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    );
                })
            )}

            <div style={{ marginTop: 20, marginBottom: 20 }}>
                <div {...pressable(() => setHistOpen((o) => !o), { expanded: histOpen })} style={{
                    display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer',
                    padding: '10px 4px', color: P.muted,
                }}>
                    <History size={14} strokeWidth={1.75} />
                    <span style={{ fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                        История {processedRequests.length > 0 ? `(${processedRequests.length})` : ''}
                    </span>
                    <ChevronDown size={14} strokeWidth={2} style={{ marginLeft: 'auto', transition: '0.2s', transform: histOpen ? 'rotate(180deg)' : 'none' }} />
                </div>

                {histOpen && (
                    processedLoading ? (
                        <div style={{ padding: '12px 4px', color: P.muted, fontSize: 12 }}>Загрузка…</div>
                    ) : processedRequests.length === 0 ? (
                        <div style={{ padding: '12px 4px', color: P.muted, fontSize: 12 }}>Обработанных заявок за месяц пока нет.</div>
                    ) : (
                        Object.entries(histGroups).map(([uid, group]) => {
                            const isExp = expandedHist.has(uid);
                            return (
                                <div key={uid} style={{ marginBottom: 10, borderRadius: 16, border: `1px solid ${P.border}`, background: P.card, overflow: 'hidden' }}>
                                    <div {...pressable(() => toggleHist(uid), { expanded: isExp })} style={{
                                        padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                        cursor: 'pointer', background: isExp ? alpha(P.accent, '10') : 'transparent',
                                    }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                            <div style={{ width: 28, height: 28, borderRadius: 9, background: alpha(P.muted, '15'), color: P.muted, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                <User size={12} strokeWidth={1.75} />
                                            </div>
                                            <div>
                                                <div style={{ fontSize: 12, fontWeight: 800, color: P.white }}>{group.name}</div>
                                                <div style={{ fontSize: 10, color: P.muted, fontWeight: 700 }}>{group.items.length} обработано</div>
                                            </div>
                                        </div>
                                        <div style={{ fontSize: 16, color: P.muted, transform: `rotate(${isExp ? 180 : 0}deg)`, transition: '0.2s' }}>▾</div>
                                    </div>

                                    {isExp && (
                                        <div style={{ padding: '10px 12px', borderTop: `1px solid ${P.border}` }}>
                                            {group.items.map((r) => {
                                                const outcome = describeOutcome(r);
                                                const d = r.old_data || {};
                                                return (
                                                    <div key={r.id} style={{
                                                        background: P.bg, border: `1px solid ${P.border}`,
                                                        borderRadius: 12, padding: 10, marginBottom: 6,
                                                    }}>
                                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                                                            <div style={{ fontSize: 12, fontWeight: 700, color: P.white }}>
                                                                {fmtDate(d.date)} · {TYPE_LABEL[d.type] || d.type}
                                                            </div>
                                                            <span style={{ fontSize: 9, fontWeight: 800, padding: '2px 7px', borderRadius: 5, background: alpha(outcome.color, '20'), color: outcome.color, whiteSpace: 'nowrap' }}>
                                                                {outcome.label}
                                                            </span>
                                                        </div>
                                                        {d.start_time && d.end_time && (
                                                            <div style={{ fontSize: 13, fontWeight: 800, fontFamily: F, color: P.muted, marginTop: 4 }}>
                                                                {d.start_time} — {d.end_time}
                                                            </div>
                                                        )}
                                                        <div style={{ fontSize: 10, color: P.muted, marginTop: 6 }}>
                                                            {r.changed_by_name || 'Система'} · {fmtWhen(r.changed_at)}
                                                        </div>
                                                        {r.new_data?.reviewer_note && (
                                                            <div style={{ fontSize: 11, color: P.muted, marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                                                                <MessageCircle size={10} strokeWidth={1.75} /> {r.new_data.reviewer_note}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    )
                )}
            </div>
        </div>
    );
}
