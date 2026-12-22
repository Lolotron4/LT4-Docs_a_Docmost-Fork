// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { NotFoundException } from '@nestjs/common';
import { canEditPage, findPageOrFail } from './page-guards';
import { cachedFor, TtlCache } from './ttl-cache';

describe('cachedFor', () => {
  afterEach(() => jest.useRealTimers());

  it('teilt sich gleichzeitige Berechnungen und rechnet nach Ablauf neu', async () => {
    jest.useFakeTimers();
    const cache: TtlCache<number> = new Map();
    let n = 0;
    const load = () => cachedFor(cache, 'a', 1000, async () => ++n);
    expect(await Promise.all([load(), load()])).toEqual([1, 1]);
    jest.advanceTimersByTime(999);
    expect(await load()).toBe(1);
    jest.advanceTimersByTime(1);
    expect(await load()).toBe(2);
  });

  it('merkt sich keine Fehler', async () => {
    const cache: TtlCache<number> = new Map();
    await expect(cachedFor(cache, 'a', 1000, () => Promise.reject(new Error('x')))).rejects.toThrow('x');
    expect(await cachedFor(cache, 'a', 1000, async () => 5)).toBe(5);
  });
});

describe('findPageOrFail', () => {
  const load = (page: any) =>
    findPageOrFail({ findById: async () => page } as any, 'p', { workspaceId: 'w1' });

  it('liefert Seiten des eigenen Workspace', async () => {
    expect(await load({ id: 'p', workspaceId: 'w1' })).toMatchObject({ id: 'p' });
  });

  it.each([
    ['unbekannte', undefined],
    ['gelöschte', { workspaceId: 'w1', deletedAt: new Date() }],
    ['fremde', { workspaceId: 'w2' }],
  ])('lehnt %s Seiten ab', async (_name, page) => {
    await expect(load(page)).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('canEditPage', () => {
  it('macht aus der Prüfung ein ja/nein', async () => {
    const access = (fn: () => Promise<any>) => ({ validateCanEdit: fn }) as any;
    expect(await canEditPage(access(async () => ({})), {} as any, {} as any)).toBe(true);
    expect(await canEditPage(access(() => Promise.reject(new Error())), {} as any, {} as any)).toBe(false);
  });
});
