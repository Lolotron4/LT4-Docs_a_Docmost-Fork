// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Redstone-Simulation in Spielticks (20 je Sekunde, 1 Redstone-Tick = 2 Spielticks).
 *
 * Verhalten nach der Java-Edition, neu geschrieben anhand der bekannten Regeln:
 * starke und schwache Versorgung, geplante Ticks mit Vorrang, Sperren von
 * Verstärkern, Quasi-Konnektivität der Kolben, Schieben über Schleim/Honig,
 * Beobachter-Impulse, Durchbrennen von Fackeln.
 */
import {
  decodeRsMap,
  RS_DIRS,
  RS_DOWN,
  RS_HORIZONTAL,
  RS_UP,
  RS_VEC,
  type RsBlock,
  type RsDir,
  type RsMap,
  type RsSize,
  rsConducts,
  rsOpposite,
  rsPos,
  rsRotateCw,
  rsSturdy,
  rsSupportDir,
} from './redstone-model';

export interface RsCell {
  t: string;
  d: RsDir;
  n: number;
  m: number;
  c: number;
  /** an / gedrückt / offen / leuchtet */
  on: boolean;
  /** Signalstärke (Staub, Komparator-Ausgang) */
  p: number;
  /** Kolben ausgefahren */
  ext: boolean;
  /** Verstärker gesperrt */
  lock: boolean;
  /** liegt gerade Strom an (Flankenerkennung) */
  pow: boolean;
  /** Fackel durchgebrannt */
  burnt: boolean;
  /** Bewegter Block: Inhalt, Fortschritt 0–1, ob ausfahrend, ob Teil des Kolbens */
  inner?: RsCell;
  prog?: number;
  lastProg?: number;
  extending?: boolean;
  source?: boolean;
}

interface Tick {
  i: number;
  t: string;
  at: number;
  prio: number;
  order: number;
}

export interface RsSound {
  i: number;
  note: number;
  /** Klangfarbe nach dem Block darunter */
  tone: 'harp' | 'bass' | 'click' | 'bell';
}

const PUSH_LIMIT = 12;
const UPDATE_LIMIT = 200_000;
const DIODES = new Set(['repeater', 'comparator']);
const FRAGILE = new Set(['dust', 'torch', 'repeater', 'comparator', 'lever', 'button', 'plate', 'door']);

export function rsMakeCell(b: RsBlock): RsCell {
  return {
    t: b.t,
    d: b.d ?? 2,
    n: b.n ?? 0,
    m: b.m ?? 0,
    c: b.c ?? 0,
    on: b.t === 'torch' || (b.t === 'lever' && !!b.s),
    p: 0,
    ext: false,
    lock: false,
    pow: false,
    burnt: false,
  };
}

export class RedstoneSim {
  readonly size: RsSize;
  readonly cells: (RsCell | null)[];
  time = 0;
  /** Zählt bei jeder sichtbaren Änderung hoch */
  revision = 0;
  /** Zu viele Änderungen in einem Tick: Simulation angehalten */
  overload = false;
  sounds: RsSound[] = [];
  private ticks = new Map<string, Tick>();
  private running = new Set<string>();
  private order = 0;
  private queue: number[] = [];
  private draining = false;
  private updates = 0;
  private events: { i: number; type: 0 | 1 | 2; d: RsDir }[] = [];
  private moving = new Set<number>();
  private torchLog = new Map<number, number[]>();

  constructor(blocks: RsMap | string, size: RsSize) {
    this.size = size;
    this.cells = new Array(size.w * size.h * size.l).fill(null);
    const map = typeof blocks === 'string' ? decodeRsMap(blocks, size) : blocks;
    for (const [key, b] of map) {
      const i = this.idx(...rsPos(key));
      if (i >= 0) this.cells[i] = rsMakeCell(b);
    }
    this.updates = 0;
    for (let i = 0; i < this.cells.length; i++) if (this.cells[i]) this.notify(i);
    this.drain();
  }

  // ---- Raster ------------------------------------------------------------

  idx(x: number, y: number, z: number): number {
    const { w, h, l } = this.size;
    return x < 0 || y < 0 || z < 0 || x >= w || y >= h || z >= l ? -1 : x + w * (z + l * y);
  }

  pos(i: number): [number, number, number] {
    const { w, l } = this.size;
    return [i % w, Math.floor(i / (w * l)), Math.floor(i / w) % l];
  }

  at(x: number, y: number, z: number): RsCell | null {
    const i = this.idx(x, y, z);
    return i < 0 ? null : this.cells[i];
  }

