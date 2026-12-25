// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Soundboard im Voice-Chat. Abgespielt wird bei jeder Person im eigenen Browser:
// der Server meldet nur, wer welchen Sound gedrückt hat (CallService.playSound).
// So lässt sich das Soundboard getrennt von den Stimmen stummschalten.
//
// - Eingebaute Sounds erzeugt der Browser selbst (Kennung "b:<name>").
// - Eigene Sounds gehören einer Person. Hören bzw. laden darf sie nur, wer gerade
//   mit ihr im selben Gespräch ist.
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { isUUID } from 'class-validator';
import { v7 } from 'uuid';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User } from '@docmost/db/types/entity.types';
import { StorageService } from '../../integrations/storage/storage.service';
import { FriendsService } from './friends.service';
import { CallService, CallSound } from './call.service';

export const MAX_SOUNDS = 30;
/** 10 Sekunden MP3 mit 128 kbit/s sind rund 160 KB. */
export const MAX_SOUND_BYTES = 400 * 1024;
export const MAX_SOUND_NAME = 24;
export const DEFAULT_SOUND_EMOJI = '🔊';
const BUILTIN = /^b:[a-z]{2,20}$/;

/** Beginnt die Datei wie eine MP3 (ID3-Kopf oder MPEG-Rahmen, Layer III)? */
export function looksLikeMp3(data: Buffer): boolean {
  if (data.length < 4) return false;
  if (data.toString('latin1', 0, 3) === 'ID3') return true;
  return data[0] === 0xff && (data[1] & 0xe6) === 0xe2;
}

/** Genau ein Emoji am Anfang, sonst das Standardzeichen. */
const EMOJI = new RegExp('^\\p{RGI_Emoji}', 'v');
export function cleanEmoji(raw: string): string {
  return raw.trim().match(EMOJI)?.[0] ?? DEFAULT_SOUND_EMOJI;
}

export function cleanSoundName(raw: string): string {
  return [...raw.replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, MAX_SOUND_NAME).join('').trim();
}

@Injectable()
export class SoundService {
  private readonly logger = new Logger(SoundService.name);

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly storage: StorageService,
    private readonly friends: FriendsService,
    private readonly calls: CallService,
  ) {}

  private async assertEnabled(workspaceId: string) {
    const s = await this.friends.chatSettings(workspaceId);
    if (!s.callsEnabled || !s.soundboardEnabled) {
      throw new ForbiddenException('The soundboard is turned off');
    }
  }

  async list(user: User) {
    this.friends.assertCanUse(user);
    const items = await this.db
      .selectFrom('lt4CallSounds')
      .select(['id', 'name', 'emoji'])
      .where('userId', '=', user.id)
      .where('workspaceId', '=', user.workspaceId)
      .orderBy('createdAt')
      .execute();
    return { items, max: MAX_SOUNDS };
  }

  async add(user: User, input: { name: string; emoji: string; data: Buffer }): Promise<CallSound> {
    this.friends.assertCanUse(user);
    await this.assertEnabled(user.workspaceId);
    const name = cleanSoundName(input.name);
    if (!name) throw new BadRequestException('Please enter a name');
    if (input.data.length > MAX_SOUND_BYTES) throw new BadRequestException('File too large');
    if (!looksLikeMp3(input.data)) throw new BadRequestException('Unsupported audio format');
    const { items } = await this.list(user);
    if (items.length >= MAX_SOUNDS) {
      throw new BadRequestException('Your soundboard is full. Delete a sound first.');
    }
    const storagePath = `${user.workspaceId}/lt4-sounds/${user.id}/${v7()}.mp3`;
    await this.storage.upload(storagePath, input.data);
    try {
      return await this.db
        .insertInto('lt4CallSounds')
        .values({
          workspaceId: user.workspaceId,
          userId: user.id,
          name,
          emoji: cleanEmoji(input.emoji),
          fileSize: input.data.length,
          storagePath,
        })
        .returning(['id', 'name', 'emoji'])
        .executeTakeFirstOrThrow();
    } catch (err) {
      await this.storage.delete(storagePath).catch(() => undefined);
      throw err;
    }
  }

  async remove(user: User, id: string) {
    const row = await this.db
      .deleteFrom('lt4CallSounds')
      .where('id', '=', id)
      .where('userId', '=', user.id)
      .where('workspaceId', '=', user.workspaceId)
      .returning('storagePath')
      .executeTakeFirst();
    if (!row) throw new NotFoundException('Sound not found');
    await this.storage
      .delete(row.storagePath)
      .catch((err) => this.logger.warn(`Sound file not deleted: ${(err as Error).message}`));
  }

  /** Datei zum Abspielen: eigene oder von jemandem im selben Gespräch. */
  async file(user: User, id: string): Promise<Buffer> {
    this.friends.assertCanUse(user);
    const row = await this.db
      .selectFrom('lt4CallSounds')
      .select(['userId', 'storagePath'])
      .where('id', '=', id)
      .where('workspaceId', '=', user.workspaceId)
      .executeTakeFirst();
    if (!row || (row.userId !== user.id && !this.calls.inSameCall(user.id, row.userId))) {
      throw new NotFoundException('Sound not found');
    }
    return this.storage.read(row.storagePath);
  }

  /** Knopf gedrückt: an alle im Gespräch melden. */
  async play(userId: string, workspaceId: string, socketId: string, id: string) {
    this.calls.limitSound(userId);
    await this.assertEnabled(workspaceId);
    if (BUILTIN.test(id)) {
      this.calls.playSound(socketId, { id });
      return;
    }
    const sound = isUUID(id)
      ? await this.db
          .selectFrom('lt4CallSounds')
          .select(['id', 'name', 'emoji'])
          .where('id', '=', id)
          .where('userId', '=', userId)
          .where('workspaceId', '=', workspaceId)
          .executeTakeFirst()
      : undefined;
    if (!sound) throw new NotFoundException('Sound not found');
    this.calls.playSound(socketId, sound);
  }
}
