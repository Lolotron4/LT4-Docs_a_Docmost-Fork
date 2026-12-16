// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Datei-Anhänge und Sprachnachrichten im Chat. Dateien liegen im normalen
// Speicher (lokal/S3) unter <workspace>/lt4-chat/<unterhaltung>/. Maximale
// Größe und Speicherdauer stellen Admins ein; abgelaufene Dateien löscht
// ChatService.cleanup().
import {
  BadRequestException,
  ForbiddenException,
  GoneException,
  Injectable,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User } from '@docmost/db/types/entity.types';
import { Transform } from 'node:stream';
import { extname } from 'node:path';
import { v7 } from 'uuid';
import { StorageService } from '../../integrations/storage/storage.service';
import { sanitizeFileName } from '../../common/helpers';
import { ChatService } from './chat.service';
import { FriendsService } from './friends.service';

export const VOICE_MIME = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/aac'];
/** Sprachnachrichten höchstens 10 Minuten */
export const VOICE_MAX_MS = 10 * 60_000;

/** Dateitypen, die der Browser direkt anzeigen darf (sonst Download). */
const INLINE_MIME = /^(image\/(png|jpeg|gif|webp|avif)|audio\/[\w.+-]+|video\/(mp4|webm|ogg)|application\/pdf)$/;

@Injectable()
export class ChatFilesService {
  private readonly logger = new Logger(ChatFilesService.name);

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly storage: StorageService,
    private readonly chat: ChatService,
    private readonly friends: FriendsService,
  ) {}

  /** Grenzen für den Upload, bevor die Datei gelesen wird. */
  async limits(user: User) {
    this.friends.assertCanUse(user);
    const s = await this.friends.chatSettings(user.workspaceId);
    return { maxBytes: s.maxFileSizeMb * 1024 * 1024, settings: s };
  }

  /**
   * Speichert die hochgeladene Datei und schickt sie als Nachricht.
   * `file` ist der @fastify/multipart-Eintrag.
   */
  async upload(user: User, file: any, maxBytes: number) {
    const field = (name: string) => {
      const v = file.fields?.[name]?.value;
      return typeof v === 'string' ? v : '';
    };
    const conversationId = field('conversationId');
    const kind = field('kind') === 'voice' ? 'voice' : 'file';
    const caption = field('caption');
    const durationMs = Math.max(0, Math.min(VOICE_MAX_MS, Number(field('durationMs')) || 0));
    if (!/^[0-9a-f-]{36}$/i.test(conversationId)) throw new BadRequestException('Invalid chat');

    const { settings } = await this.limits(user);
    if (kind === 'file' && !settings.filesEnabled) throw new ForbiddenException('File attachments are turned off');
    if (kind === 'voice' && !settings.voiceEnabled) throw new ForbiddenException('Voice messages are turned off');
    await this.chat.access(user, conversationId);
    this.chat.rateCheck(user.id);

    let mime = String(file.mimetype || 'application/octet-stream').split(';')[0].trim().toLowerCase();
    if (kind === 'voice' && !VOICE_MIME.includes(mime)) {
      throw new BadRequestException('Unsupported audio format');
    }
    if (!/^[\w.+-]+\/[\w.+-]+$/.test(mime)) mime = 'application/octet-stream';
    const rawName = String(file.filename || (kind === 'voice' ? 'sprachnachricht.webm' : 'datei'));
    const name = (sanitizeFileName(rawName) || 'datei').slice(0, 180);
    const ext = extname(name).toLowerCase().replace(/[^.\w]/g, '').slice(0, 10);
    const storagePath = `${user.workspaceId}/lt4-chat/${conversationId}/${v7()}${ext}`;

    // Größe mitzählen und hart begrenzen
    let size = 0;
    let tooLarge = false;
    const counter = new Transform({
      transform(chunk, _enc, cb) {
        size += chunk.length;
        if (size > maxBytes) {
          tooLarge = true;
          cb(new PayloadTooLargeException('File too large'));
          return;
        }
        cb(null, chunk);
      },
    });
    try {
      await this.storage.uploadStream(storagePath, file.file.pipe(counter));
    } catch (err) {
      await this.storage.delete(storagePath).catch(() => undefined);
      if (tooLarge || file.file?.truncated) throw new PayloadTooLargeException('File too large');
      this.logger.warn(`Chat upload failed: ${(err as Error).message}`);
      throw new BadRequestException('Upload failed');
    }
    if (tooLarge || file.file?.truncated) {
      await this.storage.delete(storagePath).catch(() => undefined);
      throw new PayloadTooLargeException('File too large');
    }
    if (!size) {
      await this.storage.delete(storagePath).catch(() => undefined);
      throw new BadRequestException('File is empty');
    }

    const row = await this.db
      .insertInto('lt4ChatFiles')
      .values({
        workspaceId: user.workspaceId,
        conversationId,
        uploaderId: user.id,
        fileName: name,
        mimeType: mime,
        fileSize: size,
        storagePath,
      })
      .returning(['id'])
      .executeTakeFirstOrThrow();
    return this.chat.sendFileMessage(
      user,
      conversationId,
      kind,
      { id: row.id, name, size, mime },
      caption,
      durationMs,
    );
  }

  /** Datei für ein Mitglied der Unterhaltung. */
  async get(user: User, fileId: string) {
    this.friends.assertCanUse(user);
    const f = await this.db
      .selectFrom('lt4ChatFiles')
      .selectAll()
      .where('id', '=', fileId)
      .where('workspaceId', '=', user.workspaceId)
      .executeTakeFirst();
    if (!f) throw new GoneException('This file has expired');
    await this.chat.access(user, f.conversationId).catch(() => {
      throw new NotFoundException();
    });
    return {
      storagePath: f.storagePath,
      fileName: f.fileName,
      mimeType: f.mimeType,
      fileSize: Number(f.fileSize),
      inline: INLINE_MIME.test(f.mimeType),
    };
  }

  readStream(path: string) {
    return this.storage.readStream(path);
  }

  readRangeStream(path: string, range: { start: number; end: number }) {
    return this.storage.readRangeStream(path, range);
  }
}