  /** Nachbar in Richtung d, -1 außerhalb */
  step(i: number, d: RsDir, times = 1): number {
    if (i < 0) return -1;
    const [x, y, z] = this.pos(i);
    const v = RS_VEC[d];
    return this.idx(x + v[0] * times, y + v[1] * times, z + v[2] * times);
  }

  private cell(i: number): RsCell | null {
    return i < 0 ? null : this.cells[i];
  }

  private conducts(i: number): boolean {
    const c = this.cell(i);
    return !!c && rsConducts(c.t);
  }

  private sturdy(i: number, face: RsDir): boolean {
    const c = this.cell(i);
    if (!c) return false;
    if (c.t === 'piston' && c.ext) return face === rsOpposite(c.d);
    return rsSturdy(c.t);
  }

  private supported(i: number, c: RsCell): boolean {
    const s = rsSupportDir(c);
    if (s === null) return true;
    const [, y] = this.pos(i);
    if (c.t === 'door') {
      const other = this.cell(this.step(i, c.m ? RS_DOWN : RS_UP));
      if (other?.t !== 'door' || other.m === c.m) return false;
      if (c.m) return true;
    }
    if (s === RS_DOWN && y === 0) return true;
    return this.sturdy(this.step(i, s), rsOpposite(s));
  }

  // ---- Strom -------------------------------------------------------------

  /** Verbindungen des Staubs: 0 keine, 1 Seite, 2 Seite und Wand hoch (Reihenfolge Nord, Süd, West, Ost) */
  dustSides(i: number): [number, number, number, number] {
    const self = this.cell(i);
    const upFree = !this.conducts(this.step(i, RS_UP));
    const out = RS_HORIZONTAL.map((d) => {
      const n = this.step(i, d);
      const nc = this.cell(n);
      if (upFree && nc && this.sturdy(n, RS_UP) && this.cell(this.step(n, RS_UP))?.t === 'dust') return 2;
      if (nc && this.dustConnects(nc, d)) return 1;
      if (!this.conducts(n) && this.cell(this.step(n, RS_DOWN))?.t === 'dust') return 1;
      return 0;
    }) as [number, number, number, number];
    const [n, s, w, e] = out;
    if (!n && !s && !w && !e && self?.m) return out;
    if (!n && !s) {
      if (!w) out[2] = 1;
      if (!e) out[3] = 1;
    }
    if (!w && !e) {
      if (!n) out[0] = 1;
      if (!s) out[1] = 1;
    }
    return out;
  }

  private dustConnects(c: RsCell, d: RsDir): boolean {
    switch (c.t) {
      case 'dust':
      case 'torch':
      case 'lever':
      case 'button':
      case 'plate':
      case 'rsblock':
      case 'comparator':
        return true;
      case 'repeater':
        return c.d >> 1 === d >> 1;
      case 'observer':
        return c.d === d;
      default:
        return false;
    }
  }

  /** Schwaches Signal, das Block i durch seine Seite `out` abgibt */
  private weak(i: number, out: RsDir, dust: boolean): number {
    const c = this.cell(i);
    if (!c) return 0;
    switch (c.t) {
      case 'dust':
        if (!dust || !c.p || out === RS_UP) return 0;
        if (out === RS_DOWN) return c.p;
        return this.dustSides(i)[out - 2] ? c.p : 0;
      case 'torch':
        return c.on && out !== c.d ? 15 : 0;
      case 'lever':
      case 'button':
      case 'plate':
        return c.on ? 15 : 0;
      case 'rsblock':
        return 15;
      case 'repeater':
        return c.on && out === c.d ? 15 : 0;
      case 'comparator':
        return c.on && out === c.d ? c.p : 0;
      case 'observer':
        return c.on && out === rsOpposite(c.d) ? 15 : 0;
      default:
        return 0;
    }
  }

  /** Starkes Signal: macht einen festen Block selbst zur Quelle */
  private strong(i: number, out: RsDir, dust: boolean): number {
    const c = this.cell(i);
    if (!c) return 0;
    switch (c.t) {
      case 'torch':
        return c.on && out === RS_UP ? 15 : 0;
      case 'lever':
      case 'button':
        return c.on && out === c.d ? 15 : 0;
      case 'plate':
        return c.on && out === RS_DOWN ? 15 : 0;
      case 'dust':
      case 'repeater':
      case 'comparator':
      case 'observer':
        return this.weak(i, out, dust);
      default:
        return 0;
    }
  }

