const HOURS_PER_DAY = 8;

const CALENDARS = {
    2026: {
        off: ['01-01', '01-02', '01-05', '01-06', '01-07', '01-08', '01-09',
            '02-23', '03-09', '05-01', '05-11', '06-12', '11-04', '12-31'],
        short: ['04-30', '05-08', '06-11', '11-03'],
    },
    2027: {
        off: ['01-01', '01-04', '01-05', '01-06', '01-07', '01-08',
            '02-22', '02-23', '03-08', '05-03', '05-10', '06-14', '11-04', '11-05', '12-31'],
        short: ['04-30', '06-11', '11-03'],
    },
};

const FIXED_HOLIDAYS = ['01-01', '01-02', '01-03', '01-04', '01-05', '01-06', '01-07', '01-08',
    '02-23', '03-08', '05-01', '05-09', '06-12', '11-04'];

const mmdd = (month, day) => `${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

export function monthNorm(year, month) {
    const cal = CALENDARS[year];
    const off = new Set(cal ? cal.off : FIXED_HOLIDAYS);
    const short = new Set(cal ? cal.short : []);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    let days = 0;
    let shortDays = 0;
    for (let d = 1; d <= daysInMonth; d++) {
        const wd = new Date(year, month, d).getDay();
        const key = mmdd(month, d);
        if (wd === 0 || wd === 6 || off.has(key)) continue;
        days += 1;
        if (short.has(key)) shortDays += 1;
    }
    return { days, hours: days * HOURS_PER_DAY - shortDays, exact: !!cal };
}
