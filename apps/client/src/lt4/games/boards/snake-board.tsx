// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Schlange": Der Browser rechnet ab dem gesicherten Stand des Servers selbst weiter. Eigene
// Richtungswechsel gelten sofort, die der anderen, sobald sie ankommen.
import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActionIcon, Group, Stack, Text } from "@mantine/core";
import { IconArrowDown, IconArrowLeft, IconArrowRight, IconArrowUp } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { copySnakes, runSnakes, SNAKE_FIELDS, SNAKE_H, SNAKE_W, SnakeDir, snakesOver, snakeTicks, snakeTime, SnakeTurn, SnakeWorld } from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { boardPixels } from "../full-screen";
import { SEAT_COLORS } from "../catalog";
import { PauseBar, ReadyScreen, SeatChips } from "../parts";
import { playSound } from "../game-sound";
import classes from "../games.module.css";

const CELL = 24;
const KEYS: Record<string, SnakeDir> = { ArrowUp: 0, w: 0, ArrowRight: 1, d: 1, ArrowDown: 2, s: 2, ArrowLeft: 3, a: 3 };
type C = CanvasRenderingContext2D;

export function SnakeBoard(p: BoardProps) {
  const { view, game, nameOf } = p;
  const { t } = useTranslation();
  const [live, setLive] = useState<number[]>([]);
  const name = useCallback((i: number) => (i < game.seats.length ? nameOf(i) : t("Computer {{n}}", { n: i - game.seats.length + 1 })), [game, nameOf, t]);
  if (!view.base) {
    return (
      <ReadyScreen {...p}>
        {t("Steer with the arrow keys or W A S D. On a phone swipe over the field or use the buttons below it.")}
      </ReadyScreen>
    );
  }
  const running = !view.pause && game.status === "running";
  return (
    <Stack gap="xs">
      <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => `${view.score[i] + (running ? (live[i] ?? 0) : 0)}${view.gone[i] ? " 🏳️" : ""}`} />
      {view.rounds > 1 && <Text ta="center" size="sm">{t("Round {{n}} of {{m}}", { n: Math.min(view.round + (running ? 1 : 0), view.rounds), m: view.rounds })}</Text>}
      {view.pause && (
        <PauseBar {...p}>
          <Text fw={600}>{t("This round")}: {view.prev.map((x: number, i: number) => `${nameOf(i)} +${x}`).join(" · ")}</Text>
        </PauseBar>
      )}
      <Arena key={view.start} {...p} name={name} onScore={setLive} />
    </Stack>
  );
}

