import { ym, pad2 } from './dates.js';

export const TEMPLATES = [
    { key: '5/2', label: '5/2', hint: 'Пн–Пт рабочие, Сб–Вс выходные' },
    { key: '2/2', label: '2/2', hint: 'Два рабочих, два выходных — от выбранного дня', cycle: [2, 2] },
    { key: '3/3', label: '3/3', hint: 'Три рабочих, три выходных — от выбранного дня', cycle: [3, 3] },
    { key: 'prev', label: 'Как в прошлом месяце', hint: 'Те же дни недели, что месяц назад' },
];

const dateStr = (d) => `${ym(d.getFullYear(), d.getMonth())}-${pad2(d.getDate())}`;

const sameWeekdayInPrevMonth = (year, month, day) => {
    const back4 = new Date(year, month, day - 28);
    return back4.getMonth() === month ? new Date(year, month, day - 35) : back4;
};

function prevMonthDay(year, month, day, prevByDate) {
    const entries = prevByDate.get(dateStr(sameWeekdayInPrevMonth(year, month, day))) || [];
    const shifts = entries.filter((e) => (e.type === 'work' || e.type === 'extra') && e.start_time && e.end_time);
    if (shifts.length) {
        return { work: true, periods: shifts.map((e) => ({ start_time: e.start_time.slice(0, 5), end_time: e.end_time.slice(0, 5) })) };
    }
    return { work: false };
}

export function buildTemplateDays({ template, year, month, startDay = 1, periods, prevEntries = [] }) {
    const tpl = TEMPLATES.find((t) => t.key === template);
    if (!tpl) return [];
    const prevByDate = new Map();
    for (const e of prevEntries) {
        if (!prevByDate.has(e.date)) prevByDate.set(e.date, []);
        prevByDate.get(e.date).push(e);
    }
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const out = [];
    for (let d = 1; d <= daysInMonth; d++) {
        const date = `${ym(year, month)}-${pad2(d)}`;
        let plan;
        if (tpl.key === 'prev') {
            plan = prevMonthDay(year, month, d, prevByDate);
        } else if (tpl.cycle) {
            const [on, off] = tpl.cycle;
            const pos = (((d - startDay) % (on + off)) + on + off) % (on + off);
            plan = { work: pos < on };
        } else {
            const wd = new Date(year, month, d).getDay();
            plan = { work: wd !== 0 && wd !== 6 };
        }
        out.push({ date, work: plan.work, periods: plan.work ? (plan.periods || periods) : [] });
    }
    return out;
}
