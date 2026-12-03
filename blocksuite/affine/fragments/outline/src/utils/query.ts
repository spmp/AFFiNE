import {
  NoteBlockModel,
  NoteDisplayMode,
  ParagraphBlockModel,
  RootBlockModel,
} from '@blocksuite/affine-model';
import { matchModels } from '@blocksuite/affine-shared/utils';
import type { BlockModel, Store } from '@blocksuite/store';

import { headingKeys } from '../config.js';

export function getNotesFromStore(
  store: Store,
  modes: NoteDisplayMode[] = [
    NoteDisplayMode.DocAndEdgeless,
    NoteDisplayMode.DocOnly,
    NoteDisplayMode.EdgelessOnly,
  ]
) {
  const rootModel = store.root;
  if (!rootModel) return [];

  const notes: NoteBlockModel[] = [];

  rootModel.children.forEach(block => {
    if (!matchModels(block, [NoteBlockModel])) return;

    if (modes.includes(block.props.displayMode$.value)) {
      notes.push(block);
    }
  });

  return notes;
}

export function isRootBlock(block: BlockModel): block is RootBlockModel {
  return matchModels(block, [RootBlockModel]);
}

export function isHeadingBlock(
  block: BlockModel
): block is ParagraphBlockModel {
  return (
    matchModels(block, [ParagraphBlockModel]) &&
    headingKeys.has(block.props.type$.value)
  );
}

export function getHeadingBlocksFromNote(
  note: NoteBlockModel,
  ignoreEmpty = false
): ParagraphBlockModel[] {
  return getOutlineBlocksFromNote(note).filter(
    (block): block is ParagraphBlockModel =>
      isHeadingBlock(block) &&
      (!ignoreEmpty || (!!block.text && block.text.length > 0))
  );
}

/**
 * Keys for outline entries: a note shown more than once on a page (note
 * references) lists its headings once per copy, so the same block can be
 * listed several times. The first is keyed by its id, later ones
 * `id#1`, `id#2`, ...: in page order, which is the order of the copies'
 * elements, so `findBlockElement` finds the right copy.
 */
export function withOccurrenceKeys<T extends { id: string }>(blocks: T[]) {
  const counts = new Map<string, number>();
  return blocks.map(block => {
    const n = counts.get(block.id) ?? 0;
    counts.set(block.id, n + 1);
    return { block, key: n === 0 ? block.id : `${block.id}#${n}` };
  });
}

/**
 * A note's blocks for the outline, with each note reference replaced, in
 * place, by the blocks of the note it shows: once per copy, as on the page.
 * `path` holds the notes being expanded, so a note never expands inside
 * itself.
 */
export function getOutlineBlocksFromNote(
  note: NoteBlockModel,
  path: Set<string> = new Set([note.id])
): BlockModel[] {
  return note.children.flatMap(block => {
    if (block.flavour !== 'affine:note-ref') return [block];
    const referenced = getReferencedNote(block);
    if (!referenced || path.has(referenced.id)) return [];
    path.add(referenced.id);
    const blocks = getOutlineBlocksFromNote(referenced, path);
    path.delete(referenced.id);
    return blocks;
  });
}

/**
 * The note a note reference (`affine:note-ref`) shows, from its own page or
 * another loaded one.
 */
function getReferencedNote(ref: BlockModel): NoteBlockModel | null {
  const { refBlockId, refDocId } = ref.props as {
    refBlockId?: string;
    refDocId?: string;
  };
  if (!refBlockId) return null;
  const docId = refDocId || ref.store.id;
  let store: Store | undefined = ref.store;
  if (docId !== ref.store.id) {
    const doc = ref.store.workspace.getDoc(docId);
    store = doc?.loaded ? doc.getStore({ id: docId }) : undefined;
  }
  const model = store?.getBlock(refBlockId)?.model;
  return model && matchModels(model, [NoteBlockModel]) ? model : null;
}

export function getHeadingBlocksFromDoc(
  store: Store,
  modes: NoteDisplayMode[] = [
    NoteDisplayMode.DocAndEdgeless,
    NoteDisplayMode.DocOnly,
    NoteDisplayMode.EdgelessOnly,
  ],
  ignoreEmpty = false
) {
  const notes = getNotesFromStore(store, modes);
  return notes.flatMap(note => getHeadingBlocksFromNote(note, ignoreEmpty));
}
