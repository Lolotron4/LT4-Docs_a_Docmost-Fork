// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Flipper-Tisch in mehreren Designs (pinball-themes.ts): zeichnet die Kugel, rechnet mit lib/arcade/pinball und schickt am Ende die Tastendrücke.
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Button, Group, Stack, Text } from "@mantine/core";
import { useLocalStorage } from "@mantine/hooks";
import { useTranslation } from "react-i18next";
import {
  BALL_R, FLIPPER_R, flipperTip, KEY_LEFT, KEY_PLUNGER, KEY_RIGHT, newPinballBall, PINBALL_BUMPERS, PINBALL_CHARGE_TICKS, PINBALL_GATE, PINBALL_H,
  PINBALL_HZ, PINBALL_LANES, PINBALL_PIVOTS, PINBALL_SAVE_TICKS, PINBALL_SLINGS, PINBALL_TARGETS, PINBALL_WALLS, PinballBall, PinballRecorder, stepPinball,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { SeatChips } from "../parts";
import { PINBALL_THEMES, PinballTheme, themeBackdrop } from "./pinball-themes";
import classes from "../games.module.css";

const W = 400;
const pixels = () => Math.min(2.5, (window.devicePixelRatio || 1) * 1.2);
const KEYS: Record<string, number> = {
  ArrowLeft: KEY_LEFT, a: KEY_LEFT, A: KEY_LEFT, ArrowRight: KEY_RIGHT, d: KEY_RIGHT, D: KEY_RIGHT, " ": KEY_PLUNGER, ArrowDown: KEY_PLUNGER,
};
type Glow = Map<string, number>;

interface Look { theme: PinballTheme; title: string; back: HTMLCanvasElement }
function paint(c: CanvasRenderingContext2D, b: PinballBall, glow: Glow, { theme, title, back }: Look) {
  const line = (s: number[], color: string, width: number) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(s[0], s[1]);
    c.lineTo(s[2], s[3]);
    if (theme.neon) {
      c.globalAlpha = 0.28;
      c.lineWidth = width + 9;
      c.stroke();
      c.globalAlpha = 1;
      c.lineWidth = width;
    }
    c.stroke();
  };
  const hot = (id: string) => (glow.get(id) ?? 0) > performance.now();
  c.drawImage(back, 0, 0, W, PINBALL_H);
  c.lineCap = "round";
  c.textAlign = "center";
  c.shadowColor = "rgba(0,0,0,0.8)";
  c.shadowBlur = 8;
  c.fillStyle = "rgba(255,255,255,0.75)";
  c.font = "800 34px sans-serif";
  c.fillText(`×${b.mult}`, 186, 385);
  c.font = "600 12px sans-serif";
  c.fillText(title, 186, 405);
  c.shadowBlur = 0;
  if (!b.lane && !b.saved && b.live < PINBALL_SAVE_TICKS) {
    c.fillStyle = theme.light;
    c.globalAlpha = b.live % 60 < 40 ? 1 : 0.4;
    c.fillText("●", 186, 668);
    c.globalAlpha = 1;
  }
  PINBALL_WALLS.forEach((s) => line(s, theme.wall, 5));
  if (!b.lane) line(PINBALL_GATE, theme.light, 4);
  PINBALL_SLINGS.forEach((s, i) => line(s, hot("s" + i) ? "#fff" : theme.sling, 7));
  PINBALL_TARGETS.forEach((s, i) => line(s, b.targets[i] ? "rgba(255,255,255,0.25)" : hot("t" + i) ? "#fff" : theme.target, 7));
  PINBALL_LANES.forEach(([x0, x1, y], i) => {
    c.fillStyle = b.lanes[i] ? theme.light : "rgba(255,255,255,0.22)";
    c.beginPath();
    c.arc((x0 + x1) / 2, y + 28, 7, 0, 7);
    c.fill();
  });
  PINBALL_BUMPERS.forEach(([x, y, r], i) => {
    const on = hot("b" + i);
    c.fillStyle = on ? "#fff" : theme.bumpers[i];
    c.beginPath();
    c.arc(x, y, r + (on ? 3 : 0), 0, 7);
    c.fill();
    c.strokeStyle = "#fff";
    c.lineWidth = 3;
    c.stroke();
    c.strokeStyle = "rgba(255,255,255,0.45)";
    c.lineWidth = 2;
    c.beginPath();
    c.arc(x, y, r - 5, 0, 7);
    c.stroke();
    c.fillStyle = theme.ink;
    c.font = "800 13px sans-serif";
    c.fillText(String(100 * b.mult), x, y + 5);
  });
  for (const side of [0, 1] as const) {
    const [px, py] = PINBALL_PIVOTS[side];
    const [tx, ty] = flipperTip(b, side);
    line([px, py, tx, ty], theme.flipper, FLIPPER_R * 2);
  }
  // Abschuss
  const pull = (b.charge / PINBALL_CHARGE_TICKS) * 34;
  c.fillStyle = "#ced4da";
  c.fillRect(358, 650 + pull, 16, 60);
  if (b.charge) {
    c.fillStyle = theme.light;
    c.fillRect(384, 690 - (b.charge / PINBALL_CHARGE_TICKS) * 120, 8, (b.charge / PINBALL_CHARGE_TICKS) * 120);
  }
  const shine = c.createRadialGradient(b.x - 3, b.y - 3, 1, b.x, b.y, BALL_R);
  shine.addColorStop(0, "#fff");
  shine.addColorStop(1, "#868e96");
  c.fillStyle = shine;
  c.beginPath();
  c.arc(b.x, b.y, BALL_R, 0, 7);
  c.fill();
}

