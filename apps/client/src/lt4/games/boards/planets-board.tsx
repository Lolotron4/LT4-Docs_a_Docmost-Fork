// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Planetenschwarm": eigene Planeten antippen oder zusammen überstreichen, dann das Ziel.
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Group, SegmentedControl, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { copyPlanets, PLANETS_H, PLANETS_W, PLANET_SHARES, PLANET_TICK, planetAlive, PlanetOrder, planetsOver, planetTicks, planetTotals, PlanetWorld, runPlanets } from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { boardPixels } from "../full-screen";
import { SEAT_COLORS } from "../catalog";
import { PauseBar, ReadyScreen, SeatDot } from "../parts";
import { isTyping } from "../use-directions";
import { useLiveWorld } from "../use-live-world";
import { playSound } from "../game-sound";
import classes from "../games.module.css";

type C = CanvasRenderingContext2D;
const stars = Array.from({ length: 110 }, (_, i) => [(i * 617) % PLANETS_W, (i * 389) % PLANETS_H, 1 + (i % 3) * 0.6]);
function ship(c: C, x: number, y: number, angle: number, color: string) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.fillStyle = color;
  c.strokeStyle = "#fff";
  c.lineWidth = 0.8;
  c.beginPath();
  c.moveTo(7, 0);
  c.lineTo(-5, -4.5);
  c.lineTo(-2.5, 0);
  c.lineTo(-5, 4.5);
  c.closePath();
  c.fill();
  c.stroke();
  c.restore();
}
interface Pick {
  from: number[];
  at: [number, number] | null;
  over: number | null;
  /** Auswahlrahmen: Anfang und Ende */
  frame?: [[number, number], [number, number]];
}
function paint(c: C, w: PlanetWorld, part: number, ms: number, seat: number | null, pick: Pick) {
  c.fillStyle = "#0b1026";
  c.fillRect(0, 0, PLANETS_W, PLANETS_H);
  c.fillStyle = "#ffffff90";
  for (const [x, y, r] of stars) c.fillRect(x, y, r, r);
  const line = (a: { x: number; y: number }, x: number, y: number) => {
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(x, y);
    c.stroke();
  };
  if (pick.from.length && (pick.at || pick.over !== null)) {
    c.strokeStyle = "#ffffff80";
    c.lineWidth = 3;
    c.setLineDash([6, 8]);
    const to = pick.over !== null ? [w.planets[pick.over].x, w.planets[pick.over].y] : pick.at!;
    for (const i of pick.from) if (i !== pick.over) line(w.planets[i], to[0], to[1]);
    c.setLineDash([]);
  }
  if (pick.frame) {
    const [[ax, ay], [bx, by]] = pick.frame;
    c.fillStyle = "#ffe0661f";
    c.strokeStyle = "#ffe066";
    c.lineWidth = 2;
    c.setLineDash([8, 6]);
    c.fillRect(ax, ay, bx - ax, by - ay);
    c.strokeRect(ax, ay, bx - ax, by - ay);
    c.setLineDash([]);
  }
  w.planets.forEach((p, i) => {
    const color = p.s < 0 ? "#868e96" : SEAT_COLORS[p.s];
    c.fillStyle = color;
    c.beginPath();
    c.arc(p.x, p.y, p.r, 0, 7);
    c.fill();
    const g = c.createRadialGradient(p.x - p.r * 0.4, p.y - p.r * 0.4, p.r * 0.1, p.x, p.y, p.r);
    g.addColorStop(0, "#ffffff70");
    g.addColorStop(0.6, "#ffffff00");
    g.addColorStop(1, "#00000080");
    c.fillStyle = g;
    c.fill();
    if (i % 3 === 0) {
      c.strokeStyle = "#ffffff55";
      c.lineWidth = 3;
      c.beginPath();
      c.ellipse(p.x, p.y, p.r * 1.35, p.r * 0.32, -0.35, 0.15, Math.PI - 0.15);
      c.stroke();
    }
    if (pick.from.includes(i) || pick.over === i) {
      c.strokeStyle = pick.from.includes(i) ? "#ffe066" : "#fff";
      c.lineWidth = 4;
      c.beginPath();
      c.arc(p.x, p.y, p.r + 6, 0, 7);
      c.stroke();
    }
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = `800 ${p.r > 26 ? 22 : 18}px sans-serif`;
    c.lineWidth = 4;
    c.strokeStyle = "#000b";
    c.strokeText(String(p.n), p.x, p.y);
    c.fillStyle = "#fff";
    c.fillText(String(p.n), p.x, p.y);
    if (p.s >= 0) {
      // Platznummer, damit es nicht nur an der Farbe hängt
      c.font = "700 12px sans-serif";
      c.strokeText(p.s === seat ? "★" : String(p.s + 1), p.x, p.y + p.r - 7);
      c.fillText(p.s === seat ? "★" : String(p.s + 1), p.x, p.y + p.r - 7);
    }
  });
  for (const f of w.fleets) {
    const [a, b] = [w.planets[f.from], w.planets[f.to]];
    const k = Math.max(0, Math.min(1, (w.tick + part - f.a) / (f.b - f.a)));
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const [ux, uy] = [(b.x - a.x) / len, (b.y - a.y) / len];
    const d = a.r + (len - a.r - b.r) * k;
    const [x, y] = [a.x + ux * d, a.y + uy * d];
    const angle = Math.atan2(uy, ux);
    const count = Math.min(14, Math.ceil(f.n / 3));
    for (let i = 0; i < count; i++) {
      const back = Math.floor(i / 3) * 11;
      const side = ((i % 3) - 1) * 9 + Math.sin(ms / 180 + i) * 1.5;
      ship(c, x - ux * back - uy * side, y - uy * back + ux * side, angle, SEAT_COLORS[f.s]);
    }
    c.font = "700 13px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.strokeStyle = "#000c";
    c.lineWidth = 3;
    c.strokeText(String(f.n), x, y - 20);
    c.fillStyle = "#fff";
    c.fillText(String(f.n), x, y - 20);
  }
  if (ms < 0) {
    c.fillStyle = "#0007";
    c.fillRect(0, 0, PLANETS_W, PLANETS_H);
    c.fillStyle = "#fff";
    c.font = "800 110px sans-serif";
    c.textAlign = "center";
    c.fillText(String(Math.ceil(-ms / 1000)), PLANETS_W / 2, PLANETS_H / 2);
  }
}

