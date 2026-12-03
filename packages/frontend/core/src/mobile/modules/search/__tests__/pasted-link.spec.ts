/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@emoji-mart/react', () => ({ Emoji: () => null }));

import { resolvePastedLink } from '../pasted-link';

// F-37: iOS opens tapped links in Safari, never in the installed PWA, so a
// link pasted into mobile search opens its page. The PWA belongs to one
// server: a link to another one is offered to Safari.

const here = 'https://affine.aorangi.cool';

describe('resolvePastedLink (F-37)', () => {
  it('a page on this server: its workspace, page and in-app path', () => {
    expect(
      resolvePastedLink(`  ${here}/workspace/ws-1/doc-1?blockIds=b1#x  `, here)
    ).toEqual({
      kind: 'page',
      workspaceId: 'ws-1',
      docId: 'doc-1',
      path: '/workspace/ws-1/doc-1?blockIds=b1#x',
      search: '?blockIds=b1#x',
    });
  });

  it('a page on another AFFiNE server: offered to the browser', () => {
    expect(
      resolvePastedLink(
        'https://aorangi-dev.aorangi.cool/workspace/ws-9/doc-9',
        here
      )
    ).toEqual({
      kind: 'other-server',
      url: 'https://aorangi-dev.aorangi.cool/workspace/ws-9/doc-9',
      host: 'aorangi-dev.aorangi.cool',
    });
  });

  it('anything else is a normal search', () => {
    expect(resolvePastedLink('meeting notes', here)).toBeNull();
    expect(resolvePastedLink('https://example.com/page', here)).toBeNull();
    expect(resolvePastedLink(`${here}/workspace/ws-1`, here)).toBeNull();
  });
});
