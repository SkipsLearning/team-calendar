import { useState } from 'react';
import { P } from '../../data.js';
import { PeriodsEditor, periodsError } from './PeriodsEditor.jsx';
import { ScheduleModal, Notice, PRIMARY_BTN, fmtLongDate } from './ScheduleModal.jsx';
import { DAY_TYPES, DayTypeRadios, initialPeriods } from './dayTypes.jsx';
import { isLockedEntry } from './entryState.js';
import { checkPii, formatPiiError, PII_INPUT_HINT } from '../../lib/piiGuard.js';

export function ScheduleEditDayModal({ date, entries = [], massMode = false, onClose, onSave }) {
    const draft = entries.find((e) => e.pending_change)?.pending_change;
    const first = entries[0];
    const isChange = !massMode && entries.some(isLockedEntry);
    const rawStartType = draft?.type || first?.type || 'work';
    const startType = rawStartType === 'sick' ? 'absent' : rawStartType;
    const [type, setType] = useState(startType);
    const [periods, setPeriods] = useState(() => initialPeriods(startType, draft ? draft.periods : entries));
    const [note, setNote] = useState((draft ? draft.note : first?.note) || '');
    const [piiErr, setPiiErr] = useState('');
    const [saving, setSaving] = useState(false);
    const isTo = draft ? !!draft.is_to : entries.some((e) => e.is_to);
    const rejection = entries.find((e) => e.status === 'rejected' && e.reviewer_note)?.reviewer_note;
    const invalid = type === 'work' && !!periodsError(periods);

    const handleSave = async () => {
        if (invalid) return;
        const pii = checkPii(note);
        if (!pii.ok) {
            setPiiErr(formatPiiError(pii.reasons));
            return;
        }
        setPiiErr('');
        setSaving(true);
        await onSave(type === 'work' ? periods : [], type, isTo, note);
        setSaving(false);
    };

    return (
        <ScheduleModal
            label="Смена"
            title={isChange ? 'Изменить смену' : 'Подать заявку'}
            subtitle={massMode ? date : fmtLongDate(date)}
            onClose={onClose}
        >
            {isChange && <Notice>Текущая смена остаётся в силе, пока руководитель не согласует изменение.</Notice>}
            {rejection && <Notice tone="danger" title="Отклонено руководителем">{rejection}</Notice>}

            <DayTypeRadios name="schedule_type" value={type} onChange={setType} options={DAY_TYPES} />
            {type === 'work' && <PeriodsEditor periods={periods} onChange={setPeriods} />}

            <label style={{ display: 'block', marginBottom: 16 }}>
                <div style={{ fontSize: 11, color: P.muted, marginBottom: 4 }}>Заметка (необязательно)</div>
                <textarea value={note} onChange={(e) => { setNote(e.target.value); if (piiErr) setPiiErr(''); }} rows={2}
                    placeholder="Комментарий для руководителя"
                    style={{
                        width: '100%', padding: '10px 12px', border: `1px solid ${P.border}`, borderRadius: 8,
                        fontSize: 14, color: P.white, background: P.sh, boxSizing: 'border-box',
                        resize: 'none', fontFamily: 'inherit',
                    }} />
                {piiErr && <div style={{ fontSize: 11, color: P.red, marginTop: 4, lineHeight: 1.3 }}>{piiErr}</div>}
                <div style={{ fontSize: 10.5, color: P.muted, marginTop: 4, lineHeight: 1.3 }}>{PII_INPUT_HINT}</div>
            </label>

            <button onClick={handleSave} disabled={saving || invalid} style={{
                ...PRIMARY_BTN, width: '100%', opacity: invalid ? 0.5 : 1,
                cursor: invalid || saving ? 'default' : 'pointer',
            }}>{saving ? '…' : isChange ? 'Отправить на согласование' : 'Отправить'}</button>
        </ScheduleModal>
    );
}
