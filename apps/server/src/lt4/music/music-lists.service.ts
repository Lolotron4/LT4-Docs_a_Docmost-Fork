// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Musik-Bereich: Playlisten gehören einer Person und sind nur für sie sichtbar,
// Alben kann jede angemeldete Person des Arbeitsbereichs öffnen.
//
// Titel sind hier hochgeladene Dateien, Anhänge einer Seite, Web-Streams oder die
// Musik der Mini-Games (die berechnet der Browser, siehe gameSrc).
// - Anhänge gibt es nur in Playlisten. Sie werden über /api/files geladen, dort
//   gelten weiter die Seitenrechte (auch wenn sie sich später ändern).
// - In ein Album kommt ein Anhang als Kopie, sonst könnten ihn nicht alle hören.
// - Eine hochgeladene Datei hört, wer sie hochgeladen hat, und alle, solange sie
//   in einem Album liegt. Sie wird gelöscht, wenn beides nicht mehr zutrifft.
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { MultipartFile } from '@fastify/multipart';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { extname } from 'node:path';
import { v7 } from 'uuid';
import { KyselyDB, KyselyTransaction } from '@docmost/db/types/kysely.types';
import { executeTx } from '@docmost/db/utils';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { StorageService } from '../../integrations/storage/storage.service';
import { sanitizeFileName } from '../../common/helpers';
import { streamMultipartFile } from '../../common/helpers/multipart.utils';
import { FileManagerService } from '../file-manager/file-manager.service';
import { cleanStreamUrl } from '../friends/call-music';
import { canCreateAlbums, canEditList, canReadList, cleanDuration, cleanText, GAME_ALBUM_ID, GAME_SRC, gameSrc, ListRow, savedAlbums } from './music-lists.rules';

export type MusicListType = 'playlist' | 'album';

export const MAX_LIST_TRACKS = 500;
export const MAX_PLAYLISTS = 100;
export const MAX_ALBUMS = 2000;
export const MAX_COVER_BYTES = 10 * 1024 * 1024;

/** Der Typ richtet sich nach der Endung, nie nach der Angabe des Browsers. */
export const AUDIO_MIME: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.m4b': 'audio/mp4',
  '.mp4': 'audio/mp4',
  '.aac': 'audio/aac',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.webm': 'audio/webm',
  '.weba': 'audio/webm',
  '.aif': 'audio/aiff',
  '.aiff': 'audio/aiff',
};
export const COVER_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
};

export interface TrackInput {
  /** Titel aus einer Liste, die man öffnen darf */
  trackId?: string;
  /** Kennung eines Mini-Games, dessen Musik gemeint ist */
  game?: string;
  attachmentId?: string;
  url?: string;
  name?: string;
  artist?: string;
  durationSec?: number;
}

type NewTrack = {
  fileId?: string;
  attachmentId?: string;
  streamUrl?: string;
  name: string;
  artist: string;
  durationSec: number;
};

