// LT4-Fork: Tests für den Voice-Chat (Vermittlung und STUN/TURN-Konfiguration).
import { createHmac } from 'crypto';
import { ForbiddenException } from '@nestjs/common';
import { CallService, isValidSignal, RECONNECT_MS, RING_MS } from './call.service';
import { applyMusic, cleanStreamUrl, parseRange } from './call-music';
import { gifKey } from './gif.service';
import { cleanRoom, mainRoom, Room } from './room.service';
import { cleanIceUrls, defaultStunUrls, iceConfig, invalidIceUrls } from './call-ice';
import { normalizeChatSettings } from './chat-settings';
import { cleanEmoji, cleanSoundName, looksLikeMp3, SoundService } from './sound.service';

const DIRECT = 'conv-direct';
const GROUP = 'conv-group';
const MEMBERS: Record<string, string[]> = {
  [DIRECT]: ['anna', 'ben'],
  [GROUP]: ['anna', 'ben', 'cem', 'dana'],
};
const offer = { description: { type: 'offer', sdp: 'v=0' } };

function setup(settings: Record<string, unknown> = {}) {
  const sent: { to: string[]; e: any }[] = [];
  const messages: any[] = [];
  const noAccess = new Set<string>();
  const rooms: Room[] = [
    mainRoom(GROUP),
    { id: 'bau', conversationId: GROUP, name: 'Bauteam', maxPeople: 2, afkMinutes: null },
    { id: 'afk', conversationId: GROUP, name: 'AFK', maxPeople: null, afkMinutes: 15 },
  ];
  const callable = jest.fn(async (_u: any, ids: string[]) => ids);
  const notifications = { incomingCall: jest.fn(async () => {}), settleCall: jest.fn(async () => {}) };
  const service = new CallService(
    {
      server: {
        to: (rooms: string[]) => ({ emit: (_n: string, e: any) => sent.push({ to: rooms, e }) }),
      },
    } as any,
    { findById: async (id: string) => ({ id, name: id, avatarUrl: null, workspaceId: 'w' }) } as any,
    { chatSettings: async () => normalizeChatSettings(settings), callable, assertCanUse: () => {} } as any,
    {
      access: async (user: any, id: string) => {
        if (noAccess.has(user.id) || !MEMBERS[id]?.includes(user.id)) throw new ForbiddenException();
        return { id, kind: id === DIRECT ? 'direct' : 'group', name: 'Team', role: user.id === 'anna' ? 'owner' : 'member' };
      },
      assertOwner: async (user: any) => {
        if (user.id !== 'anna') throw new ForbiddenException('Only the group owner can do this');
      },
      groupIds: async () => [GROUP],
      memberIds: async (id: string) => MEMBERS[id],
      insertMessage: async (...a: any[]) => void messages.push(a[5]),
    } as any,
    notifications as any,
    {
      list: async (id: string) => rooms.filter((r) => r.conversationId === id),
      get: async (_id: string, roomId: string) => rooms.find((r) => r.id === roomId),
    } as any,
  );
  const socket = (id: string) => ({ id, connected: true });
  const join = (user: string, conversationId: string, extra: any = {}, sock = `s-${user}`) =>
    service.join(user, 'w', socket(sock), { conversationId, ...extra });
  const to = (target: string, type: string) =>
    sent.filter((s) => s.to.includes(target) && s.e.type === type).map((s) => s.e);
  return { service, sent, messages, noAccess, callable, notifications, rooms, join, to };
}

const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

