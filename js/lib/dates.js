export const pad2 = n => String(n).padStart(2, "0");

export const ymd = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export const ym = (year, month) => `${year}-${pad2(month + 1)}`;

export const monthRange = (year, month) => {
    const m = ym(year, month);
    return [`${m}-01`, `${m}-${pad2(new Date(year, month + 1, 0).getDate())}`];
};
