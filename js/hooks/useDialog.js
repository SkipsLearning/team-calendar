import { useEffect, useRef } from 'react';

const openStack = [];

function onDocumentKeyDown(e) {
    if (e.key !== 'Escape' || !openStack.length) return;
    e.stopPropagation();
    openStack[openStack.length - 1].current?.();
}

/**
 * Модалка: Esc закрывает верхнее окно, фокус уходит внутрь и возвращается назад.
 * @param {() => void} onClose
 * @param {{ label?: string, active?: boolean }} [opts]
 */
export function useDialog(onClose, { label, active = true } = {}) {
    const ref = useRef(null);
    const closeRef = useRef(onClose);

    useEffect(() => { closeRef.current = onClose; }, [onClose]);

    useEffect(() => {
        if (!active) return undefined;
        const returnTo = document.activeElement;
        const node = ref.current;
        if (node && !node.contains(document.activeElement)) node.focus({ preventScroll: true });

        if (!openStack.length) document.addEventListener('keydown', onDocumentKeyDown);
        openStack.push(closeRef);

        return () => {
            openStack.splice(openStack.indexOf(closeRef), 1);
            if (!openStack.length) document.removeEventListener('keydown', onDocumentKeyDown);
            if (returnTo?.isConnected && typeof returnTo.focus === 'function') returnTo.focus({ preventScroll: true });
        };
    }, [active]);

    return { ref, role: 'dialog', 'aria-modal': true, 'aria-label': label, tabIndex: -1 };
}
