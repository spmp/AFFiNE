import type { EdgelessRootBlockComponent } from '@blocksuite/affine/blocks/root';
import {
  type ConnectorElementModel,
  ConnectorMode,
  PointStyle,
} from '@blocksuite/affine/model';
import { GfxControllerIdentifier } from '@blocksuite/std/gfx';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { wait } from '../utils/common.js';
import { getDocRootBlock } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// E5 (Jasper 2026-12-10): a 'measure' connector end style, an arrow with a
// bar at its tip, like >|, for dimension lines.
const MEASURE_PATH = 'M 10 2 L 0 8 L 10 14 M 0 1 L 0 15';

describe('Connector end style: measure (E5)', () => {
  let service: EdgelessRootBlockComponent['service'];

  beforeEach(async () => {
    const cleanup = await setupEditor('edgeless');
    service = getDocRootBlock(doc, editor, 'edgeless').service;
    return cleanup;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function addConnector(props: Record<string, unknown> = {}) {
    return service.crud.addElement('connector', {
      mode: ConnectorMode.Straight,
      source: { position: [0, 0] },
      target: { position: [300, 0] },
      ...props,
    })!;
  }

  test('measure is a point style', () => {
    expect(PointStyle.Measure).toBe('measure');
  });

  test('a connector ending in measure draws the >| marker', async () => {
    const paths: string[] = [];
    const Original = globalThis.Path2D;
    vi.spyOn(globalThis, 'Path2D').mockImplementation(function (
      d?: string | Path2D
    ) {
      if (typeof d === 'string') paths.push(d);
      return new Original(d as string);
    } as never);
    addConnector({
      frontEndpointStyle: PointStyle.Measure,
      rearEndpointStyle: PointStyle.Measure,
    });
    await wait(200);
    expect(paths).toContain(MEASURE_PATH);
  });

  test('Properties offers Measure for the end style, with an icon', async () => {
    const id = addConnector();
    const gfx = editor.std.get(GfxControllerIdentifier);
    const panel = document.createElement('properties-modal') as HTMLElement & {
      host: unknown;
      model: unknown;
      inline: boolean;
      updateComplete: Promise<boolean>;
    };
    panel.host = editor.std.host;
    panel.model = gfx.getElementById(id);
    panel.inline = true;
    document.body.append(panel);
    await panel.updateComplete;
    await wait();

    const endRow = [
      ...panel.shadowRoot!.querySelectorAll('.property-row'),
    ].find(
      r => r.querySelector('.property-label')?.textContent === 'End style'
    )!;
    const measure = endRow.querySelector(
      '.marker-button[title="Measure"]'
    ) as HTMLButtonElement | null;
    expect(measure).toBeTruthy();
    expect(measure!.querySelector('svg path')?.getAttribute('d')).toBe(
      MEASURE_PATH
    );
    measure!.click();
    await wait();
    expect(
      (gfx.getElementById(id) as ConnectorElementModel).rearEndpointStyle
    ).toBe('measure');
    panel.remove();
  });
});
