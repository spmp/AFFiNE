import { describe, expect, it } from 'vitest';

import { findWorkspaceForUrl, toWorkspaceSlug } from '../workspace-url';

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