  private directTo(i: number, dust: boolean): number {
    let best = 0;
    for (const d of RS_DIRS) {
      best = Math.max(best, this.strong(this.step(i, d), rsOpposite(d), dust));
      if (best >= 15) return 15;
    }
    return best;
  }

  /** Signal, das an i aus Richtung d ankommt */
  private signal(i: number, d: RsDir, dust = true): number {
    const n = this.step(i, d);
    if (n < 0) return 0;
    const w = this.weak(n, rsOpposite(d), dust);
    return this.conducts(n) ? Math.max(w, this.directTo(n, dust)) : w;
  }

  private bestSignal(i: number, dust = true): number {
    let best = 0;
    for (const d of RS_DIRS) {
      best = Math.max(best, this.signal(i, d, dust));
      if (best >= 15) break;
    }
    return best;
  }

  /** Signalstärke für die Anzeige (Info-Zeile) */
  level(i: number): number {
    const c = this.cell(i);
    if (!c) return 0;
    if (c.t === 'dust') return c.p;
    if (c.t === 'comparator') return c.on ? c.p : 0;
    if (c.t === 'rsblock') return 15;
    if (['torch', 'lever', 'button', 'plate', 'repeater', 'observer'].includes(c.t)) return c.on ? 15 : 0;
    return this.bestSignal(i);
  }

  // ---- Änderungen melden ---------------------------------------------------

  private notify(i: number) {
    if (i >= 0) this.queue.push(i);
  }

  private notifyAround(i: number, except?: RsDir) {
    if (i < 0) return;
    for (const d of RS_DIRS) if (d !== except) this.notify(this.step(i, d));
  }

  private notifyFar(i: number) {
    this.notifyAround(i);
    for (const d of RS_DIRS) this.notifyAround(this.step(i, d));
  }

  /** Sichtbare Zustandsänderung: Beobachter, die hinschauen, lösen aus */
  private changed(i: number) {
    this.revision++;
    for (const d of RS_DIRS) {
      const n = this.step(i, d);
      const c = this.cell(n);
      if (c?.t === 'observer' && c.d === rsOpposite(d)) this.trigger(n, c);
    }
  }

  private trigger(i: number, c: RsCell) {
    if (!c.on) this.schedule(i, c.t, 2, 0);
  }

  private emitterChanged(i: number, c: RsCell) {
    this.changed(i);
    switch (c.t) {
      case 'repeater':
      case 'comparator': {
        const f = this.step(i, c.d);
        this.notify(f);
        this.notifyAround(f, rsOpposite(c.d));
        break;
      }
      case 'observer': {
        const f = this.step(i, rsOpposite(c.d));
        this.notify(f);
        this.notifyAround(f, c.d);
        break;
      }
      case 'lever':
      case 'button':
        this.notifyAround(i);
        this.notifyAround(this.step(i, c.d));
        break;
      case 'plate':
        this.notifyAround(i);
        this.notifyAround(this.step(i, RS_DOWN));
        break;
      default:
        this.notifyFar(i);
    }
  }

  private setCell(i: number, c: RsCell | null) {
    if (i < 0) return;
    const old = this.cells[i];
    this.cells[i] = c;
    this.moving.delete(i);
    if (c?.t === 'moving') this.moving.add(i);
    if (old && old.t !== c?.t) this.ticks.delete(`${i}|${old.t}`);
    this.changed(i);
    this.notify(i);
    this.notifyAround(i);
    if (old && FRAGILE.has(old.t)) this.notifyFar(i);
    if (old?.t === 'observer' || (c && FRAGILE.has(c.t)) || c?.t === 'observer') this.notifyFar(i);
    // Staub in der Nähe kann neue Verbindungen haben und dadurch anders abgeben
    for (const d of RS_HORIZONTAL) {
      const n = this.step(i, d);
      for (const p of [n, this.step(n, RS_UP), this.step(n, RS_DOWN)])
        if (this.cell(p)?.t === 'dust') {
          this.notify(p);
          this.notifyFar(p);
        }
    }
    const below = this.step(i, RS_DOWN);
    if (this.cell(below)?.t === 'dust') this.notifyFar(below);
  }

  private drain() {
    if (this.draining) return;
    this.draining = true;
    let head = 0;
    while (head < this.queue.length) {
      if (++this.updates > UPDATE_LIMIT) {
        this.overload = true;
        break;
      }
      this.neighborChanged(this.queue[head++]);
      if (head > 4096) {
        this.queue.splice(0, head);
        head = 0;
      }
    }
    this.queue.length = 0;
    this.draining = false;
  }

