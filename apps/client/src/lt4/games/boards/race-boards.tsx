// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Bretter für Backgammon, "Ludo" und "Gipfelsturm".
import { useEffect, useState } from "react";
import { Group, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { BoardProps } from "../board-types";
import { SEAT_COLORS } from "../catalog";
import { DiceBar, DiceEntry, Die, SeatChips } from "../parts";
import classes from "../games.module.css";

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const clickable = (on: boolean, fn: () => void, label: string) =>
  on
    ? {
        onClick: fn, tabIndex: 0, role: "button", className: classes.hit, "aria-label": label,
        onKeyDown: (e: React.KeyboardEvent) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            fn();
          }
        },
      }
    : { "aria-label": label };

const BAR = 24;
const OFF = 25;
export function BackgammonBoard({ view, seat, myTurn, busy, move }: BoardProps) {
  const { t } = useTranslation();
  const [from, setFrom] = useState<number | null>(null);
  const legal: { from: number; die: number; to: number }[] = view.legal;
  const sources = [...new Set(legal.map((m) => m.from))];
  useEffect(() => setFrom(null), [view.points, view.bar]);
  const sel = from ?? (sources.length === 1 ? sources[0] : null);
  const options = legal.filter((m) => m.from === sel);
  const flip = seat === 1;
  // Punkt 0 liegt aus eigener Sicht immer unten rechts (eigenes Heimfeld)
  const geo = (i: number) => {
    const k = flip ? 23 - i : i;
    const bottom = k < 12;
    const col = bottom ? 11 - k : k - 12;
    return { x: 20 + col * 40 + (col > 5 ? 40 : 0), bottom };
  };
  const go = (to: number) => {
    const m = options.filter((o) => o.to === to).sort((a, b) => a.die - b.die)[0];
    if (m) move({ from: m.from, die: m.die });
  };
  const click = (i: number) => {
    if (sel !== null && options.some((o) => o.to === i)) go(i);
    else setFrom(sources.includes(i) ? i : null);
  };
  const checker = (x: number, y: number, p: number, k: string, hot = false) => (
    <g key={k} pointerEvents="none">
      <circle cx={x} cy={y} r={17} fill={p === 0 ? "#fffdf7" : "#2b2b33"} stroke={hot ? "#1c7ed6" : p === 0 ? "#868e96" : "#ced4da"} strokeWidth={hot ? 4 : 2} />
      <circle cx={x} cy={y} r={10} fill="none" stroke={p === 0 ? "#adb5bd" : "#868e96"} />
    </g>
  );
  const moved = new Set<number>((view.last as { to: number }[]).map((m) => m.to));
  return (
    <Stack gap="xs">
      {/* Über dem Brett, damit man es ohne Scrollen sieht */}
      {view.wait && myTurn && <DiceEntry count={2} busy={busy} onRoll={(dice) => move({ t: "roll", dice })} />}
      <svg viewBox="0 0 610 420" className={classes.svg}>
        <rect width={610} height={420} rx={10} fill="#5c3b22" />
        <rect x={10} y={10} width={250} height={400} fill="#e9d3a9" />
        <rect x={290} y={10} width={250} height={400} fill="#e9d3a9" />
        {range(24).map((i) => {
          const { x, bottom } = geo(i);
          const n = Math.abs(view.points[i]);
          const p = view.points[i] > 0 ? 0 : 1;
          const target = options.some((o) => o.to === i);
          const step = n > 5 ? 160 / (n - 1) : 35;
          const hot = sources.includes(i);
          return (
            <g key={i} {...clickable(target || hot, () => click(i), t("Point {{n}}", { n: i + 1 }))}>
              <rect x={x - 5} y={bottom ? 215 : 10} width={40} height={195} fill="transparent" />
              <path d={bottom ? `M${x - 4} 410h38l-19-175z` : `M${x - 4} 10h38l-19 175z`} fill={target ? "#4dabf7" : i % 2 ? "#a5522d" : "#c99a5b"} stroke={sel === i ? "#1c7ed6" : "none"} strokeWidth={3} />
              {range(n).map((k) => checker(x + 15, bottom ? 390 - k * step : 30 + k * step, p, `${i}-${k}`, (hot && k === n - 1) || (moved.has(i) && k === n - 1 && !legal.length)))}
              {n > 5 && <text x={x + 15} y={bottom ? 395 : 35} fontSize={13} fontWeight={700} textAnchor="middle" fill={p === 0 ? "#212529" : "#fff"} pointerEvents="none">{n}</text>}
            </g>
          );
        })}
        {[0, 1].map((p) => {
          const own = p === (flip ? 1 : 0);
          const hot = p === seat && sources.includes(BAR);
          return (
            <g key={p} {...clickable(hot, () => click(BAR), t("Bar"))}>
              <rect x={261} y={own ? 215 : 15} width={28} height={190} fill={hot ? "#4dabf755" : "transparent"} />
              {range(view.bar[p]).map((k) => checker(275, own ? 240 + k * 30 : 180 - k * 30, p, `b${p}${k}`, hot))}
            </g>
          );
        })}
        {[0, 1].map((p) => {
          const own = p === (flip ? 1 : 0);
          const target = p === seat && options.some((o) => o.to === OFF);
          return (
            <g key={p} {...clickable(target, () => go(OFF), t("Bear off"))}>
              <rect x={552} y={own ? 215 : 15} width={46} height={190} rx={5} fill={target ? "#4dabf7" : "#7a5230"} />
              {range(view.off[p]).map((k) => (
                <rect key={k} x={556} y={own ? 393 - k * 12 : 19 + k * 12} width={38} height={10} rx={2} fill={p === 0 ? "#fffdf7" : "#2b2b33"} stroke="#868e96" />
              ))}
            </g>
          );
        })}
      </svg>
      <Group justify="center" gap="xs">
        {(view.dice[0] === view.dice[1] ? range(4).map(() => view.dice[0]) : view.dice).map((d: number, i: number, all: number[]) => {
          const used = all.length - view.left.length;
          const faded = all.length === 4 ? i < used : !view.left.includes(d);
          return <Die key={i} n={d} color={SEAT_COLORS[view.turn]} faded={faded} />;
        })}
        <Text size="sm">⚪ → {view.off[0]}/15 · ⚫ → {view.off[1]}/15</Text>
      </Group>
    </Stack>
  );
}