describe('CallService', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('rings, connects and stores the duration when one side hangs up', async () => {
    const h = setup();
    const a = await h.join('anna', DIRECT);
    expect(h.to('user-ben', 'ring')).toHaveLength(1);
    expect(h.to('user-anna', 'ring')).toHaveLength(0);
    expect(h.notifications.incomingCall).toHaveBeenCalledTimes(1);
    const b = await h.join('ben', DIRECT, { existingOnly: true });
    expect(b.call.participants.map((p) => p.userId)).toEqual(['anna', 'ben']);
    expect(h.to('user-ben', 'ringEnd')).toHaveLength(1);
    expect(h.notifications.settleCall).toHaveBeenCalledWith(DIRECT, false);

    h.service.signal('s-ben', a.peerId, offer);
    expect(h.to('s-anna', 'signal')).toEqual([expect.objectContaining({ from: b.peerId, data: offer })]);

    jest.advanceTimersByTime(65_000);
    h.service.leave('s-ben');
    await flush();
    expect(h.to('s-anna', 'left')).toEqual([expect.objectContaining({ reason: 'ended' })]);
    expect(h.messages).toEqual([
      expect.objectContaining({ event: 'call', outcome: 'ended', durationMs: 65_000, participants: 2 }),
    ]);
    expect(h.to('user-ben', 'call').pop()?.call).toBeNull();
  });

  it('counts unanswered and cancelled calls as missed', async () => {
    const h = setup();
    await h.join('anna', DIRECT);
    jest.advanceTimersByTime(RING_MS);
    await flush();
    expect(h.to('s-anna', 'left')[0].reason).toBe('missed');
    await h.join('anna', DIRECT);
    h.service.leave('s-anna');
    await flush();
    expect(h.messages.map((m) => m.outcome)).toEqual(['missed', 'missed']);
    expect(h.notifications.settleCall).toHaveBeenLastCalledWith(DIRECT, true);
  });

  it('ends a declined call; in groups declining only stops the ringing', async () => {
    const h = setup();
    await h.join('anna', DIRECT);
    await h.service.decline('ben', 'w', DIRECT);
    expect(h.to('s-anna', 'left')[0].reason).toBe('declined');
    await h.join('anna', GROUP);
    await h.service.decline('ben', 'w', GROUP);
    await flush();
    expect(h.to('s-anna', 'left')).toHaveLength(1);
    expect(h.to('user-ben', 'ringEnd')).toHaveLength(2);
  });

  it('refuses people who do not accept calls, outsiders, ended calls and switched-off calls', async () => {
    const h = setup();
    h.callable.mockResolvedValueOnce([]);
    await expect(h.join('anna', DIRECT)).rejects.toThrow('does not accept');
    await expect(h.join('cem', DIRECT)).rejects.toThrow(ForbiddenException);
    await expect(h.join('ben', DIRECT, { existingOnly: true })).rejects.toThrow('has ended');
    await expect(setup({ callsEnabled: false }).join('anna', GROUP)).rejects.toThrow('turned off');
    expect(h.to('user-ben', 'ring')).toHaveLength(0);
  });

  it('limits the group size, also when people join at the same time', async () => {
    const h = setup({ callMaxParticipants: 2 });
    const res = await Promise.allSettled(['anna', 'ben', 'cem'].map((u) => h.join(u, GROUP)));
    expect(res.map((r) => r.status).sort()).toEqual(['fulfilled', 'fulfilled', 'rejected']);
    expect(h.to('user-dana', 'ring')).toHaveLength(1);
  });

  it('keeps a person in one call and one tab only', async () => {
    const h = setup();
    await h.join('ben', GROUP);
    await h.join('anna', GROUP);
    const second = await h.join('anna', GROUP, {}, 's-anna-2');
    expect(h.to('s-anna', 'left')[0].reason).toBe('moved');
    expect(second.call.participants).toHaveLength(2);
    await h.join('anna', DIRECT, {}, 's-anna-3');
    await flush();
    expect(h.to('s-anna-2', 'left')[0].reason).toBe('moved');
    expect(h.to('user-ben', 'call').filter((e) => e.conversationId === GROUP).pop().call.participants).toHaveLength(1);
  });

  it('keeps the place for a short connection loss', async () => {
    const h = setup();
    await h.join('anna', DIRECT);
    await h.join('ben', DIRECT);
    h.service.onSocketGone('s-ben');
    await flush();
    expect(h.to('user-anna', 'call').pop().call.participants[1].lost).toBe(true);
    const back = await h.join('ben', DIRECT, { existingOnly: true }, 's-ben-2');
    expect(back.call.participants.map((p) => p.lost)).toEqual([false, false]);
    jest.advanceTimersByTime(RECONNECT_MS + 1);
    await flush();
    expect(h.messages).toHaveLength(0);
    h.service.onSocketGone('s-ben-2');
    jest.advanceTimersByTime(RECONNECT_MS + 1);
    await flush();
    expect(h.messages[0].outcome).toBe('ended');
  });

  it('removes people who lose access', async () => {
    const h = setup();
    for (const u of ['anna', 'ben', 'cem']) await h.join(u, GROUP);
    h.noAccess.add('ben');
    await h.service.recheck({ workspaceId: 'w' });
    await flush();
    expect(h.to('s-ben', 'left')[0].reason).toBe('noAccess');
    expect(h.to('user-anna', 'call').pop().call.participants.map((p: any) => p.userId)).toEqual(['anna', 'cem']);
  });

  it('only forwards valid signals inside the same call', async () => {
    const h = setup();
    const a = await h.join('anna', DIRECT);
    await h.join('cem', GROUP);
    expect(() => h.service.signal('s-cem', a.peerId, offer)).toThrow('Not in this call');
    expect(() => h.service.signal('s-anna', a.peerId, offer)).toThrow('Not in this call');
    const b = await h.join('ben', DIRECT);
    expect(() => h.service.signal('s-anna', b.peerId, { x: 1 })).toThrow('Invalid signal');
    expect(isValidSignal({ candidate: { candidate: '' } })).toBe(true);
    expect(isValidSignal({ description: { type: 'rollback' } })).toBe(false);
  });
});