  private neighborChanged(i: number) {
    const c = this.cells[i];
    if (!c) return;
    if (!this.supported(i, c)) {
      this.setCell(i, null);
      return;
    }
    switch (c.t) {
      case 'dust':
        this.updateDust(i, c);
        break;
      case 'torch':
        if (c.on === this.torchInput(i, c) && !this.runsNow(i, c)) this.schedule(i, c.t, 2, 0);
        break;
      case 'repeater': {
        const lock = this.sideSignal(i, c, true) > 0;
        if (lock !== c.lock) {
          c.lock = lock;
          this.changed(i);
        }
        if (!lock && c.on !== this.diodeInput(i, c) > 0 && !this.runsNow(i, c))
          this.schedule(i, c.t, Math.max(1, c.n) * 2, this.facesDiode(i, c) ? -3 : c.on ? -2 : -1);
        break;
      }
      case 'comparator': {
        const out = this.comparatorOutput(i, c);
        if ((out !== c.p || c.on !== out > 0) && !this.runsNow(i, c))
          this.schedule(i, c.t, 2, this.facesDiode(i, c) ? -1 : 0);
        break;
      }
      case 'lamp': {
        const on = this.bestSignal(i) > 0;
        if (on === c.on) break;
        if (on) {
          c.on = true;
          this.changed(i);
        } else this.schedule(i, c.t, 4, 0);
        break;
      }
      case 'bulb': {
        const on = this.bestSignal(i) > 0;
        if (on === c.pow) break;
        c.pow = on;
        if (on) c.on = !c.on;
        this.changed(i);
        this.notifyFar(i);
        break;
      }
      case 'note': {
        const on = this.bestSignal(i) > 0;
        if (on === c.pow) break;
        c.pow = on;
        this.changed(i);
        if (on) this.playNote(i, c);
        break;
      }
      case 'trapdoor': {
        const on = this.bestSignal(i) > 0;
        if (on === c.on) break;
        c.on = on;
        this.changed(i);
        break;
      }
      case 'door': {
        const o = this.step(i, c.m ? RS_DOWN : RS_UP);
        const on = this.bestSignal(i) > 0 || this.bestSignal(o) > 0;
        if (on === c.on) break;
        c.on = on;
        const oc = this.cell(o);
        if (oc?.t === 'door') oc.on = on;
        this.changed(i);
        this.changed(o);
        break;
      }
      case 'piston':
        this.checkPiston(i, c);
        break;
      default:
    }
  }

  private playNote(i: number, c: RsCell) {
    if (this.cell(this.step(i, RS_UP))) return;
    const under = this.cell(this.step(i, RS_DOWN));
    const tone =
      under?.t === 'solid' && under.c === 1 ? 'bass' : under?.t === 'glass' ? 'click' : under?.t === 'rsblock' ? 'bell' : 'harp';
    this.sounds.push({ i, note: c.n, tone });
  }

  // ---- Staub ---------------------------------------------------------------

  /** Alle Stellen, von denen Staub Strom bekommen oder an die er ihn geben kann */
  private dustLinks(i: number): number[] {
    const out: number[] = [];
    for (const d of RS_HORIZONTAL) {
      const n = this.step(i, d);
      for (const p of [n, this.step(n, RS_UP), this.step(n, RS_DOWN)]) if (this.cell(p)?.t === 'dust') out.push(p);
    }
    return out;
  }

  /** Staubzellen, die Strom an i abgeben */
  private dustFeeders(i: number): number[] {
    const out: number[] = [];
    const roof = this.conducts(this.step(i, RS_UP));
    for (const d of RS_HORIZONTAL) {
      const n = this.step(i, d);
      if (n < 0) continue;
      if (this.cell(n)?.t === 'dust') out.push(n);
      if (this.conducts(n)) {
        const up = this.step(n, RS_UP);
        if (!roof && this.cell(up)?.t === 'dust') out.push(up);
      } else {
        const down = this.step(n, RS_DOWN);
        if (this.cell(down)?.t === 'dust') out.push(down);
      }
    }
    return out;
  }

