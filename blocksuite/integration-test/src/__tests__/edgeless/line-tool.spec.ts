import { ConnectorTool } from '@blocksuite/affine/gfx/connector';
import { SHAPE_BROWSER_ITEMS } from '@blocksuite/affine/gfx/shape';
import {
  type ConnectorElementModel,
  ConnectorMode,
  PointStyle,
} from '@blocksuite/affine/model';
import { GfxControllerIdentifier } from '@blocksuite/std/gfx';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { setupEditor } from '../utils/setup.js';

// E4/E7 (2026-12-11): "Line" in the shape browser's General shapes, after
// Point: a straight connector with no end styles, drawn anywhere (its ends
// float unless dropped on a node).
describe('Line', () => {
  beforeEach(async () => {
    const cleanup = await setupEditor('edgeless');
    return cleanup;
  });

  test('Line is in General, right after Point', () => {
    const names: string[] = SHAPE_BROWSER_ITEMS.map(i => i.name);
    const line = SHAPE_BROWSER_ITEMS.find(i => i.name === 'line');
    expect(line?.category).toBe('general');
    expect(names.indexOf('line')).toBe(names.indexOf('point') + 1);
  });

  test('the line tool draws a straight, floating connector with no end styles', async () => {
    const gfx = editor.std.get(GfxControllerIdentifier);
    gfx.tool.setTool(ConnectorTool, {
      mode: ConnectorMode.Straight,
      line: true,
    });
    await wait();
    const tool = gfx.tool.currentTool$.peek() as ConnectorTool;
    tool.pointerDown({ x: 200, y: 200 } as never);
    tool.dragStart({ x: 200, y: 200 } as never);
    tool.dragMove({ x: 400, y: 260 } as never);
    tool.dragEnd({ x: 400, y: 260 } as never);
    await wait();

    const [id] = gfx.selection.selectedIds;
    const line = gfx.getElementById(id) as ConnectorElementModel;
    expect(line.mode).toBe(ConnectorMode.Straight);
    expect(line.frontEndpointStyle).toBe(PointStyle.None);
    expect(line.rearEndpointStyle).toBe(PointStyle.None);
    expect(line.source.id).toBeUndefined();
    expect(line.target.id).toBeUndefined();
  });
});