describe('Räume und Moderation', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());
  const people = (h: ReturnType<typeof setup>, roomId: string) =>
    h.to('user-dana', 'call').filter((e) => e.roomId === roomId).pop()?.call?.participants.map((p: any) => p.userId) ?? [];
  const mod = (h: ReturnType<typeof setup>, action: string, extra: any = {}, by = 'anna') =>
    h.service.moderate(by, 'w', { conversationId: GROUP, action, ...extra });

  it('switches rooms, limits them and writes one entry when all rooms are empty', async () => {
    const h = setup();
    await h.join('anna', GROUP);
    await h.join('ben', GROUP, { roomId: 'bau' });
    // Hinweis nur beim ersten Raum
    expect(h.to('user-cem', 'ring')).toHaveLength(1);
    await h.join('anna', GROUP, { roomId: 'bau' });
    await flush();
    expect(h.to('s-anna', 'left')).toHaveLength(0);
    expect(people(h, 'bau')).toEqual(['ben', 'anna']);
    expect(people(h, GROUP)).toEqual([]);
    await expect(h.join('cem', GROUP, { roomId: 'bau' })).rejects.toThrow('full');
    await expect(h.join('cem', GROUP, { roomId: 'x' })).rejects.toThrow('Room not found');
    expect(h.messages).toHaveLength(0);
    h.service.leave('s-anna');
    h.service.leave('s-ben');
    await flush();
    expect(h.messages).toEqual([expect.objectContaining({ event: 'call', participants: 2 })]);
  });

  it('lets only the owner mute, move and remove people', async () => {
    const h = setup();
    await h.join('anna', GROUP);
    await h.join('ben', GROUP);
    await expect(mod(h, 'silence', { userId: 'anna' }, 'ben')).rejects.toThrow('Only the group owner');
    await expect(mod(h, 'silence', { userId: 'anna' })).rejects.toThrow('yourself');
    await h.service.setScreen('s-ben', 'w', true);
    await expect(h.service.setScreen('s-anna', 'w', true)).rejects.toThrow('already sharing');
    await mod(h, 'silence', { userId: 'ben' });
    await expect(h.service.setScreen('s-ben', 'w', true)).rejects.toThrow('muted you');
    // gilt auch im nächsten Raum
    const again = await h.join('ben', GROUP, { roomId: 'bau' });
    expect(again.call.participants[0]).toMatchObject({ silenced: true, screen: false });

    await mod(h, 'gather', { roomId: GROUP });
    expect(h.to('s-ben', 'move')).toEqual([expect.objectContaining({ roomId: GROUP })]);
    await h.join('cem', GROUP);
    await h.join('dana', GROUP);
    await expect(mod(h, 'gather', { roomId: 'bau' })).rejects.toThrow('not enough space');

    await mod(h, 'remove', { userId: 'ben' });
    expect(h.to('s-ben', 'left').pop()?.reason).toBe('removed');
    await expect(h.join('ben', GROUP)).rejects.toThrow('removed');
    jest.setSystemTime(Date.now() + 5 * 60_000 + 1);
    await h.join('ben', GROUP);
  });

  it('keeps the AFK room quiet and ends deleted rooms', async () => {
    const h = setup();
    const a = await h.join('anna', GROUP, { roomId: 'afk' });
    expect(a).toMatchObject({ soundboard: false, screenShare: false, musicTogether: false, call: { afk: true } });
    expect(h.to('user-ben', 'ring')).toHaveLength(0);
    await expect(h.service.setScreen('s-anna', 'w', true)).rejects.toThrow('AFK');
    h.rooms.pop();
    await h.service.roomsChanged(GROUP);
    expect(h.to('s-anna', 'left').pop()?.reason).toBe('roomDeleted');
    expect(h.to('user-ben', 'rooms')).toHaveLength(1);
  });

  it('raises hands and keeps screen sharing across a reconnect', async () => {
    const h = setup();
    await h.join('anna', GROUP);
    await h.join('ben', GROUP);
    h.service.setState('s-ben', { hand: true });
    await h.service.setScreen('s-ben', 'w', true);
    h.service.onSocketGone('s-ben');
    const b = await h.join('ben', GROUP, { existingOnly: true, screen: true }, 's-ben-2');
    expect(b.call.participants[1]).toMatchObject({ screen: true, hand: expect.any(Number) });
    await mod(h, 'lowerHand', { userId: 'ben' });
    await flush();
    expect(h.to('user-anna', 'call').pop().call.participants[1].hand).toBeNull();
    h.service.react('s-ben-2', '👍');
    expect(h.to('s-anna', 'reaction')).toHaveLength(1);
    expect(() => h.service.react('s-ben-2', '<b>')).toThrow('Unknown');
  });

  it('checks room input', () => {
    expect(cleanRoom({ name: '  A\n B ', maxPeople: 99, afkMinutes: -1 })).toEqual({ name: 'A B', maxPeople: 16, afkMinutes: 0 });
    expect(() => cleanRoom({ name: ' ' })).toThrow('name');
  });
});

