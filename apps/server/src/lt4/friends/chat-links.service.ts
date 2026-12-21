// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Links im Chat:
// - Interne Seiten-Links: Titel und Adresse nur, wenn die fragende Person die
//   Seite wirklich öffnen darf. "Gibt es nicht" und "kein Zugriff" sehen gleich aus.
// - YouTube: Titel und Vorschaubild lädt der Server, damit YouTube erst beim
//   Klick auf "Abspielen" die IP-Adresse der Person sieht.
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User } from '@docmost/db/types/entity.types';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { PageAccessService } from '../../core/page/page-access/page-access.service';
import { proxyFetch } from '../../common/proxy-fetch';
import { FriendsService } from './friends.service';

export const MAX_PAGE_LINKS = 30;
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const MAX_THUMB_BYTES = 1024 * 1024;
const CACHE_MS = 60 * 60_000;
const CACHE_MAX = 300;

export interface PageLinkInfo {
  slugId: string;
  title: string | null;
  icon: string | null;
  spaceSlug: string;
  spaceName: string | null;
}

export function isYoutubeId(id: unknown): id is string {
  return typeof id === 'string' && YOUTUBE_ID.test(id);
}

@Injectable()
export class ChatLinksService {
  private readonly logger = new Logger(ChatLinksService.name);
  private titles = new Map<string, { at: number; title: string | null; author: string | null }>();

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly friends: FriendsService,
    private readonly pageRepo: PageRepo,
    private readonly pageAccess: PageAccessService,
  ) {}

  async pageLinks(user: User, ids: string[]): Promise<{ items: Record<string, PageLinkInfo | null> }> {
    this.friends.assertCanUse(user);
    const items: Record<string, PageLinkInfo | null> = {};
    for (const id of [...new Set(ids)].slice(0, MAX_PAGE_LINKS)) {
      items[id] = await this.pageLink(user, id);
    }
    return { items };
  }

  private async pageLink(user: User, id: string): Promise<PageLinkInfo | null> {
    const page = await this.pageRepo.findById(id);
    if (!page || page.deletedAt || page.workspaceId !== user.workspaceId) return null;
    try {
      await this.pageAccess.validateCanView(page, user);
    } catch {
      return null;
    }
    const space = await this.db
      .selectFrom('spaces')
      .select(['slug', 'name'])
      .where('id', '=', page.spaceId)
      .executeTakeFirst();
    if (!space) return null;
    return {
      slugId: page.slugId,
      title: page.title,
      icon: page.icon,
      spaceSlug: space.slug,
      spaceName: space.name,
    };
  }

  async youtubeInfo(user: User, id: string) {
    this.friends.assertCanUse(user);
    if (!isYoutubeId(id)) throw new BadRequestException('Invalid video');
    const hit = this.titles.get(id);
    if (hit && Date.now() - hit.at < CACHE_MS) return { title: hit.title, author: hit.author };
    let title: string | null = null;
    let author: string | null = null;
    try {
      const watch = encodeURIComponent(`https://www.youtube.com/watch?v=${id}`);
      const res = await proxyFetch(`https://www.youtube.com/oembed?format=json&url=${watch}`, {
        signal: AbortSignal.timeout(5000),
        redirect: 'error',
        headers: { accept: 'application/json' },
      });
      if (res.ok) {
        const json: any = await res.json();
        if (typeof json?.title === 'string') title = json.title.slice(0, 200);
        if (typeof json?.author_name === 'string') author = json.author_name.slice(0, 100);
      }
    } catch (err) {
      // Ohne Titel geht es auch (z. B. Server ohne Internetzugang)
      this.logger.debug(`YouTube title not available: ${(err as Error).message}`);
    }
    if (title) {
      if (this.titles.size > CACHE_MAX) this.titles.clear();
      this.titles.set(id, { at: Date.now(), title, author });
    }
    return { title, author };
  }

  async youtubeThumb(user: User, id: string): Promise<{ body: Buffer; type: string }> {
    this.friends.assertCanUse(user);
    if (!isYoutubeId(id)) throw new BadRequestException('Invalid video');
    let res: Response;
    try {
      res = await proxyFetch(`https://i.ytimg.com/vi/${id}/hqdefault.jpg`, {
        signal: AbortSignal.timeout(8000),
        redirect: 'error',
      });
    } catch {
      throw new ServiceUnavailableException('Preview not reachable');
    }
    const type = (res.headers.get('content-type') || '').split(';')[0].trim();
    if (!res.ok || type !== 'image/jpeg') throw new NotFoundException();
    if (Number(res.headers.get('content-length') || 0) > MAX_THUMB_BYTES) throw new NotFoundException();
    const body = Buffer.from(await res.arrayBuffer());
    if (body.length > MAX_THUMB_BYTES) throw new NotFoundException();
    return { body, type };
  }
}
