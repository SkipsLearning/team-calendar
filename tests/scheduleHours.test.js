import { describe, it, expect } from 'vitest';
import { activeEntries, calcTotalHours } from '../js/screens/admin/schedule-review/helpers.jsx';

const shift = (start, end, extra = {}) => ({
    type: 'work', status: 'approved', start_time: start, end_time: end, ...extra,
});

describe('часы за день в графике', () => {
    it('суммирует периоды дня', () => {
        expect(calcTotalHours([shift('09:00', '15:00'), shift('15:00', '21:00')])).toBe(12);
    });

    it('не считает отклонённые смены', () => {
        const entries = [shift('09:00', '21:00', { status: 'rejected' }), shift('15:00', '21:00')];
        expect(calcTotalHours(entries)).toBe(6);
    });

    it('день, где всё отклонено, даёт 0 часов и пустой список действующих', () => {
        const entries = [shift('09:00', '21:00', { status: 'rejected' })];
        expect(activeEntries(entries)).toEqual([]);
        expect(calcTotalHours(entries)).toBe(0);
    });

    it('смена на рассмотрении в часы входит — это заявка, а не отказ', () => {
        expect(calcTotalHours([shift('09:00', '21:00', { status: 'pending' })])).toBe(12);
    });
});

describe('перекрывающиеся смены за день', () => {
    it('считает объединение интервалов, а не сумму (09-15 + 09-17 = 8, не 14)', () => {
        expect(calcTotalHours([shift('09:00', '15:00'), shift('09:00', '17:00')])).toBe(8);
    });

    it('порядок записей не важен', () => {
        expect(calcTotalHours([shift('09:00', '17:00'), shift('09:00', '15:00')])).toBe(8);
    });

    it('вложенная смена не добавляет часов', () => {
        expect(calcTotalHours([shift('09:00', '21:00'), shift('11:00', '13:00')])).toBe(12);
    });

    it('разрыв в середине дня не склеивается', () => {
        expect(calcTotalHours([shift('09:00', '13:00'), shift('17:00', '21:00')])).toBe(8);
    });

    it('согласованная смена + заявка на другое время: объединение', () => {
        const entries = [shift('09:00', '21:00'), shift('11:00', '21:00', { status: 'pending' })];
        expect(calcTotalHours(entries)).toBe(12);
    });

    it('перевёрнутый интервал (end <= start) игнорируется', () => {
        expect(calcTotalHours([shift('21:00', '09:00'), shift('09:00', '15:00')])).toBe(6);
    });
});

describe('часы сотрудника за месяц в сетке', () => {
    it('складывает дни, а не склеивает одинаковое время разных дат', async () => {
        const { monthHours } = await import('../js/screens/admin/schedule-review/MemberRow.jsx');
        const entries = [
            { ...shift('09:00', '21:00'), date: '2026-11-02' },
            { ...shift('09:00', '21:00'), date: '2026-11-03' },
            { ...shift('09:00', '15:00'), date: '2026-11-04' },
            { ...shift('13:00', '17:00'), date: '2026-11-04' },
        ];
        expect(monthHours(entries)).toBe(32);
    });
});
