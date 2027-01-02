// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Brett für "Musterwerk": Auftrag, Fabrikplan zum Verschieben und Vergrößern, Gebäude und Ausbau darunter.
import { useEffect, useRef, useState } from "react";
import { ActionIcon, Badge, Button, Group, Progress, Stack, Text, Tooltip, useComputedColorScheme } from "@mantine/core";
import { IconArrowBackUp, IconHome, IconMinus, IconPlus, IconRotateClockwise } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  PW, PW_BATCH, PW_CUT, PW_CUTS, PW_DX, PW_DY, PW_HZ, PW_KINDS, PW_MAX, PW_MOVE_PRICE, PW_SIZE, PW_TECH, PW_TURNS, PW_UPGRADES, pwAvailable, pwCanBuild, pwCell, pwHall, pwHallBox, pwHallMoves, pwHallSize, pwHasSetting, PwKind, pwNext, pwOrder, pwOver, PwPlaced as Placed,
  pwRowMax, pwRowPlace, pwTunnelEnd, pwTunnelMax, pwUnlocked, pwUpgradeCost, pwUpgradeFrom, PwWorld,
} from "@docmost/editor-ext";
import { formatBig } from "../big-number";
import { BoardProps } from "../board-types";
import { gameHeight, isFull } from "../full-screen";
import { playSound } from "../game-sound";
import { formatClock, SeatChips } from "../parts";
import { SaveButton } from "../tycoon-saves";
import { isTyping } from "../use-directions";
import { usePatterns } from "../use-patterns";
import { cutPicture, Ghost, kindName, Look, paintFactory, PatternPicture, turnText } from "./patterns-art";
import { BUILDINGS, COLOR_NAMES, ORDER_HINTS, ORDER_NAMES, SAW_STEPS, TURNER_STEPS, UPGRADE_HINTS, UPGRADE_NAMES } from "./patterns-names";
import classes from "./patterns.module.css";

type Tool = PwKind | "hand" | "remove" | "select" | "paste" | "move";
interface Clip {
  w: number;
  h: number;
  /** [x, y, Gebäude, Richtung, Einstellung] */
  list: [number, number, number, number, number][];
}
interface Hud {
  t: number;
  order: number;
  have: number;
  coins: number;
  sold: number;
  count: number;
  lvl: string;
  stuck: boolean;
  over: boolean;
}
const EXTRA: [Tool, string, string, string, string][] = [
  ["hand", "✋", "Move and view", "Drag to move the map, tap a building to set or turn it.", "H"],
  ["remove", "🧨", "Tear down", "Drag over buildings to remove them. Buildings cost nothing.", "X"],
  ["select", "⬚", "Select and copy", "Drag a frame around a part of the factory to copy or remove it.", "C"],
  ["move", "🏠", "Move the hall", "Tap the new place, then confirm. Each move costs {{n}} coins. Buildings in the way are torn down, belts to the hall stay where they are.", "B"],
];
const MIN_Z = 4;
const MAX_Z = 64;
const START_Z = 24;
const hudOf = (w: PwWorld, stuck: boolean): Hud => ({ t: w.t, order: w.order, have: w.have, coins: w.coins, sold: w.sold, count: w.count, lvl: w.lvl.join(), stuck, over: pwOver(w) });
const xy = (cell: number): [number, number] => [cell % PW_SIZE, Math.floor(cell / PW_SIZE)];
const inside = ([a, b]: [number, number]) => {
  const [[ax, ay], [bx, by]] = [xy(a), xy(b)];
  const out: number[] = [];
  for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++) for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) out.push(y * PW_SIZE + x);
  return out;
};
/** Weg des Zeigers um alle Felder bis cell verlängern; wer zurückfährt, nimmt den Weg zurück */
function extend(trail: number[], cell: number) {
  const out = [...trail];
  while (out[out.length - 1] !== cell) {
    const [x, y] = xy(out[out.length - 1]);
    const [tx, ty] = xy(cell);
    const next = Math.abs(tx - x) >= Math.abs(ty - y) ? out[out.length - 1] + Math.sign(tx - x) : out[out.length - 1] + Math.sign(ty - y) * PW_SIZE;
    if (out[out.length - 2] === next) out.pop();
    else out.push(next);
  }
  return out;
}
const direction = (a: number, b: number) => (b === a + 1 ? 0 : b === a + PW_SIZE ? 1 : b === a - 1 ? 2 : 3);
/** Was aus einem gezogenen Weg wird: Bänder, Kreuzungen über fremde Bänder, Anschluss an vorhandene Gebäude */
export function beltPlan(w: PwWorld, trail: number[], rot: number): Placed[] {
  if (trail.length === 1) return [[trail[0], PW.belt, rot]];
  const out: Placed[] = [];
  const cross = pwUnlocked(w.order).includes("cross");
  trail.forEach((cell, i) => {
    const last = i === trail.length - 1;
    const came = i ? direction(trail[i - 1], cell) : -1;
    const dir = last ? came : direction(cell, trail[i + 1]);
    const old = w.kind[cell];
    if (pwHall(w, cell) || (old && old !== PW.belt)) return;
    if (old) {
      const front = pwNext(cell, w.dir[cell]);
      // Am Anfang nur ein loses Ende weiterführen, am Ende einmünden
      if (last || w.dir[cell] === dir || (!i && front >= 0 && (w.kind[front] || pwHall(w, front)))) return;
      if (i && came === dir && (w.dir[cell] - dir) % 2) return void out.push([cell, cross ? PW.cross : PW.belt, dir]);
    }
    out.push([cell, PW.belt, dir]);
  });
  return out;
}

