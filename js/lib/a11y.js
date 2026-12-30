/**
 * Пропсы, которые делают кликабельный div/span доступным с клавиатуры.
 * @param {((e: Event) => void) | null | undefined} onActivate
 * @param {{ role?: 'button' | 'link' | 'switch' | 'checkbox', expanded?: boolean, checked?: boolean, label?: string }} [opts]
 */
export function pressable(onActivate, { role = 'button', expanded, checked, label } = {}) {
    if (!onActivate) return {};
    return {
        role,
        tabIndex: 0,
        'aria-expanded': expanded,
        'aria-checked': checked,
        'aria-label': label,
        onClick: onActivate,
        onKeyDown: (e) => {
            if (e.target !== e.currentTarget) return;
            if (e.key === 'Enter' || (role !== 'link' && e.key === ' ')) {
                e.preventDefault();
                onActivate(e);
            }
        },
    };
}
