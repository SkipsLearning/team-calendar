import { hhmm } from '../../screens/admin/schedule-review/helpers.jsx';
import { isShiftType } from '../../lib/scheduleDays.js';

export const DAY_TYPES = [
    { value: 'work', label: 'Рабочий день' },
    { value: 'absent', label: 'Выходной' },
    { value: 'vacation', label: 'Отпуск' },
];
export const EXTRA_TYPE = { value: 'extra', label: 'Дополнительная смена' };

export const dayTypeLabel = (type) => {
    if (type === 'sick') return 'Отсутствие';
    return [...DAY_TYPES, EXTRA_TYPE].find((t) => t.value === type)?.label || 'Рабочий день';
};

export const DEFAULT_PERIODS = [{ start_time: '09:00', end_time: '21:00' }];

export function initialPeriods(type, source) {
    const list = (source || [])
        .filter((p) => p.start_time && p.end_time)
        .map((p) => ({ start_time: hhmm(p.start_time), end_time: hhmm(p.end_time) }))
        .sort((a, b) => a.start_time.localeCompare(b.start_time));
    return isShiftType(type) && list.length ? list : DEFAULT_PERIODS;
}

export function DayTypeRadios({ name, value, onChange, options }) {
    return (
        <div role="radiogroup" style={{ marginBottom: 12 }}>
            {options.map((opt) => (
                <label key={opt.value} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0', cursor: 'pointer', fontSize: 14 }}>
                    <input type="radio" name={name} value={opt.value} checked={value === opt.value}
                        onChange={() => onChange(opt.value)}
                        style={{ width: 18, height: 18, accentColor: 'var(--accent)', cursor: 'pointer' }} />
                    {opt.label}
                </label>
            ))}
        </div>
    );
}