@Injectable()
export class MusicListsService {
  private readonly logger = new Logger(MusicListsService.name);

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly storage: StorageService,
    private readonly files: FileManagerService,
  ) {}

  /** Eigene Playlisten und alle Alben. */
  async overview(user: User, workspace: Workspace) {
    const rows = await this.db
      .selectFrom('lt4MusicLists as l')
      .leftJoin('users as u', 'u.id', 'l.userId')
      .select((eb) => [
        'l.id',
        'l.type',
        'l.title',
        'l.artist',
        'l.coverFileId',
        'l.userId',
        'u.name as ownerName',
        eb
          .selectFrom('lt4MusicTracks as t')
          .whereRef('t.listId', '=', 'l.id')
          .select(sql<number>`count(*)::int`.as('n'))
          .as('trackCount'),
        eb
          .selectFrom('lt4MusicTracks as t')
          .whereRef('t.listId', '=', 'l.id')
          .select(sql<number>`coalesce(sum(t.duration_sec), 0)::int`.as('n'))
          .as('durationSec'),
      ])
      .where('l.workspaceId', '=', workspace.id)
      .where((eb) => eb.or([eb('l.type', '=', 'album'), eb('l.userId', '=', user.id)]))
      .orderBy(sql`lower(l.title)`)
      .orderBy('l.id')
      .execute();
    const items = rows.map((r) => this.toDto(user, r));
    return {
      playlists: items.filter((l) => l.type === 'playlist'),
      albums: items.filter((l) => l.type === 'album'),
      saved: savedAlbums(user),
      canCreateAlbums: canCreateAlbums(user),
    };
  }

  /** Album für sich merken oder nicht mehr merken. */
  async saveAlbum(user: User, workspace: Workspace, id: string, saved: boolean) {
    const exists = async () =>
      id === GAME_ALBUM_ID ||
      !!(await this.db
        .selectFrom('lt4MusicLists')
        .select('id')
        .where(sql<string>`id::text`, '=', id)
        .where('workspaceId', '=', workspace.id)
        .where('type', '=', 'album')
        .executeTakeFirst());
    if (saved && !(await exists())) throw new NotFoundException('List not found');
    // Gelöschte Alben fallen dabei gleich mit heraus
    await sql`
      UPDATE users SET settings = COALESCE(settings, '{}'::jsonb) || jsonb_build_object('savedAlbums',
        ${JSON.stringify(saved ? [id] : [])}::text::jsonb || (
          SELECT COALESCE(jsonb_agg(s.id ORDER BY s.n), '[]'::jsonb)
          FROM jsonb_array_elements_text(COALESCE(settings->'savedAlbums', '[]'::jsonb)) WITH ORDINALITY AS s(id, n)
          WHERE s.id <> ${id} AND (s.id = ${GAME_ALBUM_ID} OR EXISTS (
            SELECT 1 FROM lt4_music_lists l WHERE l.id::text = s.id AND l.type = 'album'
          ))
        ))
      WHERE id = ${user.id}
    `.execute(this.db);
  }

  async info(user: User, workspace: Workspace, id: string) {
    const list = await this.readable(user, workspace.id, id);
    const [owner, tracks] = await Promise.all([
      list.userId
        ? this.db.selectFrom('users').select('name').where('id', '=', list.userId).executeTakeFirst()
        : undefined,
      this.db
        .selectFrom('lt4MusicTracks as t')
        .leftJoin('attachments as a', 'a.id', 't.attachmentId')
        .leftJoin('lt4MusicFiles as f', 'f.id', 't.fileId')
        .select([
          't.id',
          't.fileId',
          't.attachmentId',
          't.streamUrl',
          't.name',
          't.artist',
          't.durationSec',
          'a.fileName as attachmentName',
          'f.fileName as fileName',
        ])
        .where('t.listId', '=', id)
        .orderBy('t.position')
        .orderBy('t.id')
        .execute(),
    ]);
    return {
      ...this.toDto(user, {
        ...list,
        ownerName: owner?.name ?? null,
        trackCount: tracks.length,
        durationSec: tracks.reduce((s, t) => s + t.durationSec, 0),
      }),
      tracks: tracks.map((t) => ({
        id: t.id,
        kind: t.streamUrl && !t.streamUrl.startsWith(GAME_SRC) ? ('stream' as const) : ('file' as const),
        src:
          t.streamUrl ??
          (t.fileId ? `/api/music/files/${t.fileId}` : `/api/files/${t.attachmentId}/${t.attachmentName}`),
        attachmentId: t.attachmentId,
        fileName: t.fileName ?? t.attachmentName ?? '',
        name: t.name,
        artist: t.artist,
        durationSec: t.durationSec,
      })),
    };
  }

  async create(user: User, workspace: Workspace, input: { type: MusicListType; title: string; artist?: string }) {
    const title = cleanText(input.title, 120);
    if (!title) throw new BadRequestException('Please enter a name');
    if (input.type === 'album' && !canCreateAlbums(user)) throw new ForbiddenException();
    const { count } = await this.db
      .selectFrom('lt4MusicLists')
      .select(sql<number>`count(*)::int`.as('count'))
      .where('workspaceId', '=', workspace.id)
      .where('type', '=', input.type)
      .$if(input.type === 'playlist', (qb) => qb.where('userId', '=', user.id))
      .executeTakeFirstOrThrow();
    if (count >= (input.type === 'album' ? MAX_ALBUMS : MAX_PLAYLISTS)) {
      throw new BadRequestException(input.type === 'album' ? 'There are too many albums' : 'You have too many playlists');
    }
    return this.db
      .insertInto('lt4MusicLists')
      .values({
        workspaceId: workspace.id,
        userId: user.id,
        type: input.type,
        title,
        artist: input.type === 'album' ? cleanText(input.artist, 120) : '',
      })
      .returning('id')
      .executeTakeFirstOrThrow();
  }

  async update(user: User, workspace: Workspace, id: string, input: { title?: string; artist?: string }) {
    const list = await this.editable(user, workspace.id, id);
    const title = input.title === undefined ? list.title : cleanText(input.title, 120);
    if (!title) throw new BadRequestException('Please enter a name');
    await this.db
      .updateTable('lt4MusicLists')
      .set({
        title,
        artist: list.type === 'album' && input.artist !== undefined ? cleanText(input.artist, 120) : list.artist,
        updatedAt: new Date(),
      })
      .where('id', '=', id)
      .execute();
  }

  async remove(user: User, workspace: Workspace, id: string) {
    const list = await this.editable(user, workspace.id, id);
    const files = await this.db
      .selectFrom('lt4MusicTracks')
      .select('fileId')
      .where('listId', '=', id)
      .where('fileId', 'is not', null)
      .execute();
    await this.db.deleteFrom('lt4MusicLists').where('id', '=', id).execute();
    await this.cleanup([list.coverFileId, ...files.map((f) => f.fileId)]);
  }

  async addTracks(user: User, workspace: Workspace, listId: string, items: TrackInput[]) {
    const list = await this.editable(user, workspace.id, listId);
    const copies: string[] = [];
    try {
      const tracks = await this.resolve(user, workspace, list.type === 'album', items, copies);
      if (!tracks.length) throw new BadRequestException('No playable tracks selected');
      await this.insert(listId, tracks);
      return { added: tracks.length };
    } catch (err) {
      // schon angelegte Kopien nicht verwaist liegen lassen
      await this.cleanup(copies);
      throw err;
    }
  }

  async updateTrack(user: User, workspace: Workspace, trackId: string, input: { name: string; artist?: string }) {
    const track = await this.editableTrack(user, workspace.id, trackId);
    const name = cleanText(input.name, 300);
    if (!name) throw new BadRequestException('Please enter a name');
    await this.db
      .updateTable('lt4MusicTracks')
      .set({ name, artist: cleanText(input.artist, 300) })
      .where('id', '=', track.id)
      .execute();
  }

  async removeTrack(user: User, workspace: Workspace, trackId: string) {
    const track = await this.editableTrack(user, workspace.id, trackId);
    await this.db.deleteFrom('lt4MusicTracks').where('id', '=', track.id).execute();
    await this.cleanup([track.fileId]);
  }

  /** Neue Reihenfolge; nicht genannte Titel (gerade erst dazugekommen) bleiben am Ende. */
  async reorder(user: User, workspace: Workspace, listId: string, trackIds: string[]) {
    await this.editable(user, workspace.id, listId);
    await sql`
      UPDATE lt4_music_tracks t SET position = o.pos
      FROM (
        SELECT id, row_number() OVER (
          ORDER BY array_position(${trackIds}::uuid[], id) NULLS LAST, position, id
        ) AS pos
        FROM lt4_music_tracks WHERE list_id = ${listId}
      ) o
      WHERE o.id = t.id
    `.execute(this.db);
  }

  /** Datei hochladen und ans Ende der Liste setzen. Die Textfelder stehen vor der Datei. */
  async uploadTrack(user: User, workspace: Workspace, listId: string, upload: MultipartFile, maxBytes: number) {
    await this.editable(user, workspace.id, listId);
    await this.assertSpace(this.db, listId, 1);
    const fileId = await this.store(user, workspace, upload, AUDIO_MIME, maxBytes);
    const field = (name: string) => (upload.fields?.[name] as any)?.value;
    try {
      const name = cleanText(field('name'), 300) || cleanText(upload.filename.replace(/\.[^.]+$/, ''), 300) || 'Titel';
      await this.insert(listId, [
        { fileId, name, artist: cleanText(field('artist'), 300), durationSec: cleanDuration(field('durationSec')) },
      ]);
    } catch (err) {
      await this.cleanup([fileId]);
      throw err;
    }
  }

  async setCover(user: User, workspace: Workspace, listId: string, upload: MultipartFile | null) {
    const list = await this.editable(user, workspace.id, listId);
    const fileId = upload ? await this.store(user, workspace, upload, COVER_MIME, MAX_COVER_BYTES) : null;
    await this.db
      .updateTable('lt4MusicLists')
      .set({ coverFileId: fileId, updatedAt: new Date() })
      .where('id', '=', listId)
      .execute();
    await this.cleanup([list.coverFileId]);
  }

  /** Datei zum Abspielen oder Anzeigen: eigene oder eine aus einem Album. */
  async file(user: User, workspace: Workspace, id: string) {
    const file = await this.db
      .selectFrom('lt4MusicFiles as f')
      .select((eb) => ['f.userId', 'f.fileName', 'f.mimeType', 'f.fileSize', 'f.storagePath', this.inAlbum(eb).as('inAlbum')])
      .where('f.id', '=', id)
      .where('f.workspaceId', '=', workspace.id)
      .executeTakeFirst();
    if (!file || (file.userId !== user.id && !file.inAlbum)) throw new NotFoundException('File not found');
    return file;
  }

  /* ---------- intern ---------- */

  private toDto(
    user: User,
    l: ListRow & {
      id: string;
      title: string;
      artist: string;
      coverFileId: string | null;
      ownerName: string | null;
      trackCount: number | null;
      durationSec: number | null;
    },
  ) {
    return {
      id: l.id,
      type: l.type as MusicListType,
      title: l.title,
      artist: l.artist,
      cover: l.coverFileId ? `/api/music/files/${l.coverFileId}` : null,
      ownerName: l.ownerName,
      trackCount: l.trackCount ?? 0,
      durationSec: l.durationSec ?? 0,
      canEdit: canEditList(user, l),
    };
  }

  private async readable(user: User, workspaceId: string, id: string) {
    const list = await this.db
      .selectFrom('lt4MusicLists')
      .selectAll()
      .where('id', '=', id)
      .where('workspaceId', '=', workspaceId)
      .executeTakeFirst();
    // Fremde Playlisten gibt es für andere nicht
    if (!list || !canReadList(user, list)) throw new NotFoundException('List not found');
    return list;
  }

  private async editable(user: User, workspaceId: string, id: string) {
    const list = await this.readable(user, workspaceId, id);
    if (!canEditList(user, list)) throw new ForbiddenException();
    return list;
  }

  private async editableTrack(user: User, workspaceId: string, trackId: string) {
    const track = await this.db
      .selectFrom('lt4MusicTracks')
      .select(['id', 'listId', 'fileId'])
      .where('id', '=', trackId)
      .executeTakeFirst();
    if (!track) throw new NotFoundException('Track not found');
    await this.editable(user, workspaceId, track.listId);
    return track;
  }

  /** Prüft jeden gewünschten Titel; was die Person nicht öffnen darf, fällt weg. */
  private async resolve(user: User, workspace: Workspace, toAlbum: boolean, items: TrackInput[], copies: string[]) {
    const trackIds = items.flatMap((i) => i.trackId ?? []);
    const known = new Map(
      trackIds.length
        ? (
            await this.db
              .selectFrom('lt4MusicTracks as t')
              .innerJoin('lt4MusicLists as l', 'l.id', 't.listId')
              .select(['t.id', 't.fileId', 't.attachmentId', 't.streamUrl', 't.name', 't.artist', 't.durationSec'])
              .where('t.id', 'in', trackIds)
              .where('l.workspaceId', '=', workspace.id)
              .where((eb) => eb.or([eb('l.type', '=', 'album'), eb('l.userId', '=', user.id)]))
              .execute()
          ).map((t) => [t.id, t])
        : [],
    );
    const wanted = items.flatMap((i) => {
      const base = { name: cleanText(i.name, 300), artist: cleanText(i.artist, 300), durationSec: cleanDuration(i.durationSec) };
      if (i.trackId) return known.get(i.trackId) ?? [];
      return { ...base, fileId: null, attachmentId: i.attachmentId ?? null, streamUrl: gameSrc(i.game) ?? cleanStreamUrl(i.url) };
    });
    const visible = new Map(
      (await this.files.loadVisible(user, workspace.id, wanted.flatMap((w) => w.attachmentId ?? []))).map((f) => [f.id, f]),
    );

    const out: NewTrack[] = [];
    for (const w of wanted) {
      const base = { name: w.name, artist: w.artist, durationSec: w.durationSec };
      if (w.fileId) out.push({ ...base, fileId: w.fileId });
      else if (w.streamUrl) out.push({ ...base, name: w.name || (new URL(w.streamUrl).hostname || w.streamUrl), streamUrl: w.streamUrl });
      else {
        const f = w.attachmentId ? visible.get(w.attachmentId) : undefined;
        if (!f || f.kind !== 'audio' || f.status === 'trash') continue;
        const name = w.name || cleanText(f.fileName.replace(/\.[^.]+$/, ''), 300) || 'Titel';
        if (!toAlbum) out.push({ ...base, name, attachmentId: f.id });
        else {
          const fileId = await this.copyAttachment(user, workspace, f);
          copies.push(fileId);
          out.push({ ...base, name, fileId });
        }
      }
    }
    return out;
  }

  private newPath(workspaceId: string, ext: string) {
    return `${workspaceId}/lt4-music/${v7()}${ext}`;
  }

  private async copyAttachment(
    user: User,
    workspace: Workspace,
    f: { fileName: string; filePath: string; fileSize: string | number | null },
  ) {
    const ext = extname(f.fileName).toLowerCase();
    const mimeType = AUDIO_MIME[ext];
    if (!mimeType) throw new BadRequestException('Unsupported audio format');
    const storagePath = this.newPath(workspace.id, ext);
    await this.storage.copy(f.filePath, storagePath);
    return this.insertFile(user, workspace, { fileName: f.fileName, mimeType, fileSize: Number(f.fileSize ?? 0), storagePath });
  }

  private async store(user: User, workspace: Workspace, upload: MultipartFile, types: Record<string, string>, maxBytes: number) {
    const fileName = (sanitizeFileName(upload.filename || '') || 'datei').slice(-180);
    const ext = extname(fileName).toLowerCase();
    const mimeType = types[ext];
    if (!mimeType) {
      throw new BadRequestException(types === COVER_MIME ? 'Unsupported image format' : 'Unsupported audio format');
    }
    const storagePath = this.newPath(workspace.id, ext);
    let fileSize = 0;
    try {
      fileSize = await streamMultipartFile(upload, (s) => this.storage.uploadStream(storagePath, s), maxBytes);
      if (!fileSize) throw new BadRequestException('File is empty');
    } catch (err) {
      await this.deleteStored(storagePath);
      throw err;
    }
    return this.insertFile(user, workspace, { fileName, mimeType, fileSize, storagePath });
  }

  private async insertFile(
    user: User,
    workspace: Workspace,
    file: { fileName: string; mimeType: string; fileSize: number; storagePath: string },
  ) {
    try {
      const row = await this.db
        .insertInto('lt4MusicFiles')
        .values({ workspaceId: workspace.id, userId: user.id, ...file })
        .returning('id')
        .executeTakeFirstOrThrow();
      return row.id;
    } catch (err) {
      await this.deleteStored(file.storagePath);
      throw err;
    }
  }

  private async assertSpace(db: KyselyDB | KyselyTransaction, listId: string, add: number) {
    const { count } = await db
      .selectFrom('lt4MusicTracks')
      .select(sql<number>`count(*)::int`.as('count'))
      .where('listId', '=', listId)
      .executeTakeFirstOrThrow();
    if (count + add > MAX_LIST_TRACKS) throw new BadRequestException('This list is full (500 tracks)');
  }

  private async insert(listId: string, tracks: NewTrack[]) {
    await executeTx(this.db, async (trx) => {
      // Sperrt die Liste, damit zwei Uploads nicht dieselbe Position bekommen
      const list = await trx.selectFrom('lt4MusicLists').select('id').where('id', '=', listId).forUpdate().executeTakeFirst();
      if (!list) throw new NotFoundException('List not found');
      await this.assertSpace(trx, listId, tracks.length);
      const { last } = await trx
        .selectFrom('lt4MusicTracks')
        .select(sql<number>`coalesce(max(position), 0)`.as('last'))
        .where('listId', '=', listId)
        .executeTakeFirstOrThrow();
      await trx
        .insertInto('lt4MusicTracks')
        .values(tracks.map((t, i) => ({ listId, position: last + i + 1, ...t })))
        .execute();
    });
  }

  /** Liegt die Datei (Alias f) als Titel oder Bild in einem Album? */
  private inAlbum(_eb: unknown) {
    return sql<boolean>`(
      EXISTS (SELECT 1 FROM lt4_music_tracks t JOIN lt4_music_lists l ON l.id = t.list_id
              WHERE t.file_id = f.id AND l.type = 'album')
      OR EXISTS (SELECT 1 FROM lt4_music_lists l WHERE l.cover_file_id = f.id AND l.type = 'album')
    )`;
  }

  /**
   * Nach dem Entfernen: Dateien, die weder in einem Album noch in einer Playlist
   * der hochladenden Person liegen, werden gelöscht (auch aus fremden Playlisten).
   * Liegt sie nur noch bei der Person selbst, verschwindet sie bei allen anderen.
   */
  private async cleanup(ids: (string | null)[]) {
    const unique = [...new Set(ids.filter((id): id is string => !!id))];
    if (!unique.length) return;
    const own = sql`(
      EXISTS (SELECT 1 FROM lt4_music_tracks t JOIN lt4_music_lists l ON l.id = t.list_id
              WHERE t.file_id = f.id AND l.user_id = f.user_id)
      OR EXISTS (SELECT 1 FROM lt4_music_lists l WHERE l.cover_file_id = f.id AND l.user_id = f.user_id)
    )`;
    await sql`
      DELETE FROM lt4_music_tracks x USING lt4_music_files f, lt4_music_lists o
      WHERE x.file_id = f.id AND o.id = x.list_id AND f.id = ANY(${unique}::uuid[])
        AND o.user_id IS DISTINCT FROM f.user_id AND NOT ${this.inAlbum(null)}
    `.execute(this.db);
    const { rows } = await sql<{ storagePath: string }>`
      DELETE FROM lt4_music_files f
      WHERE f.id = ANY(${unique}::uuid[]) AND NOT ${this.inAlbum(null)} AND NOT ${own}
      RETURNING f.storage_path
    `.execute(this.db);
    for (const r of rows) await this.deleteStored(r.storagePath);
  }

  private async deleteStored(path: string) {
    await this.storage
      .delete(path)
      .catch((err) => this.logger.warn(`Musikdatei nicht gelöscht: ${(err as Error).message}`));
  }
}
