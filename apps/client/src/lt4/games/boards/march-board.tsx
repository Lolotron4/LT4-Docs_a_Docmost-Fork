// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Brett für "Vormarsch": Karte zum Verschieben und Vergrößern, Rangliste, Angriffe, Bündnisse und Werkzeuge.
import { useEffect, useMemo, useRef, useState } from "react";
import { ActionIcon, Button, Group, SegmentedControl, Stack, Text, Tooltip } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconMinus, IconPlayerPause, IconPlayerPlay, IconPlus, IconX } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  MARCH_COST, MARCH_HZ, MARCH_MAX_WARSHIPS, marchAllied, marchBase, marchCanAsk, marchCost, marchEnd, marchHarborFor, marchHomeOk, marchLimit, marchNations, marchPact, marchShare, marchSite, marchWay, MarchWorld,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { gameHeight } from "../full-screen";
import { playSound } from "../game-sound";
import { formatClock, SeatDot, useNow } from "../parts";
import { isTyping } from "../use-directions";
import { MarchView, useMarch } from "../use-march";
import { drawGround, Fx, FX_MS, Ghost, Look, paintMarch, rangeOf, RealmLayer, shipSpot } from "./march-art";
import { EMOTES, isBuild, isRocket, MARCH_TOOLS, MarchTool, MarchToolInfo, realmColor, REALMS, short, SIGNS } from "./march-names";
import classes from "./march.module.css";

const SHARES = [10, 25, 40, 60, 80, 100];
const SPEEDS = [1, 2, 3];
const MAX_ZOOM = 34;

interface Realm {
  s: number;
  land: number;
  troops: number;
  dead: boolean;
  allied: boolean;
  /** Kampf mit der eigenen Person: greift an / wird angegriffen */
  war: boolean;
}
interface Hud {
  t: number;
  troops: number;
  limit: number;
  gold: number;
  land: number;
  /** Land des ganzen Teams, null ohne Team */
  team: number | null;
  dead: boolean;
  realms: Realm[];
  small: number;
  fronts: { s: number; to: number; n: number }[];
  asks: number[];
  pacts: { s: number; left: number; more: boolean; asked: boolean }[];
  costs: Record<string, number>;
  baseReady: boolean;
  behind: number;
  over: boolean;
}
interface News {
  id: number;
  text: string;
  bad: boolean;
}
/** Nach dem Antippen den Fokus abgeben, damit Leertaste und Ziffern wieder der Karte gehören */
const release = () => (document.activeElement as HTMLElement | null)?.blur();
const COSTS = Object.keys(MARCH_COST) as (keyof typeof MARCH_COST)[];
function hudOf(w: MarchWorld, seat: number | null, behind: number): Hud {
  const nations = marchNations(w);
  const me = seat ?? 0;
  const p = w.pl[me];
  return {
    t: w.t, troops: p.troops, limit: marchLimit(w, me), gold: p.gold, land: marchShare(w, me), team: p.team < 0 ? null : w.pl.reduce((n, x, s) => n + (x.team === p.team ? marchShare(w, s) : 0), 0), dead: p.dead, behind, over: w.over,
    realms: w.pl.slice(0, nations).map((x, s) => ({ s, land: marchShare(w, s), troops: x.troops, dead: x.dead, allied: seat !== null && marchAllied(w, seat, s), war: w.fronts.some((f) => (f.s === me && f.to === s) || (f.s === s && f.to === me)) })).sort((a, b) => b.land - a.land || a.s - b.s),
    small: w.pl.slice(nations).filter((x) => !x.dead).length,
    fronts: seat === null ? [] : w.fronts.filter((f) => f.s === seat || f.to === seat).map(({ s, to, n }) => ({ s, to, n })),
    asks: w.asks.filter((a) => a.b === seat).map((a) => a.a),
    pacts: seat === null ? [] : w.pacts.filter((x) => x.a === seat || x.b === seat).map((x) => ({ s: x.a === seat ? x.b : x.a, left: x.until - w.t, more: x.more.includes(seat), asked: x.more.length > 0 && !x.more.includes(seat) })),
    costs: Object.fromEntries(COSTS.map((b) => [b, seat === null ? MARCH_COST[b] : marchCost(w, seat, b)])),
    baseReady: seat !== null && !!marchBase(w, seat, 0),
  };
}

