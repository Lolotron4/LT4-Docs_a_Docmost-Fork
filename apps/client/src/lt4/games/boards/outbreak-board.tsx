// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Brett für "Sperrstunde": Stadtplan zum Verschieben und Vergrößern, Werkzeuge darunter.
import { useEffect, useRef, useState } from "react";
import { ActionIcon, Badge, Button, Group, SegmentedControl, Stack, Text, Tooltip } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconMinus, IconPlayerPause, IconPlayerPlay, IconPlus } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  acrossRoad, bridgeCells, BuildKind, BUILD_KINDS, canBuild, canSwarm, CITY_SIZES, cityWalkable, GROUND, HordeKind, lineCells, OUTBREAK_GOAL, OUTBREAK_HZ, OUTBREAK_RANGE, outbreakCount, OutbreakEvent,
  outbreakMoney, OutbreakWorld, outbreakEnd, StrikeKind,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { gameHeight } from "../full-screen";
import { playSound, SoundName } from "../game-sound";
import { formatClock, SeatDot, useNow } from "../parts";
import { isTyping } from "../use-directions";
import { useOutbreak } from "../use-outbreak";
import { drawCity, FX_MS, Fx, Ghost, Look, paintOutbreak, squadAt } from "./outbreak-art";
import { OutbreakChart } from "./outbreak-chart";
import { DEFENSE_TOOLS, FREE_KIND, FREE_TOOLS, HAND, HORDE_TOOLS, LINES, REMOVE, RULES_OF_CITY, STRIKE_TOOLS, Tool, ToolInfo } from "./outbreak-names";
import classes from "./outbreak.module.css";

interface Hud {
  t: number;
  count: [number, number, number, number, number];
  money: number;
  rule: number;
  rest: Record<StrikeKind, number>;
  evo: number[];
  history: number[][];
  behind: number;
  over: boolean;
}
interface News {
  id: number;
  text: string;
  bad: boolean;
}
const SPEEDS = [1, 2, 3];
const EVENT_SOUNDS: Partial<Record<OutbreakEvent["e"], [SoundName, number?]>> = {
  bite: ["hurt", 1.3], turn: ["engine", 0.7], boom: ["boom"], mine: ["crash"], blast: ["boom", 0.8], cure: ["powerup"], outbreak: ["error", 0.6], howl: ["engine", 0.5], broken: ["crash", 0.7], lost: ["brick"], lift: ["claim"],
};
const COLOR: Partial<Record<Tool, string>> = { wall: "#ffa94d", gate: "#74c0fc", wire: "#dee2e6", evac: "#ffe066", cure: "#66d9e8", bomb: "#ff8787", swarm: "#a9e34b", howl: "#a9e34b" };
const percent = (n: number, all: number) => Math.round((100 * n) / all);

export function OutbreakBoard(p: BoardProps) {
  // Stadt und Einstellungen stehen fest, sobald das Spiel läuft
  return <CityBoard key={p.view.city.id} {...p} />;
}

