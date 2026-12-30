import { useState } from 'react';
import { Check, Copy, MapPin, X } from 'lucide-react';
import { P, alpha } from '../../../data.js';
import { ScheduleHistory } from '../../../components/ScheduleHistory.jsx';
import { scheduleChangeSummary } from './helpers.jsx';
import { isShiftType } from '../../../lib/scheduleDays.js';
import { PeriodsEditor, periodsError } from '../../../components/schedule/PeriodsEditor.jsx';
import { ScheduleModal, PRIMARY_BTN, SECONDARY_BTN, fmtLongDate } from '../../../components/schedule/ScheduleModal.jsx';
import { DAY_TYPES, EXTRA_TYPE, DayTypeRadios, dayTypeLabel, initialPeriods } from '../../../components/schedule/dayTypes.jsx';

const fmtHour = (t) => String(parseInt(t, 10));

const pendingSummary = (e) => {
    if (e.pending_change) {
        const { from, to } = scheduleChangeSummary(e);
        return `Замена: ${from} → ${to}`;
    }
    if (e.pending_delete) return 'Удаление смены';
    const label = dayTypeLabel(e.type);
    return e.start_time && e.end_time ? `${label}: ${fmtHour(e.start_time)}–${fmtHour(e.end_time)}` : label;
};

export function ScheduleDayModal({
    modal, onClose, onSave, onDelete, massMode = false, allowExtra = false,
    onCopyName, onApprove, onReject,
}) {
    const { date, entries = [], userName, userMetro, userId } = modal;
    const first = entries[0];
    const rawStartType = first?.type || 'work';
    const startType = rawStartType === 'sick' ? 'absent' : rawStartType;
    const [type, setType] = useState(startType);
    const [periods, setPeriods] = useState(() => initialPeriods(startType, entries));
    const [saving, setSaving] = useState(false);
    const [reviewing, setReviewing] = useState(false);
    const isTo = entries.some((e) => e.is_to);
    const pendingEntries = entries.filter((e) => e.status === 'pending');
    const canReview = !massMode && pendingEntries.length > 0 && onApprove && onReject;
    const needsPeriods = isShiftType(type);
    const invalid = needsPeriods && !!periodsError(periods);

    const handleApprove = async () => {
        setReviewing(true);
        await onApprove(pendingEntries);
        setReviewing(false);
    };

    const handleSave = async () => {
        if (invalid) return;
        setSaving(true);
        await onSave(needsPeriods ? periods : [], type, isTo);
        setSaving(false);
    };

    const copyButton = onCopyName && !massMode && (
        <button aria-label="Скопировать ФИО" title="Скопировать ФИО" onClick={() => onCopyName(userName)} style={{
            background: 'transparent', border: 'none', color: P.muted, flexShrink: 0,
            width: 28, height: 28, borderRadius: 8, cursor: 'pointer', padding: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}><Copy size={15} strokeWidth={1.75} /></button>
    );

    return (
        <ScheduleModal label={userName ? `Смена: ${userName}` : 'Смена'} title={userName} titleExtra={copyButton}
            subtitle={massMode ? date : fmtLongDate(date)} onClose={onClose}>
            {userMetro && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: P.muted, margin: '-10px 0 16px' }}>
                    <MapPin size={12} strokeWidth={1.75} />{userMetro}
                </div>
            )}

            {canReview && (
                <div style={{
                    border: `1.5px dashed ${P.orange}`, background: alpha(P.orange, '14'),
                    borderRadius: 10, padding: 12, marginBottom: 18,
                }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: P.orange, textTransform: 'uppercase', marginBottom: 6 }}>
                        Ждёт согласования
                    </div>
                    {pendingEntries.map((e) => (
                        <div key={e.id} style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
                            {pendingSummary(e)}
                            {(e.pending_change?.note || e.note) && (
                                <div style={{ fontSize: 12, fontWeight: 400, color: P.muted, marginTop: 2 }}>
                                    {e.pending_change?.note || e.note}
                                </div>
                            )}
                        </div>
                    ))}
                    <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                        <button onClick={handleApprove} disabled={reviewing} style={{ ...PRIMARY_BTN, background: P.green, color: '#fff' }}>
                            <Check size={15} strokeWidth={2.25} />{reviewing ? '…' : 'Согласовать'}
                        </button>
                        <button onClick={() => onReject(pendingEntries)} disabled={reviewing}
                            style={{ ...SECONDARY_BTN, color: P.red, borderColor: alpha(P.red, '60') }}>
                            <X size={15} strokeWidth={2.25} />Отклонить
                        </button>
                    </div>
                </div>
            )}

            <DayTypeRadios name="schedule_type_admin" value={type} onChange={setType}
                options={allowExtra ? [...DAY_TYPES, EXTRA_TYPE] : DAY_TYPES} />
            {needsPeriods && <PeriodsEditor periods={periods} onChange={setPeriods} />}

            {userId && !massMode && <ScheduleHistory userId={userId} date={date} />}

            <div style={{ display: 'flex', gap: 10 }}>
                <button onClick={handleSave} disabled={saving || invalid}
                    style={{ ...SECONDARY_BTN, opacity: invalid ? 0.5 : 1, cursor: invalid || saving ? 'default' : 'pointer' }}>
                    {saving ? '…' : 'Сохранить'}
                </button>
                {onDelete && <button onClick={onDelete} style={SECONDARY_BTN}>Удалить</button>}
            </div>
        </ScheduleModal>
    );
}