describe('Gemeinsame Musik', () => {
  const track = (trackId: string, kind = 'file') => ({ trackId, kind }) as any;
  const list = () => ({ tracks: [track('a'), track('b'), track('r', 'stream')], index: 0, playing: true, pos: 0, at: 0 });

  it('moves on once per track and stops at the end', () => {
    const m = list();
    expect(applyMusic(m, { action: 'ended', trackId: 'a' }, 1000)).toBe(true);
    expect(applyMusic(m, { action: 'ended', trackId: 'a' }, 1001)).toBe(false);
    expect(m).toMatchObject({ index: 1, pos: 0, at: 1000 });
    applyMusic(m, { action: 'pause' }, 6000);
    expect(m).toMatchObject({ pos: 5, playing: false });
    applyMusic(m, { action: 'prev' }, 6000);
    expect(m).toMatchObject({ index: 1, pos: 0 });
    applyMusic(m, { action: 'play', trackId: 'r' }, 7000);
    expect(applyMusic(m, { action: 'seek', sec: 5 }, 7000)).toBe(false);
    applyMusic(m, { action: 'ended', trackId: 'r' }, 7000);
    expect(m).toMatchObject({ index: 0, playing: false });
  });

  it('removes tracks without losing the current one', () => {
    const m = { ...list(), index: 1 };
    applyMusic(m, { action: 'remove', trackId: 'a' }, 2000);
    expect(m).toMatchObject({ index: 0, at: 0, playing: true });
    applyMusic(m, { action: 'remove', trackId: 'b' }, 3000);
    expect(m).toMatchObject({ index: 0, at: 3000, playing: true });
    applyMusic(m, { action: 'remove', trackId: 'r' }, 4000);
    expect(m).toMatchObject({ tracks: [], playing: false });
  });

  it('checks addresses and ranges', () => {
    expect(cleanStreamUrl('https://radio.de/a.mp3')).toBe('https://radio.de/a.mp3');
    expect(cleanStreamUrl('javascript:alert(1)')).toBeNull();
    expect(cleanStreamUrl('https://u:p@radio.de/')).toBeNull();
    expect(parseRange('bytes=0-', 10)).toEqual({ start: 0, end: 9 });
    expect(parseRange('bytes=-3', 10)).toEqual({ start: 7, end: 9 });
    expect(parseRange('bytes=10-', 10)).toBe('invalid');
    expect(parseRange(undefined, 10)).toBeNull();
  });

  it('recognises the same GIF behind different addresses', () => {
    expect(gifKey('https://media1.giphy.com/media/v1.AAA/xyz/200.gif?cid=1')).toBe('giphy:xyz');
    expect(gifKey('https://media4.giphy.com/media/v1.BBB/xyz/200.gif')).toBe('giphy:xyz');
    expect(gifKey('https://static.klipy.com/a/b.gif?x=1')).toBe('static.klipy.com/a/b.gif');
  });
});

