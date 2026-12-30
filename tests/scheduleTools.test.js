import { describe, it, expect } from 'vitest';
import { monthNorm } from '../js/lib/workNorm.js';
import { buildTemplateDays } from '../js/lib/scheduleTemplates.js';
import { toDayPayload, mergeSavedDays, periodsOverlap, monthToFill } from '../js/lib/scheduleDays.js';
import { dayStatus, monthTotals } from '../js/components/schedule/entryState.js';

const shift = (date, start, end, extra = {}) => ({
    user_id: 'U', date, type: 'work', status: 'approved', start_time: start, end_time: end, ...extra,
});

describe('норма часов по производственному календарю', () => {
    it('2026 год — 247 рабочих дней и 1972 часа', () => {
        let days = 0;
        let hours = 0;
        for (let m = 0; m < 12; m++) {
            const n = monthNorm(2026, m);
            days += n.days;
            hours += n.hours;
        }
        expect([days, hours]).toEqual([247, 1972]);
    });

    it('январь 2026 с каникулами до 11-го — 15 дней', () => {
        expect(monthNorm(2026, 0)).toEqual({ days: 15, hours: 120, exact: true });
    });

    it('год без календаря считается приблизительно', () => {
        expect(monthNorm(2030, 5).exact).toBe(false);
    });
});

describe('шаблоны графика', () => {
    const periods = [{ start_time: '09:00', end_time: '21:00' }];

    it('5/2 — будни рабочие, выходные нет', () => {
        const days = buildTemplateDays({ template: '5/2', year: 2026, month: 10, periods });
        expect(days).toHaveLength(30);
        expect(days.find((d) => d.date === '2026-11-02').work).toBe(true);
        expect(days.find((d) => d.date === '2026-11-01').work).toBe(false);
        expect(days.find((d) => d.date === '2026-11-02').periods).toEqual(periods);
    });

    it('2/2 от 3-го числа: 3,4 рабочие, 5,6 выходные, 1,2 — выходные по циклу', () => {
        const days = buildTemplateDays({ template: '2/2', year: 2026, month: 10, startDay: 3, periods });
        const work = days.filter((d) => d.work).map((d) => Number(d.date.slice(8)));
        expect(work.slice(0, 4)).toEqual([3, 4, 7, 8]);
        expect(days.find((d) => d.date === '2026-11-01').work).toBe(false);
    });

    it('«как в прошлом месяце» копирует тот же день недели, остальные дни — выходные', () => {
        const prevEntries = [
            shift('2026-10-05', '11:00:00', '23:00:00'),
            { ...shift('2026-10-06', null, null), type: 'absent' },
        ];
        const days = buildTemplateDays({ template: 'prev', year: 2026, month: 10, periods, prevEntries });
        expect(days).toHaveLength(30);
        expect(days.filter((d) => d.work)).toEqual([
            { date: '2026-11-02', work: true, periods: [{ start_time: '11:00', end_time: '23:00' }] },
        ]);
    });
});

describe('данные дня для сохранения', () => {
    it('у выходного нет интервалов, время обрезается до ЧЧ:ММ', () => {
        expect(toDayPayload('2026-11-02', { type: 'absent', periods: [{ start_time: '09:00', end_time: '21:00' }] }).periods).toEqual([]);
        expect(toDayPayload('2026-11-02', { type: 'work', periods: [{ start_time: '09:00:00', end_time: '15:00:00' }], note: '  ' }))
            .toEqual({ date: '2026-11-02', type: 'work', is_to: false, note: null, periods: [{ start_time: '09:00', end_time: '15:00' }] });
    });

    it('пересечение интервалов', () => {
        expect(periodsOverlap([{ start_time: '09:00', end_time: '15:00' }, { start_time: '13:00', end_time: '17:00' }])).toBe(true);
        expect(periodsOverlap([{ start_time: '09:00', end_time: '13:00' }, { start_time: '13:00', end_time: '17:00' }])).toBe(false);
    });

    it('сохранённые дни заменяют старые записи только этого сотрудника', () => {
        const prev = [shift('2026-11-02', '09:00', '21:00'), { ...shift('2026-11-02', '09:00', '21:00'), user_id: 'X' }];
        const created = [shift('2026-11-02', '15:00', '21:00', { id: 9 })];
        const merged = mergeSavedDays(prev, 'U', ['2026-11-02'], created);
        expect(merged.filter((s) => s.user_id === 'U')).toEqual(created);
        expect(merged).toHaveLength(2);
    });

    it('с 20-го числа напоминаем о следующем месяце', () => {
        expect(monthToFill(new Date(2026, 9, 19))).toEqual({ year: 2026, month: 9 });
        expect(monthToFill(new Date(2026, 11, 20))).toEqual({ year: 2027, month: 0 });
    });
});

describe('статус и итоги дня у сотрудника', () => {
    it('день с отклонённой частью показывается отклонённым', () => {
        expect(dayStatus([shift('d', '09:00', '15:00'), shift('d', '15:00', '21:00', { status: 'rejected' })])).toBe('rejected');
    });

    it('заявка на изменение утверждённого дня — «ждёт»', () => {
        expect(dayStatus([shift('d', '09:00', '21:00', { status: 'pending', pending_change: {} })])).toBe('pending');
    });

    it('итоги месяца считают только действующие смены и склеивают перекрытия', () => {
        const totals = monthTotals([
            shift('2026-11-02', '09:00', '15:00'),
            shift('2026-11-02', '13:00', '21:00'),
            shift('2026-11-03', '09:00', '21:00', { status: 'pending' }),
            { ...shift('2026-11-04', null, null), type: 'absent' },
        ]);
        expect(totals).toMatchObject({ hours: 12, workDays: 1, absent: 1 });
    });
});