export function LudoBoard(p: BoardProps) {
  const { view, seat, move, nameOf } = p;
  const { t } = useTranslation();
  const k: number = view.arms;
  const u = 30;
  const D = u / Math.tan(Math.PI / k);
  const L = k * 10;
  const angle = (a: number) => Math.PI / 2 + (a * 2 * Math.PI) / k;
  /** Punkt auf Arm a: r Felder nach außen, side = Versatz zur Seite */
  const onArm = (a: number, r: number, side: number): [number, number] => {
    const th = angle(a);
    const d = D + r * u;
    return [Math.cos(th) * d - Math.sin(th) * side * u, Math.sin(th) * d + Math.cos(th) * side * u];
  };
  const track = (i: number): [number, number] => {
    const a = Math.floor(i / 10);
    const j = i % 10;
    if (j < 4) return onArm(a, 4 - j, 1);
    if (j === 4) return onArm(a, 0, 1);
    if (j < 9) return onArm(a + 1, j - 4, -1);
    return onArm(a + 1, 4, 0);
  };
  const nest = (a: number, i: number): [number, number] => {
    const th = angle(a) + Math.PI / k;
    const d = k === 4 ? 4.9 * u : k === 6 ? 6 * u : 7.6 * u;
    return [Math.cos(th) * d + ((i % 2) - 0.5) * u * 0.95, Math.sin(th) * d + (Math.floor(i / 2) - 0.5) * u * 0.95];
  };
  const R = k === 4 ? 6 * u : k === 6 ? 7 * u : 8.6 * u;
  const seatOfArm = (a: number) => view.arm.indexOf(a);
  const colorOf = (a: number) => (seatOfArm(a) >= 0 ? SEAT_COLORS[seatOfArm(a)] : "#adb5bd");
  const place = (s: number, i: number): [number, number] => {
    const q = view.pawns[s][i];
    const a = view.arm[s];
    if (q < 0) return nest(a, i);
    if (q < L) return track((a * 10 + q) % L);
    return onArm(a, 3 - (q - L), 0);
  };
  const last = view.last && view.last.to < L ? track((view.arm[view.last.seat] * 10 + view.last.to) % L) : null;
  return (
    <Stack gap="xs">
      <svg viewBox={`${-R} ${-R} ${2 * R} ${2 * R}`} className={classes.svg}>
        <circle r={R - 2} fill={LIGHT_FELT} />
        {range(L).map((i) => {
          const [x, y] = track(i);
          const start = i % 10 === 0;
          return <circle key={i} cx={x} cy={y} r={12.5} fill={start ? colorOf(i / 10) : "#fff"} fillOpacity={start ? 0.55 : 1} stroke="#495057" strokeWidth={1.5} />;
        })}
        {range(k).flatMap((a) => range(4).map((i) => {
          const [x, y] = onArm(a, 3 - i, 0);
          return <circle key={`g${a}${i}`} cx={x} cy={y} r={12.5} fill={colorOf(a)} fillOpacity={0.35} stroke={colorOf(a)} strokeWidth={2} />;
        }))}
        {range(k).flatMap((a) => range(4).map((i) => {
          const [x, y] = nest(a, i);
          return <circle key={`n${a}${i}`} cx={x} cy={y} r={12.5} fill={colorOf(a)} fillOpacity={0.2} stroke={colorOf(a)} strokeWidth={1.5} />;
        }))}
        {last && <circle cx={last[0]} cy={last[1]} r={15} fill="none" stroke="#f59f00" strokeWidth={3} />}
        {view.pawns.flatMap((ps: number[], s: number) => ps.map((_, i) => {
          const [x, y] = place(s, i);
          const ok = s === seat && view.legal.includes(i);
          return (
            <g key={`${s}-${i}`} transform={`translate(${x},${y})`} {...clickable(ok, () => move({ pawn: i }), `${nameOf(s)} ${i + 1}`)}>
              {ok && <circle r={15} fill="none" stroke="#1c7ed6" strokeWidth={4} className={classes.pulse} />}
              <path d="M-7.500 8c0-7 3-7 3-11a4.500 4.500 0 1 1 9 0c0 4 3 4 3 11z" fill={SEAT_COLORS[s]} stroke="#fff" strokeWidth={1.5} />
              <text y={5.5} fontSize={8} fontWeight={700} textAnchor="middle" fill="#fff" pointerEvents="none">{s + 1}</text>
            </g>
          );
        }))}
      </svg>
      <DiceBar {...p} />
      {p.myTurn && view.die === null && view.tries > 1 && <Text size="xs" ta="center" c="dimmed">{t("You may roll {{n}} more times for a 6.", { n: view.tries })}</Text>}
    </Stack>
  );
}
const LIGHT_FELT = "#f3e3c3";

