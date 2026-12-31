// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Runenwerkstatt": der Kampf. Allein rechnet der Browser den Raum und schickt am Ende die Eingaben,
// gemeinsam läuft er auf dem Gerüst der Echtzeitspiele (use-live-world).
import { PointerEvent as RPointer, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActionIcon, Button, Group, SegmentedControl, Stack, Text } from "@mantine/core";
import { IconPlayerPause, IconPlayerPlay, IconWind } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  BOSSES, copyRunes, isFight, newRuneRoom, packRunes, RUNE_AUTO, runeAngle, RuneEvent, RuneRecorder, runeRegion, runeSetup, RuneTurn, RuneWorld, RUNES_H, RUNES_HZ, RUNES_W, runRunes, stepRunes,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { boardPixels } from "../full-screen";
import { playSound, SoundName } from "../game-sound";
import { isTyping } from "../use-directions";
import { useLiveWorld } from "../use-live-world";
import { BOSS_NAMES } from "./runes-names";
import { drawRoom, paintHud, paintRunes, RuneScene } from "./runes-art";
import classes from "./runes.module.css";

const AIM_KEY = "lt4-runes-aim";
const TICK = 1000 / RUNES_HZ;
const KEYS: Record<string, [number, number]> = { w: [0, -1], arrowup: [0, -1], s: [0, 1], arrowdown: [0, 1], a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0] };
const SOUNDS: Partial<Record<string, [SoundName, number?, number?]>> = {
  hit: ["clack", 1, 0.35], crit: ["brick", 1.3, 0.7], hurt: ["hurt"], boom: ["boom", 1.3, 0.5], blast: ["boom", 0.9, 0.6], dead: ["pop", 0.8], bossdead: ["boom", 0.6], dash: ["slide", 1.3], heal: ["good"],
  shell: ["ping", 0.8], rise: ["powerup"], down: ["lose"], slam: ["crash", 0.7], arc: ["zap", 1.2, 0.4], dry: ["error", 1.6, 0.4], clear: ["done"], blink: ["rotate", 0.7], mend: ["ping", 1.3, 0.4], spit: ["bounce", 0.6, 0.4], pew: ["shot", 1.5, 0.25],
};
const CAST: Partial<Record<string, [SoundName, number?]>> = { ember: ["launch", 1.2], boulder: ["push", 0.8], bolt: ["zap"], beam: ["beam", 1.4], star: ["launch", 0.7], bubble: ["stick", 1.2], sentry: ["place"], trap: ["place", 0.8], vortex: ["engine", 0.6] };
function sounds(events: RuneEvent[]) {
  for (const [k, , , , id] of events) {
    const s = k === "cast" ? [...(CAST[id!] ?? ["shot", 1.3]), 0.3] as [SoundName, number?, number?] : SOUNDS[k];
    if (s) playSound(s[0], s[1] ?? 1, s[2] ?? 1);
  }
}

interface Controls {
  keys: Set<string>;
  stick: { x: number; y: number } | null;
  mouse: { x: number; y: number; down: boolean } | null;
  dash: boolean;
  wand: number;
  auto: boolean;
}
/** Nächste Eingabe aus Tasten, Maus und Steuerkreuz */
function readKeys(c: Controls, w: RuneWorld, seat: number): number {
  const m = w.mages[seat];
  let [x, y] = c.stick ? [c.stick.x, c.stick.y] : [0, 0];
  for (const k of c.keys) if (KEYS[k]) {
    x += KEYS[k][0];
    y += KEYS[k][1];
  }
  const move = Math.abs(x) + Math.abs(y) > 0.25 ? (Math.round(runeAngle(x, y) / 16) % 16) + 1 : 0;
  const auto = c.auto || !c.mouse;
  const aim = auto ? RUNE_AUTO : Math.round(runeAngle(c.mouse!.x - m.x, c.mouse!.y - m.y) / 4) % 64;
  const dash = c.dash;
  c.dash = false;
  return packRunes({ move, fire: auto || c.mouse!.down, dash, wand: Math.min(c.wand, Math.max(0, m.wands.length - 1)), aim });
}