  private updateDust(i: number, c: RsCell) {
    let want = this.bestSignal(i, false);
    if (want < 15) for (const f of this.dustFeeders(i)) want = Math.max(want, this.cells[f]!.p - 1);
    if (want === c.p) return;

    // Ganzes zusammenhängendes Netz auf einmal berechnen
    const net = [i];
    const seen = new Set(net);
    const feeds = new Map<number, number[]>();
    const power = new Map<number, number>();
    const buckets: number[][] = Array.from({ length: 16 }, () => []);
    for (let k = 0; k < net.length; k++) {
      const p = net[k];
      for (const l of this.dustLinks(p))
        if (!seen.has(l)) {
          seen.add(l);
          net.push(l);
        }
      for (const f of this.dustFeeders(p)) {
        const list = feeds.get(f);
        if (list) list.push(p);
        else feeds.set(f, [p]);
      }
      const s = this.bestSignal(p, false);
      power.set(p, s);
      buckets[s].push(p);
    }
    for (let lvl = 15; lvl > 1; lvl--)
      for (const p of buckets[lvl]) {
        if (power.get(p) !== lvl) continue;
        for (const q of feeds.get(p) ?? [])
          if (power.get(q)! < lvl - 1) {
            power.set(q, lvl - 1);
            buckets[lvl - 1].push(q);
          }
      }
    const diff = net.filter((p) => this.cells[p]!.p !== power.get(p));
    for (const p of diff) this.cells[p]!.p = power.get(p)!;
    for (const p of diff) {
      this.changed(p);
      this.notifyFar(p);
    }
  }

  // ---- Fackel, Verstärker, Komparator ----------------------------------------

  private torchInput(i: number, c: RsCell): boolean {
    return this.signal(i, c.d) > 0;
  }

  private diodeInput(i: number, c: RsCell): number {
    const back = rsOpposite(c.d);
    const s = this.signal(i, back);
    const rear = this.cell(this.step(i, back));
    return rear?.t === 'dust' ? Math.max(s, rear.p) : s;
  }

  private sideSignal(i: number, c: RsCell, diodesOnly: boolean): number {
    let best = 0;
    const cw = rsRotateCw(c.d);
    for (const d of [cw, rsOpposite(cw)]) {
      const n = this.step(i, d);
      const nc = this.cell(n);
      if (!nc) continue;
      if (diodesOnly && !DIODES.has(nc.t)) continue;
      if (nc.t === 'rsblock') best = 15;
      else if (nc.t === 'dust') best = Math.max(best, nc.p);
      else best = Math.max(best, this.strong(n, rsOpposite(d), true));
    }
    return best;
  }

  private facesDiode(i: number, c: RsCell): boolean {
    const f = this.cell(this.step(i, c.d));
    return !!f && DIODES.has(f.t) && f.d !== rsOpposite(c.d);
  }

  private analog(i: number): number | null {
    const c = this.cell(i);
    if (c?.t === 'barrel') return c.n;
    if (c?.t === 'bulb') return c.on ? 15 : 0;
    return null;
  }

  private comparatorOutput(i: number, c: RsCell): number {
    const back = rsOpposite(c.d);
    const r = this.step(i, back);
    let rear = this.diodeInput(i, c);
    const direct = this.analog(r);
    if (direct !== null) rear = direct;
    else if (rear < 15 && this.conducts(r)) {
      const behind = this.analog(this.step(r, back));
      if (behind !== null) rear = behind;
    }
    const side = this.sideSignal(i, c, false);
    if (c.m) return Math.max(0, rear - side);
    return side > rear ? 0 : rear;
  }

  // ---- Kolben --------------------------------------------------------------

  private pistonPowered(i: number, d: RsDir): boolean {
    for (const s of RS_DIRS) if (s !== d && this.signal(i, s) > 0) return true;
    // Quasi-Konnektivität: auch Strom, der den Block darüber versorgen würde
    const up = this.step(i, RS_UP);
    if (up >= 0) for (const s of RS_DIRS) if (s !== RS_DOWN && this.signal(up, s) > 0) return true;
    return false;
  }

  private checkPiston(i: number, c: RsCell) {
    const on = this.pistonPowered(i, c.d);
    if (on && !c.ext) {
      if (this.resolve(i, c.d, true)) this.addEvent(i, 0, c.d);
    } else if (!on && c.ext) {
      const f2 = this.cell(this.step(i, c.d, 2));
      const early = f2?.t === 'moving' && f2.d === c.d && f2.extending && (f2.prog ?? 0) < 0.75;
      this.addEvent(i, early ? 2 : 1, c.d);
    }
  }

  private addEvent(i: number, type: 0 | 1 | 2, d: RsDir) {
    if (!this.events.some((e) => e.i === i && e.type === type && e.d === d)) this.events.push({ i, type, d });
  }

