import { describe, it, expect } from 'vitest';
import { scheduleAccess, settingsForLead, DEFAULT_SCHEDULE_SETTINGS } from '../js/lib/scheduleSettings.js';

const LEAD = 'lead-a';
const emp = { id: 'u1', role: 'agent', team_lead_id: LEAD };
const row = (patch) => ({ lead_id: LEAD, ...DEFAULT_SCHEDULE_SETTINGS, ...patch });

describe('настройки графика команды', () => {
    it('без строки — всё включено', () => {
        expect(settingsForLead([], LEAD)).toMatchObject(DEFAULT_SCHEDULE_SETTINGS);
        expect(scheduleAccess(emp, [])).toEqual({ visible: true, canEdit: true, canRequest: true, known: true });
    });

    it('пока настройки не загружены — сотруднику ничего не показываем', () => {
        expect(scheduleAccess(emp, null)).toMatchObject({ visible: false, known: false });
    });

    it('график отключён — скрыт полностью', () => {
        expect(scheduleAccess(emp, [row({ schedule_enabled: false })]))
            .toEqual({ visible: false, canEdit: false, canRequest: false, known: true });
    });

    it('сбор закрыт — только просмотр', () => {
        expect(scheduleAccess(emp, [row({ collect_enabled: false })]))
            .toEqual({ visible: true, canEdit: false, canRequest: false, known: true });
    });

    it('правки после согласования закрыты — новые смены можно', () => {
        expect(scheduleAccess(emp, [row({ allow_change_after_approve: false })]))
            .toEqual({ visible: true, canEdit: true, canRequest: false, known: true });
    });

    it('настройки другой команды не влияют', () => {
        expect(scheduleAccess({ ...emp, team_lead_id: 'lead-b' }, [row({ schedule_enabled: false })]).visible).toBe(true);
    });

    it('руководителей флаги не ограничивают', () => {
        const rows = [row({ schedule_enabled: false })];
        for (const p of [{ role: 'team_lead', id: LEAD }, { role: 'srkp', team_lead_id: LEAD }, { role: 'admin' }, { role: 'agent', is_admin: true, team_lead_id: LEAD }]) {
            expect(scheduleAccess(p, rows).canRequest).toBe(true);
        }
    });

    it('сотрудник без команды — значения по умолчанию', () => {
        expect(scheduleAccess({ id: 'u2', role: 'agent', team_lead_id: null }, [row({ schedule_enabled: false })]).visible).toBe(true);
    });
});
