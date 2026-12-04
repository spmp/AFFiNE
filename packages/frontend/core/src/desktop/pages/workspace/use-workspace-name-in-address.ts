import type { Workspace } from '@affine/core/modules/workspace';
import { LiveData, useLiveData } from '@toeverything/infra';
import { useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import {
  addressWithWorkspaceName,
  findWorkspaceForUrl,
  nameInUrlSetting$,
  toWorkspaceSlug,
} from './workspace-url';

/**
 * F-38: with "Use workspace name in URL" on for this workspace, the address
 * shows its name instead of its id (`/workspace/<name>/…`), replacing the
 * current entry so there's no extra history step. Skipped when the name
 * has no letters or digits, or another workspace has the same name (the
 * name would not find this one). Off: the address is left as it is.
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
    if (!workspace || !on) return;
    const name = workspaces.find(w => w.id === workspace.id)?.name;
    const slug = toWorkspaceSlug(name);
    if (!slug || findWorkspaceForUrl(slug, workspaces)?.id !== workspace.id) {
      return;
    }
    const next = addressWithWorkspaceName(location.pathname, slug);
    if (!next || next === location.pathname) return;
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