/** Eingang und Ausgang: so weit gezogen, wie es die Ausbaustufe erlaubt; nur getippt in voller Länge */
export function tunnelPlan(w: PwWorld, from: number, to: number, rot: number): Placed[] {
  const [[ax, ay], [bx, by]] = [xy(from), xy(to)];
  const [dx, dy] = [bx - ax, by - ay];
  const flat = Math.abs(dx) >= Math.abs(dy);
  const dir = from === to ? rot : flat ? (dx > 0 ? 0 : 2) : dy > 0 ? 1 : 3;
  const max = pwTunnelMax(w.lvl[PW_TECH.tunnel]) + 1;
  const far = from === to ? max : Math.min(max, Math.abs(flat ? dx : dy));
  const [x, y] = [ax + PW_DX[dir] * far, ay + PW_DY[dir] * far];
  return [[from, PW.tunnel, dir], ...(x >= 0 && y >= 0 && x < PW_SIZE && y < PW_SIZE ? [[y * PW_SIZE + x, PW.exit, dir] as Placed] : [])];
}
/** Grundeinstellung, im Spielstand als 0 */
const PLAIN: Record<number, number> = { [PW.saw]: PW_CUT, [PW.turner]: 2 };
const settingOf = (w: PwWorld, cell: number) => (pwHasSetting(w.kind[cell]) ? w.b[cell] : 0);

export function PatternsBoard(p: BoardProps) {
  const { t } = useTranslation();
  const { view, game, nameOf, seat } = p;
  const stats = (i: number) => view.stats[view.coop ? 0 : i];
  return (
    <Stack gap="xs">
      {game.seats.length > 1 && !view.coop && (
        <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => `${t("Orders")}: ${stats(i).order}${view.seats[i].done ? ` ✓${view.seats[i].time !== null ? ` ${formatClock(view.seats[i].time)}` : ""}` : ""}`} />
      )}
      {seat !== null && view.own ? <Factory {...p} /> : <Text size="sm" c="dimmed" ta="center">{t("Everyone builds their own factory here. The numbers show the completed orders.")}{view.coop ? ` ${t("Orders")}: ${view.stats[0].order}` : ""}</Text>}
    </Stack>
  );
}

