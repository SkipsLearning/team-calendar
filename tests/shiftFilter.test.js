import { describe, it, expect } from 'vitest';
import {
    shiftSignature, shiftKeyOf, shiftLabel, shiftSortRank, monthShiftKey, scheduleChangeSummary,
    SHIFT_PRESETS, OTHER_SHIFT_KEY,
} from '../js/screens/admin/schedule-review/helpers.jsx';

const shift = (start, end, extra = {}) => ({
    type: 'work', status: 'approved', start_time: start, end_time: end, ...extra,
});
const keyOf = (entries) => shiftKeyOf(shiftSignature(entries));

describe('фильтр по графику на дату', () => {
    it('узнаёт пресеты 9-21 / 11-23 / 15-21 / 9-15', () => {
        expect(keyOf([shift('09:00', '21:00')])).toBe('9-21');
        expect(keyOf([shift('11:00', '23:00')])).toBe('11-23');
        expect(keyOf([shift('15:00', '21:00')])).toBe('15-21');
        expect(keyOf([shift('09:00', '15:00')])).toBe('9-15');
    });

    it('склеивает смежные периоды: 9-15 + 15-21 — это 9-21', () => {
        expect(keyOf([shift('15:00', '21:00'), shift('09:00', '15:00')])).toBe('9-21');
    });

    it('разрыв в середине дня — иной график', () => {
        expect(keyOf([shift('09:00', '13:00'), shift('17:00', '21:00')])).toBe(OTHER_SHIFT_KEY);
        expect(shiftLabel(shiftSignature([shift('09:00', '13:00'), shift('17:00', '21:00')])))
            .toBe('9–13, 17–21');
    });

    it('любой другой интервал — иной график', () => {
        expect(keyOf([shift('10:00', '19:00')])).toBe(OTHER_SHIFT_KEY);
    });

    it('доп. часы считаются сменой, отклонённые и ожидающие — нет', () => {
        expect(keyOf([shift('09:00', '21:00', { type: 'extra' })])).toBe('9-21');
        expect(keyOf([shift('09:00', '21:00', { status: 'rejected' })])).toBe(null);
        expect(keyOf([shift('09:00', '21:00', { status: 'pending' })])).toBe(null);
    });

    it('отпуск/отсутствие/выходной сменой не считаются', () => {
        expect(keyOf([{ type: 'vacation', status: 'approved' }])).toBe(null);
        expect(keyOf([])).toBe(null);
    });

    it('сортировка: пресеты по порядку, затем иные, затем без смены', () => {
        const ranks = [...SHIFT_PRESETS.map((p) => p.key), OTHER_SHIFT_KEY, null].map(shiftSortRank);
        expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
        expect(new Set(ranks).size).toBe(ranks.length);
    });
});

describe('фильтр «весь месяц»', () => {
    const month = (...days) => monthShiftKey(days.map((entries) => shiftSignature(entries)));

    it('все смены месяца одного интервала — попадает в этот интервал', () => {
        expect(month([shift('09:00', '21:00')], [shift('09:00', '21:00')], [shift('09:00', '21:00')])).toBe('9-21');
        expect(month([shift('15:00', '21:00')], [shift('15:00', '21:00')])).toBe('15-21');
    });

    it('20 смен по 12 и одна по 10 — смешанный, ни в один пресет не попадает', () => {
        const days = Array.from({ length: 20 }, () => [shift('09:00', '21:00')]);
        expect(month(...days, [shift('11:00', '21:00')])).toBe(OTHER_SHIFT_KEY);
    });

    it('выходные и пустые дни не ломают однородный график', () => {
        expect(month([shift('09:00', '21:00')], [{ type: 'absent', status: 'approved' }], [], [shift('09:00', '21:00')])).toBe('9-21');
    });

    it('без смен за месяц — вне фильтра', () => {
        expect(month([], [{ type: 'vacation', status: 'approved' }])).toBe(null);
    });

    it('смена с открытой заявкой на изменение остаётся действующей', () => {
        expect(keyOf([shift('09:00', '21:00', { status: 'pending', pending_change: { type: 'work', periods: [] } })])).toBe('9-21');
        expect(keyOf([shift('09:00', '21:00', { status: 'pending', pending_delete: true })])).toBe('9-21');
    });
});

describe('подпись заявки на изменение', () => {
    it('было → стало', () => {
        const s = shift('09:00', '21:00', {
            status: 'pending',
            pending_change: { type: 'work', periods: [{ start_time: '11:00', end_time: '23:00' }] },
        });
        expect(scheduleChangeSummary(s)).toEqual({ from: '9–21', to: '11–23' });
    });

    it('смена → выходной', () => {
        const s = shift('09:00', '15:00', { pending_change: { type: 'absent', periods: [] } });
        expect(scheduleChangeSummary(s)).toEqual({ from: '9–15', to: 'Выходной' });
    });
});

it('retains exact minutes for legacy intervals and proposed changes', () => {
    const entry=shift('08:15:00', '12:45:00', {pending_change:{type:'work', periods:[{start_time:'13:05',end_time:'18:35'}]}});
    expect(scheduleChangeSummary(entry)).toEqual({from:'08:15–12:45',to:'13:05–18:35'});
    expect(shiftLabel('08:15-12:45')).toBe('08:15–12:45');
});