export function PlanetsBoard(p: BoardProps) {
  const { view, game, nameOf } = p;
  const { t } = useTranslation();
  const name = useCallback((i: number) => (i < game.seats.length ? nameOf(i) : t("Computer {{n}}", { n: i - game.seats.length + 1 })), [game, nameOf, t]);
  if (!view.base) {
    return <ReadyScreen {...p}>{t("Your planets build ships. Send them to other planets: whoever arrives with more ships than are there conquers the planet. All play at the same time.")}</ReadyScreen>;
  }
  return (
    <Stack gap="xs">
      {view.rounds > 1 && <Text ta="center" size="sm">{t("Round {{n}} of {{m}}", { n: Math.min(view.round + (view.pause || game.status !== "running" ? 0 : 1), view.rounds), m: view.rounds })} · {game.seats.map((_, i) => `${nameOf(i)}: ${view.score[i]}`).join(" · ")}</Text>}
      {view.pause && (
        <PauseBar {...p}><Text fw={600}>{view.prev.some(Boolean) ? t("{{name}} wins the round", { name: view.prev.flatMap((x: number, i: number) => (x ? [nameOf(i)] : [])).join(", ") }) : t("The computer wins the round")}</Text></PauseBar>
      )}
      <Space key={view.start} {...p} name={name} />
    </Stack>
  );
}
function Space(p: BoardProps & { name: (i: number) => string }) {
  const { seat, view, name } = p;
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const { advance, world, push, isRunning } = useLiveWorld<PlanetWorld, PlanetOrder>(p, { copy: copyPlanets, run: runPlanets, over: planetsOver, ticks: (_w, ms) => planetTicks(ms), time: (_w, tick) => tick * PLANET_TICK });
  const pick = useRef<Pick>({ from: [], at: null, over: null });
  const drag = useRef<{ start: number | null; mine: boolean; fresh: boolean; moved: boolean; at: [number, number]; keep: number[] } | null>(null);
  const [share, setShare] = useState("50");
  const [info, setInfo] = useState(() => planetTotals(view.base));
  const [out, setOut] = useState(false);
  useEffect(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    const el = canvas.current!;
    const px = boardPixels(PLANETS_H);
    el.width = PLANETS_W * px;
    el.height = PLANETS_H * px;
    const c = el.getContext("2d")!;
    let id = 0;
    let shown = "";
    let seen = { tick: -1, own: [] as number[] };
    const loop = () => {
      id = requestAnimationFrame(loop);
      const { w, part, ms } = advance();
      if (w.tick > seen.tick) {
        const own = w.planets.map((q) => q.s);
        if (seat !== null && seen.tick >= 0) {
          if (own.some((s, i) => s === seat && seen.own[i] !== seat)) playSound("claim");
          if (own.some((s, i) => s !== seat && seen.own[i] === seat)) playSound("hurt");
        }
        seen = { tick: w.tick, own };
      }
      pick.current.from = pick.current.from.filter((i) => w.planets[i].s === seat);
      c.setTransform(px, 0, 0, px, 0, 0);
      paint(c, w, part, ms, seat, pick.current);
      const next = planetTotals(w);
      if (JSON.stringify(next) !== shown) setInfo(next);
      shown = JSON.stringify(next);
      if (seat !== null) setOut(!planetAlive(w, seat));
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [advance, seat]);
  const spot = (e: React.PointerEvent): [number, number] => {
    const r = canvas.current!.getBoundingClientRect();
    const k = PLANETS_W / r.width;
    return [(e.clientX - r.left) * k, (e.clientY - r.top) * k];
  };
  const hit = ([x, y]: [number, number]): number | null => {
    let best: number | null = null;
    let dist = Infinity;
    world.current.planets.forEach((q, i) => {
      const d = Math.hypot(q.x - x, q.y - y) - q.r;
      if (d < 16 && d < dist) [best, dist] = [i, d];
    });
    return best;
  };
  const send = (to: number) => {
    const from = pick.current.from.filter((i) => i !== to);
    if (from.length) {
      push({ from, to, p: Number(share) });
      playSound("launch");
    }
    pick.current = { from: [], at: null, over: null };
  };
  const all = () => {
    pick.current = { ...pick.current, from: world.current.planets.flatMap((q, i) => (q.s === seat ? [i] : [])) };
  };
  const playing = p.game.status === "running" && !view.pause && seat !== null && !out;
  const live = useRef({ all });
  live.current = { all };
  useEffect(() => {
    if (!playing) return;
    const down = (e: KeyboardEvent) => {
      if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[1-4]$/.test(e.key)) setShare(String(PLANET_SHARES[Number(e.key) - 1]));
      else if (e.key.toLowerCase() === "a") live.current.all();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [playing]);
  return (
    <Stack gap="xs" align="center">
      <Group gap="sm" justify="center">
        {info.map((x, i) => <Group key={i} gap={5} wrap="nowrap" style={{ opacity: x.planets || x.ships ? 1 : 0.4 }}><SeatDot seat={i} /><Text size="xs" fw={600}>{name(i)}</Text><Text size="xs">🪐 {x.planets} · 🚀 {x.ships}</Text></Group>)}
      </Group>
      <canvas
        ref={canvas} className={classes.planets} role="img" aria-label={t("Planet Swarm")}
        onPointerDown={(e) => {
          if (!playing || !isRunning()) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const at = spot(e);
          const i = hit(at);
          const mine = i !== null && world.current.planets[i].s === seat;
          const { from } = pick.current;
          // Umschalt behält beim Rahmen die bisherige Auswahl
          drag.current = { start: i, mine, fresh: mine && !from.includes(i!), moved: false, at, keep: e.shiftKey ? from : [] };
          if (mine) playSound("tick");
          if (mine && !from.includes(i!)) pick.current = { from: [...from, i!], at: null, over: null };
        }}
        onPointerMove={(e) => {
          const at = spot(e);
          const i = hit(at);
          const d = drag.current;
          if (!d) {
            pick.current.over = pick.current.from.length && i !== null && !pick.current.from.includes(i) ? i : null;
            return;
          }
          if (!d.mine) {
            // Neben den eigenen Planeten begonnen: Auswahlrahmen aufziehen
            if (!pick.current.frame && Math.hypot(at[0] - d.at[0], at[1] - d.at[1]) < 14) return;
            const [x0, x1] = [Math.min(at[0], d.at[0]), Math.max(at[0], d.at[0])];
            const [y0, y1] = [Math.min(at[1], d.at[1]), Math.max(at[1], d.at[1])];
            const inside = world.current.planets.flatMap((q, n) => (q.s === seat && q.x + q.r > x0 && q.x - q.r < x1 && q.y + q.r > y0 && q.y - q.r < y1 ? [n] : []));
            pick.current = { from: [...new Set([...d.keep, ...inside])], at: null, over: null, frame: [d.at, at] };
            return;
          }
          if (i !== d.start) d.moved = true;
          if (!d.moved || !pick.current.from.length) return;
          // Über weitere eigene Planeten streichen nimmt sie dazu
          if (i !== null && world.current.planets[i].s === seat && !pick.current.from.includes(i) && d.start !== null) pick.current.from = [...pick.current.from, i];
          pick.current.at = at;
          pick.current.over = i;
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (!d) return;
          if (pick.current.frame) {
            pick.current = { from: pick.current.from, at: null, over: null };
            return;
          }
          const i = hit(spot(e));
          const mine = i !== null && world.current.planets[i].s === seat;
          // Ins Leere getippt: Auswahl weg. Ins Leere gezogen: nur das Ziel verwerfen
          if (i === null) pick.current = { from: d.moved ? pick.current.from : [], at: null, over: null };
          else if (!mine) send(i);
          // Auf einen eigenen gezogen: dorthin verlegen; nochmal angetippt: abwählen
          else if (d.moved && d.start !== i) send(i);
          else if (!d.fresh) pick.current = { from: pick.current.from.filter((x) => x !== i), at: null, over: null };
          else pick.current = { ...pick.current, at: null, over: null };
        }}
        onPointerCancel={() => { drag.current = null; pick.current = { from: [], at: null, over: null }; }}
      />
      {playing && (
        <>
          <Group gap="sm" justify="center">
            <Text size="sm">{t("Send")}</Text>
            <SegmentedControl size="xs" value={share} onChange={(x) => setShare(String(x))} data={PLANET_SHARES.map((n) => ({ value: String(n), label: `${n} %` }))} aria-label={t("Send")} />
            <Button size="xs" variant="default" onClick={(e) => { e.currentTarget.blur(); all(); }}>{t("Select all my planets")}</Button>
          </Group>
          <Text size="xs" c="dimmed" ta="center">{t("Drag from your planet to the target. For several planets, draw a frame around them in free space and then tap the target. Keys: 1 to 4 for the share, A for all.")}</Text>
        </>
      )}
      {p.game.status === "running" && !view.pause && seat !== null && out && <Text size="sm" fw={600}>{t("You have no planets left. The round goes on without you.")}</Text>}
    </Stack>
  );
}