export function MarchBoard(p: BoardProps) {
  return <MarchMapBoard key={p.view.id} {...p} />;
}

function MarchMapBoard({ view: raw, game, seat, myTurn, busy, move, nameOf, clockOffset }: BoardProps) {
  const { t } = useTranslation();
  const view = raw as MarchView;
  const { set } = view;
  const { world, advance } = useMarch(view, clockOffset);
  const { map } = world.current;
  const nations = set.humans + set.nations;
  const names = useMemo(
    () => Array.from({ length: nations + set.tribes }, (_, s) => (s < set.humans ? nameOf(s) : s < nations ? REALMS[s - set.humans] : t("Minor state {{n}}", { n: s - nations + 1 }))),
    [nations, set.tribes, set.humans, game.seats], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const [hud, setHud] = useState<Hud>(() => hudOf(world.current, seat, 0));
  const playing = myTurn && game.status === "running" && !view.end;
  const alone = game.seats.length === 1;
  const [tool, setTool] = useState<MarchTool>("attack");
  const [share, setShare] = useState(40);
  const [selected, setSelected] = useState<number | null>(null);
  const [news, setNews] = useState<News[]>([]);
  const [zoomed, setZoomed] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const look = useRef<Look>({ z: 0, x: 0, y: 0 });
  const box = useRef({ width: 0, height: 0 });
  const hover = useRef<number | null>(null);
  const pick = useRef<number | null>(null);
  const nextNews = useRef(1);

  const say = (text: string, bad = false) => {
    const id = nextNews.current++;
    setNews((x) => [...x.filter((n) => n.text !== text).slice(-3), { id, text, bad }]);
    window.setTimeout(() => setNews((x) => x.filter((n) => n.id !== id)), 6000);
  };
  const order = (o: object) => move({ t: "order", o });

  // ------------------------------------------------------------ Karte
  const fit = () => Math.min(box.current.width / map.w, box.current.height / map.h);
  const setLook = (l: Look) => {
    const z = Math.max(fit(), Math.min(MAX_ZOOM, l.z));
    const side = (space: number, len: number, at: number) => (len <= space ? (space - len) / 2 : Math.max(space - len, Math.min(0, at)));
    look.current = { z, x: side(box.current.width, map.w * z, l.x), y: side(box.current.height, map.h * z, l.y) };
    setZoomed(z > fit() * 1.02);
  };
  const zoomBy = (f: number, cx = box.current.width / 2, cy = box.current.height / 2) => {
    const l = look.current;
    const z = Math.max(fit(), Math.min(MAX_ZOOM, l.z * f));
    setLook({ z, x: cx - ((cx - l.x) / l.z) * z, y: cy - ((cy - l.y) / l.z) * z });
  };
  /** Vorschau unter dem Zeiger; der Weg eines Angriffs wird nur beim Wechsel des Feldes oder ab und zu gesucht */
  const aim = useRef<{ key: string; way: ReturnType<typeof marchWay> }>({ key: "", way: null });
  const ghostOf = (w: MarchWorld): Ghost | null => {
    const c = hover.current;
    if (c === null || !playing || seat === null || w.pl[seat].dead) return null;
    if (!view.started) return { c, ok: marchHomeOk(map, c), r: 0 };
    if (isBuild(tool)) {
      const site = marchSite(w, seat, tool, c);
      const text = !site ? undefined : site.up ? t("Level {{n}}", { n: site.up.lv + 1 }) : undefined;
      return { c: site?.c ?? c, ok: !!site && w.pl[seat].gold >= marchCost(w, seat, tool), r: rangeOf(tool), text };
    }
    if (tool === "warship") return { c, ok: !!marchHarborFor(w, seat, c), r: rangeOf(tool) };
    if (isRocket(tool)) return { c, ok: !!map.ground[c] && !!marchBase(w, seat, c) && w.pl[seat].gold >= MARCH_COST[tool] && !marchAllied(w, seat, w.owner[c] - 1), r: rangeOf(tool) };
    if (tool !== "attack") return null;
    if (pick.current !== null) return { c, ok: !!map.sea[c], r: 0 };
    const key = `${c}-${Math.floor(w.t / 5)}`;
    if (aim.current.key !== key) aim.current = { key, way: marchWay(w, seat, c) };
    return aim.current.way ? { c, ok: true, r: 0, text: aim.current.way === "sea" ? `⛵ ${t("by boat")}` : undefined } : null;
  };
  const live = useRef({ say, zoomBy, setLook, playing, t, move, seat, view, names, selected, ghostOf });
  live.current = { say, zoomBy, setLook, playing, t, move, seat, view, names, selected, ghostOf };

  useEffect(() => {
    const el = canvas.current!;
    const px = Math.min(2, window.devicePixelRatio || 1);
    const c = el.getContext("2d")!;
    const measure = () => {
      const width = el.parentElement!.clientWidth;
      const height = Math.round(Math.max(300, Math.min(gameHeight(el) - 385, (width * map.h) / map.w)));
      if (width === box.current.width && height === box.current.height) return;
      const whole = !look.current.z || look.current.z <= fit() * 1.02;
      box.current = { width, height };
      el.width = Math.round(width * px);
      el.height = Math.round(height * px);
      el.style.height = `${height}px`;
      live.current.setLook(whole ? { z: 0, x: 0, y: 0 } : look.current);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el.parentElement!);
    window.addEventListener("resize", measure);
    // React hört auf das Mausrad nur passiv, hier darf die Seite aber nicht mitrollen
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      live.current.zoomBy(e.deltaY < 0 ? 1.18 : 1 / 1.18, e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", wheel, { passive: false });

    const ground = drawGround(map);
    const realms = new RealmLayer(map, nations + set.tribes, nations);
    let fx: Fx[] = [];
    let hudAt = 0;
    let askAt = 0;
    let count = 0;
    let id = 0;
    const loop = () => {
      id = requestAnimationFrame(loop);
      const now = performance.now();
      const { w, part, events, behind, wait } = advance();
      const { say: tell, t: tr, seat: me, view: v, names: who, playing: on } = live.current;
      const at = (s: number) => who[s] ?? tr("free land");
      for (const ev of events) {
        if (FX_MS[ev.e] && fx.length < 200) fx.push({ ev, at: now });
        const mine = "s" in ev && ev.s === me;
        const atMe = ("to" in ev && ev.to === me) || ("by" in ev && ev.by === me);
        if (ev.e === "blast") playSound("boom", ev.b === "big" ? 0.7 : 1, 0.9);
        else if (ev.e === "stopped") playSound("zap");
        else if (ev.e === "dead" && ev.s < nations) {
          tell(ev.by >= 0 ? tr("{{a}} has conquered {{b}}.", { a: at(ev.by), b: at(ev.s) }) : tr("{{b}} has been wiped out.", { b: at(ev.s) }), mine);
          playSound(mine ? "lose" : "take");
        }
        if (!mine && !atMe) continue;
        if (ev.e === "attack" && atMe) {
          tell(tr("{{a}} is attacking you!", { a: at(ev.s) }), true);
          playSound("hurt", 1, 0.7);
        } else if (ev.e === "landed") {
          if (atMe) tell(tr("{{a}} has landed on your coast!", { a: at(ev.s) }), true);
          playSound("splash", 1, 0.6);
        } else if (ev.e === "pact") {
          tell(tr("Alliance with {{a}}.", { a: at(mine ? ev.to : ev.s) }));
          playSound("good");
        } else if (ev.e === "asked" && atMe) playSound("turn");
        else if (ev.e === "refused" && atMe) tell(tr("{{a}} declines the alliance.", { a: at(ev.s) }), true);
        else if (ev.e === "broken") {
          if (atMe) tell(tr("{{a}} has broken the alliance with you!", { a: at(ev.s) }), true);
          playSound("error");
        } else if (ev.e === "expired") tell(tr("The alliance with {{a}} has expired.", { a: at(mine ? ev.to : ev.s) }));
        else if (ev.e === "gift" && atMe) {
          tell(ev.gold ? tr("{{a}} sends you {{n}} gold.", { a: at(ev.s), n: short(ev.n) }) : tr("{{a}} sends you {{n}} troops.", { a: at(ev.s), n: short(ev.n) }));
          playSound("coin");
        } else if (ev.e === "trade" && mine) playSound("coin", 1, 0.25);
        else if (ev.e === "shell") playSound("cannon", 1.2, 0.3);
        else if (ev.e === "sunk" || ev.e === "caught") {
          if (mine) tell(ev.e === "sunk" ? tr("{{a}} has sunk one of your ships.", { a: at(ev.by) }) : tr("{{a}} has captured one of your merchant ships.", { a: at(ev.by) }), true);
          playSound(ev.e === "sunk" ? "splash" : "claim", 1, 0.6);
        } else if (ev.e === "captured") playSound(mine ? "hurt" : "claim", 1, 0.6);
        else if (ev.e === "enclosed") {
          if (mine) tell(tr("{{a}} has surrounded and taken part of your land.", { a: at(ev.by) }), true);
          else playSound("claim", 1, 0.5);
        }
      }
      if (v.started && wait) {
        const left = Math.ceil(wait / 1000);
        if (left !== count) playSound("count");
        count = left;
      } else if (count) {
        count = 0;
        playSound("go");
        // Ganz am Anfang ist das eigene Reich winzig: näher heran
        if (me !== null && !w.pl[me].dead && look.current.z <= fit() * 1.02) {
          const z = Math.max(fit(), Math.min(9, fit() * 2));
          const home = w.pl[me].home;
          live.current.setLook({ z, x: box.current.width / 2 - ((home % map.w) + 0.5) * z, y: box.current.height / 2 - (Math.floor(home / map.w) + 0.5) * z });
        }
      }
      fx = fx.filter((f) => now - f.at < (FX_MS[f.ev.e] ?? 0));
      if (pick.current !== null && !w.ships.some((x) => x.id === pick.current)) pick.current = null;
      realms.update(w);
      paintMarch({ c, width: box.current.width, height: box.current.height, px, look: look.current, ground, realms, w, part, ms: now, fx, seat: me, names: who, ghost: live.current.ghostOf(w), pick: pick.current, selected: live.current.selected, homes: !v.started });
      if (wait) {
        c.fillStyle = "#fff";
        c.strokeStyle = "#000a";
        c.lineWidth = 8;
        c.font = "800 96px system-ui, sans-serif";
        c.strokeText(String(count), box.current.width / 2, box.current.height / 2);
        c.fillText(String(count), box.current.width / 2, box.current.height / 2);
      }
      if (now - hudAt > 220) {
        hudAt = now;
        setHud(hudOf(w, me, behind));
      }
      // Hier ist das Spiel schon entschieden: den Server bitten, gleich nachzusehen
      if (w.over && !v.end && v.started && on && now - askAt > 1500) {
        askAt = now;
        live.current.move({ t: "check" });
      }
    };
    id = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(id);
      watch.disconnect();
      window.removeEventListener("resize", measure);
      el.removeEventListener("wheel", wheel);
    };
  }, [advance]); // eslint-disable-line react-hooks/exhaustive-deps

  // Wer allein spielt und das Fenster schließt, soll sein Reich nicht verlieren
  const leaving = useRef(() => {});
  leaving.current = () => {
    if (playing && alone && view.started && view.rate > 0) move({ t: "rate", n: 0 });
  };
  useEffect(() => {
    const hide = () => document.hidden && leaving.current();
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      leaving.current();
    };
  }, []);

  // ------------------------------------------------------------ Befehle
  const no = (text: string) => {
    playSound("error");
    say(t(text), true);
  };
  const inspect = (c: number) => {
    const s = world.current.owner[c] - 1;
    setSelected(s >= 0 && s < nations && s !== seat ? s : null);
    playSound("tick");
  };
  const use = (c: number) => {
    const w = world.current;
    if (!playing || seat === null) return inspect(c);
    if (!view.started) {
      if (!marchHomeOk(map, c)) return no("There is not enough land here");
      playSound("place");
      return move({ t: "home", c });
    }
    if (w.pl[seat].dead) return inspect(c);
    if (tool === "look") return inspect(c);
    const gold = w.pl[seat].gold;
    if (tool === "attack") {
      // Zuerst nach einem eigenen Kriegsschiff schauen
      const [x, y] = [(c % map.w) + 0.5, Math.floor(c / map.w) + 0.5];
      const near = Math.max(1.8, 13 / look.current.z);
      const ship = w.ships.find((q) => {
        if (q.b !== "warship" || q.s !== seat) return false;
        const p = shipSpot(w, q, 0);
        return Math.hypot(p.x - x, p.y - y) < near;
      });
      if (ship && ship.id !== pick.current) {
        pick.current = ship.id;
        return playSound("tick");
      }
      if (pick.current !== null) {
        const shipId = pick.current;
        pick.current = null;
        if (!map.sea[c]) return playSound("tick");
        playSound("step");
        return order({ t: "sail", id: shipId, c });
      }
      if (!map.ground[c] || w.owner[c] === seat + 1) return;
      const other = w.owner[c] - 1;
      if (marchAllied(w, seat, other)) {
        setSelected(other);
        return no("You are allied. End the alliance first.");
      }
      if (!marchWay(w, seat, c)) return no("You cannot get there. You need a coast for boats.");
      if ((w.pl[seat].troops * share) / 100 < 20) return no("Not enough troops");
      order({ t: "go", c, p: share });
      return playSound("push");
    }
    if (isRocket(tool)) {
      if (!w.builds.some((b) => b.s === seat && b.b === "base")) return no("You need a rocket base first.");
      if (!marchBase(w, seat, c)) return no("Not ready yet.");
      if (gold < MARCH_COST[tool]) return no("Not enough gold");
      if (!map.ground[c] || marchAllied(w, seat, w.owner[c] - 1)) return no("This does not work here.");
      order({ t: "fire", b: tool, c });
      return playSound("launch");
    }
    if (tool === "warship") {
      if (!w.builds.some((b) => b.s === seat && b.b === "harbor")) return no("You need a harbor first.");
      if (!marchHarborFor(w, seat, c)) return no("Tap the sea near one of your harbors.");
      if (w.ships.filter((x) => x.s === seat && x.b === "warship").length >= MARCH_MAX_WARSHIPS) return no("You already have six warships.");
    } else if (!marchSite(w, seat, tool, c)) return no(tool === "harbor" ? "Harbors belong on your coast, with some distance to other buildings." : "Build on your own land, with some distance to other buildings.");
    if (gold < marchCost(w, seat, tool)) return no("Not enough gold");
    order({ t: "build", b: tool, c });
    playSound("place");
  };

  // --------------------------------------------------------- Maus und Finger
  const fingers = useRef(new Map<number, [number, number]>());
  const drag = useRef<{ x: number; y: number; moved: boolean; button: number } | null>(null);
  const pinch = useRef<number | null>(null);
  const cellAt = (e: React.PointerEvent): number | null => {
    const r = canvas.current!.getBoundingClientRect();
    const l = look.current;
    const x = Math.floor((e.clientX - r.left - l.x) / l.z);
    const y = Math.floor((e.clientY - r.top - l.y) / l.z);
    return x < 0 || y < 0 || x >= map.w || y >= map.h ? null : y * map.w + x;
  };
  const down = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    pinch.current = null;
    drag.current = fingers.current.size > 1 ? null : { x: e.clientX, y: e.clientY, moved: false, button: e.button };
  };
  const moving = (e: React.PointerEvent) => {
    const old = fingers.current.get(e.pointerId);
    if (old) {
      fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
      const by = fingers.current.size;
      const [dx, dy] = [(e.clientX - old[0]) / by, (e.clientY - old[1]) / by];
      if (by === 2) {
        const [a, b] = [...fingers.current.values()];
        const far = Math.hypot(a[0] - b[0], a[1] - b[1]);
        const r = canvas.current!.getBoundingClientRect();
        if (pinch.current) zoomBy(far / pinch.current, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top);
        pinch.current = far;
        return setLook({ ...look.current, x: look.current.x + dx, y: look.current.y + dy });
      }
      const d = drag.current;
      if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) d.moved = true;
      if (d?.moved) return setLook({ ...look.current, x: look.current.x + dx, y: look.current.y + dy });
    }
    hover.current = cellAt(e);
  };
  const up = (e: React.PointerEvent) => {
    fingers.current.delete(e.pointerId);
    pinch.current = null;
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved || e.type === "pointercancel") return;
    const c = cellAt(e);
    if (c !== null) {
      if (d.button === 2) inspect(c);
      else if (d.button === 0) use(c);
    }
    if (e.pointerType !== "mouse") hover.current = null;
  };

  // ------------------------------------------------------------ Tastatur
  const speed = (n: number) => move({ t: "rate", n });
  const lastRate = useRef(1);
  if (view.rate) lastRate.current = [0, 1, 2, 4].indexOf(view.rate);
  const canRate = playing && view.started && alone;
  const tools = MARCH_TOOLS.filter((x) => set.rockets || !["shield", "base", "rocket", "big"].includes(x.id));
  const choose = (x: MarchToolInfo) => {
    setTool(x.id);
    pick.current = null;
    playSound("tick");
  };
  const keys = useRef((_: KeyboardEvent) => {});
  keys.current = (e) => {
    if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey || !playing) return;
    const key = e.key.toLowerCase();
    const x = tools.find((q) => q.key === key);
    const step = 70;
    const pan: Record<string, [number, number]> = { arrowleft: [step, 0], arrowright: [-step, 0], arrowup: [0, step], arrowdown: [0, -step] };
    const at = SHARES.indexOf(share);
    if (x) choose(x);
    else if (key === "q") setShare(SHARES[Math.max(0, at - 1)]);
    else if (key === "e") setShare(SHARES[Math.min(SHARES.length - 1, at + 1)]);
    else if (key === " " && canRate) !e.repeat && speed(view.rate ? 0 : lastRate.current);
    else if (key === "+") zoomBy(1.3);
    else if (key === "-") zoomBy(1 / 1.3);
    else if (pan[key]) setLook({ ...look.current, x: look.current.x + pan[key][0], y: look.current.y + pan[key][1] });
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  const now = useNow(!!view.until && !view.started, clockOffset);
  const ready = seat !== null && view.ready[seat];
  const info = tools.find((x) => x.id === tool) ?? tools[0];
  const inGame = playing && view.started && !hud.dead;
  const picked = selected === null ? undefined : hud.realms.find((r) => r.s === selected);
  const dot = (s: number) => <i className={classes.dot} style={{ background: realmColor(s, nations) }} />;
  const quit = (s: number) =>
    modals.openConfirmModal({
      title: t("End the alliance with {{a}}?", { a: names[s] }), children: <Text size="sm">{t("For 30 seconds everyone sees you as a traitor and your land is easier to conquer.")}</Text>,
      labels: { confirm: t("End alliance"), cancel: t("Cancel") }, confirmProps: { color: "red" }, zIndex: 450, onConfirm: () => order({ t: "leave", to: s }),
    });
  return (
    <Stack gap="xs">
      <div className={classes.bar}>
        {seat !== null && (
          <>
            <div className={classes.troops}>
              <span>{t("Troops")}</span>
              <b>{short(hud.troops)} <small>/ {short(hud.limit)}</small></b>
              <div className={classes.meter} role="img" aria-label={t("Troops")}><div style={{ width: `${Math.min(100, (100 * hud.troops) / hud.limit)}%` }} /><i /></div>
            </div>
            <div className={classes.fact}><span>{t("Gold")}</span><b>🪙 {short(hud.gold)}</b></div>
            <div className={classes.fact}><span>{t("Your land")}</span><b>{hud.land.toFixed(1)} %</b></div>
            {hud.team !== null && <div className={classes.fact}><span>{t("Your team")}</span><b>{hud.team.toFixed(1)} %</b></div>}
          </>
        )}
        <div className={classes.fact}><span>{t("Goal")}</span><b>{set.goal} %</b></div>
        <div className={classes.fact}><span>{t("Time left")}</span><b>{formatClock(((marchEnd(set) - hud.t) / MARCH_HZ) * 1000)}</b></div>
        {canRate && (
          <Group gap={6} ml="auto" wrap="nowrap">
            <Tooltip label={`${view.rate ? t("Pause") : t("Continue")} (${t("Space bar")})`} withArrow zIndex={450}>
              <ActionIcon size={30} variant={view.rate ? "default" : "filled"} onClick={() => { release(); speed(view.rate ? 0 : lastRate.current); }} aria-label={view.rate ? t("Pause") : t("Continue")}>{view.rate ? <IconPlayerPause size={16} /> : <IconPlayerPlay size={16} />}</ActionIcon>
            </Tooltip>
            <SegmentedControl size="xs" value={String(lastRate.current)} onChange={(x) => { release(); speed(Number(x)); }} data={SPEEDS.map((n) => ({ value: String(n), label: `${[0, 1, 2, 4][n]}×` }))} aria-label={t("Speed")} />
          </Group>
        )}
      </div>

      {!view.started && !view.end && (
        <div className={classes.prepare}>
          <Group gap="sm" wrap="nowrap" justify="center">
            <Text size="sm">{t("Tap the map to choose where your realm begins.")}{view.until ? ` ${formatClock(view.until - now)}` : ""}</Text>
            {playing && <Button size="xs" style={{ flexShrink: 0 }} loading={busy} color={ready ? "gray" : undefined} onClick={() => move({ t: "ready", on: !ready })}>{alone ? t("Start") : ready ? t("Not ready yet") : t("I am ready")}</Button>}
          </Group>
          {!alone && <Text size="xs" ta="center">{view.ready.map((x, i) => (view.gone[i] ? null : `${x ? "✅" : "⏳"} ${nameOf(i)}`)).filter(Boolean).join("   ")}</Text>}
        </div>
      )}

      <div className={classes.stage}>
        <canvas
          ref={canvas} role="img" aria-label={t("Map")} data-aim={(playing && tool !== "look") || undefined}
          onPointerDown={down} onPointerMove={moving} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => { hover.current = null; }} onContextMenu={(e) => e.preventDefault()}
        />
        {view.started && (
          <ol className={classes.board} aria-label={t("Ranking")}>
            {hud.realms.map((r) => (
              <li key={r.s} data-me={r.s === seat || undefined} data-dead={r.dead || undefined}>
                <button type="button" disabled={r.s === seat || r.dead} onClick={() => { release(); setSelected(selected === r.s ? null : r.s); }}>
                  {dot(r.s)}<span>{names[r.s]}</span><em aria-hidden>{r.dead ? "" : r.allied ? "🤝" : r.war ? "⚔️" : ""}</em><b>{r.dead ? "–" : `${r.land.toFixed(1)} %`}</b>
                </button>
              </li>
            ))}
            {hud.small > 0 && <li><Text size="xs" c="gray.4" px={6}>{t("Minor states: {{n}}", { n: hud.small })}</Text></li>}
          </ol>
        )}
        {(hud.behind > 30 || (playing && view.started && !view.rate && !view.end)) && (
          <div className={classes.top}><Text size="sm">{hud.behind > 30 ? t("Catching up with the game…") : `⏸ ${t("Paused. You can still give orders.")}`}</Text></div>
        )}
        <div className={classes.zoom}>
          <ActionIcon variant="default" onClick={() => { release(); zoomBy(1.4); }} aria-label={t("Zoom in")}><IconPlus size={16} /></ActionIcon>
          <ActionIcon variant="default" disabled={!zoomed} onClick={() => { release(); zoomBy(1 / 1.4); }} aria-label={t("Zoom out")}><IconMinus size={16} /></ActionIcon>
        </div>
        <div className={classes.side}>
          {inGame && hud.asks.map((s) => (
            <div key={`a${s}`} className={classes.card}>
              <span>{dot(s)}{t("{{a}} offers you an alliance.", { a: names[s] })}</span>
              <Group gap={4} wrap="nowrap">
                <Button size="compact-xs" onClick={() => { release(); order({ t: "ask", to: s }); }}>{t("Accept")}</Button>
                <Button size="compact-xs" variant="default" onClick={() => { release(); order({ t: "no", to: s }); }}>{t("Decline")}</Button>
              </Group>
            </div>
          ))}
          {inGame && hud.pacts.filter((x) => x.left < 45 * MARCH_HZ && !x.more).map((x) => (
            <div key={`p${x.s}`} className={classes.card}>
              <span>{dot(x.s)}{t("Alliance with {{a}} ends in {{n}} s.", { a: names[x.s], n: Math.ceil(x.left / MARCH_HZ) })}</span>
              <Button size="compact-xs" onClick={() => { release(); order({ t: "ask", to: x.s }); }}>{t("Extend")}</Button>
            </div>
          ))}
          {hud.fronts.map((f) => (
            <div key={`${f.s}-${f.to}`} className={classes.front} data-bad={f.to === seat || undefined}>
              {f.s === seat ? <>→ {f.to < 0 ? t("free land") : names[f.to]}</> : <>← {names[f.s]}</>} <b>{short(f.n)}</b>
              {f.s === seat && inGame && <button type="button" aria-label={t("Retreat")} title={t("Retreat (costs a tenth of the troops)")} onClick={() => { release(); order({ t: "stop", to: f.to }); playSound("step"); }}><IconX size={12} /></button>}
            </div>
          ))}
        </div>
        <div className={classes.news} aria-live="polite">{news.map((n) => <span key={n.id} data-bad={n.bad || undefined}>{n.text}</span>)}</div>
        {picked && !picked.dead && (
          <div className={classes.panel}>
            <Group justify="space-between" wrap="nowrap" gap="xs">
              <Text size="sm" fw={700} truncate>{dot(picked.s)}{names[picked.s]}</Text>
              <ActionIcon size="sm" variant="subtle" color="gray" onClick={() => setSelected(null)} aria-label={t("Close")}><IconX size={14} /></ActionIcon>
            </Group>
            <Text size="xs">{t("{{n}} troops, {{p}} % of the land", { n: short(picked.troops), p: picked.land.toFixed(1) })}</Text>
            {inGame && (
              <Group gap={4} mt={4}>
                {!picked.allied && marchCanAsk(world.current, seat!, picked.s) && <Button size="compact-xs" onClick={() => { release(); order({ t: "ask", to: picked.s }); say(t("Alliance offered to {{a}}.", { a: names[picked.s] })); }}>🤝 {t("Offer alliance")}</Button>}
                {picked.allied && (
                  <>
                    <Button size="compact-xs" variant="default" onClick={() => { release(); order({ t: "give", to: picked.s, gold: false, p: 20 }); }}>{t("Send 20 % troops")}</Button>
                    <Button size="compact-xs" variant="default" onClick={() => { release(); order({ t: "give", to: picked.s, gold: true, p: 50 }); }}>{t("Send 50 % gold")}</Button>
                    {marchPact(world.current, seat!, picked.s) && <Button size="compact-xs" color="red" variant="light" onClick={() => quit(picked.s)}>{t("End alliance")}</Button>}
                  </>
                )}
              </Group>
            )}
          </div>
        )}
      </div>

      {inGame && (
        <>
          <Group gap="xs" justify="center">
            <Text size="sm">{t("Send troops")}</Text>
            <SegmentedControl size="xs" value={String(share)} onChange={(x) => { release(); setShare(Number(x)); }} data={SHARES.map((n) => ({ value: String(n), label: `${n} %` }))} aria-label={t("Send troops")} />
            <Text size="xs" c="dimmed">= {short((hud.troops * share) / 100)} · {t("Keys Q and E")}</Text>
            <Group gap={2} wrap="nowrap">{EMOTES.map((x, i) => <button key={x} type="button" className={classes.emote} aria-label={t("Show {{x}} to everyone", { x })} onClick={() => { release(); order({ t: "say", e: i }); }}>{x}</button>)}</Group>
          </Group>
          <div className={classes.tools}>
            {tools.map((x) => {
              const cost = hud.costs[x.id];
              const blocked = isRocket(x.id) && !hud.baseReady;
              return (
                <button key={x.id} type="button" aria-pressed={info.id === x.id} data-tool={x.id} data-poor={(cost !== undefined && hud.gold < cost) || blocked || undefined} title={t(x.hint)} onClick={() => { release(); choose(x); }}>
                  <svg viewBox="0 0 24 24" width={20} height={20} aria-hidden><path d={SIGNS[x.id]} fill="currentColor" /></svg><span>{t(x.name)}</span>
                  <small>{cost ? `🪙 ${cost}` : "\u00a0"}</small><kbd>{x.key}</kbd>
                </button>
              );
            })}
          </div>
          <Text size="xs" c="dimmed" ta="center">{t(info.hint)} {t("Drag to move the map, mouse wheel or two fingers to zoom.")}</Text>
        </>
      )}
      {seat !== null && view.started && !view.end && hud.dead && <Text ta="center" fw={600}>{t("Your realm has fallen. You can keep watching.")}</Text>}
      {view.end && (
        <Stack gap={4} align="center">
          <Text fw={700}>{view.end.best.length ? t(view.end.best.length > 1 ? "{{a}} rule the map." : "{{a}} rules the map.", { a: view.end.best.map((s) => names[s]).join(", ") }) : t("Game over")}</Text>
          <Group gap="sm" justify="center">{view.end.share.map((n, i) => <Group key={i} gap={5} wrap="nowrap"><SeatDot seat={i} /><Text size="sm">{nameOf(i)}: {n.toFixed(1)} %</Text></Group>)}</Group>
        </Stack>
      )}
    </Stack>
  );
}