/** Leinwand mit Steuerung; frame liefert die Welt für jedes Bild */
function Stage({ frame, seat, first, forceAuto, names, paused, onPause, total, ctl }: {
  frame: () => { w: RuneWorld; before: RuneWorld; part: number; events: RuneEvent[]; wait?: number };
  seat: number | null;
  first: RuneWorld;
  forceAuto: boolean;
  names?: string[];
  paused?: boolean;
  onPause?: () => void;
  total: number;
  ctl: React.MutableRefObject<Controls>;
}) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [auto, setAuto] = useState(ctl.current.auto);
  const [knob, setKnob] = useState<{ x: number; y: number } | null>(null);
  const live = useRef({ frame, onPause, names, paused });
  live.current = { frame, onPause, names, paused };
  const labels = {
    room: total ? t("Room {{n}} of {{m}}", { n: first.depth, m: total }) : t("Room {{n}}", { n: first.depth }), boss: t(BOSS_NAMES[BOSSES[runeRegion(first.depth) % BOSSES.length]]), dark: t("The darkness is draining you. Finish the room!"),
    clear: t("Room cleared!"), again: t("You are down. Someone has to stand next to you for a moment."),
  };
  const text = useRef(labels);
  text.current = labels;

  useEffect(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    const el = canvas.current!;
    const c = el.getContext("2d")!;
    const px = boardPixels(RUNES_H);
    el.width = RUNES_W * px;
    el.height = RUNES_H * px;
    const scene: RuneScene = { room: drawRoom(first, px), fx: [], seat, aim: null };
    let id = 0;
    const loop = () => {
      id = requestAnimationFrame(loop);
      const { w, before, part, events, wait } = live.current.frame();
      const now = performance.now();
      for (const e of events) if (scene.fx.length < 220) scene.fx.push({ e, at: now });
      sounds(events);
      scene.aim = ctl.current.mouse;
      scene.names = live.current.names;
      c.setTransform(px, 0, 0, px, 0, 0);
      paintRunes(c, w, before, part, scene);
      if (seat !== null) paintHud(c, w, seat, text.current);
      if (wait) {
        c.fillStyle = "#0007";
        c.fillRect(0, 0, RUNES_W, RUNES_H);
        c.fillStyle = "#fff";
        c.textAlign = "center";
        c.font = "800 110px system-ui, sans-serif";
        c.fillText(String(wait), RUNES_W / 2, RUNES_H / 2 + 36);
      }
    };
    id = requestAnimationFrame(loop);
    const key = (e: KeyboardEvent) => {
      if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      const on = e.type === "keydown";
      const { keys } = ctl.current;
      if (KEYS[k]) on ? keys.add(k) : keys.delete(k);
      else if (k === " " || k === "shift") ctl.current.dash ||= on && !e.repeat;
      else if (on && /^[123]$/.test(k)) ctl.current.wand = Number(k) - 1;
      else if (on && k === "q" && !e.repeat) ctl.current.wand = (ctl.current.wand + 1) % Math.max(1, first.mages[seat ?? 0].wands.length);
      else if (on && k === "p" && !e.repeat && live.current.onPause) live.current.onPause();
      else return;
      if (k !== "shift") e.preventDefault();
    };
    const release = () => {
      ctl.current.keys.clear();
      if (ctl.current.mouse) ctl.current.mouse.down = false;
    };
    const up = () => ctl.current.mouse && (ctl.current.mouse.down = false);
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", release);
    window.addEventListener("pointerup", up);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", release);
      window.removeEventListener("pointerup", up);
    };
  }, [first, seat, ctl]);

  const place = (e: RPointer<HTMLCanvasElement>, down?: boolean) => {
    if (e.pointerType === "touch") return;
    const r = e.currentTarget.getBoundingClientRect();
    ctl.current.mouse = { x: ((e.clientX - r.left) / r.width) * RUNES_W, y: ((e.clientY - r.top) / r.height) * RUNES_H, down: down ?? ctl.current.mouse?.down ?? false };
  };
  const stick = (e: RPointer<HTMLDivElement>) => {
    if (e.type === "pointerdown") e.currentTarget.setPointerCapture(e.pointerId);
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = e.currentTarget.getBoundingClientRect();
    const [x, y] = [(e.clientX - r.left - r.width / 2) / (r.width / 2), (e.clientY - r.top - r.height / 2) / (r.height / 2)];
    const l = Math.max(1, Math.hypot(x, y));
    ctl.current.stick = { x: x / l, y: y / l };
    setKnob({ x: x / l, y: y / l });
  };
  const letGo = () => {
    ctl.current.stick = null;
    setKnob(null);
  };
  const manual = !auto && !forceAuto;
  return (
    <Stack gap="xs">
      <div className={classes.stage}>
        <canvas
          ref={canvas} className={classes.field} role="img" aria-label={t("Rune Workshop")} style={{ cursor: manual ? "none" : "default" }} onContextMenu={(e) => e.preventDefault()}
          onPointerMove={(e) => place(e)} onPointerDown={(e) => { place(e, true); if (paused) onPause?.(); }}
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
            <div className={classes.stick} onPointerDown={stick} onPointerMove={stick} onPointerUp={letGo} onPointerCancel={letGo} aria-hidden>
              <i style={{ transform: `translate(${(knob?.x ?? 0) * 34}px, ${(knob?.y ?? 0) * 34}px)` }} />
            </div>
            <Group gap="xs" wrap="nowrap">
              {first.mages[seat].wands.length > 1 && first.mages[seat].wands.map((_, i) => (
                <ActionIcon key={i} size={46} radius="md" variant="default" aria-label={t("Wand {{n}}", { n: i + 1 })} onPointerDown={(e) => { e.preventDefault(); ctl.current.wand = i; }}>{i + 1}</ActionIcon>
              ))}
              <ActionIcon size={64} radius="xl" aria-label={t("Dodge")} onPointerDown={(e) => { e.preventDefault(); ctl.current.dash = true; }}><IconWind size={30} /></ActionIcon>
            </Group>
          </div>
          <Group justify="space-between" gap="xs">
            {forceAuto ? <Text size="xs" c="dimmed">{t("Your wand aims and fires on its own.")}</Text> : (
              <SegmentedControl
                size="xs" value={auto ? "auto" : "mouse"} data={[{ value: "mouse", label: t("Aim with the mouse") }, { value: "auto", label: t("Aim automatically") }]}
                onChange={(v) => {
                  ctl.current.auto = v === "auto";
                  setAuto(v === "auto");
                  try { localStorage.setItem(AIM_KEY, v); } catch { /* privates Fenster */ }
                }}
              />
            )}
            <Text size="xs" c="dimmed" className={classes.keys}>{t("Move: W A S D · Dodge: space bar · Change wand: 1 2 3 or Q")}{onPause ? ` · ${t("Pause")}: P` : ""}</Text>
            {onPause && !paused && <Button size="compact-xs" variant="default" leftSection={<IconPlayerPause size={14} />} onClick={(e) => { e.currentTarget.blur(); onPause(); }}>{t("Pause")}</Button>}
          </Group>
        </>
      )}
    </Stack>
  );
}
const controls = (auto: boolean): Controls => ({ keys: new Set(), stick: null, mouse: null, dash: false, wand: 0, auto });
const savedAim = () => {
  try {
    return localStorage.getItem(AIM_KEY) === "auto";
  } catch {
    return false;
  }
};