  private runEvent(e: { i: number; type: 0 | 1 | 2; d: RsDir }) {
    const c = this.cell(e.i);
    if (c?.t !== 'piston' || c.d !== e.d) return;
    const on = this.pistonPowered(e.i, c.d);
    if (on && e.type !== 0) return;
    if (!on && e.type === 0) return;
    const front = this.step(e.i, c.d);
    if (e.type === 0) {
      if (c.ext) return;
      if (this.move(e.i, c, true)) {
        c.ext = true;
        this.changed(e.i);
        this.notifyAround(e.i);
      }
      return;
    }
    if (!c.ext) return;
    if (this.cell(front)?.t === 'moving') this.finish(front);
    const base: RsCell = { ...c, ext: false };
    this.setCell(e.i, this.movingCell(base, c.d, false, true));
    if (c.m) {
      const two = this.step(e.i, c.d, 2);
      const tc = this.cell(two);
      let dropped = false;
      if (tc?.t === 'moving' && tc.d === c.d && tc.extending) {
        this.finish(two);
        dropped = true;
      }
      const t2 = this.cell(two);
      if (!dropped && e.type === 1 && t2 && !FRAGILE.has(t2.t) && this.pushable(two, rsOpposite(c.d), false)) {
        this.move(e.i, c, false);
        return;
      }
    }
    if (this.cell(front)?.t === 'head') this.setCell(front, null);
  }

  private movingCell(inner: RsCell, d: RsDir, extending: boolean, source: boolean): RsCell {
    return {
      t: 'moving',
      d,
      n: 0,
      m: 0,
      c: 0,
      on: false,
      p: 0,
      ext: false,
      lock: false,
      pow: false,
      burnt: false,
      inner,
      prog: 0,
      lastProg: 0,
      extending,
      source,
    };
  }

  private pushable(i: number, dir: RsDir, allowBreak: boolean): boolean {
    if (i < 0) return false;
    const c = this.cells[i];
    if (!c) return true;
    if (this.step(i, dir) < 0 && !FRAGILE.has(c.t)) return false;
    if (c.t === 'obsidian' || c.t === 'barrel' || c.t === 'moving' || c.t === 'head') return false;
    if (c.t === 'piston') return !c.ext;
    if (FRAGILE.has(c.t)) return allowBreak;
    return true;
  }

  private sticks(a: RsCell | null, b: RsCell | null): boolean {
    if (!a || !b) return false;
    if ((a.t === 'slime' && b.t === 'honey') || (a.t === 'honey' && b.t === 'slime')) return false;
    return a.t === 'slime' || a.t === 'honey' || b.t === 'slime' || b.t === 'honey';
  }

  /** Welche Blöcke bewegt werden (Reihenfolge) und welche abfallen; null = blockiert */
  private resolve(i: number, facing: RsDir, extending: boolean): { push: number[]; destroy: number[] } | null {
    const dir = extending ? facing : rsOpposite(facing);
    const start = this.step(i, facing, extending ? 1 : 2);
    const push: number[] = [];
    const destroy: number[] = [];
    const isSticky = (p: number) => ['slime', 'honey'].includes(this.cell(p)?.t ?? '');
    const back = rsOpposite(dir);

    const branches = (p: number): boolean => {
      for (const d of RS_DIRS) {
        if (d >> 1 === dir >> 1) continue;
        const n = this.step(p, d);
        if (this.sticks(this.cell(n), this.cell(p)) && !line(n)) return false;
      }
      return true;
    };
    const line = (origin: number): boolean => {
      if (!this.cell(origin) || !this.pushable(origin, dir, false)) return true;
      if (origin === i || push.includes(origin)) return true;
      let count = 1;
      if (count + push.length > PUSH_LIMIT) return false;
      while (isSticky(this.step(origin, back, count - 1))) {
        const prev = this.cell(this.step(origin, back, count - 1));
        const q = this.step(origin, back, count);
        if (!this.cell(q) || !this.sticks(prev, this.cell(q)) || !this.pushable(q, dir, false) || q === i) break;
        if (++count + push.length > PUSH_LIMIT) return false;
      }
      let added = 0;
      for (let k = count - 1; k >= 0; k--) {
        push.push(this.step(origin, back, k));
        added++;
      }
      for (let k = 1; ; k++) {
        const q = this.step(origin, dir, k);
        const hit = push.indexOf(q);
        if (q >= 0 && hit >= 0) {
          const tail = push.splice(push.length - added, added);
          push.splice(hit, 0, ...tail);
          for (let j = 0; j <= hit + added && j < push.length; j++)
            if (isSticky(push[j]) && !branches(push[j])) return false;
          return true;
        }
        if (q < 0) return false;
        const qc = this.cell(q);
        if (!qc) return true;
        if (q === i || !this.pushable(q, dir, true)) return false;
        if (FRAGILE.has(qc.t)) {
          destroy.push(q);
          return true;
        }
        if (push.length >= PUSH_LIMIT) return false;
        push.push(q);
        added++;
      }
    };

    if (start < 0) return null;
    const sc = this.cell(start);
    if (sc && FRAGILE.has(sc.t)) return extending ? { push, destroy: [start] } : null;
    if (!this.pushable(start, dir, false)) return null;
    if (!line(start)) return null;
    for (let k = 0; k < push.length; k++) if (isSticky(push[k]) && !branches(push[k])) return null;
    return { push, destroy };
  }

