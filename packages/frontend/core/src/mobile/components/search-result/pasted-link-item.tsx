import { DocsService } from '@affine/core/modules/doc';
import { WorkbenchLink } from '@affine/core/modules/workbench';
import { WorkspaceService } from '@affine/core/modules/workspace';
import { ArrowRightSmallIcon, LinkIcon, PageIcon } from '@blocksuite/icons/rc';
import { useLiveData, useService } from '@toeverything/infra';

import type { PastedLink } from '../../modules/search/pasted-link';
import * as styles from './universal-item.css';

/**
 * F-37: the first result for a link pasted into mobile search. A page here
 * opens in the app; a page on another AFFiNE server is offered to the
 * browser, since the PWA belongs to its own server.
 */
export const PastedLinkItem = ({ link }: { link: PastedLink }) => {
  const workspaceId = useService(WorkspaceService).workspace.id;
  const docs = useService(DocsService);
  const doc = useLiveData(
    link.kind === 'page' ? docs.list.doc$(link.docId) : null
  );
  const title = useLiveData(doc?.title$ ?? null);

  const body = (icon: React.ReactNode, text: string) => (
    <>
      <div className={styles.iconWrapper}>{icon}</div>
      <div className={styles.content}>{text}</div>
      <ArrowRightSmallIcon fontSize="16px" className={styles.suffixIcon} />
    </>
  );

  if (link.kind === 'other-server') {
    return (
      <a
        href={link.url}
        target="_blank"
        rel="noopener noreferrer"
        className={styles.item}
        data-testid="pasted-link-other-server"
      >
        {body(<LinkIcon />, `This link is for ${link.host}: open in browser`)}
      </a>
    );
  }
  if (link.workspaceId !== workspaceId) {
    return (
      <a
        href={link.path}
        className={styles.item}
        data-testid="pasted-link-other-workspace"
      >
        {body(<PageIcon />, 'Open linked page (another workspace)')}
      </a>
    );
  }
  return (
    <WorkbenchLink
      to={`/${link.docId}${link.search}`}
      className={styles.item}
      data-testid="pasted-link-page"
    >
      {body(<PageIcon />, title || 'Open linked page')}
    </WorkbenchLink>
  );
};
