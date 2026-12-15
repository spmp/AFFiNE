import { expect, type Page } from '@playwright/test';

import { edgelessCommonSetup } from '../utils/actions/edgeless.js';
import { test } from '../utils/playwright.js';

// Connector and Line dynamics with real mouse drags (diagram batch
// 2026-12, E4/E7). A connector end attaches to an element only when it is
// dropped on one of that element's nodes (frames included, no special
// case); anywhere else it floats.

type XY = { x: number; y: number };

async function addRect(page: Page, xywh: number[]) {
  return page.evaluate(xywh => {
    const root = document.querySelector('affine-edgeless-root') as any;
    return root.service.crud.addElement('shape', {
      shapeType: 'rect',
      xywh: JSON.stringify(xywh),
    }) as string;
  }, xywh);
}

async function addFrame(page: Page, xywh: number[]) {
  return page.evaluate(xywh => {
    const root = document.querySelector('affine-edgeless-root') as any;
    return root.service.crud.addBlock(
      'affine:frame',
      { xywh: JSON.stringify(xywh) },
      root.service.surface.id
    ) as string;
  }, xywh);
}

/** View (client) coordinates of a model point. */
async function view(page: Page, x: number, y: number): Promise<XY> {
  return page.evaluate(
    ([x, y]) => {
      const root = document.querySelector('affine-edgeless-root') as any;
      const [vx, vy] = root.service.viewport.toViewCoord(x, y);
      const rect = root.getBoundingClientRect();
      return { x: vx + rect.left, y: vy + rect.top };
    },
    [x, y]
  );
}

/** View coordinates of a relative position on an element (a node). */
async function nodeOf(page: Page, id: string, pos: [number, number]) {
  const [x, y, w, h] = await page.evaluate(id => {
    const root = document.querySelector('affine-edgeless-root') as any;
    const el = root.service.crud.getElementById(id);
    return JSON.parse(el.xywh) as number[];
  }, id);
  return view(page, x + pos[0] * w, y + pos[1] * h);
}

async function drag(page: Page, from: XY, to: XY) {
  await page.mouse.move(from.x - 20, from.y - 20);
  await page.mouse.move(from.x, from.y, { steps: 4 });
  await page.waitForTimeout(150);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 15 });
  await page.mouse.up();
  await page.waitForTimeout(250);
}

async function connectors(page: Page) {
  return page.evaluate(() => {
    const root = document.querySelector('affine-edgeless-root') as any;
    return root.service.crud.getElementsByType('connector').map((c: any) => ({
      id: c.id as string,
      source: c.source as { id?: string; position?: number[] },
      target: c.target as { id?: string; position?: number[] },
      deleteWithObject: c.deleteWithObject as boolean,
      mode: c.mode as number,
      ends: [c.frontEndpointStyle, c.rearEndpointStyle] as string[],
    }));
  });
}

async function select(page: Page, id: string) {
  await page.evaluate(id => {
    const root = document.querySelector('affine-edgeless-root') as any;
    root.gfx.selection.set({ elements: [id] });
  }, id);
  await page.waitForTimeout(200);
}

