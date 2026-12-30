import { type MouseEvent, type PointerEvent, useRef } from 'react';

/**
 * Horizontal swipe: 1 = towards later (finger moves left), -1 = earlier.
 * Vertical scrolling stays with the browser (`touch-action: pan-y` in CSS).
 */
export function useSwipe(go: (by: 1 | -1) => void, mouse = false) {
  const from = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  return {
    onPointerDown: (e: PointerEvent) => {
      swiped.current = false;
      // The screen edge belongs to the system's back gesture.
      // Charts and scrolling rows use the same movement for themselves.
      const own = (e.target as Element).closest('.chart, .chips, input, textarea');
      from.current = !own && e.isPrimary && (mouse || e.pointerType !== 'mouse') && e.clientX > 20 && e.clientX < innerWidth - 20 ? { x: e.clientX, y: e.clientY } : null;
    },
    onPointerUp: (e: PointerEvent) => {
      if (!from.current) return;
      const dx = e.clientX - from.current.x, dy = e.clientY - from.current.y;
      from.current = null;
      if (Math.abs(dx) < 50 || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
      swiped.current = true;
      go(dx < 0 ? 1 : -1);
    },
    onPointerCancel: () => { from.current = null; },
    // The button under the finger must not fire as well.
    onClickCapture: (e: MouseEvent) => { if (swiped.current) { e.preventDefault(); e.stopPropagation(); swiped.current = false; } },
  };
}
