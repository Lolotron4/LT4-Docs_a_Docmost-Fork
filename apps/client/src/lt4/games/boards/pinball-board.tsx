// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Flipper: zeichnet Tisch und Kugel, rechnet mit lib/arcade/pinball und schickt am Ende die Tastendrücke.
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Button, Group, Stack, Text } from "@mantine/core";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import {
  BALL_R, bumperAt, FLIPPER_R, flipperTip, KEY_LEFT, KEY_PLUNGER, KEY_RIGHT, newPinballBall, PINBALL_CHARGE_TICKS, PINBALL_GATE, PINBALL_H, PINBALL_HZ,
  PINBALL_SAVE_TICKS, PinballBall, PinballGoal, PinballLayout, pinballLayout, pinballMission, PinballRecorder, stepPinball,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { boardPixels } from "../full-screen";
import { SeatChips } from "../parts";
import { PINBALL_THEMES, PinballTheme, themeBackdrop } from "./pinball-themes";
import { playSound } from "../game-sound";
import classes from "../games.module.css";

const W = 400;
const pixels = () => boardPixels(PINBALL_H, (window.devicePixelRatio || 1) * 1.2, 2.5);
const KEYS: Record<string, number> = {
  ArrowLeft: KEY_LEFT, a: KEY_LEFT, A: KEY_LEFT, ArrowRight: KEY_RIGHT, d: KEY_RIGHT, D: KEY_RIGHT, " ": KEY_PLUNGER, ArrowDown: KEY_PLUNGER,
};
const GOAL_TEXT: Record<PinballGoal, string> = {
  bumper: "Hit the bumpers", target: "Hit the targets", lane: "Light the lanes", ramp: "Go up the ramp", hole: "Get into the hole", spinner: "Spin the spinner", bank: "Hit all targets of a group",
};
type Glow = Map<string, number>;
type C = CanvasRenderingContext2D;
interface Look { theme: PinballTheme; layout: PinballLayout; back: HTMLCanvasElement }

const disc = (c: C, fill: string | CanvasGradient, x: number, y: number, r: number) => {
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fill();
};
function line(c: C, s: number[], color: string, width: number, neon?: boolean) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(s[0], s[1]);
  c.lineTo(s[2], s[3]);
  if (neon) {
    c.globalAlpha = 0.25;
    c.lineWidth = width + 9;
    c.stroke();
    c.globalAlpha = 1;
    c.lineWidth = width;
  }
  c.stroke();
}
function rail(c: C, path: [number, number][], theme: PinballTheme) {
  c.lineJoin = "round";
  for (const [width, color, alpha] of [[25, "#000", 0.22], [21, theme.wall, 0.75], [17, theme.sky[1], 0.8], [2, theme.light, 0.55]] as const) {
    c.globalAlpha = alpha;
    c.strokeStyle = color;
    c.lineWidth = width;
    c.setLineDash(width === 2 ? [5, 9] : []);
    c.beginPath();
    c.moveTo(...path[0]);
    // Ecken abrunden; die Kugel fährt die geraden Stücke, der Unterschied ist kaum zu sehen
    for (let i = 1; i < path.length - 1; i++) c.arcTo(...path[i], ...path[i + 1], 26);
    c.lineTo(...path[path.length - 1]);
    c.stroke();
  }
  c.setLineDash([]);
  c.globalAlpha = 1;
}
/** Alles, was sich nie ändert, einmal auf den Hintergrund malen */
function prepare(theme: PinballTheme, layout: PinballLayout): Look {
  const { el, c } = themeBackdrop(theme, pixels());
  for (const w of layout.wells) {
    c.strokeStyle = theme.light;
    c.lineWidth = 1.6;
    for (let arm = 0; arm < 4; arm++) {
      c.globalAlpha = 0.35;
      c.beginPath();
      for (let k = 0; k <= 30; k++) {
        const a = (arm * Math.PI) / 2 + k * 0.13;
        const r = (w.r * (30 - k)) / 30;
        c.lineTo(w.x + Math.cos(a) * r, w.y + Math.sin(a) * r);
      }
      c.stroke();
    }
    c.globalAlpha = 1;
  }
  layout.holes.forEach((h) => {
    const g = c.createRadialGradient(h.x, h.y, 2, h.x, h.y, h.r + 3);
    g.addColorStop(0, "#000");
    g.addColorStop(0.75, "#000");
    g.addColorStop(1, theme.light);
    disc(c, g, h.x, h.y, h.r + 3);
  });
  layout.walls.forEach((s) => line(c, [s[0] + 1.5, s[1] + 3, s[2] + 1.5, s[3] + 3], "rgba(0,0,0,0.35)", 6));
  layout.walls.forEach((s) => line(c, s, theme.wall, 5, theme.neon));
  layout.walls.forEach((s) => line(c, s, "rgba(255,255,255,0.4)", 1.4));
  return { theme, layout, back: el };
}