export function BarricadeBoard(p: BoardProps) {
  const { view, game, seat, move, nameOf } = p;
  const { t } = useTranslation();
  const [pawn, setPawn] = useState<number | null>(null);
  useEffect(() => setPawn(null), [view.pawns, view.die]);
  const legal: { pawn: number; to: number }[] = view.legal;
  const movers = [...new Set(legal.map((m) => m.pawn))];
  const sel = pawn ?? (movers.length === 1 ? movers[0] : null);
  const from = sel === null || seat === null ? null : view.pawns[seat][sel];
  const targets = new Set(legal.filter((m) => m.pawn === sel).map((m) => m.to));
  const S = 34;
  const at = (i: number): [number, number] => [view.fields[i][0] * S + 24, view.fields[i][1] * S + 24];
  // Mehrere Figuren auf dem Gipfel stehen nebeneinander
  const onTop: string[] = view.pawns.flatMap((ps: number[], s: number) => ps.flatMap((f, i) => (f === view.goal ? [`${s}-${i}`] : [])));
  const summit = (id: string): [number, number] => {
    const [x, y] = at(view.goal);
    const k = onTop.indexOf(id);
    return [x + (k % 2 ? -1 : 1) * (24 + Math.floor(k / 2) * 21), y];
  };
  const camp = (s: number, i: number): [number, number] => {
    const [x] = at(view.start[s]);
    return [x + (i - 2) * 21, 13 * S + 34];
  };
  return (
    <Stack gap="xs">
      {view.need > 1 && <SeatChips game={game} turn={view.turn} nameOf={nameOf} info={(i) => `🏔️ ${view.top[i]}/${view.need}`} />}
      <svg viewBox={`0 0 ${14 * S + 48} ${14 * S + 28}`} className={classes.svg}>
        <defs>
          <linearGradient id="lt4-peak" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#d0ebff" />
            <stop offset="1" stopColor="#c0d8a8" />
          </linearGradient>
        </defs>
        <rect width="100%" height="100%" rx={14} fill="url(#lt4-peak)" />
        <path d={`M20 ${13 * S + 14}L${7 * S + 24} 0L${14 * S + 28} ${13 * S + 14}z`} fill="#868e96" opacity={0.28} />
        {view.links.flatMap((ls: number[], i: number) => ls.filter((j) => j > i).map((j) => {
          const [a, b] = [at(i), at(j)];
          return <line key={`${i}-${j}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#495057" strokeWidth={4} />;
        }))}
        {view.fields.map((_: number[], i: number) => {
          const [x, y] = at(i);
          const target = targets.has(i) || view.placeable.includes(i);
          const start = view.start.indexOf(i);
          return (
            <g key={i} {...clickable(target, () => (view.place ? move({ place: i }) : move({ pawn: sel, to: i })), t("Field {{n}}", { n: i + 1 }))}>
              <circle cx={x} cy={y} r={13} fill={i === view.goal ? "#ffd43b" : start >= 0 ? SEAT_COLORS[start] : "#fff"} fillOpacity={start >= 0 ? 0.5 : 1} stroke={target ? "#1c7ed6" : "#495057"} strokeWidth={target ? 4 : 1.5} />
              {i === view.goal && <text x={x} y={y + 5} fontSize={14} textAnchor="middle" pointerEvents="none">🏔️</text>}
              {view.barriers.includes(i) && <path d={`M${x - 9} ${y + 6}l3-13h12l3 13z`} fill="#343a40" stroke="#fff" strokeWidth={1.5} pointerEvents="none" />}
            </g>
          );
        })}
        {view.pawns.flatMap((ps: number[], s: number) => ps.map((f, i) => {
          const [x, y] = f < 0 ? camp(s, i) : f === view.goal ? summit(`${s}-${i}`) : at(f);
          const ok = s === seat && (movers.includes(i) || (f < 0 && movers.some((m) => ps[m] < 0))) && !view.place;
          const real = f < 0 ? (movers.find((m) => ps[m] < 0) ?? i) : i;
          // Auf einem Zielfeld geht der Klick ans Feld darunter
          return (
            <g key={`${s}-${i}`} transform={`translate(${x},${y})`} pointerEvents={targets.has(f) ? "none" : undefined} {...clickable(ok, () => setPawn(real), `${nameOf(s)} ${i + 1}`)}>
              {ok && <circle r={13} fill="none" stroke={sel === real && f === from ? "#1c7ed6" : "#74c0fc"} strokeWidth={4} />}
              <circle r={9.5} fill={SEAT_COLORS[s]} stroke="#fff" strokeWidth={2} />
              <text y={3.5} fontSize={10} fontWeight={700} textAnchor="middle" fill="#fff" pointerEvents="none">{s + 1}</text>
            </g>
          );
        }))}
      </svg>
      {p.myTurn && view.place && <Text size="sm" ta="center" fw={600}>{t("Choose a new place for the barrier.")}</Text>}
      <DiceBar {...p} />
    </Stack>
  );
}
