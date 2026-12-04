import { Switch } from '@affine/component';
import {
  SettingRow,
  SettingWrapper,
} from '@affine/component/setting-components';
import {
  WorkspaceService,
  WorkspacesService,
} from '@affine/core/modules/workspace';
import { useI18n } from '@affine/i18n';
import { LiveData, useLiveData, useService } from '@toeverything/infra';
import { useCallback, useMemo } from 'react';

import {
  findWorkspaceForUrl,
  nameInUrlSetting$,
  setUseNameInUrl,
  toWorkspaceSlug,
} from '../../../../pages/workspace/workspace-url';

/**
 * F-38: "Use workspace name in URL" for this workspace. Web only: the
 * desktop app has no address bar.
 */
export const AddressPanel = () => {
  const t = useI18n();
  const workspace = useService(WorkspaceService).workspace;
  const workspacesService = useService(WorkspacesService);

  const on = useLiveData(
    useMemo(
      () => LiveData.from(nameInUrlSetting$(workspace.rootYDoc), false),
      [workspace]
    )
  );
  const workspaces = useLiveData(
    useMemo(
      () =>
        LiveData.computed(get =>
          get(workspacesService.list.workspaces$).map(metadata => ({
            id: metadata.id,
            name: get(workspacesService.getProfile(metadata).name$),
          }))
        ),
      [workspacesService]
    )
  );

  const name = workspaces.find(w => w.id === workspace.id)?.name;
  const slug = toWorkspaceSlug(name);
  const problem = !slug
    ? t['com.affine.settings.workspace.address.use-name.no-name']()
    : findWorkspaceForUrl(slug, workspaces)?.id !== workspace.id
      ? t['com.affine.settings.workspace.address.use-name.shared-name']()
      : null;

  const onChange = useCallback(
    (checked: boolean) => setUseNameInUrl(workspace.rootYDoc, checked),
    [workspace]
  );

  if (BUILD_CONFIG.isElectron) return null;

  return (
    <SettingWrapper title={t['com.affine.settings.workspace.address.title']()}>
      <SettingRow
        name={t['com.affine.settings.workspace.address.use-name.title']()}
        desc={
          problem ??
          t['com.affine.settings.workspace.address.use-name.description']({
            name: `/workspace/${slug}`,
          })
        }
      >
        <Switch
          checked={on}
          onChange={onChange}
          data-testid="use-workspace-name-in-url"
        />
      </SettingRow>
    </SettingWrapper>
  );
};
