import { useLayoutEffect, useMemo, useRef } from 'react';
import { createBrightenedPostBackdrop } from '@/lib/colors';
import styles from '../PostGlass.module.css';

export function usePostGlassBackdrop(background: string, surfaceKey?: string) {
    const cardRef = useRef<HTMLDivElement>(null);
    const backdropImage = useMemo(() => createBrightenedPostBackdrop(background), [background]);

    useLayoutEffect(() => {
        const card = cardRef.current;
        if (!card) return;

        const surfaces = Array.from(card.querySelectorAll<HTMLElement>(`.${styles.layeredGlass}`));
        const alignBackdrop = () => {
            const bounds = card.getBoundingClientRect();
            const left = bounds.left + card.clientLeft;
            const top = bounds.top + card.clientTop;
            const origins = surfaces.map(surface => surface.getBoundingClientRect());

            card.style.setProperty('--glass-backdrop-size', `${card.clientWidth}px ${card.clientHeight}px`);
            surfaces.forEach((surface, index) => {
                const origin = origins[index];
                surface.style.setProperty('--glass-backdrop-position',
                    `${left - origin.left}px ${top - origin.top}px`);
            });
        };

        alignBackdrop();
        if (typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(alignBackdrop);
        observer.observe(card);
        surfaces.forEach(surface => observer.observe(surface));
        // These regions can move a glass surface without resizing the surface itself.
        card.querySelectorAll('[data-glass-layout]').forEach(region => observer.observe(region));
        return () => observer.disconnect();
    }, [surfaceKey]);

    return { cardRef, backdropImage };
}
