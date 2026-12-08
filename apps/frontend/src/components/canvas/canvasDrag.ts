/**
 * Dragging something inside a `PanZoomCanvas` (a pin, a card, a marker). Screen movement is divided
 * by the zoom, so the element stays under the pointer; `onDelta` gets world distances. Controls
 * inside the element (an "open" button) are left alone. `onEnd` runs after a real drag (more than
 * 3 px), so a click doesn't count as one.
 */
export function useCanvasDrag(
  zoomOf: () => number,
  onDelta: (dx: number, dy: number) => void,
  onEnd?: () => void,
) {
  let last: { x: number; y: number } | null = null;
  let moved = 0;

  function onPointerdown(event: PointerEvent): void {
    const control = (event.target as HTMLElement).closest("button,a,input,select,textarea");
    if (control && control !== event.currentTarget) return;
    last = { x: event.clientX, y: event.clientY };
    moved = 0;
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    // The surface below must not pan while the element moves.
    event.stopPropagation();
  }

  function onPointermove(event: PointerEvent): void {
    if (!last) return;
    const k = zoomOf() || 1;
    const dx = event.clientX - last.x;
    const dy = event.clientY - last.y;
    moved += Math.abs(dx) + Math.abs(dy);
    last = { x: event.clientX, y: event.clientY };
    onDelta(dx / k, dy / k);
  }

  function onPointerup(): void {
    if (last && moved > 3) onEnd?.();
    last = null;
  }

  return { onPointerdown, onPointermove, onPointerup, onPointercancel: onPointerup, wasDragged: () => moved > 3 };
}
