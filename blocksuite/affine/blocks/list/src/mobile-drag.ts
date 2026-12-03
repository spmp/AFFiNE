import { DropIndicator } from '@blocksuite/affine-components/drop-indicator';
import {
  calcDropTarget,
  type DropTarget,
  getClosestBlockComponentByPoint,
  getViewportElement,
} from '@blocksuite/affine-shared/utils';
import { Point } from '@blocksuite/global/gfx';
import type { BlockComponent } from '@blocksuite/std';

/** Distance from the viewport's top/bottom edge where dragging scrolls. */
const SCROLL_EDGE = 64;
const SCROLL_STEP = 12;

/**
 * Moves a list item (with anything nested under it) by touch, the way
 * Journal Todo rows are dragged on mobile: a preview follows the finger,
 * the desktop drop line (`calcDropTarget`, `DropIndicator`) shows where it
 * will land, the page scrolls near the top and bottom edges, and the item
 * moves on release.
 */
export function startListItemTouchDrag(
  block: BlockComponent,
  start: { x: number; y: number; pointerId: number }
) {
  const { store, host } = block;
  const viewport = getViewportElement(host);

  const indicator = new DropIndicator();
  indicator.zIndex = 1000;
  document.body.append(indicator);

  const rect = block.getBoundingClientRect();
  const preview = document.createElement('div');
  preview.textContent = block.model.text?.toString() ?? '';
  Object.assign(preview.style, {
    position: 'fixed',
    left: `${rect.left}px`,
    width: `${rect.width}px`,
    padding: '4px 8px',
    boxSizing: 'border-box',
    pointerEvents: 'none',
    zIndex: '1001',
    opacity: '0.85',
    borderRadius: '6px',
    background: 'var(--affine-background-overlay-panel-color)',
    boxShadow: 'var(--affine-shadow-2)',
    color: 'var(--affine-text-primary-color)',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  });
  const offsetY = start.y - rect.top;
  document.body.append(preview);
  block.style.opacity = '0.4';

  let target: { block: BlockComponent; drop: DropTarget } | null = null;
  let last = { x: start.x, y: start.y };
  let frame = 0;

  const update = () => {
    preview.style.top = `${last.y - offsetY}px`;
    const point = new Point(last.x, last.y);
    const over = getClosestBlockComponentByPoint(point.clone());
    target = null;
    indicator.rect = null;
    if (
      !over ||
      over === block ||
      block.contains(over) ||
      over.std !== block.std
    ) {
      return;
    }
    const drop = calcDropTarget(point, over.model, over, [block]);
    if (!drop || drop.placement === 'none' || drop.placement === 'database') {
      return;
    }
    target = { block: over, drop };
    indicator.rect = drop.rect;
  };

  const autoScroll = () => {
    frame = requestAnimationFrame(autoScroll);
    if (!viewport) return;
    const step =
      last.y < SCROLL_EDGE
        ? -SCROLL_STEP
        : last.y > window.innerHeight - SCROLL_EDGE
          ? SCROLL_STEP
          : 0;
    if (step === 0) return;
    viewport.scrollTop += step;
    update();
  };

  const move = (event: PointerEvent) => {
    if (event.pointerId !== start.pointerId) return;
    event.preventDefault();
    last = { x: event.clientX, y: event.clientY };
    update();
  };

  // The content can move under a still finger (iOS momentum scrolling, or
  // the auto-scroll above): re-place the drop line whenever it scrolls.
  const onScroll = () => update();

  const end = (event: PointerEvent) => {
    if (event.pointerId !== start.pointerId) return;
    // Where things are now, not at the last finger move.
    update();
    viewport?.removeEventListener('scroll', onScroll);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
    cancelAnimationFrame(frame);
    indicator.remove();
    preview.remove();
    block.style.opacity = '';
    if (event.type !== 'pointerup' || !target) return;
    const { block: over, drop } = target;
    store.captureSync();
    if (drop.placement === 'in') {
      store.moveBlocks([block.model], over.model, null, false);
      return;
    }
    const parent = store.getParent(over.model);
    if (!parent) return;
    store.moveBlocks(
      [block.model],
      parent,
      over.model,
      drop.placement === 'before'
    );
  };

  viewport?.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('pointermove', move, { passive: false });
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
  update();
  frame = requestAnimationFrame(autoScroll);
}
