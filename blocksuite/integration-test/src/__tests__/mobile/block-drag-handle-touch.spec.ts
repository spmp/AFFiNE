import { Text } from '@blocksuite/store';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { addNote } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';
import {
  registerStubVirtualKeyboardProviderForAllScopes,
  unregisterStubVirtualKeyboardProviderForAllScopes,
} from './utils.js';

describe('mobile: the desktop block drag stays off', () => {
  beforeEach(async () => {
    registerStubVirtualKeyboardProviderForAllScopes();
    const cleanup = await setupEditor('page');
    return async () => {
      await cleanup?.();
      unregisterStubVirtualKeyboardProviderForAllScopes();
    };
  });

  test("a long press's native drag doesn't start the desktop drag (its preview needs services mobile may lack)", async () => {
    const noteId = addNote(doc);
    const id = doc.addBlock(
      'affine:list',
      { type: 'bulleted', text: new Text('Item') },
      noteId
    );
    await wait(200);
    const widget = document.querySelector('affine-drag-handle-widget') as
      | (HTMLElement & {
          dragging: boolean;
          anchorBlockId: { value: string | null };
        })
      | null;
    widget!.anchorBlockId.value = id;
    await wait(50);
    const event = new DragEvent('dragstart', {
      bubbles: true,
      composed: true,
      cancelable: true,
      dataTransfer: new DataTransfer(),
    });
    widget!.dispatchEvent(event);
    await wait(100);
    expect(widget!.dragging).toBe(false);
    expect(event.defaultPrevented).toBe(true);
  });
});