describe('Soundboard', () => {
  const board = (h: ReturnType<typeof setup>, settings: Record<string, unknown> = {}) =>
    new SoundService(
      {} as any,
      {} as any,
      { chatSettings: async () => normalizeChatSettings(settings) } as any,
      h.service,
    );

  it('sends a sound to everyone in the call and to nobody else', async () => {
    const h = setup();
    const a = await h.join('anna', GROUP);
    await h.join('ben', GROUP);
    await board(h).play('anna', 'w', 's-anna', 'b:airhorn');
    const [{ to, e }] = h.sent.filter((s) => s.e.type === 'sound');
    expect(to).toEqual(['s-anna', 's-ben']);
    expect(e).toMatchObject({ from: a.peerId, sound: { id: 'b:airhorn' } });
    await expect(board(h).play('cem', 'w', 's-cem', 'b:airhorn')).rejects.toThrow('Not in this call');
    await expect(board(h).play('anna', 'w', 's-anna', 'nope')).rejects.toThrow('Sound not found');
    expect(h.service.inSameCall('anna', 'ben')).toBe(true);
    expect(h.service.inSameCall('anna', 'cem')).toBe(false);
  });

  it('stops spamming and respects the admin switch', async () => {
    const h = setup();
    await h.join('anna', GROUP);
    await expect(
      board(h, { soundboardEnabled: false }).play('anna', 'w', 's-anna', 'b:airhorn'),
    ).rejects.toThrow('turned off');
    for (let i = 0; i < 7; i++) await board(h).play('anna', 'w', 's-anna', 'b:airhorn');
    await expect(board(h).play('anna', 'w', 's-anna', 'b:airhorn')).rejects.toThrow('Too many');
    jest.setSystemTime(Date.now() + 10_001);
    await board(h).play('anna', 'w', 's-anna', 'b:airhorn');
  });

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('checks uploads', () => {
    expect(looksLikeMp3(Buffer.from([0xff, 0xfb, 0x90, 0]))).toBe(true);
    expect(looksLikeMp3(Buffer.from('ID3\x04'))).toBe(true);
    expect(looksLikeMp3(Buffer.from('<html>'))).toBe(false);
    expect(cleanEmoji(' ⛏️ Minecraft')).toBe('⛏️');
    expect(cleanEmoji('<b>')).toBe('🔊');
    expect(cleanSoundName('  Hallo\n\tWelt  ')).toBe('Hallo Welt');
    expect([...cleanSoundName('x'.repeat(99))]).toHaveLength(24);
  });
});

describe('STUN/TURN', () => {
  it('accepts only STUN and TURN addresses', () => {
    expect(cleanIceUrls('stun:a.de:3478, https://x stun:a.de:3478', 'stun')).toBe('stun:a.de:3478');
    expect(invalidIceUrls('turn:a.de:3478?transport=tcp turns:[::1]:5349', 'turn')).toEqual([]);
    expect(invalidIceUrls('stun:a.de', 'turn')).toEqual(['stun:a.de']);
    expect(defaultStunUrls({ LT4_STUN_URLS: 'none' })).toBe('');
    expect(defaultStunUrls({})).toMatch(/^stun:/);
  });

  it('creates short-lived TURN credentials', () => {
    const s = { ...normalizeChatSettings({}), callTurnUrls: 'turn:t.de', callTurnSecret: 'geheim', callRelayOnly: true };
    const c = iceConfig(s, {}, 1_000_000);
    const turn = c.iceServers[1];
    expect(turn.username).toMatch(/^44200:[0-9a-f]{12}$/);
    expect(turn.credential).toBe(createHmac('sha1', 'geheim').update(turn.username!).digest('base64'));
    expect(c.iceTransportPolicy).toBe('relay');
    // Ohne TURN darf "nur über TURN" nicht alles blockieren
    expect(iceConfig({ ...s, callTurnSecret: '' }, {}).iceTransportPolicy).toBe('all');
  });

  it('does not store the default STUN server', () => {
    expect(normalizeChatSettings({ callStunUrls: defaultStunUrls() }).callStunUrls).toBeNull();
    expect(normalizeChatSettings({ callStunUrls: '' }).callStunUrls).toBe('');
  });
});
