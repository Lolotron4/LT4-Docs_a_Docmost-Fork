// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// WebSocket-Befehle des Voice-Chats. Nutzt dieselbe (angemeldete) Verbindung wie
// WsGateway: gleiche Optionen = derselbe Socket.io-Server.
import { HttpException, Logger } from '@nestjs/common';
import { OnGatewayDisconnect, SubscribeMessage, WebSocketGateway } from '@nestjs/websockets';
import { isUUID } from 'class-validator';
import { Socket } from 'socket.io';
import { CALL_WS_EVENT, CallService } from './call.service';
import { CallMusicService } from './call-music.service';
import { SoundService } from './sound.service';

type Reply = { ok: true; [k: string]: unknown } | { ok: false; error: string };

@WebSocketGateway({
  cors: { origin: '*' },
  transports: ['websocket'],
})
export class CallGateway implements OnGatewayDisconnect {
  private readonly logger = new Logger(CallGateway.name);

  constructor(
    private readonly calls: CallService,
    private readonly sounds: SoundService,
    private readonly music: CallMusicService,
  ) {}

  handleDisconnect(client: Socket) {
    this.calls.onSocketGone(client.id);
  }

  @SubscribeMessage(CALL_WS_EVENT)
  async handle(client: Socket, data: any): Promise<Reply> {
    try {
      await client.data.ready;
      const { userId, workspaceId } = client.data;
      if (!userId || !workspaceId) return { ok: false, error: 'Unauthorized' };
      switch (data?.op) {
        case 'join': {
          if (!isUUID(data.conversationId)) return { ok: false, error: 'Chat not found' };
          const res = await this.calls.join(userId, workspaceId, client, {
            conversationId: data.conversationId,
            roomId: isUUID(data.roomId) ? data.roomId : undefined,
            existingOnly: data.existingOnly === true,
            muted: data.muted === true,
            deafened: data.deafened === true,
            screen: data.screen === true,
          });
          return { ok: true, ...res };
        }
        case 'leave':
          this.calls.leave(client.id);
          return { ok: true };
        case 'decline':
          await this.calls.decline(userId, workspaceId, String(data.conversationId));
          return { ok: true };
        case 'signal':
          this.calls.signal(client.id, String(data.to), data.data);
          return { ok: true };
        case 'state':
          this.calls.setState(client.id, data);
          return { ok: true };
        case 'sound':
          await this.sounds.play(userId, workspaceId, client.id, String(data.id));
          return { ok: true };
        case 'react':
          this.calls.react(client.id, String(data.emoji));
          return { ok: true };
        case 'screen':
          await this.calls.setScreen(client.id, workspaceId, data.on === true);
          return { ok: true };
        case 'music':
          await this.music.command(userId, workspaceId, client.id, data);
          return { ok: true };
        case 'moderate':
          if (!isUUID(data.conversationId)) return { ok: false, error: 'Chat not found' };
          await this.calls.moderate(userId, workspaceId, data);
          return { ok: true };
        default:
          return { ok: false, error: 'Unknown command' };
      }
    } catch (err) {
      if (err instanceof HttpException) return { ok: false, error: err.message };
      this.logger.warn(`Call command failed: ${(err as Error).message}`);
      return { ok: false, error: 'Something went wrong' };
    }
  }
}