function Arena({ view, seat, move, clockOffset, game, name, onScore }: BoardProps & { name: (i: number) => string; onScore: (s: number[]) => void }) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const own = useRef<SnakeTurn[]>([]);
  const world = useRef<SnakeWorld>(view.base);
  const tail = useRef<number[]>([]);
  const offset = useRef(clockOffset);
  // Je schneller die Antwort kam, desto genauer die Uhr: den größten Wert behalten
  offset.current = Math.max(offset.current, clockOffset);
  const state = useRef({ view, seat, move, name, running: false });
  state.current = { view, seat, move, name, running: game.status === "running" && !view.pause };
  const [dead, setDead] = useState(false);

  // Neuer Stand vom Server: ab dort neu rechnen, noch nicht bestätigte eigene Eingaben bleiben
  const reset = useMemo(
    () => () => {
      const v = state.current.view;
      own.current = own.current.filter((o) => o.k >= v.base.tick && !v.turns.some((x: SnakeTurn) => x.s === o.s && x.k === o.k));
      world.current = copySnakes(v.base);
    },
    [],
  );
  useEffect(reset, [view, reset]);

  const turn = useCallback((d: SnakeDir) => {
    const { seat: s, running, move: send } = state.current;
    const w = world.current;
    if (s === null || !running || !w.snakes[s]?.alive) return;
    // Zwei schnelle Tastendrücke gelten nacheinander in zwei Schritten
    const last = own.current.filter((o) => o.s === s && o.k >= w.tick).sort((a, b) => b.k - a.k)[0];
    const heading = last ? last.d : w.snakes[s].d;
    if (heading === d || (heading + 2) % 4 === d) return;
    const k = last ? last.k + 1 : w.tick;
    if (k > w.tick + 2) return;
    own.current.push({ k, s, d });
    send({ t: "turn", k, d });
  }, []);

  useEffect(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? "")) return;
      const d = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (d === undefined || !state.current.running) return;
      e.preventDefault();
      if (!e.repeat) turn(d);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [turn]);

  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d")!;
    const px = boardPixels(SNAKE_H * CELL);
    el.width = SNAKE_W * CELL * px;
    el.height = SNAKE_H * CELL * px;
    let id = 0;
    let scores = "";
    let seen = { tick: -1, score: 0, alive: true };
    let second = 0;
    const loop = () => {
      id = requestAnimationFrame(loop);
      const { view: v, seat: s, name: nameAt } = state.current;
      const w = world.current;
      const ms = Date.now() + offset.current - v.start;
      const tick = Math.min(snakeTicks(v.speed, ms), w.tick + 400);
      const turns = [...v.turns.filter((x: SnakeTurn) => !own.current.some((o) => o.s === x.s && o.k === x.k)), ...own.current];
      while (w.tick < tick && !snakesOver(w)) {
        tail.current = w.snakes.map((x) => x.c[x.c.length - 1]);
        runSnakes(w, turns, w.tick + 1, snakesOver);
      }
      const from = snakeTime(v.speed, w.tick);
      const part = snakesOver(w) ? 1 : Math.max(0, Math.min(1, (ms - from) / (snakeTime(v.speed, w.tick + 1) - from)));
      c.setTransform(px, 0, 0, px, 0, 0);
      paint(c, w, w.tick ? part : 1, tail.current, s, nameAt, ms);
      const next = w.snakes.map((x) => x.score).join();
      if (next !== scores) {
        scores = next;
        onScore(w.snakes.map((x) => x.score));
      }
      if (s !== null) setDead(!w.snakes[s].alive);
      const wait = Math.ceil(-ms / 1000);
      if (wait !== second && state.current.running && ms < 200) playSound(wait > 0 ? "count" : "go");
      second = Math.max(0, wait);
      if (s !== null && w.tick > seen.tick) {
        const { alive, score } = w.snakes[s];
        if (seen.tick >= 0) {
          if (seen.alive && !alive) playSound("crash");
          else if (alive && score > seen.score) playSound(score - seen.score >= 50 ? "powerup" : "eat");
        }
        seen = { tick: w.tick, score, alive };
      }
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [onScore]);

  const swipe = useRef<{ x: number; y: number } | null>(null);
  const button = (label: string, icon: ReactNode, d: SnakeDir) => (
    <ActionIcon size={54} variant="default" radius="md" aria-label={label} onPointerDown={(e) => { e.preventDefault(); turn(d); }}>{icon}</ActionIcon>
  );
  const playing = game.status === "running" && !view.pause;
  return (
    <Stack gap="xs" align="center">
      <canvas
        ref={canvas} className={classes.snakeField} role="img" aria-label={t("Snake")}
        onPointerDown={(e) => { swipe.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => {
          const a = swipe.current;
          if (!a) return;
          const [dx, dy] = [e.clientX - a.x, e.clientY - a.y];
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
          swipe.current = { x: e.clientX, y: e.clientY };
          turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0);
        }}
        onPointerUp={() => (swipe.current = null)}
      />
      {playing && dead && seat !== null && <Text size="sm" fw={600}>{t("You crashed. The round goes on without you.")}</Text>}
      {playing && !dead && seat !== null && (
        <Group gap="xs" justify="center" className={classes.touch}>
          {button(t("Left"), <IconArrowLeft />, 3)}
          {button(t("Go up"), <IconArrowUp />, 0)}
          {button(t("Go down"), <IconArrowDown />, 2)}
          {button(t("Right"), <IconArrowRight />, 1)}
        </Group>
      )}
    </Stack>
  );
}