function CityBoard({ view, game, seat, myTurn, busy, move, nameOf, clockOffset }: BoardProps) {
  const { t } = useTranslation();
  const { city, set, people } = view;
  const [setup] = useState(set);
  const { world, advance } = useOutbreak(setup, city, clockOffset);
  const size = CITY_SIZES[setup.size as keyof typeof CITY_SIZES];
  const horde = seat !== null && seat === setup.horde;
  const playing = myTurn && game.status === "running" && !city.end;
  const mates: number[] = game.seats.map((_, i) => i).filter((i) => view.cityOf[i] === view.own && !view.gone[i]);
  const alone = mates.length <= 1;
  const [tool, setTool] = useState<Tool>("hand");
  const [hud, setHud] = useState<Hud>(() => hudOf(world.current, seat, 0));
  const [news, setNews] = useState<News[]>([]);
  const [zoomed, setZoomed] = useState(false);
  const [chart, setChart] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const look = useRef<Look>({ z: 0, x: 0, y: 0 });
  const box = useRef({ width: 0, height: 0 });
  const hover = useRef<number | null>(null);
  const line = useRef<number | null>(null);
  const pick = useRef<number | null>(null);
  const nextNews = useRef(1);

  const free = setup.free;
  const tools: ToolInfo[] = horde ? HORDE_TOOLS : [HAND, ...(free ? FREE_TOOLS : []), ...DEFENSE_TOOLS, ...STRIKE_TOOLS.filter((x) => x.id !== "blast" || world.current.city.ground.includes(GROUND.bridge)), REMOVE];
  const info = tools.find((x) => x.id === tool) ?? tools[0];
  useEffect(() => {
    if (horde) setTool("swarm");
  }, [horde]);

  const say = (text: string, bad = false) => {
    const id = nextNews.current++;
    setNews((x) => [...x.filter((n) => n.text !== text).slice(-2), { id, text, bad }]);
    window.setTimeout(() => setNews((x) => x.filter((n) => n.id !== id)), 6000);
  };
  const order = (o: object) => move({ t: "order", o });

  // ------------------------------------------------------------ Stadtplan
  const fit = () => Math.min(box.current.width / size.w, box.current.height / size.h);
  const clampLook = (l: Look): Look => {
    const z = Math.max(fit(), Math.min(46, l.z));
    const side = (space: number, len: number, at: number) => (len <= space ? (space - len) / 2 : Math.max(space - len, Math.min(0, at)));
    return { z, x: side(box.current.width, size.w * z, l.x), y: side(box.current.height, size.h * z, l.y) };
  };
  const setLook = (l: Look) => {
    look.current = clampLook(l);
    setZoomed(look.current.z > fit() * 1.02);
  };
  const zoomBy = (f: number, cx = box.current.width / 2, cy = box.current.height / 2) => {
    const l = look.current;
    const z = Math.max(fit(), Math.min(46, l.z * f));
    setLook({ z, x: cx - ((cx - l.x) / l.z) * z, y: cy - ((cy - l.y) / l.z) * z });
  };
  const live = useRef({ say, zoomBy, setLook, clampLook, tool, playing, horde, t, move, seat, city });
  live.current = { say, zoomBy, setLook, clampLook, tool, playing, horde, t, move, seat, city };

  useEffect(() => {
    const el = canvas.current!;
    const px = Math.min(2, window.devicePixelRatio || 1);
    const c = el.getContext("2d")!;
    const measure = () => {
      const width = el.parentElement!.clientWidth;
      const height = Math.round(Math.max(280, Math.min(gameHeight(el) - 395, (width * size.h) / size.w)));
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

    let map = drawCity(world.current.city);
    let bridges = world.current.city.ground.filter((g) => g === GROUND.bridge).length;
    let fx: Fx[] = [];
    const aims = new Map<number, number>();
    let hudAt = 0;
    let askAt = 0;
    let warned = world.current.strikes.filter((s) => s.b === "outbreak").map((s) => `${s.c}-${s.at}`);
    let bitten = false;
    let id = 0;
    const loop = () => {
      id = requestAnimationFrame(loop);
      const now = performance.now();
      const { w, part, events, behind } = advance();
      const { say: tell, t: tr, city: at } = live.current;
      const left = w.city.ground.filter((g) => g === GROUND.bridge).length;
      if (left !== bridges) {
        map = drawCity(w.city);
        bridges = left;
      }
      let shots = 0;
      for (const ev of events) {
        if (fx.length < 500) fx.push({ ev, at: now });
        if (ev.e === "shot") {
          if (shots++ === 0) playSound(ev.by === "sniper" ? "cannon" : "shot", ev.by === "tower" ? 1.2 : 1, ev.by === "sniper" ? 0.35 : 0.4);
          if (ev.by === "tower") {
            const b = w.builds.find((q) => q.b === "tower" && (q.c % w.city.w) + 0.5 === ev.x && Math.floor(q.c / w.city.w) + 0.5 === ev.y);
            if (b) aims.set(b.id, Math.atan2(ev.ty - ev.y, ev.tx - ev.x));
          }
          continue;
        }
        const sound = EVENT_SOUNDS[ev.e];
        if (sound) playSound(sound[0], sound[1] ?? 1, ev.e === "bite" || ev.e === "turn" ? 0.4 : 0.8);
        if (ev.e === "bite" && !bitten) tell(tr("The first person has been bitten."), true);
        if (ev.e === "bite") bitten = true;
        if (ev.e === "broken") {
          const use = w.city.houses[ev.house].use;
          tell(tr(use === "school" ? "The school has been broken into!" : use === "hospital" ? "The hospital has been broken into!" : use === "police" ? "The police station has been broken into!" : "Zombies have broken into a house."), true);
        }
        if (ev.e === "lift") tell(tr("{{n}} people have been flown out.", { n: ev.n }));
        if (ev.e === "outbreak") tell(tr("The outbreak begins!"), true);
        if (ev.e === "late") tell(tr("The army has arrived."));
      }
      for (const s of w.strikes) {
        const key = `${s.c}-${s.at}`;
        if (s.b !== "outbreak" || warned.includes(key)) continue;
        warned = [...warned.slice(-20), key];
        if (w.t > 0) {
          tell(tr("New outbreak reported! Watch the yellow-green circle."), true);
          playSound("count");
        }
      }
      fx = fx.filter((f) => now - f.at < (FX_MS[f.ev.e] ?? 0));
      if (pick.current !== null && !w.squads.some((q) => q.id === pick.current)) pick.current = null;
      paintOutbreak({
        c, width: box.current.width, height: box.current.height, px, look: look.current, map, w, part, ms: now, fx, aims, ghost: at.end ? null : ghostRef.current(w), pick: pick.current, seat: live.current.seat, many: mates.length > 1 && setup.horde < 0,
      });
      if (now - hudAt > 220) {
        hudAt = now;
        setHud(hudOf(w, live.current.seat, behind));
      }
      // Hier ist die Stadt schon entschieden: den Server bitten, gleich nachzusehen
      if (w.over && !at.end && at.started && live.current.playing && now - askAt > 1500) {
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

  // Wer allein spielt und das Fenster schließt, soll die Stadt nicht verlieren
  const leaving = useRef(() => {});
  leaving.current = () => {
    if (playing && alone && setup.horde < 0 && city.started && city.rate > 0) move({ t: "rate", n: 0 });
  };
  useEffect(() => {
    const hide = () => document.hidden && leaving.current();
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      leaving.current();
    };
  }, []);

  // ------------------------------------------------------------ Werkzeuge
  const cellsFor = (w: OutbreakWorld, id: Tool, from: number | null, at: number): number[] => {
    if (!LINES.includes(id)) return [at];
    return from !== null && from !== at ? lineCells(w, from, at) : acrossRoad(w, at).length ? acrossRoad(w, at) : [at];
  };
  /** Vorschau unter dem Zeiger */
  const ghostRef = useRef<(w: OutbreakWorld) => Ghost | null>(() => null);
  ghostRef.current = (w) => {
    const at = hover.current;
    if (at === null || !playing || tool === "remove") return null;
    if (tool === "hand") return pick.current !== null ? { cells: [at], ok: [cityWalkable(w.city.ground[at])], range: 0, color: "#74c0fc" } : null;
    const range = tool === "squad" ? OUTBREAK_RANGE.soldier : tool === "swarm" ? 0 : ((OUTBREAK_RANGE as Record<string, number>)[tool] ?? 0);
    if (tool === "blast") return { cells: bridgeCells(w, at).length ? bridgeCells(w, at) : [at], ok: Array(200).fill(w.city.ground[at] === GROUND.bridge), range: 0, color: "#ffa94d" };
    const cells = cellsFor(w, tool, line.current, at);
    const ok = cells.map((c) => (BUILD_KINDS.includes(tool as BuildKind) ? canBuild(w, tool as BuildKind, c) : tool === "swarm" ? canSwarm(w, c) : tool === "bomb" || tool === "cure" || cityWalkable(w.city.ground[c])));
    return { cells, ok, range, color: COLOR[tool] ?? "#74c0fc" };
  };
  const no = (text: string) => {
    playSound("error");
    say(t(text));
  };
  const use = (at: number, from: number | null) => {
    const w = world.current;
    if (!playing) return;
    const money = outbreakMoney(w, seat!);
    if (tool === "hand") {
      const x = (at % size.w) + 0.5;
      const y = Math.floor(at / size.w) + 0.5;
      const found = squadAt(w, seat!, x, y, Math.max(1.2, 16 / look.current.z));
      if (found !== null && found !== pick.current) {
        pick.current = found;
        playSound("tick");
      } else if (pick.current !== null) {
        if (!cityWalkable(w.city.ground[at])) return no("Squads can only stand on streets, squares and in parks.");
        order({ t: "send", id: pick.current, c: at });
        playSound("step");
      }
      return;
    }
    if (tool === "remove") {
      const b = w.builds.find((x) => x.c === at) ?? w.builds.find((x) => x.b === "sniper" && w.city.house[at] >= 0 && w.city.house[x.c] === w.city.house[at]);
      if (!b || (b.s !== seat && !free)) return no("You can only remove your own structures.");
      order({ t: "remove", c: at });
      return playSound("take");
    }
    const kind = FREE_KIND[tool];
    if (kind) {
      if (!cityWalkable(w.city.ground[at])) return no("This does not work here.");
      order({ t: "free", kind: kind[0], n: kind[1], c: at });
      return playSound("place");
    }
    if (money < info.cost) return no("Not enough money");
    if (tool === "swarm" || tool === "howl") {
      if (tool === "swarm" ? !canSwarm(w, at) : !cityWalkable(w.city.ground[at])) return no("This does not work here.");
      order({ t: "horde", b: tool, c: at });
      return playSound("place");
    }
    if (tool === "squad") {
      if (!cityWalkable(w.city.ground[at])) return no("Squads can only stand on streets, squares and in parks.");
      if (w.fields.zombie[at] < 3) return no("There are zombies too close.");
      order({ t: "squad", c: at });
      return playSound("place");
    }
    if (tool === "bomb" || tool === "cure" || tool === "blast") {
      if (w.t < w.rest[tool] && !free) return no("Not ready yet.");
      if (tool === "blast" && w.city.ground[at] !== GROUND.bridge) return no("Tap a bridge.");
      order({ t: "strike", b: tool, c: at });
      return playSound("launch");
    }
    const cells = cellsFor(w, tool, from, at).filter((c) => canBuild(w, tool as BuildKind, c));
    if (!cells.length) return no(tool === "sniper" ? "Tap a building without a sniper." : tool === "evac" && w.builds.filter((b) => b.b === "evac").length >= 3 ? "There can be at most three landing pads." : "This does not work here.");
    order({ t: "build", b: tool, c: cells });
    playSound("place");
  };
  const evolve = (b: HordeKind) => {
    if (!playing) return;
    order({ t: "horde", b, c: 0 });
    playSound("powerup");
  };

  // --------------------------------------------------------- Maus und Finger
  const fingers = useRef(new Map<number, [number, number]>());
  const drag = useRef<{ x: number; y: number; moved: boolean; pan: boolean; from: number | null } | null>(null);
  const pinch = useRef<number | null>(null);
  const cellAt = (e: React.PointerEvent): number | null => {
    const r = canvas.current!.getBoundingClientRect();
    const l = look.current;
    const x = Math.floor((e.clientX - r.left - l.x) / l.z);
    const y = Math.floor((e.clientY - r.top - l.y) / l.z);
    return x < 0 || y < 0 || x >= size.w || y >= size.h ? null : y * size.w + x;
  };
  const down = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    const at = cellAt(e);
    if (fingers.current.size > 1) {
      // Zweiter Finger: vergrößern statt bauen
      drag.current = null;
      line.current = null;
      hover.current = null;
      pinch.current = null;
      return;
    }
    const draws = LINES.includes(tool) && e.button === 0 && playing;
    drag.current = { x: e.clientX, y: e.clientY, moved: false, pan: !draws, from: at };
    hover.current = at;
    line.current = draws ? at : null;
  };
  const moving = (e: React.PointerEvent) => {
    if (fingers.current.has(e.pointerId)) {
      const old = fingers.current.get(e.pointerId)!;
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
        if (d.moved && d.pan) {
          setLook({ ...look.current, x: look.current.x + e.clientX - old[0], y: look.current.y + e.clientY - old[1] });
          hover.current = null;
          return;
        }
      }
    }
    hover.current = cellAt(e);
  };
  const up = (e: React.PointerEvent) => {
    fingers.current.delete(e.pointerId);
    pinch.current = null;
    const d = drag.current;
    drag.current = null;
    line.current = null;
    if (!d || e.type === "pointercancel") return;
    const at = cellAt(e);
    if (at !== null && e.button === 0 && !(d.pan && d.moved)) use(at, d.from);
    if (e.pointerType !== "mouse") hover.current = null;
  };

  const speed = (n: number) => move({ t: "rate", n });
  const lastRate = useRef(1);
  if (city.rate) lastRate.current = [0, 1, 2, 4].indexOf(city.rate);
  const canRate = playing && city.started && setup.horde < 0;
  const choose = (x: ToolInfo) => {
    if (["speed", "strength", "virus"].includes(x.id)) return evolve(x.id as HordeKind);
    setTool(x.id);
    playSound("tick");
  };
  const keys = useRef((_: KeyboardEvent) => {});
  keys.current = (e) => {
    if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey || !playing) return;
    const key = e.key.toLowerCase();
    const x = tools.find((q) => q.key === key);
    const step = 60;
    const pan: Record<string, [number, number]> = { arrowleft: [step, 0], arrowright: [-step, 0], arrowup: [0, step], arrowdown: [0, -step] };
    if (x) choose(x);
    else if (key === " " && canRate) !e.repeat && speed(city.rate ? 0 : lastRate.current);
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

  const [ok, sick, zombies, saved] = hud.count;
  const alive = ok + saved;
  const left = (outbreakEnd(setup) - hud.t) / OUTBREAK_HZ;
  const now = useNow(!!view.until && !city.started, clockOffset);
  const ready = seat !== null && view.ready[seat];
  const shownHistory: number[][] = city.end?.history ?? hud.history;
  return (
    <Stack gap="xs">
      {view.mode === "versus" && (
        <Group gap={6} justify="center">
          {view.others.map((o: { started: boolean; end: { alive: number } | null }, i: number) => (
            <Badge key={i} variant={i === view.own ? "filled" : "light"} color={o.end ? "blue" : "gray"} tt="none" leftSection={<SeatDot seat={i} size={14} />}>
              {nameOf(i)}: {o.end ? t("{{n}} % saved", { n: percent(o.end.alive, people) }) : o.started ? t("is fighting") : t("is planning")}
            </Badge>
          ))}
        </Group>
      )}
      <div className={classes.bar}>
        <Fact label={free ? t("Time passed") : t("Until the army arrives")} value={formatClock((free ? hud.t / OUTBREAK_HZ : left) * 1000)} />
        <div>
          <Text size="xs" c="dimmed">{t("Survivors: {{n}} %", { n: percent(alive, people) })}</Text>
          <div className={classes.goal} role="img" aria-label={t("Survivors: {{n}} %", { n: percent(alive, people) })}><div style={{ width: `${Math.min(100, (100 * alive) / people)}%` }} />{!free && <i style={{ left: `${OUTBREAK_GOAL}%` }} />}</div>
        </div>
        <Fact label={t("Healthy people")} value={ok} />
        <Fact label={t("Bitten")} value={sick} />
        <Fact label={t("Zombies")} value={zombies} />
        <Fact label={t("Flown out")} value={saved} />
        {seat !== null && !free && <Fact label={horde ? t("Mutation points") : t("Money")} value={`${horde ? "🧬" : "🪙"} ${Math.max(0, hud.money)}`} />}
        {canRate && (
          <Group gap={6} ml="auto" wrap="nowrap">
            <Tooltip label={`${city.rate ? t("Pause") : t("Continue")} (${t("Space bar")})`} withArrow zIndex={450}>
              <ActionIcon size={30} variant={city.rate ? "default" : "filled"} onClick={(e) => { e.currentTarget.blur(); speed(city.rate ? 0 : lastRate.current); }} aria-label={city.rate ? t("Pause") : t("Continue")}>{city.rate ? <IconPlayerPause size={16} /> : <IconPlayerPlay size={16} />}</ActionIcon>
            </Tooltip>
            <SegmentedControl size="xs" value={String(lastRate.current)} onChange={(x) => { release(); speed(Number(x)); }} data={SPEEDS.map((n) => ({ value: String(n), label: `${[0, 1, 2, 4][n]}×` }))} aria-label={t("Speed")} />
          </Group>
        )}
      </div>

      {playing && !city.started && (
        <div className={classes.prepare}>
          <Group gap="sm" wrap="nowrap" justify="center">
            <Text size="sm">{horde ? t("The others are preparing the city. Your outbreaks start as soon as everyone is ready.") : t("Prepare the city. The circles show where the outbreak begins.")}{view.until ? ` ${formatClock(view.until - now)}` : ""}</Text>
            <Button size="xs" style={{ flexShrink: 0 }} loading={busy} color={ready ? "gray" : undefined} onClick={() => move({ t: "ready", on: !ready })}>{alone ? t("Start") : ready ? t("Not ready yet") : t("I am ready")}</Button>
          </Group>
          {!alone && <Text size="xs" ta="center">{mates.map((i) => `${view.ready[i] ? "✅" : "⏳"} ${nameOf(i)}`).join("   ")}</Text>}
        </div>
      )}
      <div className={classes.stage}>
        <canvas
          ref={canvas} role="img" aria-label={t("City map")} data-aim={(playing && tool !== "hand") || undefined}
          onPointerDown={down} onPointerMove={moving} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => { hover.current = null; }} onContextMenu={(e) => e.preventDefault()}
        />
        {(hud.behind > 30 || (playing && city.started && !city.rate)) && (
          <div className={classes.top}><Text size="sm">{hud.behind > 30 ? t("Catching up with the city…") : `⏸ ${t("Paused. You can keep building and giving orders.")}`}</Text></div>
        )}
        <div className={classes.zoom}>
          <ActionIcon variant="default" onClick={() => zoomBy(1.4)} aria-label={t("Zoom in")}><IconPlus size={16} /></ActionIcon>
          <ActionIcon variant="default" disabled={!zoomed} onClick={() => zoomBy(1 / 1.4)} aria-label={t("Zoom out")}><IconMinus size={16} /></ActionIcon>
        </div>
        <div className={classes.news} aria-live="polite">{news.map((n) => <span key={n.id} data-bad={n.bad || undefined}>{n.text}</span>)}</div>
      </div>

      {playing && (
        <>
          {!horde && (
            <Group gap="xs" justify="center">
              <SegmentedControl size="xs" value={String(hud.rule)} onChange={(x) => { release(); order({ t: "rule", n: Number(x) }); }} data={RULES_OF_CITY.map(([icon, name], i) => ({ value: String(i), label: `${icon} ${t(name)}` }))} aria-label={t("Order for all people")} />
              <Text size="xs" c="dimmed" ta="center">{t(RULES_OF_CITY[hud.rule][2])}{hud.rule === 2 && !world.current.builds.some((b) => b.b === "evac") ? ` ${t("There is no landing pad yet!")}` : ""}</Text>
            </Group>
          )}
          <div className={classes.tools} data-horde={horde || undefined}>
            {tools.map((x) => {
              const level = ["speed", "strength", "virus"].indexOf(x.id);
              const cost = level >= 0 ? x.cost * (hud.evo[level] + 1) : x.cost;
              const wait = x.id in hud.rest && !free ? Math.ceil((hud.rest[x.id as StrikeKind] - hud.t) / OUTBREAK_HZ) : 0;
              const full = level >= 0 && hud.evo[level] >= 3;
              return (
                <button key={x.id} type="button" aria-pressed={level < 0 && info.id === x.id} disabled={full} data-tool={x.id} data-poor={(!free && hud.money < cost) || wait > 0 || full || undefined} title={t(x.hint)} onClick={(e) => { e.currentTarget.blur(); choose(x); }}>
                  <em aria-hidden>{x.icon}</em><span>{t(x.name)}{level >= 0 && ` ${hud.evo[level]}/3`}</span>
                  <small>{wait > 0 ? `${wait} s` : full ? t("Maximum") : cost && !free ? `${horde ? "🧬" : "🪙"} ${cost}${LINES.includes(x.id) ? ` ${t("per field")}` : ""}` : "\u00a0"}</small>
                  <kbd>{x.key.toUpperCase()}</kbd>
                </button>
              );
            })}
          </div>
          <Text size="xs" c="dimmed" ta="center">{t(info.hint)} {t("Mouse wheel or two fingers to zoom.")}{canRate && ` ${t("Space bar to pause.")}`}</Text>
        </>
      )}
      {city.end && !free && (
        <Text ta="center" fw={600}>{t("{{n}} of {{m}} people have survived ({{p}} %).", { n: city.end.alive, m: people, p: percent(city.end.alive, people) })}{game.status === "running" ? ` ${t("The others are still fighting.")}` : ""}</Text>
      )}
      {city.started && (city.end || chart) && <OutbreakChart history={shownHistory} people={people} />}
      {!city.end && city.started && (
        <Group justify="center" gap="xs">
          <Button size="compact-xs" variant="subtle" onClick={() => setChart(!chart)}>{chart ? t("Hide chart") : t("Show course of the outbreak")}</Button>
          {free && playing && (
            <Button size="compact-xs" variant="subtle" color="red" onClick={() => modals.openConfirmModal({ title: t("End the simulation?"), labels: { confirm: t("End simulation"), cancel: t("Cancel") }, zIndex: 450, onConfirm: () => move({ t: "stop" }) })}>{t("End simulation")}</Button>
          )}
        </Group>
      )}
    </Stack>
  );
}
/** Nach dem Antippen den Fokus abgeben, damit Leertaste und Ziffern wieder der Stadt gehören */
const release = () => (document.activeElement as HTMLElement | null)?.blur();
const hudOf = (w: OutbreakWorld, seat: number | null, behind: number): Hud => ({ t: w.t, count: outbreakCount(w), money: seat === null ? 0 : outbreakMoney(w, seat), rule: w.rule, rest: w.rest, evo: w.evo, history: w.history, behind, over: w.over });
const Fact = ({ label, value }: { label: string; value: string | number }) => <div className={classes.fact}><span>{label}</span><b>{value}</b></div>;
