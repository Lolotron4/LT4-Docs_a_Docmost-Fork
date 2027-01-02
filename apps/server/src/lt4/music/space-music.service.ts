// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Musik-Player in der Kopfzeile: alle Audiodateien, die auf Seiten eines
// Bereichs eingebaut sind. Gelistet wird nur, was die Person auf der Seite
// ohnehin anhören kann, darum ohne das Rollenrecht "Datei-Manager nutzen".
// Einzelne Dateien lassen sich ausschließen, für alle (wer im Bereich
// schreiben darf) oder nur für sich selbst. Auf den Seiten ändert das nichts.
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User, Workspace } from '@docmost/db/types/entity.types';
import SpaceAbilityFactory from '../../core/casl/abilities/space-ability.factory';
import { SpaceCaslAction, SpaceCaslSubject } from '../../core/casl/interfaces/space-ability.type';
import { FileManagerService } from '../file-manager/file-manager.service';
import { fileUrl } from '../file-manager/file-node-attrs';
import { cleanDuration, cleanText } from './music-lists.rules';
import { EXCLUDED_KEY, ExcludeScope, excludedIds, exclusion } from './space-music.rules';

export const MAX_SPACE_TRACKS = 1000;

@Injectable()
export class SpaceMusicService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly files: FileManagerService,
    private readonly spaceAbility: SpaceAbilityFactory,
  ) {}

  private async canEdit(user: User, spaceId: string) {
    const ability = await this.spaceAbility.createForUser(user, spaceId);
    return ability.can(SpaceCaslAction.Edit, SpaceCaslSubject.Page);
  }

  async list(user: User, workspace: Workspace, spaceId: string) {
    const rows = await this.files.audioInSpace(user, workspace.id, spaceId, MAX_SPACE_TRACKS);
    const [canEdit, space, me, meta] = await Promise.all([
      this.canEdit(user, spaceId),
      this.db.selectFrom('spaces').select('settings').where('id', '=', spaceId).executeTakeFirst(),
      this.db.selectFrom('users').select('settings').where('id', '=', user.id).executeTakeFirst(),
      this.trackMeta([...new Set(rows.map((r) => r.pageId))]),
    ]);
    const forAll = excludedIds(space?.settings);
    const forMe = excludedIds(me?.settings);
    // Auf einer Seite zählt die Reihenfolge im Musik-Player, übrige Dateien folgen nach Namen.
    // Die Seiten selbst sind schon sortiert und stehen zusammen.
    const pagePos = new Map([...new Set(rows.map((r) => r.pageId))].map((id, i) => [id, i]));
    const pos = new Map([...meta.keys()].map((id, i) => [id, i]));
    rows.sort(
      (a, b) =>
        pagePos.get(a.pageId)! - pagePos.get(b.pageId)! ||
        (pos.get(a.id) ?? pos.size) - (pos.get(b.id) ?? pos.size),
    );
    const tracks = rows.flatMap((r) => {
      const { excluded, visible } = exclusion(r.id, forAll, forMe, canEdit);
      if (!visible) return [];
      const m = meta.get(r.id);
      return [
        {
          id: r.id,
          src: fileUrl(r.id, r.fileName),
          fileName: r.fileName,
          mime: r.mimeType ?? '',
          size: Number(r.fileSize ?? 0),
          name: m?.name ?? '',
          artist: m?.artist ?? '',
          durationSec: m?.durationSec ?? 0,
          pageTitle: r.pageTitle,
          pageSlugId: r.pageSlugId,
          excluded,
        },
      ];
    });
    return { tracks, canExcludeForAll: canEdit };
  }

  /** Titel, Interpret und Dauer aus den Musik-Player-Blöcken der Seiten, je Datei-ID. */
  private async trackMeta(pageIds: string[]) {
    const out = new Map<string, { name: string; artist: string; durationSec: number }>();
    if (!pageIds.length) return out;
    const { rows } = await sql<{ id: string; name: string; artist: string; duration: string }>`
      select t->>'attachmentId' as id, t->>'name' as name, t->>'artist' as artist, t->>'durationSec' as duration
      from pages p
      cross join lateral jsonb_path_query(p.content, 'strict $.** ? (@.type == "musicTrack").attrs') as t
      where p.id = any(${pageIds}::uuid[]) and t->>'attachmentId' is not null`.execute(this.db);
    for (const r of rows) {
      if (out.has(r.id)) continue;
      out.set(r.id, { name: cleanText(r.name, 500), artist: cleanText(r.artist, 500), durationSec: cleanDuration(Number(r.duration)) });
    }
    return out;
  }

  async exclude(user: User, workspace: Workspace, attachmentId: string, scope: ExcludeScope, excluded: boolean) {
    const [file] = await this.files.loadVisible(user, workspace.id, [attachmentId]);
    if (!file || file.kind !== 'audio') throw new NotFoundException('File not found');
    if (scope === 'all' && !(await this.canEdit(user, file.spaceId))) throw new ForbiddenException();

    const table = scope === 'all' ? sql.table('spaces') : sql.table('users');
    const rowId = scope === 'all' ? file.spaceId : user.id;
    // In einer Anweisung, damit gleichzeitige Änderungen sich nicht überschreiben.
    // Gelöschte Dateien fallen dabei gleich mit heraus.
    await sql`
      UPDATE ${table} SET settings = COALESCE(settings, '{}'::jsonb) || jsonb_build_object(${sql.lit(EXCLUDED_KEY)},
        ${JSON.stringify(excluded ? [attachmentId] : [])}::text::jsonb || (
          SELECT COALESCE(jsonb_agg(x.id), '[]'::jsonb)
          FROM jsonb_array_elements_text(COALESCE(settings->${sql.lit(EXCLUDED_KEY)}, '[]'::jsonb)) AS x(id)
          WHERE x.id <> ${attachmentId}
            AND EXISTS (SELECT 1 FROM attachments a WHERE a.id::text = x.id AND a.deleted_at IS NULL)
        ))
      WHERE id = ${rowId}
    `.execute(this.db);
  }
}