  private move(i: number, c: RsCell, extending: boolean): boolean {
    const front = this.step(i, c.d);
    if (!extending && this.cell(front)?.t === 'head') {
      this.cells[front] = null;
      this.revision++;
    }
    const plan = this.resolve(i, c.d, extending);
    if (!plan) {
      if (!extending) this.setCell(front, null);
      return false;
    }
    const dir = extending ? c.d : rsOpposite(c.d);
    for (const p of plan.destroy) this.setCell(p, null);
    const inner = plan.push.map((p) => this.cells[p]!);
    const targets = plan.push.map((p) => this.step(p, dir));
    for (const p of plan.push) {
      const old = this.cells[p]!;
      this.ticks.delete(`${p}|${old.t}`);
      this.cells[p] = null;
    }
    inner.forEach((cell, k) => {
      this.cells[targets[k]] = this.movingCell(cell, dir, extending, false);
      this.moving.add(targets[k]);
    });
    if (extending) {
      const head: RsCell = { ...this.movingCell(c, dir, true, true) };
      head.inner = { ...rsMakeCell({ t: 'solid' }), t: 'head', d: c.d, m: c.m };
      this.cells[front] = head;
      this.moving.add(front);
    }
    const touched = new Set([...plan.push, ...targets, front]);
    for (const p of touched) this.setCell(p, this.cells[p]);
    return true;
  }

  /** Bewegten Block sofort an seinem Ziel ablegen */
  private finish(i: number) {
    const c = this.cell(i);
    if (c?.t !== 'moving' || !c.inner) return;
    const inner = c.inner;
    this.setCell(i, inner.t === 'head' && !this.headHasBase(i, inner) ? null : inner);
    // Ein Beobachter meldet auch seine eigene Bewegung
    if (inner.t === 'observer') {
      if (inner.on) {
        inner.on = false;
        this.emitterChanged(i, inner);
      }
      this.trigger(i, inner);
    }
  }

  private headHasBase(i: number, head: RsCell): boolean {
    const b = this.cell(this.step(i, rsOpposite(head.d)));
    return b?.t === 'piston' && b.ext && b.d === head.d;
  }

  // ---- Zeit ----------------------------------------------------------------

  private schedule(i: number, t: string, delay: number, prio: number) {
    const key = `${i}|${t}`;
    if (this.ticks.has(key)) return;
    this.ticks.set(key, { i, t, at: this.time + delay, prio, order: this.order++ });
  }

  private runsNow(i: number, c: RsCell) {
    return this.running.has(`${i}|${c.t}`);
  }

  /** Einen Spieltick weiter */
  tick() {
    if (this.overload) return;
    this.time++;
    this.updates = 0;
    const due = [...this.ticks.entries()]
      .filter(([, k]) => k.at <= this.time)
      .sort(([, a], [, b]) => a.at - b.at || a.prio - b.prio || a.order - b.order);
    for (const [key] of due) {
      this.ticks.delete(key);
      this.running.add(key);
    }
    for (const [key, k] of due) {
      this.running.delete(key);
      const c = this.cell(k.i);
      if (c?.t === k.t) this.runTick(k.i, c);
      this.drain();
      if (this.overload) break;
    }
    this.running.clear();
    for (let n = 0; this.events.length && n < 1000; n++) {
      this.runEvent(this.events.shift()!);
      this.drain();
    }
    this.events.length = 0;
    for (const i of [...this.moving]) {
      const c = this.cell(i);
      if (c?.t !== 'moving') continue;
      c.lastProg = c.prog;
      if ((c.prog ?? 0) >= 1) {
        this.finish(i);
        this.drain();
      } else c.prog = (c.prog ?? 0) + 0.5;
      this.revision++;
    }
  }

