import { DatabaseBlockDataSource } from '@blocksuite/affine/blocks/database';
import { Text } from '@blocksuite/store';
import { beforeEach, describe, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';

import { wait } from './utils/common.js';
import { addNote } from './utils/edgeless.js';
import { setupEditor } from './utils/setup.js';

// 2026-11-30 (prod, desktop): changing a column's type was hard, and for some
// columns impossible; the workaround was a new column, set its type, then
// rename it. Live on prod the stuck columns were both called "Note" (a
// multi-select and a text column): any column with that name was taken for
// the Journal Todo's own Note column, so it was read-only and its type locked.
describe('database Table view: a user column named like a system column', () => {
  beforeEach(async () => {
    const cleanup = await setupEditor('page');
    return cleanup;
  });

  async function setup(columnName: string) {
    const noteId = addNote(doc);
    const databaseId = doc.addBlock(
      'affine:database',
      { title: new Text() },
      noteId
    );
    await wait();
    const dataSource = new DatabaseBlockDataSource(
      doc.getModelById(databaseId)! as never
    );
    dataSource.rowAdd('end');
    const columnId = dataSource.propertyAdd('end', {
      type: 'rich-text',
      name: columnName,
    })!;
    const dbEl = document.querySelector(
      `affine-database[data-block-id="${databaseId}"]`
    ) as HTMLElement & {
      dataSource: {
        value: {
          viewManager: {
            viewAdd: (t: string) => string;
            setCurrentView: (id: string) => void;
          };
        };
      };
    };
    const vm = dbEl.dataSource.value.viewManager;
    vm.setCurrentView(vm.viewAdd('table'));
    await wait(300);
    return { dataSource, dbEl, columnId };
  }

  test('a column the user named "Note" changes type', async () => {
    const { dataSource, columnId } = await setup('Note');
    dataSource.propertyTypeSet(columnId, 'number');
    expect(dataSource.propertyTypeGet(columnId)).toBe('number');
  });

  test('a text column the user named "Note" is editable', async () => {
    const { dataSource, columnId } = await setup('Note');
    expect(dataSource.propertyReadonlyGet(columnId)).toBe(false);
  });

  test('a text cell in a column the user named "Note" edits on double click', async () => {
    const { dbEl, columnId } = await setup('Note');
    const cell = dbEl.querySelector(
      `dv-table-view-cell-container[data-column-id="${columnId}"]`
    ) as HTMLElement;
    await userEvent.dblClick(cell);
    await wait(200);
    await userEvent.keyboard('abc');
    await wait(200);
    expect(cell.textContent).toContain('abc');
  });

  test('the Journal Todo Note column stays locked', async () => {
    const { dataSource } = await setup('Column');
    const noteId = dataSource.ensureNoteColumn()!;
    expect(dataSource.propertyReadonlyGet(noteId)).toBe(true);
    dataSource.propertyTypeSet(noteId, 'number');
    expect(dataSource.propertyTypeGet(noteId)).toBe('note');
  });
});
