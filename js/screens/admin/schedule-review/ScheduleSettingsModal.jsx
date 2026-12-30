import { useEffect, useMemo, useState } from 'react';
import { ScheduleModal, Notice, PRIMARY_BTN, SECONDARY_BTN } from '../../../components/schedule/ScheduleModal.jsx';
import { SearchSelect } from '../../../components/SearchSelect.jsx';
import { Spinner } from '../../../components/Toast.jsx';
import { P, alpha } from '../../../data.js';
import { pressable } from '../../../lib/a11y.js';
import { saveTeamScheduleSettings } from '../../../api.js';
import { settingsForLead, putScheduleSettingsRow } from '../../../lib/scheduleSettings.js';
import { useScheduleSettingsAll } from '../../../hooks/useScheduleSettings.js';

function SettingRow({ checked, onChange, title, hint, disabled = false }) {
    return (
        <div style={{
            display: 'flex', gap: 12, alignItems: 'flex-start', padding: '12px 0',
            borderTop: `1px solid ${P.border}`, opacity: disabled ? 0.45 : 1,
        }}>
            <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700 }}>{title}</div>
                <div style={{ fontSize: 12, color: P.muted, marginTop: 3, lineHeight: 1.4 }}>{hint}</div>
            </div>
            <div {...pressable(disabled ? null : onChange, { role: 'switch', checked: !!checked, label: title })} style={{
                width: 42, height: 22, borderRadius: 11, flexShrink: 0, marginTop: 2,
                background: checked ? P.accent : P.border,
                position: 'relative', cursor: disabled ? 'default' : 'pointer', transition: '0.3s',
            }}>
                <div style={{
                    width: 18, height: 18, borderRadius: 9, background: '#fff',
                    position: 'absolute', top: 2, left: checked ? 22 : 2, transition: '0.3s',
                }} />
            </div>
        </div>
    );
}

// leads: [{ id, label }] — команды, которыми руководит текущий пользователь.
export function ScheduleSettingsModal({ leads, initialLeadId, onClose, onSaved, showToast }) {
    const rows = useScheduleSettingsAll();
    const [leadId, setLeadId] = useState(() => initialLeadId || leads[0]?.id || '');
    const saved = useMemo(() => settingsForLead(rows || [], leadId), [rows, leadId]);
    const [draft, setDraft] = useState(saved);
    const [busy, setBusy] = useState(false);
    const [confirmOff, setConfirmOff] = useState(false);

    useEffect(() => { setDraft(saved); setConfirmOff(false); }, [saved]);

    const dirty = ['schedule_enabled', 'collect_enabled', 'allow_change_after_approve']
        .some((k) => !!draft[k] !== !!saved[k]);
    const turningOff = saved.schedule_enabled && !draft.schedule_enabled;
    const set = (k) => () => setDraft((d) => ({ ...d, [k]: !d[k] }));

    const save = async () => {
        if (turningOff && !confirmOff) { setConfirmOff(true); return; }
        setBusy(true);
        const { row, error } = await saveTeamScheduleSettings(leadId, draft);
        setBusy(false);
        if (error) { showToast(error); return; }
        putScheduleSettingsRow(row);
        showToast('Настройки графика сохранены');
        onSaved?.({ leadId, turnedOff: turningOff });
        onClose();
    };

    const leadName = leads.find((l) => l.id === leadId)?.label || '';

    return (
        <ScheduleModal label="Настройки графика" title="Настройки графика" onClose={onClose} maxWidth={440}>
            {leads.length > 1 ? (
                <div style={{ margin: '8px 0 12px' }}>
                    <SearchSelect label="Команда" options={leads} value={leadId} onChange={setLeadId} placeholder="Выберите команду" />
                </div>
            ) : (
                <div style={{ fontSize: 13, color: P.muted, margin: '4px 0 12px' }}>Команда: {leadName}</div>
            )}

            {!leadId ? (
                <Notice tone="warning">Нет команды для настройки.</Notice>
            ) : (
                <>
                    <SettingRow
                        checked={draft.schedule_enabled} onChange={set('schedule_enabled')}
                        title="График в команде"
                        hint="Выключено — у пользователей нет графика: ни вкладки, ни смен на главной, ни напоминаний. Данные сохраняются и вернутся при включении."
                    />
                    <SettingRow
                        checked={draft.collect_enabled} onChange={set('collect_enabled')}
                        disabled={!draft.schedule_enabled}
                        title="Сбор графика"
                        hint="Выключено — пользователи видят свой график, но не могут добавлять, менять и удалять смены. Вы по-прежнему заполняете его за них."
                    />
                    <SettingRow
                        checked={draft.allow_change_after_approve} onChange={set('allow_change_after_approve')}
                        disabled={!draft.schedule_enabled || !draft.collect_enabled}
                        title="Изменения после согласования"
                        hint="Выключено — согласованную смену нельзя изменить или удалить через заявку, только руководитель."
                    />

                    {confirmOff && (
                        <Notice tone="danger" title="Отключить график для команды?">
                            Пользователи перестанут видеть график. Все открытые заявки команды
                            будут отклонены с пометкой «График отключён в команде».
                        </Notice>
                    )}

                    <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
                        <button onClick={onClose} style={SECONDARY_BTN}>Отмена</button>
                        <button onClick={save} disabled={!dirty || busy} style={{
                            ...PRIMARY_BTN,
                            ...(confirmOff ? { background: alpha(P.red, '25'), color: P.red, border: `1px solid ${alpha(P.red, '50')}` } : null),
                            opacity: !dirty || busy ? 0.5 : 1, cursor: !dirty || busy ? 'default' : 'pointer',
                        }}>{busy ? <Spinner /> : confirmOff ? 'Отключить' : 'Сохранить'}</button>
                    </div>
                </>
            )}
        </ScheduleModal>
    );
}
