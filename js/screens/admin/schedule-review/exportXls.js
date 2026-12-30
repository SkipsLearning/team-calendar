// TODO(security): exceljs depends on unzipper (GHSA-2756-j7rr-9464 Zip Slip on parse); safe here because exportScheduleXls only writes workbooks in-browser and never parses untrusted .xlsx uploads.
import { activeEntries, calcTotalHours, fmtMonth, hhmm, isWeekend } from './helpers.jsx';
import { pad2 } from '../../../lib/dates.js';

const MONTH_SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

const C_NONE     = null;
const C_TO       = 'FF9FC5E8';
const C_ENDS23   = 'FFF4B084';
const C_PENDING  = 'FFFFE699';
const C_VACATION = 'FFFFD966';
const C_SICK     = 'FFA9D08E';
const C_ABSENT   = 'FFFF7C80';
const C_WEEKEND  = 'FFD9D9D9';
const C_HEAD     = 'FFF2F2F2';
const C_LEAD     = 'FFFFE699';

function cellInfo(entries, weekend) {
    const wkBg = weekend ? C_WEEKEND : C_NONE;
    const active = activeEntries(entries);
    if (active.length === 0) return { value: '', bg: wkBg, bold: false };
    const e = active[0];
    if (e.type === 'sick')     return { value: 'Н', bg: C_SICK, bold: true };
    if (e.type === 'absent')   return { value: '', bg: C_ABSENT, bold: false };
    if (e.type === 'vacation') return { value: 'О', bg: C_VACATION, bold: true };
    const totalHours = calcTotalHours(active);
    if (totalHours <= 0) return { value: '', bg: wkBg, bold: false };
    const isPending = active.some((x) => x.status === 'pending');
    const ends23 = active.some((x) => hhmm(x.end_time) === '23:00');
    const isExtra = active.some((x) => x.type === 'extra');
    let bg = wkBg;
    if (isPending)      bg = C_PENDING;
    else if (isExtra)   bg = C_TO;
    else if (ends23)    bg = C_ENDS23;
    return { value: Number(totalHours.toFixed(4)), bg, bold: true };
}

function fill(argb) {
    return { type: 'pattern', pattern: 'solid', fgColor: { argb } };
}

const BORDER = {
    top: { style: 'thin', color: { argb: 'FFB7B7B7' } },
    left: { style: 'thin', color: { argb: 'FFB7B7B7' } },
    bottom: { style: 'thin', color: { argb: 'FFB7B7B7' } },
    right: { style: 'thin', color: { argb: 'FFB7B7B7' } },
};

export async function exportScheduleXls({ viewMonth, dayNumbers, orderedMembers, schedules }) {
    const { default: ExcelJS } = await import('exceljs');
    const monthShort = MONTH_SHORT[viewMonth.month];

    const byCell = new Map();
    for (const s of schedules) {
        const arr = byCell.get(`${s.user_id}|${s.date}`);
        if (arr) arr.push(s); else byCell.set(`${s.user_id}|${s.date}`, [s]);
    }
    const monthStr = fmtMonth(viewMonth.year, viewMonth.month);
    const getEntries = (userId, day) => byCell.get(`${userId}|${monthStr}-${pad2(day)}`) || [];

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('График', { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }] });

    ws.getColumn(1).width = 34;
    for (let i = 0; i < dayNumbers.length; i++) {
        ws.getColumn(i + 2).width = 4.5;
    }

    const headerRow = ws.getRow(1);
    headerRow.height = 64;
    const h0 = headerRow.getCell(1);
    h0.value = '';
    h0.fill = fill(C_HEAD);
    h0.border = BORDER;
    dayNumbers.forEach((d, i) => {
        const c = headerRow.getCell(i + 2);
        c.value = `${d} ${monthShort}`;
        c.fill = fill(C_HEAD);
        c.border = BORDER;
        c.font = { bold: true, size: 10 };
        c.alignment = { textRotation: 90, horizontal: 'center', vertical: 'bottom' };
    });

    orderedMembers.forEach((item, ri) => {
        const m = item.user;
        const row = ws.getRow(ri + 2);
        const nameCell = row.getCell(1);
        nameCell.value = m.name || '';
        nameCell.border = BORDER;
        nameCell.alignment = { horizontal: 'left', vertical: 'middle' };
        nameCell.font = { size: 10, bold: !!item.isLead };
        if (item.isLead) nameCell.fill = fill(C_LEAD);

        dayNumbers.forEach((d, i) => {
            const entries = getEntries(m.id, d);
            const weekend = isWeekend(viewMonth.year, viewMonth.month, d);
            const ci = cellInfo(entries, weekend);
            const c = row.getCell(i + 2);
            c.value = ci.value === '' ? null : ci.value;
            if (typeof ci.value === 'number') c.numFmt = '0';
            c.border = BORDER;
            c.alignment = { horizontal: 'center', vertical: 'middle' };
            c.font = { size: 11, bold: ci.bold };
            if (ci.bg) c.fill = fill(ci.bg);
        });
    });

    const detail = wb.addWorksheet('Интервалы');
    detail.columns = ['Участник','Дата','Начало','Конец','Статус'].map((header,i)=>({header,width:i===0?34:17}));
    for (const {user} of orderedMembers) {
        for (const day of dayNumbers) {
            for (const item of activeEntries(getEntries(user.id,day))) {
                if(item.start_time && item.end_time)
                    detail.addRow([user.name,item.date,hhmm(item.start_time),hhmm(item.end_time),item.status]);
            }
        }
    }
    const buf = await wb.xlsx.writeBuffer();
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `График_${fmtMonth(viewMonth.year, viewMonth.month)}.xlsx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
