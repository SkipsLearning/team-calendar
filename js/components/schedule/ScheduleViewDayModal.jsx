import { useState } from 'react';
import { Pencil, Trash2, Undo2 } from 'lucide-react';
import { P, alpha } from '../../data.js';
import { ScheduleHistory } from '../ScheduleHistory.jsx';
import { calcTotalHours, scheduleChangeSummary } from '../../screens/admin/schedule-review/helpers.jsx';
import { ScheduleModal, Notice, PRIMARY_BTN, SECONDARY_BTN, fmtLongDate } from './ScheduleModal.jsx';
import { dayTypeLabel } from './dayTypes.jsx';
import { dayStatus, isLockedEntry } from './entryState.js';

const STATUS_VIEW = {
    approved: { text: 'Утверждено', color: P.green },
    rejected: { text: 'Отклонено', color: P.red },
};

const hint = ({ changeRow, pendingDelete, isApproved, canEdit, canRequest }) => {
    if (!canEdit) return 'Сбор графика закрыт руководителем — изменения в график вносит руководитель.';
    if (isApproved && !canRequest && !changeRow && !pendingDelete) return 'Смена утверждена. Изменить её может только руководитель.';
    if (changeRow) return 'Пока руководитель не согласует изменение, действует текущая смена.';
    if (pendingDelete) return 'Запрос на удаление отправлен руководителю и ждёт согласования.';
    if (isApproved) return 'Смена утверждена. Изменение или удаление согласует руководитель.';
    return 'Заявка ещё не проверена — её можно исправить или удалить.';
};

export function ScheduleViewDayModal({ date, entries = [], onClose, onEdit, onCancelRequest, onDelete, canEdit = true, canRequest = true }) {
    const [busy, setBusy] = useState(false);
    const first = entries[0];
    const intervals = entries
        .filter((e) => e.start_time && e.end_time)
        .sort((a, b) => a.start_time.localeCompare(b.start_time));
    const changeRow = entries.find((e) => e.pending_change);
    const pendingDelete = entries.some((e) => e.pending_delete);
    const isApproved = entries.some(isLockedEntry);
    const status = dayStatus(entries);
    const statusView = status === 'pending'
        ? { text: changeRow ? 'Изменение ждёт проверки' : pendingDelete ? 'Удаление ждёт проверки' : 'Ждёт проверки', color: P.orange }
        : STATUS_VIEW[status];
    const rejection = entries.find((e) => e.status === 'rejected' && e.reviewer_note)?.reviewer_note;
    const hasTo = entries.some((e) => e.is_to);
    const hasOpenRequest = !!changeRow || pendingDelete;
    // Утверждённый день правится только заявкой; заявки могут быть закрыты.
    const canModify = canEdit && (!isApproved || canRequest);

    const run = async (fn) => { setBusy(true); await fn(); setBusy(false); };
    const handleDelete = () => {
        const msg = isApproved
            ? 'Смена уже утверждена. Отправить руководителю запрос на её удаление?'
            : 'Удалить запись за этот день?';
        if (confirm(msg)) run(onDelete);
    };

    return (
        <ScheduleModal label="Смена" title="Запись на день" subtitle={fmtLongDate(date)} onClose={onClose}>
            {statusView && (
                <div style={{
                    display: 'inline-block', padding: '4px 10px', borderRadius: 6, marginBottom: 16,
                    background: alpha(statusView.color, '1f'), color: statusView.color, fontSize: 12, fontWeight: 700,
                }}>{statusView.text}</div>
            )}
            {rejection && <Notice tone="danger" title="Причина отклонения">{rejection}</Notice>}

            <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 11, color: P.muted, marginBottom: 4 }}>Тип</div>
                <div style={{ fontSize: 15, fontWeight: 700 }}>
                    {dayTypeLabel(first?.type)}
                    {hasTo && <span style={{
                        marginLeft: 8, fontSize: 11, padding: '2px 8px', borderRadius: 6,
                        background: alpha(P.accent, '20'), color: P.accent, fontWeight: 800,
                    }}>ТО</span>}
                </div>
            </div>

            {intervals.length > 0 && (
                <div style={{ marginBottom: 14 }}>
                    <div style={{ fontSize: 11, color: P.muted, marginBottom: 6 }}>{changeRow ? 'Действующая смена' : 'Интервалы графика'}</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {intervals.map((iv) => (
                            <div key={iv.id ?? iv.start_time} style={{
                                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                padding: '10px 12px', borderRadius: 8, background: P.sh,
                            }}>
                                <span style={{ fontSize: 15, fontWeight: 700 }}>{iv.start_time.slice(0, 5)} – {iv.end_time.slice(0, 5)}</span>
                                <span style={{ fontSize: 12, color: P.muted, fontWeight: 600 }}>{Math.round(calcTotalHours([iv]))}ч</span>
                            </div>
                        ))}
                        {intervals.length > 1 && (
                            <div style={{ textAlign: 'right', fontSize: 12, color: P.muted, fontWeight: 700 }}>
                                Итого: {Math.round(calcTotalHours(intervals))}ч
                            </div>
                        )}
                    </div>
                </div>
            )}

            {first?.note && (
                <div style={{ marginBottom: 14 }}>
                    <div style={{ fontSize: 11, color: P.muted, marginBottom: 4 }}>Заметка</div>
                    <div style={{ fontSize: 13, padding: '10px 12px', background: P.sh, borderRadius: 8 }}>{first.note}</div>
                </div>
            )}

            {changeRow && (
                <Notice title="Запрошено изменение">
                    <div style={{ fontSize: 15, fontWeight: 700 }}>{scheduleChangeSummary(changeRow).to}</div>
                    {changeRow.pending_change.note && <div style={{ marginTop: 4, color: P.muted }}>{changeRow.pending_change.note}</div>}
                </Notice>
            )}

            {first?.user_id && <ScheduleHistory userId={first.user_id} date={date} />}

            <div style={{ fontSize: 11, color: P.muted, marginBottom: 14, lineHeight: 1.4 }}>
                {hint({ changeRow, pendingDelete, isApproved, canEdit, canRequest })}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {canModify && (
                    <button onClick={onEdit} style={PRIMARY_BTN}>
                        <Pencil size={16} strokeWidth={1.75} />
                        {changeRow ? 'Исправить заявку' : isApproved ? 'Изменить смену' : 'Изменить'}
                    </button>
                )}
                {hasOpenRequest ? (
                    <button onClick={() => run(onCancelRequest)} disabled={busy} style={SECONDARY_BTN}>
                        <Undo2 size={16} strokeWidth={1.75} />{busy ? '…' : 'Отозвать заявку'}
                    </button>
                ) : canModify && (
                    <button onClick={handleDelete} disabled={busy} style={{ ...SECONDARY_BTN, color: P.red, borderColor: alpha(P.red, '60') }}>
                        <Trash2 size={16} strokeWidth={1.75} />{busy ? '…' : isApproved ? 'Запросить удаление' : 'Удалить'}
                    </button>
                )}
            </div>
        </ScheduleModal>
    );
}