const at = (p: number): [number, number] => [((p % SNAKE_W) + 0.5) * CELL, (Math.floor(p / SNAKE_W) + 0.5) * CELL];
function apple(c: C, p: number, kind: number, ms: number) {
  const [x, y] = at(p);
  if (kind === 2) {
    c.fillStyle = "#ffe8cc";
    c.beginPath();
    c.arc(x, y, 4.5, 0, 7);
    c.fill();
    return;
  }
  const r = 8.5 + Math.sin(ms / 250 + p) * 0.8;
  if (kind === 1) {
    c.fillStyle = "#ffd43b55";
    c.beginPath();
    c.arc(x, y, r + 6, 0, 7);
    c.fill();
  }
  c.fillStyle = kind === 1 ? "#fcc419" : "#fa5252";
  c.beginPath();
  c.arc(x - 3, y + 1, r * 0.78, 0, 7);
  c.arc(x + 3, y + 1, r * 0.78, 0, 7);
  c.fill();
  c.strokeStyle = "#5c4033";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x, y - 5);
  c.lineTo(x + 2, y - 10);
  c.stroke();
  c.fillStyle = "#fff9";
  c.beginPath();
  c.arc(x - 4, y - 2, 2, 0, 7);
  c.fill();
}
function paint(c: C, w: SnakeWorld, part: number, tails: number[], seat: number | null, nameAt: (i: number) => string, ms: number) {
  const [W, H] = [SNAKE_W * CELL, SNAKE_H * CELL];
  for (let y = 0; y < SNAKE_H; y++)
    for (let x = 0; x < SNAKE_W; x++) {
      c.fillStyle = (x + y) % 2 ? "#2b5a3c" : "#2f6242";
      c.fillRect(x * CELL, y * CELL, CELL, CELL);
    }
  for (const p of SNAKE_FIELDS[w.field] ?? []) {
    const [x, y] = at(p);
    c.fillStyle = "#1f2d25";
    c.fillRect(x - 12, y - 12, CELL, CELL);
    c.fillStyle = "#868e96";
    c.beginPath();
    c.roundRect(x - 11, y - 11, 22, 20, 5);
    c.fill();
    c.fillStyle = "#adb5bd";
    c.beginPath();
    c.roundRect(x - 9, y - 10, 18, 7, 3);
    c.fill();
  }
  w.food.forEach((f) => apple(c, f.p, f.k, ms));
  w.snakes.forEach((s, i) => {
    if (!s.alive && w.snakes.length > 1) return;
    // Gleitende Bewegung: Kopf und Schwanz zwischen altem und neuem Feld
    const points = s.c.map(at);
    const mix = (a: [number, number], b: [number, number], f: number): [number, number] =>
      Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > CELL + 1 ? b : [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    const head = points.length > 1 ? mix(points[1], points[0], part) : points[0];
    const end = points[points.length - 1];
    const path = [head, ...points.slice(1)];
    if (tails[i] !== undefined && tails[i] !== s.c[s.c.length - 1]) path.push(mix(at(tails[i]), end, part));
    const color = SEAT_COLORS[i];
    for (const [width, style] of [[20, "#0006"], [17, color], [5, "#ffffff44"]] as const) {
      c.strokeStyle = style;
      c.lineWidth = width;
      c.lineCap = "round";
      c.lineJoin = "round";
      c.beginPath();
      path.forEach((q, k) => {
        const before = path[k - 1];
        if (!before || Math.abs(before[0] - q[0]) + Math.abs(before[1] - q[1]) > CELL + 2) c.moveTo(...q);
        else c.lineTo(...q);
      });
      c.stroke();
    }
    const [hx, hy] = head;
    const [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][s.d];
    c.fillStyle = color;
    c.beginPath();
    c.arc(hx, hy, 11, 0, 7);
    c.fill();
    for (const side of [-1, 1]) {
      const [ex, ey] = [hx + dx * 4 + dy * 5 * side, hy + dy * 4 + dx * 5 * side];
      c.fillStyle = "#fff";
      c.beginPath();
      c.arc(ex, ey, 3.8, 0, 7);
      c.fill();
      c.fillStyle = s.alive ? "#212529" : "#e03131";
      c.beginPath();
      c.arc(ex + dx * 1.4, ey + dy * 1.4, 2, 0, 7);
      c.fill();
    }
    if (w.snakes.length > 1 && (w.tick < 30 || i !== seat)) {
      c.font = "600 11px sans-serif";
      c.textAlign = "center";
      c.lineWidth = 3;
      c.strokeStyle = "#0009";
      const y = hy < 30 ? hy + 26 : hy - 15;
      const x = Math.max(40, Math.min(W - 40, hx));
      c.strokeText(nameAt(i), x, y);
      c.fillStyle = "#fff";
      c.fillText(nameAt(i), x, y);
    }
  });
  if (w.walls) {
    c.strokeStyle = "#ced4da";
    c.lineWidth = 5;
    c.strokeRect(1, 1, W - 2, H - 2);
  }
  if (ms < 0) {
    c.fillStyle = "#0007";
    c.fillRect(0, 0, W, H);
    c.fillStyle = "#fff";
    c.font = "800 90px sans-serif";
    c.textAlign = "center";
    c.fillText(String(Math.ceil(-ms / 1000)), W / 2, H / 2 + 30);
  }
}
