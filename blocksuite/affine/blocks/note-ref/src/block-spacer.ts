import { isHiddenHostNote } from '@blocksuite/affine-model';
import { DisposableGroup } from '@blocksuite/global/disposable';
import { LifeCycleWatcher } from '@blocksuite/std';
import type { BlockModel } from '@blocksuite/store';

/**
 * Blocks the caret can't leave with the keyboard. When one is last in a
 * note, or followed by a block without text (often another of these),
 * there's nowhere to type after it.
 */
const NEEDS_LINE_AFTER = new Set([
  'affine:database',
  'affine:database-ref',
  'affine:note-ref',
]);

/**
 * Keeps a line to type in after every database, database reference and
 * note reference in a note: adds an empty paragraph when nothing with text
 * follows (hidden host notes excepted). Runs once when the doc opens and after each local change; a
 * paragraph added for a change joins that change's undo step.
 */
export class BlockSpacerWatcher extends LifeCycleWatcher {
  static override key = 'affine-block-spacer';

  private readonly _disposables = new DisposableGroup();

  private _scheduled = false;

  override mounted() {
    super.mounted();
    this._schedule();
    this._disposables.add(
      this.std.store.slots.blockUpdated.subscribe(payload => {
        if (payload.isLocal) this._schedule();
      })
    );
  }

  override unmounted() {
    super.unmounted();
    this._disposables.dispose();
  }

  private _schedule() {
    if (this._scheduled) return;
    this._scheduled = true;
    queueMicrotask(() => {
      this._scheduled = false;
      this._ensureLines();
    });
  }

  private _ensureLines() {
    const { store } = this.std;
    if (store.readonly) return;
    for (const note of store.getModelsByFlavour('affine:note')) {
      // A hidden host note only holds a referenced database; it is never
      // edited directly, and it is deleted once it holds nothing else.
      if (isHiddenHostNote(note)) continue;
      const after = note.children.filter((child, i) => {
        if (!NEEDS_LINE_AFTER.has(child.flavour)) return false;
        const next: BlockModel | undefined = note.children[i + 1];
        return next?.text === undefined;
      });
      for (const block of after) {
        store.addBlock(
          'affine:paragraph',
          {},
          note,
          note.children.indexOf(block) + 1
        );
      }
    }
  }
}