function paint(c: C, b: PinballBall, glow: Glow, { theme, layout, back }: Look) {
  const now = performance.now();
  const hot = (id: string) => (glow.get(id) ?? 0) > now;
  // Teile des laufenden Auftrags blinken
  const [goal] = pinballMission(b);
  const wanted = (g: PinballGoal) => (goal === g || (goal === "bank" && g === "target")) && now % 800 < 400;
  c.drawImage(back, 0, 0, W, PINBALL_H);
  c.lineCap = "round";
  c.textAlign = "center";
  c.shadowColor = "rgba(0,0,0,0.8)";
  c.shadowBlur = 8;
  c.fillStyle = "rgba(255,255,255,0.8)";
  c.font = "800 26px sans-serif";
  c.fillText(`×${b.mult}`, 186, 560);
  c.shadowBlur = 0;
  if (!b.lane && !b.saved && b.live < PINBALL_SAVE_TICKS) {
    c.globalAlpha = b.live % 60 < 40 ? 1 : 0.4;
    disc(c, theme.light, 186, 672, 5);
    c.globalAlpha = 1;
  }
  if (!b.lane) line(c, PINBALL_GATE, theme.light, 4);
  layout.holes.forEach((h, i) => {
    if (!wanted("hole") && !hot("h" + i)) return;
    c.strokeStyle = "#fff";
    c.lineWidth = 3;
    c.beginPath();
    c.arc(h.x, h.y, h.r + 5, 0, 7);
    c.stroke();
  });
  layout.slings.forEach((s, i) => line(c, s, hot("s" + i) ? "#fff" : theme.sling, 7, theme.neon));
  let k = 0;
  for (const bank of layout.banks) for (const s of bank.segs) {
    const i = k++;
    if (b.targets[i] && bank.drop) line(c, s, "rgba(255,255,255,0.14)", 3);
    else line(c, s, b.targets[i] ? "rgba(255,255,255,0.25)" : hot("t" + i) || wanted("target") ? "#fff" : theme.target, 7, theme.neon && !b.targets[i]);
  }
  layout.lanes.forEach(([x0, x1, y], i) => {
    const x = (x0 + x1) / 2;
    disc(c, b.lanes[i] ? theme.light : wanted("lane") ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.22)", x, y + 24, 6.5);
  });
  layout.spinners.forEach(([x0, y0, x1, y1], i) => {
    // Scheibe dreht sich nach einem Treffer
    const left = Math.max(0, (glow.get("w" + i) ?? 0) + 900 - now) / 1000;
    const h = 2 + Math.abs(Math.sin(left * left * 24)) * 9;
    c.fillStyle = wanted("spinner") ? "#fff" : theme.light;
    c.beginPath();
    c.ellipse((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2 - 3, h, 0, 0, 7);
    c.fill();
    c.fillStyle = theme.sling;
    c.fillRect((x0 + x1) / 2 - 3, (y0 + y1) / 2 - h * 0.7, 6, h * 1.4);
  });
  layout.bumpers.forEach((o, i) => {
    const [x, y] = bumperAt(o, b.tick);
    const on = hot("b" + i);
    const col = theme.bumpers[i % 3];
    disc(c, "rgba(0,0,0,0.3)", x + 2, y + 5, o.r);
    if (o.move) {
      // Fisch: Flosse hinten, Auge vorn
      const dir = Math.sign(o.move.dx) * (b.tick % o.move.ticks < o.move.ticks / 2 ? 1 : -1);
      c.fillStyle = on ? "#fff" : col;
      c.beginPath();
      c.moveTo(x - dir * o.r * 0.7, y);
      c.lineTo(x - dir * (o.r + 14), y - 11);
      c.lineTo(x - dir * (o.r + 14), y + 11);
      c.fill();
    }
    const g = c.createRadialGradient(x - o.r * 0.35, y - o.r * 0.4, 1, x, y, o.r + 2);
    g.addColorStop(0, "#fff");
    g.addColorStop(on ? 0.9 : 0.35, on ? "#fff" : col);
    g.addColorStop(1, col);
    disc(c, g, x, y, o.r + (on ? 3 : 0));
    c.strokeStyle = wanted("bumper") ? theme.light : "#fff";
    c.lineWidth = wanted("bumper") ? 5 : 3;
    c.stroke();
    c.fillStyle = theme.ink;
    c.font = "800 13px sans-serif";
    c.fillText(String(100 * b.mult), x, y + 5);
  });
  layout.flippers.forEach((f, i) => {
    const [tx, ty] = flipperTip(b, i);
    line(c, [f.x + 1, f.y + 4, tx + 1, ty + 4], "rgba(0,0,0,0.35)", FLIPPER_R * 2);
    line(c, [f.x, f.y, tx, ty], theme.flipper, FLIPPER_R * 2, theme.neon);
    disc(c, "rgba(255,255,255,0.85)", f.x, f.y, 3);
  });
  // Abschuss
  const pull = (b.charge / PINBALL_CHARGE_TICKS) * 34;
  c.fillStyle = "#ced4da";
  c.fillRect(358, 650 + pull, 16, 60);
  if (b.charge) {
    c.fillStyle = theme.light;
    c.fillRect(384, 690 - (b.charge / PINBALL_CHARGE_TICKS) * 120, 8, (b.charge / PINBALL_CHARGE_TICKS) * 120);
  }
  const ball = () => {
    const r = b.hole >= 0 ? BALL_R * 0.75 : BALL_R;
    const shine = c.createRadialGradient(b.x - 3, b.y - 3, 1, b.x, b.y, r);
    shine.addColorStop(0, "#fff");
    shine.addColorStop(1, "#868e96");
    disc(c, shine, b.x, b.y, r);
  };
  // Rampen liegen über dem Tisch: Die Kugel rollt darunter durch oder oben entlang
  if (b.ramp < 0) ball();
  layout.ramps.forEach((o, i) => {
    rail(c, o.path, theme);
    line(c, o.mouth, hot("r" + i) || wanted("ramp") ? "#fff" : theme.light, 5, theme.neon);
  });
  if (b.ramp >= 0) ball();
}

const ballText = (t: TFunction, n: number, m: number) => (m ? t("Ball {{n}}/{{m}}", { n, m }) : t("Ball {{n}}", { n }));

export function PinballBoard(p: BoardProps) {
  const { view, game, seat, myTurn, nameOf } = p;
  const { t } = useTranslation();
  const me = seat === null ? null : view.seats[seat];
  return (
    <Stack gap="xs">
      {(game.seats.length > 1 || !myTurn) && (
        <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => `${view.seats[i].table.score} · ${view.seats[i].done ? "✓" : ballText(t, view.seats[i].balls.length + 1, view.balls)}`} />
      )}
      {myTurn && <Play key={me.balls.length} {...p} />}
      {me && !myTurn && me.balls.length > 0 && <Text ta="center" size="sm">{me.balls.map((x: number, i: number) => t("Ball {{n}}: {{p}} points", { n: i + 1, p: x })).slice(-10).join(" · ")}</Text>}
    </Stack>
  );
}

