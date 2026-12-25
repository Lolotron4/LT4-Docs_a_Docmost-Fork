// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Zusammen Musik hören: eine gemeinsame Wiedergabeliste pro Gespräch. Der Server
// kennt nur Liste, Titel und Stelle; abgespielt wird in jedem Browser selbst, darum
// stellt jede Person ihre eigene Lautstärke ein. Alle im Gespräch dürfen bedienen.
//
// Dateien: Wer sie hinzufügt, muss die Seite dazu sehen dürfen. Solange der Titel in
// der Liste steht, dürfen ihn alle im Gespräch laden (sonst niemand zusätzlich).
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { randomUUID } from 'crypto';
import { UserRepo } from '@docmost/db/repos/user/user.repo';
import { AttachmentRepo } from '@docmost/db/repos/attachment/attachment.repo';
import { User } from '@docmost/db/types/entity.types';
import { FileManagerService } from '../file-manager/file-manager.service';
import { FriendsService } from './friends.service';
import { CallService, CallTrack, musicDto } from './call.service';
import { applyMusic, cleanStreamUrl, seconds } from './call-music';

export const MAX_TRACKS = 200;
const MAX_ADD = 100;
const text = (v: unknown, max = 200) =>
  typeof v === 'string' ? [...v.replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, max).join('') : '';

@Injectable()
export class CallMusicService {
  constructor(
    private readonly calls: CallService,
    private readonly friends: FriendsService,
    private readonly users: UserRepo,
    private readonly files: FileManagerService,
    private readonly attachments: AttachmentRepo,
  ) {}

  async command(userId: string, workspaceId: string, socketId: string, data: any) {
    this.calls.limitMusic(userId);
    const settings = await this.friends.chatSettings(workspaceId);
    if (!settings.callMusicEnabled) throw new ForbiddenException('Listening together is turned off');
    const added = data.action === 'add' ? await this.prepare(userId, workspaceId, data.tracks, settings.callRelayOnly) : null;

    // Ab hier ohne await, damit sich zwei Befehle nicht überholen
    const found = this.calls.findBySocket(socketId);
    if (!found) throw new NotFoundException('Not in this call');
    const { call, p } = found;
    // "ended" kommt vom Browser selbst, nicht von einem Klick
    if (data.action !== 'ended') this.calls.assertCanShare(found);
    call.music ??= { tracks: [], index: 0, playing: false, pos: 0, at: Date.now() };
    const m = call.music;
    if (added) {
      if (m.tracks.length + added.length > MAX_TRACKS) throw new BadRequestException('The playlist is full');
      const idle = !m.tracks.length || data.now === true;
      m.tracks.push(...added.map((t) => ({ ...t, addedBy: p.name })));
      if (idle) applyMusic(m, { action: 'play', trackId: added[0].trackId });
    } else if (!m.tracks.length || !applyMusic(m, data)) {
      return;
    }
    this.calls.toCall(call, { type: 'music', music: musicDto(m) });
  }

  private async prepare(userId: string, workspaceId: string, raw: unknown, relayOnly: boolean): Promise<CallTrack[]> {
    const list = (Array.isArray(raw) ? raw : []).slice(0, MAX_ADD);
    const ids = list.map((t) => t?.attachmentId).filter((id) => isUUID(id));
    const user = await this.users.findById(userId, workspaceId);
    if (!user) throw new ForbiddenException();
    const rows = new Map((await this.files.loadVisible(user, workspaceId, ids)).map((f) => [f.id, f]));
    const tracks: CallTrack[] = [];
    let hidden = false;
    for (const t of list) {
      const base = { trackId: randomUUID(), artist: text(t?.artist), addedBy: null };
      if (t?.kind === 'stream') {
        const src = cleanStreamUrl(t.src);
        if (!src) continue;
        // Der Sender sähe die IP-Adresse aller, genau das soll "nur über TURN" verhindern
        if (relayOnly) throw new ForbiddenException('Web radio is not available while the TURN server hides IP addresses');
        const name = text(t.name) || new URL(src).hostname;
        tracks.push({ ...base, kind: 'stream', src, attachmentId: null, name, fileName: '', durationSec: 0 });
        continue;
      }
      const file = rows.get(t?.attachmentId);
      if (!file || file.kind !== 'audio' || file.status === 'trash') {
        hidden = true;
        continue;
      }
      const name = text(t.name) || file.fileName.replace(/\.[^.]+$/, '');
      tracks.push({ ...base, kind: 'file', src: '', attachmentId: file.id, name, fileName: file.fileName, durationSec: seconds(t.durationSec) });
    }
    if (!tracks.length) throw new BadRequestException(hidden ? 'File not found' : 'Nothing to play');
    return tracks;
  }

  /** Datei eines Titels, solange er im Gespräch der Person in der Liste steht. */
  async file(user: User, trackId: string) {
    this.friends.assertCanUse(user);
    const track = this.calls
      .callOfUser(user.id)
      ?.music?.tracks.find((t) => t.trackId === trackId && t.attachmentId);
    const file = track && (await this.attachments.findById(track.attachmentId!));
    if (!file || file.workspaceId !== user.workspaceId) throw new NotFoundException('File not found');
    return file;
  }
}
