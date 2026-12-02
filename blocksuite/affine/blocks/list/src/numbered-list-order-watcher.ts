import { ListBlockModel } from '@blocksuite/affine-model';
import { matchModels } from '@blocksuite/affine-shared/utils';
import { DisposableGroup } from '@blocksuite/global/disposable';
import { LifeCycleWatcher } from '@blocksuite/std';
import type { BlockModel } from '@blocksuite/store';

const isNumbered = (model: BlockModel | undefined): model is ListBlockModel =>
  !!model &&
  matchModels(model, [ListBlockModel]) &&
  model.props.type === 'numbered';

/**
 * Keeps numbered lists numbered 1, 2, 3...: an item continues from a
 * numbered item just above it, otherwise starts at 1 (the same rule as
 * `correctNumberedListsOrderToPrev`). The numbers are stored on each item,
 * and moving, removing or inserting items (drag, cut, paste, undo) left them
 * stale, so this re-checks every list after each change and when the doc
 * opens.
 */
export class NumberedListOrderWatcher extends LifeCycleWatcher {
  static override key = 'affine-numbered-list-order';

  private readonly _disposables = new DisposableGroup();

  private _scheduled = false;

  override mounted() {
    super.mounted();
    this._schedule();
    // Every doc update, remote ones included: a move only changes a
    // parent's children, which `blockUpdated` doesn't report, and the
    // numbering is deterministic, so clients agree.
    const { spaceDoc } = this.std.store;
    const onUpdate = () => this._schedule();
    spaceDoc.on('update', onUpdate);
    this._disposables.add(() => spaceDoc.off('update', onUpdate));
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
      this._renumber();
    });
  }

  private _renumber() {
    const { store } = this.std;
    if (store.readonly) return;
    const parents = new Set<BlockModel>();
    for (const list of store.getModelsByFlavour('affine:list')) {
      const parent = store.getParent(list);
      if (parent) parents.add(parent);
    }
    const stale: [ListBlockModel, number][] = [];
    for (const parent of parents) {
      let previous: number | null = null;
      for (const child of parent.children) {
        if (!isNumbered(child)) {
          previous = null;
          continue;
        }
        const order: number = previous === null ? 1 : previous + 1;
        if (child.props.order !== order) stale.push([child, order]);
        previous = order;
      }
    }
    if (stale.length === 0) return;
    store.transact(() => {
      for (const [model, order] of stale) model.props.order = order;
    });
  }
}
