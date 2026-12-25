// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Feste Sprachräume einer Gruppe. Jede Gruppe hat mindestens den ersten Raum; er
// trägt die ID der Gruppe und lässt sich nicht löschen (ohne Namen heißt er in der
// Oberfläche "Allgemein"). Wer gerade wo sitzt, weiß CallService.
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { MAX_CALL_PEOPLE } from './chat-settings';

export const MAX_ROOMS = 20;
export const MAX_ROOM_NAME = 40;
export const MAX_AFK_MINUTES = 240;

export interface Room {
  id: string;
  conversationId: string;
  /** null = erster Raum ohne eigenen Namen */
  name: string | null;
  maxPeople: number | null;
  /** null = normaler Raum, sonst AFK-Raum (0 = nur von Hand) */
  afkMinutes: number | null;
}

export interface RoomInput {
  id?: string;
  name: string;
  maxPeople?: number | null;
  afkMinutes?: number | null;
}

export function mainRoom(conversationId: string): Room {
  return { id: conversationId, conversationId, name: null, maxPeople: null, afkMinutes: null };
}

export function cleanRoom(input: RoomInput): Omit<Room, 'id' | 'conversationId'> & { name: string } {
  const name = [...input.name.replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, MAX_ROOM_NAME).join('').trim();
  if (!name) throw new BadRequestException('Please enter a name');
  const clamp = (n: number | null | undefined, min: number, max: number) =>
    typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : null;
  return {
    name,
    maxPeople: clamp(input.maxPeople, 1, MAX_CALL_PEOPLE),
    afkMinutes: clamp(input.afkMinutes, 0, MAX_AFK_MINUTES),
  };
}

@Injectable()
export class RoomService {
  constructor(@InjectKysely() private readonly db: KyselyDB) {}

  /** Räume mehrerer Gruppen, der erste Raum steht immer vorn und der AFK-Raum am Ende. */
  async listFor(conversationIds: string[]): Promise<Record<string, Room[]>> {
    const rows: Room[] = conversationIds.length
      ? await this.db
          .selectFrom('lt4CallRooms')
          .select(['id', 'conversationId', 'name', 'maxPeople', 'afkMinutes'])
          .where('conversationId', 'in', conversationIds)
          .orderBy('createdAt')
          .execute()
      : [];
    const rank = (r: Room) => (r.id === r.conversationId ? 0 : r.afkMinutes === null ? 1 : 2);
    return Object.fromEntries(
      conversationIds.map((id) => {
        const own = rows.filter((r) => r.conversationId === id);
        if (!own.some((r) => r.id === id)) own.push(mainRoom(id));
        return [id, own.sort((a, b) => rank(a) - rank(b))];
      }),
    );
  }

  async list(conversationId: string): Promise<Room[]> {
    return (await this.listFor([conversationId]))[conversationId];
  }

  async get(conversationId: string, roomId: string): Promise<Room> {
    const room = (await this.list(conversationId)).find((r) => r.id === roomId);
    if (!room) throw new NotFoundException('Room not found');
    return room;
  }

  async save(conversationId: string, input: RoomInput): Promise<Room> {
    const values = cleanRoom(input);
    const rooms = await this.list(conversationId);
    const main = input.id === conversationId;
    const old = rooms.find((r) => r.id === input.id);
    if (input.id && !old) throw new NotFoundException('Room not found');
    // Wer schon drin sitzt, müsste sonst mitten im Gespräch anders verbunden werden
    if (old && !main && (old.afkMinutes === null) !== (values.afkMinutes === null)) {
      throw new BadRequestException('A room cannot be turned into an AFK room or back');
    }
    if (!input.id && rooms.length >= MAX_ROOMS) throw new BadRequestException('This group has too many rooms');
    if (values.afkMinutes !== null) {
      if (main) throw new BadRequestException('The first room cannot be the AFK room');
      if (rooms.some((r) => r.afkMinutes !== null && r.id !== input.id)) {
        throw new BadRequestException('This group already has an AFK room');
      }
    }
    const saved = await this.db
      .insertInto('lt4CallRooms')
      .values({ ...values, conversationId, ...(input.id ? { id: input.id } : {}) })
      .onConflict((oc) => oc.column('id').doUpdateSet(values))
      .returning(['id', 'conversationId', 'name', 'maxPeople', 'afkMinutes'])
      .executeTakeFirstOrThrow();
    return saved;
  }

  async remove(conversationId: string, roomId: string) {
    if (roomId === conversationId) throw new BadRequestException('The first room cannot be deleted');
    const res = await this.db
      .deleteFrom('lt4CallRooms')
      .where('id', '=', roomId)
      .where('conversationId', '=', conversationId)
      .executeTakeFirst();
    if (!Number(res.numDeletedRows)) throw new NotFoundException('Room not found');
  }
}
