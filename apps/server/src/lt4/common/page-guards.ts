// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { NotFoundException } from '@nestjs/common';
import { Page, User } from '@docmost/db/types/entity.types';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { PageAccessService } from '../../core/page/page-access/page-access.service';

/**
 * Seite per ID oder Slug-ID laden; gelöschte und fremde (anderer Workspace)
 * gelten als nicht vorhanden. Prüft KEINE Rechte – das macht der Aufrufer.
 */
export async function findPageOrFail(
  pageRepo: PageRepo,
  pageId: string,
  user: Pick<User, 'workspaceId'>,
  includeContent = false,
): Promise<Page> {
  const page = await pageRepo.findById(pageId, { includeContent });
  if (!page || page.deletedAt || page.workspaceId !== user.workspaceId) {
    throw new NotFoundException('Page not found');
  }
  return page;
}

/** Schreibrecht auf der Seite als ja/nein. */
export async function canEditPage(pageAccess: PageAccessService, page: Page, user: User): Promise<boolean> {
  try {
    await pageAccess.validateCanEdit(page, user);
    return true;
  } catch {
    return false;
  }
}
