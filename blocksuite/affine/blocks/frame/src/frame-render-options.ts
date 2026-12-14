import type { Store } from '@blocksuite/store';
import { html } from 'lit';

type FrameRenderOptions = {
  showInnerFrames?: boolean;
  showGrid?: boolean;
  showNotes?: boolean;
};

type ModelWithRenderOptions = {
  props: { frameRenderOptions?: FrameRenderOptions };
};

/**
 * The frame's render options as shown in an embed of it: grid and inner
 * frames off, notes on, unless set. Shared by the in-page embed's and the
 * edgeless frame's "Frame size" menus, so both edit the same options.
 */
export function resolveFrameRenderOptions(
  options: FrameRenderOptions | undefined
): Required<FrameRenderOptions> {
  return {
    showInnerFrames: options?.showInnerFrames ?? false,
    showGrid: options?.showGrid ?? false,
    showNotes: options?.showNotes ?? true,
  };
}

/**
 * A "Show" section with Grid / Inner frames / Notes toggles for a frame's
 * render options. `model` is the frame itself, or (for an embed of something
 * other than a frame) the embed, which then keeps its own options.
 */
export function renderFrameRenderOptionToggles(
  store: Store,
  model: ModelWithRenderOptions
) {
  const read = () => resolveFrameRenderOptions(model.props.frameRenderOptions);
  const current = read();
  const style = (on: boolean) =>
    `padding:0 6px;height:24px;white-space:nowrap;${on ? 'background-color:var(--affine-hover-color);' : ''}`;
  // The open menu is not re-rendered when the options change, so each click
  // reads the options afresh and updates the buttons itself (E14 UAT).
  const toggle = (key: keyof FrameRenderOptions) => (event: Event) => {
    event.stopPropagation();
    const options = read();
    store.captureSync();
    store.updateBlock(model as never, {
      frameRenderOptions: { ...options, [key]: !options[key] },
    });
    const next = read();
    const row = (event.currentTarget as HTMLElement | null)?.parentElement;
    row
      ?.querySelectorAll<HTMLElement>('[data-render-option]')
      .forEach(button => {
        const on =
          next[button.dataset.renderOption as keyof FrameRenderOptions];
        button.setAttribute('aria-pressed', on ? 'true' : 'false');
        button.setAttribute('style', style(on));
      });
  };
  const item = (
    key: keyof FrameRenderOptions,
    label: string,
    name = label.toLowerCase()
  ) =>
    html`<editor-menu-action
      data-render-option=${key}
      aria-label=${`Show ${name}`}
      aria-pressed=${current[key] ? 'true' : 'false'}
      @click=${toggle(key)}
      style=${style(current[key])}
    >
      ${label}
    </editor-menu-action>`;

  return html`<div
      class="custom"
      style="font-size:12px;color:var(--affine-text-secondary-color);padding:6px 8px 2px;font-weight:500;"
    >
      Show
    </div>
    <div
      class="custom"
      style="display:flex;align-items:center;gap:6px;padding:2px 8px 6px;"
    >
      ${item('showGrid', 'Grid')}
      ${item('showInnerFrames', 'Frames', 'inner frames')}
      ${item('showNotes', 'Notes')}
    </div>`;
}