export function PinballBoard(p: BoardProps) {
  const { view, game, seat, myTurn, nameOf } = p;
  const { t } = useTranslation();
  const me = seat === null ? null : view.seats[seat];
  return (
    <Stack gap="xs">
      {(game.seats.length > 1 || !myTurn) && (
        <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => `${view.seats[i].table.score} · ${view.seats[i].done ? "✓" : t("Ball {{n}}/{{m}}", { n: view.seats[i].balls.length + 1, m: view.balls })}`} />
      )}
      {myTurn && <Play key={me.balls.length} {...p} />}
      {me && !myTurn && me.balls.length > 0 && <Text ta="center" size="sm">{me.balls.map((x: number, i: number) => t("Ball {{n}}: {{p}} points", { n: i + 1, p: x })).join(" · ")}</Text>}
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
  // Nur das Aussehen, gilt pro Gerät und lässt sich mitten im Spiel wechseln
  const [design, setDesign] = useLocalStorage({ key: "lt4-pinball-theme", defaultValue: PINBALL_THEMES[0].id, getInitialValueInEffect: false });
  const theme = PINBALL_THEMES.find((x) => x.id === design) ?? PINBALL_THEMES[0];
  const look = useRef<Look>(null);
  const title = t(theme.name).toUpperCase();
  if (look.current?.theme !== theme || look.current.title !== title) look.current = { theme, title, back: themeBackdrop(theme, pixels()) };

  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d")!;
    const scale = pixels();
    el.width = W * scale;
    el.height = PINBALL_H * scale;
    c.scale(scale, scale);
    (document.activeElement as HTMLElement | null)?.blur?.();
    const b = newPinballBall(me.table);
    const rec = new PinballRecorder();
    const glow: Glow = new Map();
    const texts: Record<string, string> = { save: t("Ball saved!"), bonus: t("All targets hit!"), mult: t("Points ×{{n}}") };
    let last = performance.now();
    let rest = 0;
    let id = 0;
    let shownScore = b.score;
    let clear = 0;
    const loop = (now: number) => {
      // Hakt der Browser, läuft die Kugel langsamer weiter statt zu springen
      rest = Math.min(rest + ((now - last) / 1000) * PINBALL_HZ, 14);
      last = now;
      let keys = 0;
      for (const k of pressed.current.values()) keys |= k;
      while (rest >= 1 && !b.over) {
        rest--;
        stepPinball(b, rec.push(b.tick, keys));
        for (const h of b.hits) {
          glow.set(h, now + 120);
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
      paint(c, b, glow, look.current!);
      if (b.over) {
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
        <Badge variant="light" size="lg">{t("Ball {{n}}/{{m}}", { n: me.balls.length + 1, m: view.balls })}</Badge>
        <Text size="sm" fw={700} c="orange" miw={130} aria-live="polite">{message}</Text>
      </Group>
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
      <Group gap={6} justify="center" role="group" aria-label={t("Design")}>
        {PINBALL_THEMES.map((x) => (
          <Button
            key={x.id} size="compact-sm" variant={x === theme ? "filled" : "default"} aria-pressed={x === theme} data-theme={x.id}
            leftSection={<span className={classes.swatch} style={{ background: `linear-gradient(135deg, ${x.sky[1]} 50%, ${x.bumpers[0]} 50%)` }} />}
            onClick={(e) => { setDesign(x.id); e.currentTarget.blur(); }}
          >
            {t(x.name)}
          </Button>
        ))}
      </Group>
      {result !== null && !busy && <Button size="xs" onClick={() => send(result)}>{t("Send result again")}</Button>}
      <Text size="xs" c="dimmed" ta="center">{t("Hold the space bar and release to launch. Left and right arrow keys (or A and D) move the flippers.")}</Text>
    </Stack>
  );
}
