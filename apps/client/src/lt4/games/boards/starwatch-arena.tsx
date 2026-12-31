// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Sternenwacht": ein Level. Allein rechnet der Browser es und schickt am Ende die Eingaben,
// gemeinsam läuft es auf dem Gerüst der Echtzeitspiele (use-live-world).
import { MutableRefObject, PointerEvent as RPointer, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActionIcon, Button, Group, Stack, Switch, Text } from "@mantine/core";
import { IconPlayerPause, IconPlayerPlay } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { copyStar, newStarLevel, packStar, runStar, STAR_H, STAR_HZ, STAR_W, StarEvent, StarRecorder, starSetup, StarTurn, StarWorld, stepStar, unpackStar } from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { playSound, SoundName } from "../game-sound";
import { isTyping } from "../use-directions";
import { useLiveWorld } from "../use-live-world";
import { drawSky, paintStar, paintStarHud, starBossName, StarScene } from "./starwatch-art";
import { STAR_DROPS, STAR_TEXT } from "./starwatch-names";
import classes from "./starwatch.module.css";

const AUTO_KEY = "lt4-starwatch-auto";
const TICK = 1000 / STAR_HZ;
/** Gemeinsam: Zielspalten gehen höchstens alle so viele Schritte an den Server */
const SEND_EVERY = 5;
const LEFT = ["a", "arrowleft"];
const RIGHT = ["d", "arrowright"];
const FIRE = [" ", "w", "arrowup"];
const NOVA = ["n", "shift", "s", "arrowdown"];
const SOUNDS: Partial<Record<string, [SoundName, number?, number?]>> = {
  hit: ["clack", 1.1, 0.22], crit: ["brick", 1.4, 0.5], dead: ["pop", 0.8, 0.8], bossdead: ["boom", 0.6], boom: ["boom", 1.5, 0.35], nova: ["boom", 0.8], hurt: ["hurt"], down: ["lose"], shield: ["ping", 0.8], breach: ["crash", 0.7], twin: ["powerup", 1.2],
  twinlost: ["hurt", 1.3], caught: ["beam", 0.7], drop: ["good"], mend: ["ping", 1.4, 0.4], ray: ["beam", 1.2, 0.7], warn: ["scan", 1, 0.6], slam: ["crash", 0.6], spit: ["bounce", 0.6, 0.3], dive: ["slide", 0.7, 0.6], courier: ["scan", 1.4], clear: ["done"],
};
function sounds(events: StarEvent[], seat: number | null) {
  for (const [k, , , n] of events) {
    if (k === "shot") {
      if (n === seat) playSound("shot", 1.5, 0.22);
      continue;
    }
    const s = SOUNDS[k];
    if (s) playSound(s[0], s[1] ?? 1, s[2] ?? 1);
  }
}

interface Controls {
  keys: Set<string>;
  /** Spalte, zu der das Schiff fliegen soll; null = Tasten */
  to: number | null;
  /** Maustaste oder Finger liegt auf */
  held: boolean;
  nova: boolean;
  auto: boolean;
}
const savedAuto = () => {
  try {
    return localStorage.getItem(AUTO_KEY) !== "off";
  } catch {
    return true;
  }
};
const controls = (): Controls => ({ keys: new Set(), to: null, held: false, nova: false, auto: savedAuto() });
function readKeys(c: Controls): number {
  const left = LEFT.some((k) => c.keys.has(k));
  const right = RIGHT.some((k) => c.keys.has(k));
  if (left || right) c.to = null;
  const nova = c.nova;
  c.nova = false;
  return packStar({ dir: left !== right ? (left ? 1 : 2) : c.to !== null ? 3 : 0, fire: c.auto || c.held || FIRE.some((k) => c.keys.has(k)), nova, to: c.to ?? 0 });
}