function Factory({ view, game, seat, myTurn, busy, move }: BoardProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language ?? "en";
  const dark = useComputedColorScheme("light") === "dark";
  const active = myTurn && game.status === "running";
  const f = usePatterns({ own: view.own, n: view.seats[seat!].n, busy, active, coop: view.coop, others: game.seats.length > 1, send: move });
  const [hud, setHud] = useState<Hud>(() => hudOf(f.world(), false));
  const [tool, setTool] = useState<Tool>("hand");
  const [rot, setRot] = useState(0);
  /** Einstellung für neu gebaute Sägen und Drehtische */
  const [setup, setSetup] = useState({ saw: PW_CUT, turner: 2 });
  const [area, setArea] = useState<[number, number] | null>(null);
  const [clip, setClip] = useState<Clip | null>(null);
  const [mark, setMark] = useState<number | null>(null);
  /** Gewählter Platz für die Halle, noch nicht bestätigt */
  const [spot, setSpot] = useState<number | null>(null);
  const [news, setNews] = useState<{ id: number; text: string; good: boolean }[]>([]);
  const [rate, setRate] = useState<number | null>(null);
  const [undos, setUndos] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const look = useRef<Look>({ z: 0, x: 0, y: 0 });
  const box = useRef({ width: 0, height: 0 });
  const hover = useRef<number | null>(null);
  const trail = useRef<number[]>([]);
  const past = useRef<{ put: Placed[]; gone: number[] }[]>([]);
  const nextNews = useRef(1);
  const can = active && !hud.over;
  const w0 = f.world();
  const levels = hud.lvl.split(",").map(Number);
  const unlocked = pwAvailable({ order: hud.order, lvl: levels });
  const order = pwOrder(w0.seed, hud.order);
  const goal = w0.goal;
  const orderName = (i: number) => {
    const o = pwOrder(w0.seed, i);
    return o.id === "free" ? t("Free pattern {{n}}", { n: i - 23 }) : t(ORDER_NAMES[o.id]);
  };

  const say = (text: string, good = false) => {
    const id = nextNews.current++;
    setNews((x) => [...x.filter((n) => n.text !== text).slice(-2), { id, text, good }]);
    window.setTimeout(() => setNews((x) => x.filter((n) => n.id !== id)), good ? 8000 : 5000);
  };

  // ------------------------------------------------------------ Umbauen
  /** Ändert Felder in einem Rutsch und merkt sich, was vorher dort stand */
  const change = (put: Placed[], gone: number[]) => {
    const w = f.world();
    const fits = put.filter(([c, k, d, x]) => pwCanBuild(w, c, k) && !(w.kind[c] === k && w.dir[c] === d && (x === undefined || x === settingOf(w, c))));
    const drop = gone.filter((c) => w.kind[c]);
    if (!fits.length && !drop.length) return false;
    if (w.count + fits.filter(([c]) => !w.kind[c]).length > PW_MAX) {
      say(t("A factory can have at most {{n}} buildings.", { n: PW_MAX }));
      return false;
    }
    const back = { put: [] as Placed[], gone: [] as number[] };
    for (const c of [...fits.map((x) => x[0]), ...drop]) w.kind[c] ? back.put.push([c, w.kind[c], w.dir[c], settingOf(w, c)]) : back.gone.push(c);
    past.current = [...past.current.slice(-49), back];
    setUndos(past.current.length);
    send(fits, drop);
    return true;
  };
  const send = (put: Placed[], gone: number[]) => {
    for (let i = 0; i < gone.length; i += PW_BATCH) f.act(["d", gone.slice(i, i + PW_BATCH)]);
    for (let i = 0; i < put.length; i += PW_BATCH) f.act(["b", put.slice(i, i + PW_BATCH)]);
  };
  const undo = () => {
    const back = past.current.pop();
    if (!back || !can) return;
    setUndos(past.current.length);
    send(back.put, back.gone);
    playSound("take");
  };
  const clipAt = (cell: number): Placed[] => {
    if (!clip) return [];
    const [cx, cy] = xy(cell);
    const [ox, oy] = [cx - Math.floor((clip.w - 1) / 2), cy - Math.floor((clip.h - 1) / 2)];
    return clip.list.filter(([x, y]) => ox + x >= 0 && oy + y >= 0 && ox + x < PW_SIZE && oy + y < PW_SIZE).map(([x, y, k, d, s]) => [(oy + y) * PW_SIZE + ox + x, k, d, s]);
  };
  const turn = (back = false) => {
    if (tool === "paste") setClip((c) => c && { w: c.h, h: c.w, list: c.list.map(([x, y, k, d, s]) => [c.h - 1 - y, x, k, (d + 1) % 4, s]) });
    else if (tool === "hand" && mark !== null && f.world().kind[mark]) {
      const w = f.world();
      const end = pwTunnelEnd(w, mark);
      // Ein Tunnel dreht sich als Ganzes um: Aus dem Eingang wird der Ausgang
      if (end >= 0) change([mark, end].map((c): Placed => [c, w.kind[c] === PW.tunnel ? PW.exit : PW.tunnel, (w.dir[c] + 2) % 4]), []);
      else change([[mark, w.kind[mark], (w.dir[mark] + (back ? 3 : 1)) % 4]], []);
    } else setRot((r) => (r + (back ? 3 : 1)) % 4);
    playSound("tick");
  };
  const choose = (x: Tool) => {
    if (x !== "hand" && !can) return;
    if (x === "move" && f.world().coins < PW_MOVE_PRICE) {
      say(t("Moving the hall costs {{n}} coins.", { n: PW_MOVE_PRICE }));
      return playSound("error");
    }
    setTool(x);
    setMark(null);
    setSpot(null);
    if (x !== "select") setArea(null);
    trail.current = [];
    playSound("tick");
  };
  const moveHall = (cell: number) => {
    const w = f.world();
    if (w.coins < PW_MOVE_PRICE || !pwHallMoves(w, cell)) return playSound("error");
    f.act(["m", cell]);
    setHud(hudOf(w, false));
    choose("hand");
    playSound("place");
  };
  const place = (cell: number) => {
    const w = f.world();
    const kind = PW[tool as PwKind];
    const setting = tool === "saw" || tool === "turner" ? setup[tool] : undefined;
    if (w.kind[cell] === kind && w.dir[cell] === rot && (setting === undefined || (settingOf(w, cell) || PLAIN[kind]) === setting)) return;
    if (change([setting === undefined ? [cell, kind, rot] : [cell, kind, rot, setting]], [])) {
      const most = pwRowMax(w.lvl[PW_TECH.row]);
      if (kind === PW.miner && pwRowPlace(w, cell) > most) say(most > 1 ? t("Only {{n}} diggers in a row pass their tiles on. Coins buy more below.", { n: most }) : t("This digger cannot pass its tiles through the one in front yet. Coins buy that below."));
      return playSound("place");
    }
    if (trail.current.length <= 1) {
      playSound("error");
      if (kind === PW.miner && !pwHall(w, cell)) say(t("Diggers only work on a deposit, the colored areas in the ground."));
    }
  };

  // ------------------------------------------------------------ Ansicht
  const clampLook = (l: Look): Look => {
    const z = Math.max(MIN_Z, Math.min(MAX_Z, l.z));
    const side = (space: number, at: number) => (PW_SIZE * z <= space ? (space - PW_SIZE * z) / 2 : Math.max(space - PW_SIZE * z, Math.min(0, at)));
    return { z, x: side(box.current.width, l.x), y: side(box.current.height, l.y) };
  };
  const setLook = (l: Look) => {
    look.current = clampLook(l);
  };
  const zoomBy = (k: number, cx = box.current.width / 2, cy = box.current.height / 2) => {
    const l = look.current;
    const z = Math.max(MIN_Z, Math.min(MAX_Z, l.z * k));
    setLook({ z, x: cx - ((cx - l.x) / l.z) * z, y: cy - ((cy - l.y) / l.z) * z });
  };
  const home = (z = START_Z) => {
    const hall = pwHallBox(f.world());
    setLook({ z, x: box.current.width / 2 - (hall.x + hall.size / 2) * z, y: box.current.height / 2 - (hall.y + hall.size / 2) * z });
  };
  const ghost = (w: PwWorld): Ghost | null => {
    const at = hover.current ?? (tool === "move" ? spot : null);
    if (!can || at === null || tool === "hand" || tool === "select") return null;
    if (tool === "remove") return w.kind[at] ? { cells: [[at, 0, 0]], ok: () => false } : null;
    if (tool === "move") return { cells: [], ok: () => w.coins >= PW_MOVE_PRICE && pwHallMoves(w, spot ?? at), hall: spot ?? at };
    const ok = (cell: number, kind: number) => pwCanBuild(w, cell, kind);
    if (tool === "paste") return { cells: clipAt(at), ok: (c, k) => ok(c, k) && !w.kind[c] };
    if (tool === "tunnel") return { cells: tunnelPlan(w, trail.current[0] ?? at, at, rot), ok };
    return { cells: tool === "belt" ? beltPlan(w, trail.current.length ? trail.current : [at], rot) : [[at, PW[tool], rot]], ok };
  };
  const live = useRef({ zoomBy, setLook, home, ghost, say, dark, area, mark, orderName, t });
  live.current = { zoomBy, setLook, home, ghost, say, dark, area, mark, orderName, t };

  useEffect(() => {
    const el = canvas.current!;
    const px = Math.min(2, window.devicePixelRatio || 1);
    const c = el.getContext("2d")!;
    const measure = () => {
      const width = el.parentElement!.clientWidth;
      const height = Math.round(Math.max(300, Math.min(isFull(el) ? Infinity : 620, gameHeight(el) - 500)));
      const old = box.current;
      if (width === old.width && height === old.height) return;
      box.current = { width, height };
      el.width = Math.round(width * px);
      el.height = Math.round(height * px);
      el.style.height = `${height}px`;
      const l = look.current;
      if (!l.z) live.current.home(width < 500 ? 15 : START_Z);
      else live.current.setLook({ z: l.z, x: l.x + (width - old.width) / 2, y: l.y + (height - old.height) / 2 });
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el.parentElement!);
    window.addEventListener("resize", measure);
    // React hört auf das Mausrad nur passiv, hier darf die Seite aber nicht mitrollen
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      live.current.zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    let id = 0;
    let hudAt = 0;
    let done = f.world().order;
    let marks: [number, number][] = [];
    const loop = () => {
      id = requestAnimationFrame(loop);
      const { w, was, part, stuck } = f.advance();
      const now = performance.now();
      const { t: tr } = live.current;
      if (w.order > done) {
        const fresh = pwUnlocked(w.order).slice(pwUnlocked(done).length);
        live.current.say(`${tr("Order completed: {{name}}", { name: live.current.orderName(w.order - 1) })}${fresh.length ? ` · ${tr("New: {{names}}", { names: fresh.map((x) => tr(BUILDINGS[x][0])).join(", ") })}` : ""}`, true);
        playSound("done");
        marks = [];
      }
      done = w.order;
      paintFactory({
        c, width: box.current.width, height: box.current.height, px, look: look.current, w, was, part, ms: now, dark: live.current.dark, ghost: live.current.ghost(w), area: live.current.area, mark: live.current.mark,
      });
      if (now - hudAt < 220) return;
      hudAt = now;
      setHud((h) => {
        const next = hudOf(w, stuck);
        return JSON.stringify(h) === JSON.stringify(next) ? h : next;
      });
      // Gesuchte Fliesen pro Minute, gemessen über die letzten 30 Sekunden Spielzeit
      if (!marks.length || w.t - marks[marks.length - 1][0] >= PW_HZ) marks = [...marks.filter(([at]) => w.t - at <= 30 * PW_HZ), [w.t, w.have]];
      const [at, have] = marks[0];
      setRate(w.t - at >= 5 * PW_HZ ? Math.max(0, Math.round(((w.have - have) * 60 * PW_HZ) / (w.t - at))) : null);
    };
    id = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(id);
      watch.disconnect();
      window.removeEventListener("resize", measure);
      el.removeEventListener("wheel", wheel);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // --------------------------------------------------------- Maus und Finger
  const fingers = useRef(new Map<number, [number, number]>());
  const drag = useRef<{ x: number; y: number; moved: boolean; pan: boolean; button: number } | null>(null);
  const pinch = useRef<number | null>(null);
  const cellAt = (e: React.PointerEvent): number | null => {
    const r = canvas.current!.getBoundingClientRect();
    const x = Math.floor((e.clientX - r.left - look.current.x) / look.current.z);
    const y = Math.floor((e.clientY - r.top - look.current.y) / look.current.z);
    return x < 0 || y < 0 || x >= PW_SIZE || y >= PW_SIZE ? null : y * PW_SIZE + x;
  };
  /** Zeiger ist mit gedrückter Taste auf einem Feld angekommen */
  const reach = (cell: number) => {
    const before = trail.current;
    if (before[before.length - 1] === cell) return;
    trail.current = before.length ? (tool === "belt" ? extend(before, cell) : [...before, cell]) : [cell];
    if (tool === "select") setArea([trail.current[0], cell]);
    else if (tool === "remove") change([], before.length ? extend([before[before.length - 1]], cell) : [cell]) && playSound("take");
    else if (!["belt", "paste", "tunnel", "move"].includes(tool)) place(cell);
  };
  const down = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.current.size > 1) {
      // Zweiter Finger: vergrößern statt bauen
      drag.current = null;
      trail.current = [];
      hover.current = null;
      pinch.current = null;
      return;
    }
    const cell = cellAt(e);
    const pan = tool === "hand" || e.button !== 0 || !can;
    drag.current = { x: e.clientX, y: e.clientY, moved: false, pan, button: e.button };
    trail.current = [];
    hover.current = cell;
    // Mit dem Finger erst beim Ziehen oder Loslassen bauen, es könnte noch ein zweiter dazukommen
    if (!pan && cell !== null && e.pointerType === "mouse") reach(cell);
  };
  const moving = (e: React.PointerEvent) => {
    const cell = cellAt(e);
    const old = fingers.current.get(e.pointerId);
    if (old) {
      fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
      if (fingers.current.size === 2) {
        const [a, b] = [...fingers.current.values()];
        const far = Math.hypot(a[0] - b[0], a[1] - b[1]);
        const r = canvas.current!.getBoundingClientRect();
        if (pinch.current) zoomBy(far / pinch.current, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top);
        pinch.current = far;
        setLook({ ...look.current, x: look.current.x + (e.clientX - old[0]) / 2, y: look.current.y + (e.clientY - old[1]) / 2 });
        return;
      }
      const d = drag.current;
      if (d) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 7) d.moved = true;
        if (d.pan) {
          if (d.moved) setLook({ ...look.current, x: look.current.x + e.clientX - old[0], y: look.current.y + e.clientY - old[1] });
        } else if (cell !== null && (d.moved || e.pointerType === "mouse")) {
          if (!trail.current.length && hover.current !== null) reach(hover.current);
          reach(cell);
        }
      }
    }
    hover.current = cell;
  };
  const up = (e: React.PointerEvent) => {
    fingers.current.delete(e.pointerId);
    pinch.current = null;
    const d = drag.current;
    drag.current = null;
    const cell = cellAt(e);
    if (d && e.type !== "pointercancel") {
      if (!d.pan) {
        if (cell !== null) reach(cell);
        const w = f.world();
        if (tool === "belt" && trail.current.length) playSound(change(beltPlan(w, trail.current, rot), []) ? "place" : "error");
        if (tool === "tunnel" && trail.current.length) {
          const plan = tunnelPlan(w, trail.current[0], trail.current[trail.current.length - 1], rot);
          playSound(plan.length === 2 && plan.every(([c, k]) => pwCanBuild(w, c, k)) && change(plan, []) ? "place" : "error");
        }
        if (tool === "move" && cell !== null) {
          const moves = pwHallMoves(w, cell);
          setSpot(moves ? cell : null);
          playSound(moves ? "tick" : "error");
        }
        if (tool === "paste" && cell !== null) playSound(change(clipAt(cell).filter(([c]) => !w.kind[c]), []) ? "place" : "error");
      } else if (!d.moved && cell !== null) {
        if (d.button === 2 && tool !== "hand") choose("hand");
        else if (d.button === 2 && can) change([], [cell]) && playSound("take");
        else if (d.button === 0) setMark(f.world().kind[cell] || pwHall(f.world(), cell) ? cell : null);
      }
    }
    trail.current = [];
    if (e.pointerType !== "mouse") hover.current = null;
  };

  const copy = () => {
    if (!area) return;
    const w = f.world();
    const cells = inside(area).filter((c) => w.kind[c]);
    if (!cells.length) return playSound("error");
    const xs = cells.map((c) => xy(c)[0]);
    const ys = cells.map((c) => xy(c)[1]);
    const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
    setClip({ w: Math.max(...xs) - x0 + 1, h: Math.max(...ys) - y0 + 1, list: cells.map((c) => [xy(c)[0] - x0, xy(c)[1] - y0, w.kind[c], w.dir[c], settingOf(w, c)]) });
    choose("paste");
  };
  const upgrade = (i: number) => {
    const w = f.world();
    const cost = pwUpgradeCost(i, w.lvl[i]);
    if (cost === null || w.coins < cost || w.order < pwUpgradeFrom(i)) return playSound("error");
    f.act(["u", i]);
    playSound("powerup");
    setHud(hudOf(w, false));
  };

  /** Gebäude samt Gegenstück, falls es ein Tunnel ist */
  const whole = (cell: number) => [cell, pwTunnelEnd(f.world(), cell)].filter((c) => c >= 0);

  const keys = useRef((_: KeyboardEvent) => {});
  keys.current = (e) => {
    if (isTyping(e)) return;
    const key = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      }
      return;
    }
    if (e.altKey) return;
    const kind = PW_KINDS.find((k) => BUILDINGS[k][2].toLowerCase() === key);
    const extra = EXTRA.find((x) => x[4].toLowerCase() === key);
    const pan: Record<string, [number, number]> = { arrowleft: [70, 0], arrowright: [-70, 0], arrowup: [0, 70], arrowdown: [0, -70] };
    if (kind) unlocked.includes(kind) && choose(kind);
    else if (extra) choose(extra[0]);
    else if (key === "r") turn(e.shiftKey);
    else if (key === "+") zoomBy(1.3);
    else if (key === "-") zoomBy(1 / 1.3);
    else if (key === "delete" && can && area) change([], inside(area));
    else if (key === "delete" && can && mark !== null) change([], whole(mark));
    else if (pan[key]) setLook({ ...look.current, x: look.current.x + pan[key][0], y: look.current.y + pan[key][1] });
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  /** Was eine Stufe der Technik bedeutet; short = aktueller Stand für das Schildchen */
  const stepText = (i: number, level: number, short = false): string => {
    const id = PW_UPGRADES[i];
    if (id === "hall") return [pwHallSize(level), pwHallSize(level)].join(short ? "×" : " × ");
    if (id === "row") return short ? `${pwRowMax(level)}` : t("{{n}} in a row", { n: pwRowMax(level) });
    if (id === "tunnel") return short ? (level ? `${pwTunnelMax(level)}` : "–") : t("under {{n}} fields", { n: pwTunnelMax(level) });
    if (short) return `${level} / ${id === "saw" ? SAW_STEPS.length : TURNER_STEPS.length}`;
    return id === "saw" ? t(SAW_STEPS[level - 1]) : id === "turner" ? t(TURNER_STEPS[level - 1]) : "";
  };

  const w = f.world();
  /** So viele Gebäude stehen am gewählten Platz im Weg */
  const crushed = spot === null ? 0 : w.kind.reduce((n, k, i) => n + (k && pwHall(w, i, spot) ? 1 : 0), 0);
  const marked = mark !== null && w.kind[mark] ? kindName(w.kind[mark]) : null;
  const hint = tool === "paste" ? "Tap where the copy should go. Occupied fields stay as they are." : (EXTRA.find((x) => x[0] === tool)?.[3] ?? BUILDINGS[tool as PwKind][1]);
  const rows = Array.from({ length: 3 }, (_, y) => Array.from({ length: 3 }, (_, x) => t(COLOR_NAMES[pwCell(order.pattern, y * 3 + x)])).join(" ")).join(", ");
  const showTurn = can && (tool === "paste" || !["hand", "remove", "select", "move"].includes(tool));
  return (
    <>
      <div className={classes.order} data-order={hud.order}>
        <PatternPicture item={order.pattern} size={64} label={`${t("Wanted pattern")}: ${rows}`} />
        <div>
          <Group gap={8} justify="space-between">
            <Text size="sm"><Text span c="dimmed" size="sm">{goal ? t("Order {{n}} of {{m}}", { n: Math.min(goal, hud.order + 1), m: goal }) : t("Order {{n}}", { n: hud.order + 1 })}: </Text><b>{hud.over && goal && hud.order >= goal ? t("All done!") : orderName(hud.order)}</b></Text>
            <Text size="sm" style={{ fontVariantNumeric: "tabular-nums" }}><b>{hud.have}</b> / {order.need}{rate !== null && active && <Text span size="xs" c="dimmed"> · {t("{{n}} per minute", { n: rate })}</Text>}</Text>
          </Group>
          <Progress mt={4} size="md" color="yellow" value={(hud.have / order.need) * 100} aria-label={t("Progress of the order")} />
          <Text size="xs" c="dimmed" mt={4}>{t("{{n}} coins per tile", { n: order.price })}{order.unlock.length > 0 && ` · ${t("Unlocks: {{names}}", { names: order.unlock.map((x) => t(BUILDINGS[x][0])).join(", ") })}`}</Text>
          {can && ORDER_HINTS[order.id] && <Text size="xs" mt={2}>💡 {t(ORDER_HINTS[order.id])}</Text>}
        </div>
      </div>

      <div className={classes.stage}>
        <canvas
          ref={canvas} role="img" aria-label={t("Factory map")} data-aim={(can && tool !== "hand") || undefined}
          onPointerDown={down} onPointerMove={moving} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => { hover.current = null; }} onContextMenu={(e) => e.preventDefault()}
        />
        <div className={classes.top}>
          {hud.stuck ? <div>⏳ {t("No connection to the server. The factory is waiting.")}</div>
            : tool === "select" && area && can ? (
              <div>
                <Button size="compact-xs" onClick={copy}>{t("Copy")}</Button>
                <Button size="compact-xs" color="red" variant="light" onClick={() => { change([], inside(area)); setArea(null); playSound("take"); }}>{t("Tear down")}</Button>
              </div>
            ) : can && (tool === "saw" || tool === "turner") && levels[PW_TECH[tool]] > 0 ? (
              <div data-setup={tool}><SettingPicks kind={tool} level={levels[PW_TECH[tool]]} value={setup[tool]} pick={(n) => setSetup((x) => ({ ...x, [tool]: n }))} /></div>
            ) : tool === "move" && can && spot !== null ? (
              <div data-spot>
                <Button size="compact-xs" disabled={hud.coins < PW_MOVE_PRICE} onClick={() => moveHall(spot)}>{t("Move here")} · 🪙 {PW_MOVE_PRICE}</Button>
                <Button size="compact-xs" variant="default" onClick={() => setSpot(null)}>{t("Cancel")}</Button>
                {crushed > 0 && <span>🧨 {t("Buildings in the way: {{n}}", { n: crushed })}</span>}
              </div>
            ) : tool === "hand" && can && mark !== null && pwHall(w, mark) ? (
              <div data-inspect="hall">
                <b>{t("Hall")}</b>
                <Button size="compact-xs" variant="default" disabled={hud.coins < PW_MOVE_PRICE} onClick={() => choose("move")}>{t("Move the hall")} · 🪙 {PW_MOVE_PRICE}</Button>
              </div>
            ) : tool === "hand" && marked && can && (
              <div data-inspect={marked}>
                <b>{t(BUILDINGS[marked][0])}</b>
                <Button size="compact-xs" variant="default" leftSection={<IconRotateClockwise size={14} />} onClick={() => turn()}>{t("Turn")}</Button>
                <Button size="compact-xs" color="red" variant="light" onClick={() => { change([], whole(mark!)); setMark(null); playSound("take"); }}>{t("Tear down")}</Button>
                {(marked === "saw" || marked === "turner") && levels[PW_TECH[marked]] > 0 && (
                  <SettingPicks kind={marked} level={levels[PW_TECH[marked]]} value={w.b[mark!] || PLAIN[PW[marked]]} pick={(n) => { f.act(["f", mark!, n]); setHud((h) => ({ ...h })); }} />
                )}
                {marked === "sorter" && (
                  <>
                    <Button size="compact-xs" variant="default" onClick={() => f.act(["f", mark!, 0])}>{t("Learn the next pattern")}</Button>
                    <SorterPicks w={w} value={w.b[mark!]} pick={(item) => f.act(["f", mark!, item])} />
                  </>
                )}
              </div>
            )}
        </div>
        <div className={classes.zoom}>
          <ActionIcon variant="default" onClick={() => zoomBy(1.4)} aria-label={t("Zoom in")}><IconPlus size={16} /></ActionIcon>
          <ActionIcon variant="default" onClick={() => zoomBy(1 / 1.4)} aria-label={t("Zoom out")}><IconMinus size={16} /></ActionIcon>
          <ActionIcon variant="default" onClick={() => home()} aria-label={t("Back to the hall")} title={t("Back to the hall")}><IconHome size={16} /></ActionIcon>
          {can && <ActionIcon variant="default" disabled={!undos} onClick={undo} aria-label={t("Undo building")} title={`${t("Undo building")} (${t("Ctrl")}+Z)`}><IconArrowBackUp size={16} /></ActionIcon>}
          {showTurn && <ActionIcon variant="filled" onClick={() => turn()} aria-label={t("Turn")} title={`${t("Turn")} (R)`}><IconRotateClockwise size={16} /></ActionIcon>}
        </div>
        <div className={classes.news} aria-live="polite">{news.map((n) => <span key={n.id} data-good={n.good || undefined}>{n.text}</span>)}</div>
      </div>

      {can && (
        <>
          <div className={classes.tools}>
            {EXTRA.map(([id, icon, name, , key]) => (
              <button key={id} type="button" data-tool={id} aria-pressed={tool === id} onClick={(e) => { e.currentTarget.blur(); choose(id); }}><em aria-hidden>{icon}</em>{t(name)}<kbd>{key}</kbd></button>
            ))}
            {unlocked.map((k) => (
              <button key={k} type="button" data-tool={k} aria-pressed={tool === k} onClick={(e) => { e.currentTarget.blur(); choose(k); }}><PatternPicture kind={k} size={26} />{t(BUILDINGS[k][0])}<kbd>{BUILDINGS[k][2]}</kbd></button>
            ))}
          </div>
          <Text size="xs" c="dimmed" ta="center">{t(hint, { n: PW_MOVE_PRICE })}{showTurn && tool !== "belt" ? ` ${t("Press R to turn.")}` : ""}{tool === "hand" ? "" : ` ${t("Move the map with the right mouse button or two fingers.")}`}</Text>
        </>
      )}

      <div className={classes.bar}>
        <Fact label={t("Coins")} value={`🪙 ${formatBig(hud.coins, lang)}`} />
        <Fact label={t("Completed orders")} value={hud.order} />
        <Fact label={t("Tiles delivered")} value={formatBig(hud.sold, lang)} />
        <Fact label={t("Buildings")} value={hud.count} />
        <Fact label={w.limit ? t("Time left") : t("Playing time")} value={formatClock(((w.limit ? Math.max(0, w.limit - hud.t) : hud.t) / PW_HZ) * 1000)} />
        {active && (
          <Group ml="auto">
            <SaveButton
              id={game.id} game="patterns" suggestion={t("Pattern factory, order {{n}}", { n: hud.order + 1 })} onOpen={f.sync}
              hint={t("You can continue the saved factory from the friends menu or in any chat: Play a game. It stays even if the chat is deleted. While you play, it is also saved automatically every 10 minutes.")}
            />
          </Group>
        )}
      </div>
      {[PW_UPGRADES.slice(0, 4), PW_UPGRADES.slice(4)].map((list, row) => (
        <div key={row} className={classes.upgrades}>
          {list.map((id) => {
            const i = PW_UPGRADES.indexOf(id);
            const cost = pwUpgradeCost(i, levels[i]);
            const from = pwUpgradeFrom(i);
            const next = cost === null ? "" : stepText(i, levels[i] + 1);
            return (
              <Tooltip key={id} label={t(UPGRADE_HINTS[i])} withArrow multiline maw={280} zIndex={450}>
                <Button
                  size="sm" h={row ? 58 : 46} px={8} variant="default" justify="space-between" disabled={!can || cost === null || hud.coins < cost || hud.order < from} data-upgrade={id} onClick={() => upgrade(i)}
                  rightSection={<Badge size="sm" variant="light" tt="none">{row ? stepText(i, levels[i], true) : t("Level {{n}}", { n: levels[i] + 1 })}</Badge>}
                >
                  <Stack gap={0} align="flex-start">
                    <Text size="xs" fw={600}>{t(UPGRADE_NAMES[i])}</Text>
                    {next && <Text size="xs">→ {next}</Text>}
                    <Text size="xs">{cost === null ? t("Maximum") : hud.order < from ? `🔒 ${t("after {{n}} orders", { n: from })}` : `🪙 ${formatBig(cost, lang)}`}</Text>
                  </Stack>
                </Button>
              </Tooltip>
            );
          })}
        </div>
      ))}
    </>
  );
}

