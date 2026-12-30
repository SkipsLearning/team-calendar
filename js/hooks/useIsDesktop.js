import { useState, useEffect } from 'react';

const DESKTOP_MIN_WIDTH = 1024;

export function useIsDesktop(minWidth = DESKTOP_MIN_WIDTH) {
    const query = `(min-width: ${minWidth}px)`;
    const read = () =>
        typeof window !== 'undefined' && typeof window.matchMedia === 'function'
            ? window.matchMedia(query).matches
            : false;

    const [isDesktop, setIsDesktop] = useState(read);

    useEffect(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return;
        const mq = window.matchMedia(query);
        const onChange = () => setIsDesktop(mq.matches);
        onChange();
        if (mq.addEventListener) mq.addEventListener('change', onChange);
        else mq.addListener(onChange);
        return () => {
            if (mq.removeEventListener) mq.removeEventListener('change', onChange);
            else mq.removeListener(onChange);
        };
    }, [query]);

    return isDesktop;
}
