import { renderFrameRenderOptionToggles } from '@blocksuite/affine/blocks/frame';
import type { EdgelessRootBlockComponent } from '@blocksuite/affine/blocks/root';
import type { FrameBlockModel } from '@blocksuite/affine/model';
import { render } from 'lit';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { getDocRootBlock } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// E14 UAT (Jasper 2026-12-13): in the Frame size menu, clicking Grid turned
// the grid on but clicking it again did not turn it off; clicking another
// toggle changed the selection instead. The open menu kept the options it
// was rendered with.
describe('Frame render option toggles (E14 UAT)', () => {
  let service: EdgelessRootBlockComponent['service'];
  let frame: FrameBlockModel;
  let container: HTMLElement;

  beforeEach(async () => {
    const cleanup = await setupEditor('edgeless');
    service = getDocRootBlock(doc, editor, 'edgeless').service;
    const id = service.crud.addBlock(
      'affine:frame',
      { xywh: '[0, 0, 400, 200]', index: service.generateIndex() },
      service.surface.id
    );
    frame = doc.getBlock(id)!.model as FrameBlockModel;
    // Rendered once, like an open menu that is not re-rendered.
    container = document.createElement('div');
    document.body.append(container);
    render(renderFrameRenderOptionToggles(doc, frame), container);
    await wait();
    return async () => {
      container.remove();
      await cleanup();
    };
  });

  const button = (name: string) =>
    container.querySelector(`[aria-label="Show ${name}"]`) as HTMLElement;
  const options = () => frame.props.frameRenderOptions;

  test('Grid clicked twice turns the grid on, then off', async () => {
    button('grid').click();
    await wait();
    expect(options()?.showGrid).toBe(true);
    expect(button('grid').getAttribute('aria-pressed')).toBe('true');

    button('grid').click();
    await wait();
    expect(options()?.showGrid).toBe(false);
    expect(button('grid').getAttribute('aria-pressed')).toBe('false');
  });

  test('another toggle leaves the grid as it is', async () => {
    button('grid').click();
    await wait();
    button('inner frames').click();
    await wait();
    expect(options()?.showGrid).toBe(true);
    expect(options()?.showInnerFrames).toBe(true);
    expect(options()?.showNotes).toBe(true);
  });
});
