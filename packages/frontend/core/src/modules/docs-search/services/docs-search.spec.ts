/** @vitest-environment happy-dom */

import { Framework } from '@toeverything/infra';
import { firstValueFrom, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { DocsSearchService } from './docs-search';

describe('DocsSearchService refs', () => {
  it('skips malformed reference items without poisoning the result', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const indexer = {
      state$: of({ indexing: 0, errorMessage: null }),
      search$: vi.fn().mockReturnValue(
        of({
          nodes: [
            {
              fields: {
                docId: 'source',
                ref: [
                  JSON.stringify({ docId: 'target' }),
                  '{invalid-json',
                  JSON.stringify({ docId: 42 }),
                  7,
                ],
              },
            },
          ],
        })
      ),
    };
    const workspaceService = { workspace: { engine: { indexer } } };
    const docsService = {
      list: {
        doc$: (id: string) => ({
          value:
            id === 'target'
              ? { id, title$: { value: 'Target document' } }
              : null,
        }),
      },
    };
    const framework = new Framework();
    framework.service(
      DocsSearchService,
      () =>
        new DocsSearchService(
          workspaceService as unknown as ConstructorParameters<
            typeof DocsSearchService
          >[0],
          docsService as unknown as ConstructorParameters<
            typeof DocsSearchService
          >[1]
        )
    );
    const service = framework.provider().get(DocsSearchService);

    await expect(
      firstValueFrom(service.watchRefsFrom('source'))
    ).resolves.toEqual([
      { docId: 'target', title: 'Target document', params: undefined },
    ]);
    expect(warn).toHaveBeenCalledWith(
      '[docs-search] skipped malformed references',
      { count: 3 }
    );
    warn.mockRestore();
  });

  it('groups one batch of references by source document', async () => {
    const indexer = {
      state$: of({ indexing: 0, errorMessage: null }),
      search$: vi.fn().mockReturnValue(
        of({
          nodes: [
            {
              fields: {
                docId: 'a',
                ref: JSON.stringify({ docId: 'target-a' }),
              },
            },
            {
              fields: {
                docId: ['b'],
                ref: [
                  JSON.stringify({ docId: 'target-b' }),
                  JSON.stringify({ docId: 'b' }),
                ],
              },
            },
          ],
        })
      ),
    };
    const docs = new Map([
      ['target-a', 'Target A'],
      ['target-b', 'Target B'],
    ]);
    const framework = new Framework();
    framework.service(
      DocsSearchService,
      () =>
        new DocsSearchService(
          { workspace: { engine: { indexer } } } as never,
          {
            list: {
              doc$: (id: string) => ({
                value: docs.has(id)
                  ? { id, title$: { value: docs.get(id) } }
                  : null,
              }),
            },
          } as never
        )
    );
    const service = framework.provider().get(DocsSearchService);

    const grouped = await firstValueFrom(
      service.watchRefsBySourceFrom(['a', 'b'])
    );
    expect([...grouped]).toEqual([
      ['a', [{ docId: 'target-a', title: 'Target A', params: undefined }]],
      ['b', [{ docId: 'target-b', title: 'Target B', params: undefined }]],
    ]);
    expect(indexer.search$).toHaveBeenCalledTimes(1);
    expect(indexer.search$.mock.calls[0][2]).toMatchObject({
      pagination: { limit: Infinity },
    });
  });
});

describe('DocsSearchService search: notes shown on several pages (F-34)', () => {
  it('returns every page that shows a matching note, as if the text were there', async () => {
    const aggregate$ = vi.fn().mockReturnValue(
      of({
        buckets: [
          {
            key: 'page-a',
            score: 2,
            hits: {
              nodes: [
                {
                  fields: {
                    blockId: 'line-1',
                    flavour: 'affine:paragraph',
                    additional: JSON.stringify({ noteBlockId: 'note-x' }),
                  },
                  highlights: { content: ['a <b>needle</b> here'] },
                },
              ],
            },
          },
        ],
      })
    );
    const search$ = vi.fn().mockReturnValue(
      of({
        nodes: [
          {
            fields: {
              docId: 'page-b',
              blockId: 'ref-1',
              additional: JSON.stringify({
                noteRefDocId: 'page-a',
                noteRefBlockId: 'note-x',
              }),
            },
          },
          {
            fields: {
              docId: 'page-c',
              blockId: 'ref-2',
              additional: JSON.stringify({
                noteRefDocId: 'page-a',
                noteRefBlockId: 'note-other',
              }),
            },
          },
        ],
      })
    );
    const indexer = {
      state$: of({ indexing: 0, errorMessage: null }),
      aggregate$,
      search$,
    };
    const titles: Record<string, string> = {
      'page-a': 'Page A',
      'page-b': 'Page B',
      'page-c': 'Page C',
    };
    const workspaceService = { workspace: { engine: { indexer } } };
    const docsService = {
      list: {
        doc$: (id: string) => ({
          value: titles[id] ? { id, title$: { value: titles[id] } } : null,
        }),
      },
    };
    const framework = new Framework();
    framework.service(
      DocsSearchService,
      () =>
        new DocsSearchService(
          workspaceService as unknown as ConstructorParameters<
            typeof DocsSearchService
          >[0],
          docsService as unknown as ConstructorParameters<
            typeof DocsSearchService
          >[1]
        )
    );
    const service = framework.provider().get(DocsSearchService);

    const results = await firstValueFrom(service.search$('needle', 'remote'));
    expect(results.map(r => [r.docId, r.title, r.blockId])).toEqual([
      ['page-a', 'Page A', 'line-1'],
      ['page-b', 'Page B', 'ref-1'],
    ]);
    expect(results[1]!.blockContent).toBe(results[0]!.blockContent);
  });
});