function Play({ view, seat, busy, move }: BoardProps) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const me = view.seats[seat!];
  const [score, setScore] = useState<number>(me.table.score);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const pressed = useRef(new Map<string, number>());
  const send = useCallback((keys: string) => move({ t: "ball", ball: me.balls.length, keys }), [move, me.balls.length]);
  const sendRef = useRef(send);
  sendRef.current = send;
  const [mission, setMission] = useState({ mission: me.table.mission ?? 0, progress: me.table.progress ?? 0 });

  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d")!;
    const scale = pixels();
    el.width = W * scale;
    el.height = PINBALL_H * scale;
    c.scale(scale, scale);
    (document.activeElement as HTMLElement | null)?.blur?.();
    const b = newPinballBall(me.table);
    const look = prepare(PINBALL_THEMES.find((x) => x.id === b.layout) ?? PINBALL_THEMES[0], pinballLayout(b.layout));
    const rec = new PinballRecorder();
    const glow: Glow = new Map();
    const texts: Record<string, string> = { save: t("Ball saved!"), bonus: t("All targets hit!"), mult: t("Points ×{{n}}"), mission: t("Mission complete!") };
    let last = performance.now();
    let rest = 0;
    let id = 0;
    let shownScore = b.score;
    let clear = 0;
    let done = `${b.mission}/${b.progress}`;
    let held = 0;
    const loop = (now: number) => {
      // Hakt der Browser, läuft die Kugel langsamer weiter statt zu springen
      rest = Math.min(rest + ((now - last) / 1000) * PINBALL_HZ, 14);
      last = now;
      let keys = 0;
      for (const k of pressed.current.values()) keys |= k;
      while (rest >= 1 && !b.over) {
        rest--;
        const { charge } = b;
        stepPinball(b, rec.push(b.tick, keys));
        if (charge && !b.charge) playSound("launch");
        if (keys & (KEY_LEFT | KEY_RIGHT) & ~held) playSound("flipper");
        held = keys;
        for (const h of b.hits) {
          glow.set(h, now + 120);
          playSound(h === "mission" ? "done" : texts[h] ? "powerup" : h[0] === "b" ? "bumper" : "ping", 1 + (h.charCodeAt(1) % 5) * 0.06);
          if (texts[h]) {
            setMessage(texts[h].replace("{{n}}", String(b.mult)));
            clear = now + 2000;
          }
        }
      }
      if (clear && now > clear) {
        clear = 0;
        setMessage("");
      }
      if (b.score !== shownScore) setScore((shownScore = b.score));
      const state = `${b.mission}/${b.progress}`;
      if (state !== done) {
        done = state;
        setMission({ mission: b.mission, progress: b.progress });
      }
      paint(c, b, glow, look);
      if (b.over) {
        playSound("hurt");
        setResult(rec.toString());
        sendRef.current(rec.toString());
      } else id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    const key = (e: KeyboardEvent) => {
      const k = KEYS[e.key];
      if (!k || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? "")) return;
      e.preventDefault();
      if (e.type === "keydown") pressed.current.set(e.code, k);
      else pressed.current.delete(e.code);
    };
    const release = () => pressed.current.clear();
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", release);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", release);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [goal, count] = pinballMission({ ...me.table, ...mission });
  const touch = (k: number | ((e: React.PointerEvent) => number)) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      pressed.current.set("p" + e.pointerId, typeof k === "number" ? k : k(e));
    },
    onPointerUp: (e: React.PointerEvent) => pressed.current.delete("p" + e.pointerId),
    onPointerCancel: (e: React.PointerEvent) => pressed.current.delete("p" + e.pointerId),
    onPointerLeave: (e: React.PointerEvent) => pressed.current.delete("p" + e.pointerId),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });
  return (
    <Stack gap="xs" align="center">
      <Group gap="lg" justify="center">
        <Text fw={800} size="lg">{score}</Text>
        <Badge variant="light" size="lg">{ballText(t, me.balls.length + 1, view.balls)}</Badge>
        <Text size="sm" fw={700} c="orange" miw={130} aria-live="polite">{message}</Text>
      </Group>
      <Text size="sm" ta="center">🎯 {t("Mission {{n}}", { n: mission.mission + 1 })}: <b>{t(GOAL_TEXT[goal])}</b> ({mission.progress}/{count})</Text>
      <canvas
        ref={canvas} className={classes.pinball} aria-label={t("Pinball")}
        {...touch((e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const x = (e.clientX - r.left) / r.width;
          return x > 0.88 ? KEY_PLUNGER : x < 0.47 ? KEY_LEFT : KEY_RIGHT;
        })}
      />
      <Group gap="xs" justify="center" wrap="nowrap" className={classes.touch}>
        <Button variant="default" size="md" h={52} {...touch(KEY_LEFT)}>◀</Button>
        <Button variant="default" size="md" h={52} {...touch(KEY_PLUNGER)}>{t("Hold and release")}</Button>
        <Button variant="default" size="md" h={52} {...touch(KEY_RIGHT)}>▶</Button>
      </Group>
      {result !== null && !busy && <Button size="xs" onClick={() => send(result)}>{t("Send result again")}</Button>}
      <Text size="xs" c="dimmed" ta="center">{t("Hold the space bar and release to launch. Left and right arrow keys (or A and D) move the flippers.")}</Text>
    </Stack>
  );
}
