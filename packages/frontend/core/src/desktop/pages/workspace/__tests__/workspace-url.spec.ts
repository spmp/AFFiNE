import { describe, expect, it } from 'vitest';
import { Doc as YDoc } from 'yjs';

import {
  addressWithWorkspaceName,
  findWorkspaceForUrl,
  nameInUrlSetting$,
  readUseNameInUrl,
  setUseNameInUrl,
  toWorkspaceSlug,
  workspaceAddress,
} from '../workspace-url';

// F-38: a workspace can be in the address by name (/workspace/aorangi-notes/…)
// as well as by id; ids keep working.

describe('toWorkspaceSlug (F-38)', () => {
  it('lowercases, joins words with dashes, keeps letters in any script', () => {
    expect(toWorkspaceSlug('Aorangi Notes')).toBe('aorangi-notes');
    expect(toWorkspaceSlug('  Work / Projects 2026! ')).toBe(
      'work-projects-2026'
    );
    expect(toWorkspaceSlug('Māori kupu')).toBe('māori-kupu');
    expect(toWorkspaceSlug('日记')).toBe('日记');
  });

  it('drops apostrophes instead of splitting the word', () => {
    expect(toWorkspaceSlug("Jasper's Notes")).toBe('jaspers-notes');
    expect(toWorkspaceSlug('Jasper’s Notes')).toBe('jaspers-notes');
  });

  it('has no slug without letters or digits', () => {
    expect(toWorkspaceSlug('')).toBeNull();
    expect(toWorkspaceSlug('!!! ---')).toBeNull();
    expect(toWorkspaceSlug(undefined)).toBeNull();
  });
});

describe('findWorkspaceForUrl (F-38)', () => {
  const list = [
    { id: 'ws-1', name: 'Aorangi Notes' },
    { id: 'ws-2', name: 'Work' },
    { id: 'ws-3', name: 'work' },
    { id: 'ws-4', name: 'Māori kupu' },
    { id: 'ws-5', name: undefined },
  ];

  it('an id still finds its workspace', () => {
    expect(findWorkspaceForUrl('ws-2', list)?.id).toBe('ws-2');
  });

  it('a name finds its workspace, also URL-encoded', () => {
    expect(findWorkspaceForUrl('aorangi-notes', list)?.id).toBe('ws-1');
    expect(
      findWorkspaceForUrl(encodeURIComponent('māori-kupu'), list)?.id
    ).toBe('ws-4');
  });

  it('a name shared by two workspaces finds neither', () => {
    expect(findWorkspaceForUrl('work', list)).toBeUndefined();
  });

  it('nothing else matches', () => {
    expect(findWorkspaceForUrl('nope', list)).toBeUndefined();
    expect(findWorkspaceForUrl('%E0%A4%A', list)).toBeUndefined();
  });
});

describe('the "Use workspace name in URL" setting and address (F-38)', () => {
  it('is stored in the workspace root doc meta, off by default, and observable', async () => {
    const rootYDoc = new YDoc();
    expect(readUseNameInUrl(rootYDoc)).toBe(false);
    const seen: boolean[] = [];
    const sub = nameInUrlSetting$(rootYDoc).subscribe(v => seen.push(v));
    setUseNameInUrl(rootYDoc, true);
    expect(readUseNameInUrl(rootYDoc)).toBe(true);
    setUseNameInUrl(rootYDoc, false);
    sub.unsubscribe();
    expect(seen).toEqual([false, true, false]);
  });

  it('puts the name in place of the workspace part of the address', () => {
    expect(
      addressWithWorkspaceName('/workspace/ws-1/doc-1', 'jaspers-notes')
    ).toBe('/workspace/jaspers-notes/doc-1');
    expect(addressWithWorkspaceName('/workspace/ws-1', 'jaspers-notes')).toBe(
      '/workspace/jaspers-notes'
    );
    expect(addressWithWorkspaceName('/workspace/ws-1/all', 'māori-kupu')).toBe(
      `/workspace/${encodeURIComponent('māori-kupu')}/all`
    );
    expect(addressWithWorkspaceName('/sign-in', 'x')).toBeNull();
  });
});

// F-38 UAT (Jasper 2026-12-14): turning the setting off left the name in
// the address, and the workspace switcher could not leave a workspace with
// the setting on: the address of the newly chosen workspace was rewritten
// to the old workspace's name before the new one had opened.
describe('workspaceAddress: the address to show for the open workspace (F-38 UAT)', () => {
  const ID = 'a1b2c3d4-0000-0000-0000-000000000001';
  const OTHER = 'a1b2c3d4-0000-0000-0000-000000000002';
  const workspaces = [
    { id: ID, name: 'Aorangi Notes' },
    { id: OTHER, name: 'Work' },
  ];

  it('on: the id in the address becomes the name', () => {
    expect(workspaceAddress(`/workspace/${ID}/all`, ID, workspaces, true)).toBe(
      '/workspace/aorangi-notes/all'
    );
  });

  it('on: an address already showing the name is left alone', () => {
    expect(
      workspaceAddress('/workspace/aorangi-notes/all', ID, workspaces, true)
    ).toBeNull();
  });

  it('off: the name in the address goes back to the id', () => {
    expect(
      workspaceAddress('/workspace/aorangi-notes/all', ID, workspaces, false)
    ).toBe(`/workspace/${ID}/all`);
  });

  it('off: an address with the id is left alone', () => {
    expect(
      workspaceAddress(`/workspace/${ID}/all`, ID, workspaces, false)
    ).toBeNull();
  });

  it('an address naming another workspace (switching to it) is left alone', () => {
    expect(
      workspaceAddress(`/workspace/${OTHER}/all`, ID, workspaces, true)
    ).toBeNull();
    expect(
      workspaceAddress('/workspace/work/all', ID, workspaces, false)
    ).toBeNull();
  });

  it('on, but the name is shared or has no letters: the id stays', () => {
    const shared = [...workspaces, { id: 'x', name: 'aorangi notes' }];
    expect(
      workspaceAddress(`/workspace/${ID}/all`, ID, shared, true)
    ).toBeNull();
    expect(
      workspaceAddress(
        `/workspace/${ID}/all`,
        ID,
        [{ id: ID, name: '!!' }],
        true
      )
    ).toBeNull();
  });

  it('keeps the rest of the address, and ignores non-workspace addresses', () => {
    expect(workspaceAddress(`/workspace/${ID}`, ID, workspaces, true)).toBe(
      '/workspace/aorangi-notes'
    );
    expect(workspaceAddress('/settings', ID, workspaces, true)).toBeNull();
  });
});