/** Raum allein: im Browser spielen, Eingaben schicken */
export function SoloArena({ view, busy, move }: BoardProps) {
  const { t } = useTranslation();
  const { run } = view;
  const [setup] = useState(() => runeSetup(run));
  const [first] = useState(() => newRuneRoom(setup));
  const [keys, setKeys] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const ctl = useRef(controls(savedAim()));
  const g = useRef({ w: first, before: first, rec: new RuneRecorder(), last: 0, rest: 0, done: false });
  const send = useRef((_: string) => {});
  send.current = (k) => move({ t: "fight", depth: run.depth, keys: k });
  const halt = useRef(false);
  halt.current = paused;
  useEffect(() => {
    // Wer wegschaut, wird nicht überrannt
    const away = () => (document.hidden || !document.hasFocus()) && !g.current.done && setPaused(true);
    window.addEventListener("blur", away);
    document.addEventListener("visibilitychange", away);
    return () => {
      window.removeEventListener("blur", away);
      document.removeEventListener("visibilitychange", away);
    };
  }, []);
  const frame = useCallback(() => {
    const s = g.current;
    const now = performance.now();
    // Hakt der Browser, läuft das Spiel langsamer weiter, statt zu springen
    s.rest = halt.current ? s.rest : Math.min(s.rest + (s.last ? now - s.last : 0), TICK * 4);
    s.last = now;
    const events: RuneEvent[] = [];
    while (s.rest >= TICK && !s.w.over) {
      s.rest -= TICK;
      s.before = copyRunes(s.w);
      stepRunes(s.w, { 0: s.rec.push(s.w.tick, readKeys(ctl.current, s.w, 0)) });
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
      <Stage frame={frame} seat={0} first={first} forceAuto={false} total={run.rooms} ctl={ctl} paused={paused} onPause={keys === null ? () => setPaused((x) => !x) : undefined} />
      {keys !== null && !busy && <Button size="xs" mx="auto" onClick={() => send.current(keys)}>{t("Send result again")}</Button>}
    </Stack>
  );
}

/** Raum gemeinsam: alle rechnen dieselbe Welt */
export function LiveArena(p: BoardProps) {
  const { view, seat, nameOf, game } = p;
  const { live, run } = view;
  const board = useMemo(() => ({ base: live.base, turns: live.turns, start: live.start, pause: null }), [live]);
  const [first] = useState<RuneWorld>(live.base);
  const events = useRef<RuneEvent[]>([]);
  const seen = useRef<number>(live.base.tick);
  const ctl = useRef(controls(true));
  const last = useRef({ input: 0, tick: -1 });
  const { advance, push, isRunning } = useLiveWorld<RuneWorld, RuneTurn>({ ...p, view: board }, {
    copy: copyRunes,
    run: (w, turns, tick) => {
      while (w.tick < tick && !w.over) {
        runRunes(w, turns, w.tick + 1);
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
    if (seat !== null && isRunning() && ms > 0 && w.tick > last.current.tick) {
      const input = readKeys(ctl.current, w, seat);
      if (input !== last.current.input) {
        last.current = { input, tick: w.tick };
        push({ i: input });
      }
    }
    const list = events.current;
    events.current = [];
    return { w, before, part, events: list, wait: ms < 0 ? Math.ceil(-ms / 1000) : 0 };
  }, [advance, isRunning, push, seat]);
  const names = game.seats.map((_, i) => nameOf(i));
  return <Stage frame={frame} seat={seat} first={first} forceAuto names={names} total={run.rooms} ctl={ctl} />;
}

/** Übungsplatz in der Werkstatt: Der Stab schießt von selbst auf drei Puppen */
export function Practice({ wands, relics, held }: { wands: Parameters<typeof newRuneRoom>[0]["mages"][0]["wands"]; relics: string[]; held: number }) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify([wands[held], relics]);
  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d")!;
    const px = Math.min(2, window.devicePixelRatio || 1);
    el.width = 640 * px;
    el.height = 270 * px;
    const w = newRuneRoom({ seed: 5, depth: 1, kind: "test", level: "medium", mages: [{ hp: 100, max: 100, wands: [wands[held]], relics }] });
    const scene: RuneScene = { room: drawRoom(w, 1), fx: [], seat: null, aim: null };
    const input = packRunes({ move: 0, fire: true, dash: false, wand: 0, aim: RUNE_AUTO });
    let before = copyRunes(w);
    let last = 0;
    let rest = 0;
    let id = 0;
    const loop = (now: number) => {
      id = requestAnimationFrame(loop);
      rest = Math.min(rest + (last ? now - last : 0), TICK * 3);
      last = now;
      while (rest >= TICK) {
        rest -= TICK;
        before = copyRunes(w);
        stepRunes(w, { 0: input });
        for (const e of w.ev) if (scene.fx.length < 120) scene.fx.push({ e, at: now });
      }
      c.setTransform(px, 0, 0, px, -200 * px, -165 * px);
      paintRunes(c, w, before, rest / TICK, scene);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={canvas} className={classes.practice} role="img" aria-label={t("Practice yard")} />;
}
export const fighting = (view: { run: { room: Parameters<typeof isFight>[0]; over: boolean } }) => isFight(view.run.room) && !view.run.over;
