import type { Workspace } from '@affine/core/modules/workspace';
import { LiveData, useLiveData } from '@toeverything/infra';
import { useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { nameInUrlSetting$, workspaceAddress } from './workspace-url';

/**
 * F-38: with "Use workspace name in URL" on for this workspace, the address
 * shows its name instead of its id (`/workspace/<name>/…`), replacing the
 * current entry so there's no extra history step. Off, a name in the
 * address goes back to the id. See `workspaceAddress`.
 */
export function useWorkspaceNameInAddress(
  workspace: Workspace | null,
  workspaces: { id: string; name?: string }[]
) {
  const location = useLocation();
  const navigate = useNavigate();
  const on = useLiveData(
    useMemo(
      () =>
        workspace
          ? LiveData.from(nameInUrlSetting$(workspace.rootYDoc), false)
          : null,
      [workspace]
    )
  );

  useEffect(() => {
    if (!workspace) return;
    const next = workspaceAddress(
      location.pathname,
      workspace.id,
      workspaces,
      on === true
    );
    if (!next) return;
    Promise.resolve(
      navigate(next + location.search + location.hash, { replace: true })
    ).catch(console.error);
  }, [
    location.hash,
    location.pathname,
    location.search,
    navigate,
    on,
    workspace,
    workspaces,
  ]);
}