  private runTick(i: number, c: RsCell) {
    switch (c.t) {
      case 'torch': {
        const input = this.torchInput(i, c);
        if (c.on && input) {
          c.on = false;
          const log = (this.torchLog.get(i) ?? []).filter((t) => this.time - t <= 60);
          log.push(this.time);
          this.torchLog.set(i, log);
          c.burnt = log.length >= 8;
          this.emitterChanged(i, c);
          if (c.burnt) this.schedule(i, c.t, 160, 0);
        } else if (!c.on && !input) {
          const log = (this.torchLog.get(i) ?? []).filter((t) => this.time - t <= 60);
          if (log.length < 8) {
            c.on = true;
            c.burnt = false;
            this.emitterChanged(i, c);
          }
        }
        break;
      }
      case 'repeater': {
        if (c.lock) break;
        const input = this.diodeInput(i, c) > 0;
        if (c.on && !input) {
          c.on = false;
          this.emitterChanged(i, c);
        } else if (!c.on) {
          c.on = true;
          this.emitterChanged(i, c);
          if (!input) this.schedule(i, c.t, Math.max(1, c.n) * 2, -2);
        }
        break;
      }
      case 'comparator': {
        const out = this.comparatorOutput(i, c);
        if (out === c.p && c.on === out > 0) break;
        c.p = out;
        c.on = out > 0;
        this.emitterChanged(i, c);
        break;
      }
      case 'lamp':
        if (c.on && this.bestSignal(i) === 0) {
          c.on = false;
          this.changed(i);
        }
        break;
      case 'observer':
        c.on = !c.on;
        if (c.on) this.schedule(i, c.t, 2, 0);
        this.emitterChanged(i, c);
        break;
      case 'button':
      case 'plate':
        if (c.on) {
          c.on = false;
          this.emitterChanged(i, c);
        }
        break;
      default:
    }
  }

  // ---- Bedienen ------------------------------------------------------------

  /** Mit der Hand benutzen (Hebel, Knopf, Druckplatte, Notenblock). true = hat reagiert */
  use(x: number, y: number, z: number): boolean {
    const i = this.idx(x, y, z);
    const c = this.cell(i);
    if (!c) return false;
    this.updates = 0;
    if (c.t === 'lever') {
      c.on = !c.on;
      this.emitterChanged(i, c);
    } else if (c.t === 'button' || c.t === 'plate') {
      if (c.on) return true;
      c.on = true;
      this.schedule(i, c.t, c.t === 'button' && c.m ? 30 : 20, 0);
      this.emitterChanged(i, c);
    } else if (c.t === 'note') {
      this.playNote(i, c);
      this.revision++;
    } else return false;
    this.drain();
    return true;
  }

  /** Bauänderungen übernehmen, ohne die laufende Simulation zurückzusetzen */
  applyEdit(before: RsMap, after: RsMap) {
    this.updates = 0;
    const same = (a?: RsBlock, b?: RsBlock) => JSON.stringify(a) === JSON.stringify(b);
    for (const key of new Set([...before.keys(), ...after.keys()])) {
      const b = after.get(key);
      const a = before.get(key);
      if (same(a, b)) continue;
      const i = this.idx(...rsPos(key));
      if (i < 0) continue;
      const cur = this.cells[i];
      if (b && cur && cur.t === b.t && a?.t === b.t && a.d === b.d) {
        // Nur Einstellung geändert (Verzögerung, Modus, Füllstand …): Zustand behalten
        cur.n = b.n ?? 0;
        cur.m = b.m ?? 0;
        cur.c = b.c ?? 0;
        if (b.t === 'lever' && a.s !== b.s) cur.on = !!b.s;
        this.changed(i);
        this.notify(i);
        this.notifyFar(i);
        continue;
      }
      this.breakPiston(i);
      this.setCell(i, b ? rsMakeCell(b) : null);
    }
    this.drain();
  }

  /** Wird ein Teil eines ausgefahrenen Kolbens ersetzt, verschwindet der andere */
  private breakPiston(i: number) {
    const c = this.cell(i);
    const isHead = c?.t === 'head' || (c?.t === 'moving' && c.inner?.t === 'head');
    if (isHead) {
      const d = c!.t === 'head' ? c!.d : c!.inner!.d;
      const b = this.step(i, rsOpposite(d));
      if (this.cell(b)?.t === 'piston') this.cell(b)!.ext = false;
    } else if (c?.t === 'piston' && c.ext) {
      const f = this.step(i, c.d);
      const fc = this.cell(f);
      if (fc?.t === 'head' || (fc?.t === 'moving' && fc.inner?.t === 'head')) this.setCell(f, null);
    }
  }
}