/** Muster für den Sortierer: gesuchtes, bisherige und alles, was gerade auf Bändern liegt */
function SorterPicks({ w, value, pick }: { w: PwWorld; value: number; pick: (item: number) => void }) {
  const { t } = useTranslation();
  const [items] = useState(() => {
    const seen = new Set<number>(value ? [value] : []);
    for (let i = w.order; i >= Math.max(0, w.order - 24); i--) seen.add(pwOrder(w.seed, i).pattern);
    w.kind.forEach((k, i) => k === PW.belt && w.a[i] && seen.add(w.a[i]));
    return [...seen].slice(0, 60);
  });
  return (
    <div className={classes.picks} role="group" aria-label={t("Pattern that passes")}>
      {items.map((x) => <button key={x} type="button" aria-pressed={x === value} onClick={() => pick(x)}><PatternPicture item={x} size={26} label={t("Pattern")} /></button>)}
    </div>
  );
}
/** Sägemuster oder Drehung wählen; auf der letzten Stufe lässt sich jedes Sägemuster Stein für Stein antippen */
function SettingPicks({ kind, level, value, pick }: { kind: "saw" | "turner"; level: number; value: number; pick: (n: number) => void }) {
  const { t } = useTranslation();
  if (kind === "turner") return (
    <div className={classes.picks} role="group" aria-label={t("Angle and direction")}>
      {PW_TURNS.slice(0, level + 1).flat().map((n) => <button key={n} type="button" data-turn={n} aria-pressed={n === value} onClick={() => pick(n)}><span>{turnText(n)}</span></button>)}
    </div>
  );
  return (
    <>
      <div className={classes.picks} role="group" aria-label={t("Cutting pattern")}>
        {PW_CUTS.slice(0, level + 1).flat().map((n) => <button key={n} type="button" data-cut={n} aria-pressed={n === value} onClick={() => pick(n)}><PatternPicture item={cutPicture(n)} size={28} label={cutLabel(n, t)} /></button>)}
      </div>
      {level >= PW_CUTS.length && (
        <div className={classes.own} role="group" aria-label={t("Own cutting pattern")}>
          {Array.from({ length: 9 }, (_, i) => (
            <button
              key={i} type="button" data-stone={i} aria-pressed={((value >> i) & 1) === 1} aria-label={t("Stone {{n}}", { n: i + 1 })}
              onClick={() => { const n = value ^ (1 << i); if (n && n !== 511) pick(n); }}
            />
          ))}
        </div>
      )}
      <span className={classes.dim}>{t("Orange comes out on the left.")}</span>
    </>
  );
}
const cutLabel = (cut: number, t: (key: string, o?: Record<string, string>) => string) =>
  t("Cuts out stones {{list}}", { list: Array.from({ length: 9 }, (_, i) => i + 1).filter((i) => (cut >> (i - 1)) & 1).join(", ") });
const Fact = ({ label, value }: { label: string; value: string | number }) => <div className={classes.fact}><span>{label}</span><b>{value}</b></div>;