/** Leinwand mit Steuerung; frame liefert die Welt für jedes Bild */
function Stage({ frame, seat, first, names, paused, onPause, score, ctl }: {
  frame: () => { w: StarWorld; before: StarWorld; part: number; events: StarEvent[]; wait?: number };
  seat: number | null;
  first: StarWorld;
  names?: string[];
  paused?: boolean;
  onPause?: () => void;
  score: number;
  ctl: MutableRefObject<Controls>;
}) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [auto, setAuto] = useState(ctl.current.auto);
  const live = useRef({ frame, onPause, names });
  live.current = { frame, onPause, names };
  const text: StarScene["text"] = {
    level: t("Star level {{n}}", { n: first.depth }), boss: t(starBossName(first.depth)), clear: t("Level cleared!"), breach: t("They broke through!"), caught: t("Ship captured!"), rush: t("The swarm is attacking harder!"),
    down: t("Shot down. You are back in the next level."), drops: Object.fromEntries(Object.entries(STAR_DROPS).map(([k, d]) => [k, t(d.text)])),
  };
  const words = useRef(text);
  words.current = text;

  useEffect(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    const el = canvas.current!;
    const c = el.getContext("2d")!;
    let px = 0;
    const scene: StarScene = { back: el, fx: [], seat, calm: matchMedia("(prefers-reduced-motion: reduce)").matches, text: words.current };
    // Auflösung nach der angezeigten Größe, damit das Bild auch im Vollbild scharf ist
    const measure = () => {
      const want = Math.min(3, Math.max(1, Math.round(((el.clientWidth * (window.devicePixelRatio || 1)) / STAR_W) * 4) / 4));
      if (want === px) return;
      px = want;
      el.width = STAR_W * px;
      el.height = STAR_H * px;
      scene.back = drawSky(first.depth, px);
    };
    measure();
    const size = new ResizeObserver(measure);
    size.observe(el);
    let id = 0;
    const loop = () => {
      id = requestAnimationFrame(loop);
      const { w, before, part, events, wait } = live.current.frame();
      const now = performance.now();
      for (const e of events) if (scene.fx.length < 200) scene.fx.push({ e, at: now });
      sounds(events, seat);
      scene.names = live.current.names;
      scene.text = words.current;
      c.setTransform(px, 0, 0, px, 0, 0);
      paintStar(c, w, before, part, scene);
      paintStarHud(c, w, seat, scene, score);
      if (wait) {
        c.fillStyle = "#0007";
        c.fillRect(0, 0, STAR_W, STAR_H);
        c.fillStyle = "#fff";
        c.textAlign = "center";
        c.font = "800 100px system-ui, sans-serif";
        c.fillText(String(wait), STAR_W / 2, STAR_H / 2 + 34);
      }
    };
    id = requestAnimationFrame(loop);
    const key = (e: KeyboardEvent) => {
      if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      const on = e.type === "keydown";
      if ([...LEFT, ...RIGHT, ...FIRE].includes(k)) on ? ctl.current.keys.add(k) : ctl.current.keys.delete(k);
      else if (NOVA.includes(k)) ctl.current.nova ||= on && !e.repeat;
      else if (on && k === "p" && !e.repeat && live.current.onPause) live.current.onPause();
      else return;
      if (k !== "shift") e.preventDefault();
    };
    const release = () => {
      ctl.current.keys.clear();
      ctl.current.held = false;
    };
    const up = () => (ctl.current.held = false);
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", release);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      cancelAnimationFrame(id);
      size.disconnect();
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", release);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [first, seat, ctl, score]);

  const steer = (e: RPointer<HTMLElement>) => {
    if (e.pointerType === "touch" && e.type !== "pointerdown" && !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = e.currentTarget.getBoundingClientRect();
    ctl.current.to = Math.max(0, Math.min(90, Math.round((((e.clientX - r.left) / r.width) * STAR_W) / 8)));
    if (e.type !== "pointerdown") return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (paused) onPause?.();
    // Rechte Maustaste zündet eine Nova
    if (e.button === 2) ctl.current.nova = true;
    else ctl.current.held = true;
  };
  return (
    <Stack gap="xs">
      <div className={classes.stage}>
        <canvas
          ref={canvas} className={classes.field} role="img" aria-label={t("Star Watch")} style={{ cursor: seat === null ? "default" : "crosshair" }} onContextMenu={(e) => e.preventDefault()}
          onPointerMove={seat === null ? undefined : steer} onPointerDown={seat === null ? undefined : steer}
        />
        {paused && (
          <div className={classes.cover}>
            <Stack align="center" gap="xs">
              <Text c="white" fw={800} size="xl">{t("Paused")}</Text>
              <Button leftSection={<IconPlayerPlay size={18} />} onClick={onPause}>{t("Continue")}</Button>
            </Stack>
          </div>
        )}
      </div>
      {seat !== null && (
        <>
          <div className={classes.touch}>
            <div className={classes.slide} onPointerDown={steer} onPointerMove={steer} aria-hidden>{t("Slide your finger here or on the field to steer")}</div>
            <ActionIcon size={64} radius="xl" color="grape" aria-label={t("Nova")} onPointerDown={(e) => { e.preventDefault(); ctl.current.nova = true; }}>
              <svg width={34} height={34} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden><path d={STAR_TEXT.nova[2]} /></svg>
            </ActionIcon>
          </div>
          <Group justify="space-between" gap="xs">
            <Switch
              size="sm" checked={auto} label={t("Shoot automatically")}
              onChange={(e) => {
                const on = e.currentTarget.checked;
                e.currentTarget.blur();
                ctl.current.auto = on;
                setAuto(on);
                try { localStorage.setItem(AUTO_KEY, on ? "on" : "off"); } catch { /* privates Fenster */ }
              }}
            />
            <Text size="xs" c="dimmed" className={classes.keys}>{t("Steer: mouse or A D · Shoot: space bar · Nova: N or right mouse button")}{onPause ? ` · ${t("Pause")}: P` : ""}</Text>
            {onPause && !paused && <Button size="compact-xs" variant="default" leftSection={<IconPlayerPause size={14} />} onClick={(e) => { e.currentTarget.blur(); onPause(); }}>{t("Pause")}</Button>}
          </Group>
        </>
      )}
    </Stack>
  );
}

/** Level allein: im Browser spielen, Eingaben schicken */
export function SoloArena({ view, busy, move }: BoardProps) {
  const { t } = useTranslation();
  const { run } = view;
  const [first] = useState(() => newStarLevel(starSetup(run)));
  const [keys, setKeys] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const ctl = useRef(controls());
  const g = useRef<{ w: StarWorld; before: StarWorld; rec: StarRecorder; last: number; rest: number; done: boolean } | null>(null);
  g.current ??= { w: copyStar(first), before: first, rec: new StarRecorder(), last: 0, rest: 0, done: false };
  const send = useRef((_: string) => {});
  send.current = (k) => move({ t: "level", depth: run.depth, keys: k });
  const halt = useRef(false);
  halt.current = paused;
  useEffect(() => {
    // Wer wegschaut, wird nicht überrannt
    const away = () => (document.hidden || !document.hasFocus()) && !g.current!.done && setPaused(true);
    window.addEventListener("blur", away);
    document.addEventListener("visibilitychange", away);
    return () => {
      window.removeEventListener("blur", away);
      document.removeEventListener("visibilitychange", away);
    };
  }, []);
  const frame = useCallback(() => {
    const s = g.current!;
    const now = performance.now();
    // Hakt der Browser, läuft das Spiel langsamer weiter, statt zu springen
    s.rest = halt.current ? s.rest : Math.min(s.rest + (s.last ? now - s.last : 0), TICK * 4);
    s.last = now;
    const events: StarEvent[] = [];
    while (s.rest >= TICK && !s.w.over) {
      s.rest -= TICK;
      s.before = copyStar(s.w);
      const input = s.rec.push(s.w.tick, readKeys(ctl.current));
      stepStar(s.w, input === undefined ? {} : { 0: input });
      events.push(...s.w.ev);
    }
    if (s.w.over && !s.done) {
      s.done = true;
      const text = s.rec.toString();
      setKeys(text);
      send.current(text);
    }
    return { w: s.w, before: s.before, part: s.w.over ? 1 : Math.min(1, s.rest / TICK), events };
  }, []);
  return (
    <Stack gap="xs">
      <Stage frame={frame} seat={0} first={first} score={run.score} ctl={ctl} paused={paused} onPause={keys === null ? () => setPaused((x) => !x) : undefined} />
      {keys !== null && !busy && <Button size="xs" mx="auto" onClick={() => send.current(keys)}>{t("Send result again")}</Button>}
    </Stack>
  );
}

/** Level gemeinsam: alle rechnen dieselbe Welt */
export function LiveArena(p: BoardProps) {
  const { view, seat, nameOf, game } = p;
  const { live, run } = view;
  const board = useMemo(() => ({ base: live.base, turns: live.turns, start: live.start, pause: null }), [live]);
  const [first] = useState<StarWorld>(live.base);
  const events = useRef<StarEvent[]>([]);
  const seen = useRef<number>(live.base.tick);
  const ctl = useRef(controls());
  const last = useRef({ input: 0, tick: -1 });
  const { advance, push, isRunning } = useLiveWorld<StarWorld, StarTurn>({ ...p, view: board }, {
    copy: copyStar,
    run: (w, turns, tick) => {
      while (w.tick < tick && !w.over) {
        runStar(w, turns, w.tick + 1);
        // Nach einem neuen Stand vom Server wird nachgerechnet: Bekanntes nicht noch einmal zeigen
        if (w.tick <= seen.current) continue;
        seen.current = w.tick;
        if (tick - w.tick < 12) events.current.push(...w.ev);
      }
    },
    over: (w) => w.over > 0,
    ticks: (_w, ms) => Math.max(0, Math.floor(ms / TICK)),
    time: (_w, tick) => tick * TICK,
  });
  const frame = useCallback(() => {
    const { w, before, part, ms } = advance();
    if (seat !== null && isRunning() && ms > 0 && w.tick > last.current.tick && !w.ships[seat].down) {
      const input = readKeys(ctl.current);
      const { input: old, tick } = last.current;
      // Mausbewegungen gebündelt schicken, alles andere sofort
      const same = (input & 15) === (old & 15) && unpackStar(input).dir === 3;
      if (input !== old && (!same || w.tick >= tick + SEND_EVERY)) {
        last.current = { input, tick: w.tick };
        push({ i: input });
      }
    }
    const list = events.current;
    events.current = [];
    return { w, before, part, events: list, wait: ms < 0 ? Math.ceil(-ms / 1000) : 0 };
  }, [advance, isRunning, push, seat]);
  const names = game.seats.map((_, i) => nameOf(i));
  return <Stage frame={frame} seat={seat} first={first} names={names} score={run.score} ctl={ctl} />;
}