/** View coordinates of the centre of an element, searched through shadow roots. */
async function handleCenter(page: Page, selector: string) {
  return page.evaluate(selector => {
    const deep = (root: any, sel: string): Element | null => {
      const found = root.querySelector?.(sel);
      if (found) return found;
      for (const el of root.querySelectorAll?.('*') ?? []) {
        if (el.shadowRoot) {
          const f = deep(el.shadowRoot, sel);
          if (f) return f;
        }
      }
      return null;
    };
    const el = deep(document, selector);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, selector);
}

/** View coordinates of the selected connector's end handle. */
async function endHandle(page: Page, side: 'start' | 'end') {
  return (await handleCenter(page, `.line-controller.line-${side}`))!;
}

async function toolName(page: Page) {
  return page.evaluate(() => {
    const root = document.querySelector('affine-edgeless-root') as any;
    return root.gfx.tool.currentToolName$.peek() as string;
  });
}

async function useLineTool(page: Page) {
  await page.evaluate(() => {
    const root = document.querySelector('affine-edgeless-root') as any;
    // Straight (0), no end styles: what Line in the shape browser activates.
    root.gfx.tool.setTool({ toolName: 'connector' }, { mode: 0, line: true });
  });
  await page.waitForTimeout(100);
}

test.describe('connector drags', () => {
  test('a line drawn in a frame, its end dragged inside the frame off any node, floats', async ({
    page,
  }) => {
    await edgelessCommonSetup(page);
    const frame = await addFrame(page, [0, 0, 600, 400]);
    await useLineTool(page);
    await drag(page, await view(page, 150, 150), await view(page, 300, 200));
    const [line] = await connectors(page);
    expect(line.source.id).toBeUndefined();
    expect(line.target.id).toBeUndefined();

    await select(page, line.id);
    await drag(page, await endHandle(page, 'end'), await view(page, 450, 300));
    const [after] = await connectors(page);
    expect(after.target.id).toBeUndefined();
    expect(after.source.id).toBeUndefined();
    expect(frame).toBeTruthy();
  });

  test("a line end dragged onto a frame's node attaches to the frame", async ({
    page,
  }) => {
    await edgelessCommonSetup(page);
    const frame = await addFrame(page, [0, 0, 600, 400]);
    await useLineTool(page);
    await drag(page, await view(page, 150, 150), await view(page, 300, 200));
    const [line] = await connectors(page);

    await select(page, line.id);
    await drag(
      page,
      await endHandle(page, 'end'),
      await nodeOf(page, frame, [1, 0.5])
    );
    const [after] = await connectors(page);
    expect(after.target.id).toBe(frame);
  });

  test("dragging from a shape's node to another's connects them", async ({
    page,
  }) => {
    await edgelessCommonSetup(page);
    const a = await addRect(page, [100, 100, 100, 100]);
    const b = await addRect(page, [400, 100, 100, 100]);
    await drag(
      page,
      await nodeOf(page, a, [1, 0.5]),
      await nodeOf(page, b, [0, 0.5])
    );
    const list = await connectors(page);
    expect(list).toHaveLength(1);
    expect(list[0].source.id).toBe(a);
    expect(list[0].target.id).toBe(b);
    // The drag finished the connector: moving on doesn't drag it along.
    expect(await toolName(page)).toBe('default');
    await page.mouse.move(300, 600, { steps: 5 });
    const [after] = await connectors(page);
    expect(after.target.id).toBe(b);
  });

  test("click a shape's node, then another node: connects them", async ({
    page,
  }) => {
    await edgelessCommonSetup(page);
    const a = await addRect(page, [100, 100, 100, 100]);
    const b = await addRect(page, [400, 100, 100, 100]);
    const from = await nodeOf(page, a, [1, 0.5]);
    const to = await nodeOf(page, b, [0, 0.5]);
    await page.mouse.move(from.x - 20, from.y - 20);
    await page.mouse.move(from.x, from.y, { steps: 4 });
    await page.waitForTimeout(150);
    await page.mouse.click(from.x, from.y);
    await page.mouse.move(to.x, to.y, { steps: 15 });
    await page.mouse.click(to.x, to.y);
    await page.waitForTimeout(250);
    const list = await connectors(page);
    expect(list).toHaveLength(1);
    expect(list[0].source.id).toBe(a);
    expect(list[0].target.id).toBe(b);
  });

  test("a selected connector's end dragged into empty space floats", async ({
    page,
  }) => {
    await edgelessCommonSetup(page);
    const a = await addRect(page, [100, 100, 100, 100]);
    const b = await addRect(page, [400, 100, 100, 100]);
    await drag(
      page,
      await nodeOf(page, a, [1, 0.5]),
      await nodeOf(page, b, [0, 0.5])
    );
    const [c] = await connectors(page);

    await select(page, c.id);
    await drag(page, await endHandle(page, 'end'), await view(page, 450, 450));
    const [after] = await connectors(page);
    expect(after.source.id).toBe(a);
    expect(after.target.id).toBeUndefined();
  });

  test('a shape with 4 nodes per edge connects at those nodes (E9)', async ({
    page,
  }) => {
    await edgelessCommonSetup(page);
    const a = await addRect(page, [100, 100, 100, 100]);
    const b = await addRect(page, [400, 100, 100, 100]);
    await page.evaluate(
      ([a, b]) => {
        const root = document.querySelector('affine-edgeless-root') as any;
        root.service.crud.updateElement(a, { edgeNodes: 4 });
        root.service.crud.updateElement(b, { edgeNodes: 4 });
      },
      [a, b]
    );
    await drag(
      page,
      await nodeOf(page, a, [1, 0.2]),
      await nodeOf(page, b, [0, 0.8])
    );
    const [c] = await connectors(page);
    expect(c.source.id).toBe(a);
    expect(c.source.position).toEqual([1, 0.2]);
    expect(c.target.id).toBe(b);
    expect(c.target.position).toEqual([0, 0.8]);
  });

  test('moving a shape keeps its connector attached', async ({ page }) => {
    await edgelessCommonSetup(page);
    const a = await addRect(page, [100, 100, 100, 100]);
    const b = await addRect(page, [400, 100, 100, 100]);
    await drag(
      page,
      await nodeOf(page, a, [1, 0.5]),
      await nodeOf(page, b, [0, 0.5])
    );
    await page.evaluate(() => {
      const root = document.querySelector('affine-edgeless-root') as any;
      root.gfx.selection.set({ elements: [] });
    });

    await drag(
      page,
      await nodeOf(page, b, [0.5, 0.5]),
      await view(page, 450, 350)
    );
    const [after] = await connectors(page);
    expect(after.source.id).toBe(a);
    expect(after.target.id).toBe(b);
  });

  // E7 (2026-12-13): with the Line tool, a drag started on a node went
  // through the node widget, which switched to the plain connector tool, so
  // the result was a connector (last mode, arrow end) instead of a Line.
  test('a Line dragged from a node to a node stays a Line', async ({
    page,
  }) => {
    await edgelessCommonSetup(page);
    const a = await addRect(page, [100, 100, 100, 100]);
    const b = await addRect(page, [400, 100, 100, 100]);
    await useLineTool(page);
    await drag(
      page,
      await nodeOf(page, a, [1, 0.5]),
      await nodeOf(page, b, [0, 0.5])
    );
    const [line] = await connectors(page);
    expect(line.source.id).toBe(a);
    expect(line.target.id).toBe(b);
    expect(line.mode).toBe(0);
    expect(line.ends).toEqual(['None', 'None']);
  });

  // E13 (Jasper 2026-12-12): "Delete with object" — on for connectors, off
  // for a Line, so the Line survives its object's deletion with that end
  // floating where it was.
  test('Delete on a shape deletes its connector', async ({ page }) => {
    await edgelessCommonSetup(page);
    const a = await addRect(page, [100, 100, 100, 100]);
    const b = await addRect(page, [400, 100, 100, 100]);
    await drag(
      page,
      await nodeOf(page, a, [1, 0.5]),
      await nodeOf(page, b, [0, 0.5])
    );
    expect(await connectors(page)).toHaveLength(1);
    await select(page, a);
    await page.keyboard.press('Delete');
    await page.waitForTimeout(200);
    expect(await connectors(page)).toHaveLength(0);
  });

  test('Delete on a shape keeps a Line attached to it, its end floating; undo reattaches', async ({
    page,
  }) => {
    await edgelessCommonSetup(page);
    const a = await addRect(page, [100, 100, 100, 100]);
    const b = await addRect(page, [400, 100, 100, 100]);
    await useLineTool(page);
    await drag(
      page,
      await nodeOf(page, a, [1, 0.5]),
      await nodeOf(page, b, [0, 0.5])
    );
    const [line] = await connectors(page);
    expect(line.source.id).toBe(a);
    expect(line.target.id).toBe(b);
    expect(line.deleteWithObject).toBe(false);

    await select(page, a);
    await page.keyboard.press('Delete');
    await page.waitForTimeout(200);
    const [after] = await connectors(page);
    expect(after?.id).toBe(line.id);
    expect(after.source.id).toBeUndefined();
    expect(after.source.position![0]).toBeCloseTo(200, 0);
    expect(after.source.position![1]).toBeCloseTo(150, 0);
    expect(after.target.id).toBe(b);

    await page.keyboard.press('ControlOrMeta+z');
    await page.waitForTimeout(300);
    const [undone] = await connectors(page);
    expect(undone.source.id).toBe(a);
    expect(undone.target.id).toBe(b);
  });

  // E6 (2026-12-14): Arc and Bezier connectors are fine polylines: clicking
  // on the curve selects them and they follow their shapes.
  test('an Arc between two shapes is selected by a click on its curve and follows a moved shape', async ({
    page,
  }) => {
    await edgelessCommonSetup(page);
    const a = await addRect(page, [100, 300, 100, 100]);
    const b = await addRect(page, [500, 300, 100, 100]);
    const id = await page.evaluate(
      ([a, b]) => {
        const root = document.querySelector('affine-edgeless-root') as any;
        return root.service.crud.addElement('connector', {
          mode: 4,
          arcRadius: 150,
          source: { id: a, position: [1, 0.5] },
          target: { id: b, position: [0, 0.5] },
        }) as string;
      },
      [a, b]
    );
    await page.waitForTimeout(200);
    // The arc from [200,350] to [500,350], radius 150: top at [350,200].
    await page.mouse.click(
      ...(Object.values(await view(page, 350, 200)) as [number, number])
    );
    await page.waitForTimeout(200);
    const selected = await page.evaluate(() => {
      const root = document.querySelector('affine-edgeless-root') as any;
      return root.gfx.selection.selectedIds as string[];
    });
    expect(selected).toEqual([id]);

    await page.evaluate(() => {
      const root = document.querySelector('affine-edgeless-root') as any;
      root.gfx.selection.set({ elements: [] });
    });
    await drag(
      page,
      await nodeOf(page, b, [0.5, 0.5]),
      await view(page, 550, 450)
    );
    const mid = await page.evaluate(id => {
      const root = document.querySelector('affine-edgeless-root') as any;
      return root.gfx
        .getElementById(id)
        .getPointByOffsetDistance(0.5) as number[];
    }, id);
    const [list] = await connectors(page);
    expect(list.target.id).toBe(b);
    // The ends are now [200,350] and [500,450]; the arc's middle moved.
    expect(Math.hypot(mid[0] - 350, mid[1] - 200)).toBeGreaterThan(20);
  });

  // E6 UAT (Jasper 2026-12-14): a Bezier needs handles for its control
  // points, like the segment handles of an elbowed connector; an Arc gets a
  // handle in its middle that sets the radius.
  async function addCurve(page: Page, props: Record<string, unknown>) {
    return page.evaluate(props => {
      const root = document.querySelector('affine-edgeless-root') as any;
      return root.service.crud.addElement('connector', {
        source: { position: [200, 300] },
        target: { position: [500, 300] },
        ...props,
      }) as string;
    }, props);
  }

  async function connectorProp(page: Page, id: string, key: string) {
    return page.evaluate(
      ([id, key]) => {
        const root = document.querySelector('affine-edgeless-root') as any;
        return root.gfx.getElementById(id)[key];
      },
      [id, key]
    );
  }

  test('a selected Bezier shows a handle per control point; dragging one moves it', async ({
    page,
  }) => {
    await edgelessCommonSetup(page);
    const id = await addCurve(page, {
      mode: 5,
      bezierControls: [
        [0, -100],
        [0, -100],
      ],
    });
    await select(page, id);
    // control points at [200,200] and [500,200]
    const h0 = await handleCenter(page, '.bezier-handle[data-control="0"]');
    const h1 = await handleCenter(page, '.bezier-handle[data-control="1"]');
    expect(h0).not.toBeNull();
    expect(h1).not.toBeNull();
    const at0 = await view(page, 200, 200);
    expect(Math.abs(h0!.x - at0.x)).toBeLessThan(2);
    expect(Math.abs(h0!.y - at0.y)).toBeLessThan(2);

    await drag(page, h1!, await view(page, 560, 420));
    const controls = (await connectorProp(
      page,
      id,
      'bezierControls'
    )) as number[][];
    expect(controls[0]).toEqual([0, -100]);
    expect(controls[1][0]).toBeCloseTo(60, 0);
    expect(controls[1][1]).toBeCloseTo(120, 0);
    // Still selected, so the next drag works too.
    expect(
      await handleCenter(page, '.bezier-handle[data-control="1"]')
    ).not.toBeNull();
  });

  test("a selected Arc's middle handle sets its radius and side", async ({
    page,
  }) => {
    await edgelessCommonSetup(page);
    const id = await addCurve(page, { mode: 4, arcRadius: 300 });
    await select(page, id);
    const h = await handleCenter(page, '.arc-handle');
    expect(h).not.toBeNull();

    // A bulge of 150 over a 300 chord is a half circle: radius 150, up.
    await drag(page, h!, await view(page, 350, 150));
    expect(await connectorProp(page, id, 'arcRadius')).toBeCloseTo(150, 0);

    // Dragged below the chord by 50: the other side, r = (50^2 + 150^2) / 100.
    const h2 = await handleCenter(page, '.arc-handle');
    await drag(page, h2!, await view(page, 350, 350));
    expect(await connectorProp(page, id, 'arcRadius')).toBeCloseTo(-250, 0);
  });
});
