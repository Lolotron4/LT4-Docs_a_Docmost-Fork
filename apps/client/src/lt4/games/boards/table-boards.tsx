// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Bretter für "Weltenreich", Billard, Schiffe versenken und "Paare finden".
import { useEffect, useMemo, useRef, useState } from "react";
import { Badge, Button, Checkbox, Group, NumberInput, Slider, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { BoardProps } from "../board-types";
import { SEAT_COLORS } from "../catalog";
import { DiceEntry, Die, SeatChips, ownDice } from "../parts";
import { playSound } from "../game-sound";
import classes from "../games.module.css";

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const REGION_COLORS = ["#4dabf7", "#69db7c", "#ffd43b", "#ff922b", "#da77f2", "#38d9a9", "#ff8787", "#ced4da"];
const SYMBOLS = ["⚔️", "🐎", "🏹"];

/** Angriff mit echten Würfeln: erst der eigene Wurf, dann der der angegriffenen Person. Für Computer würfelt die App. */
function OwnFight({ attack, defend, foe, busy, onRoll }: { attack: number; defend: number; foe: string; busy: boolean; onRoll: (m: { dice?: number[]; foe?: number[] }) => void }) {
  const { t } = useTranslation();
  const [dice, setDice] = useState<{ d?: number[] } | null>(null);
  return dice ? (
    <DiceEntry key="foe" count={defend} busy={busy} label={t("Dice of {{name}}: tap {{n}} results.", { name: foe, n: defend })} onRoll={(d) => { setDice(null); onRoll({ dice: dice.d, foe: d }); }} />
  ) : (
    <DiceEntry key="own" count={attack} busy={busy} label={t("Attack: tap {{n}} results.", { n: attack })} onRoll={(d) => (defend ? setDice({ d }) : onRoll({ dice: d }))} />
  );
}

export function ConquestBoard({ view, game, seat, myTurn, busy, move, nameOf }: BoardProps) {
  const { t } = useTranslation();
  const [from, setFrom] = useState<number | null>(null);
  const [to, setTo] = useState<number | null>(null);
  const [n, setN] = useState<number>(1);
  const [cards, setCards] = useState<number[]>([]);
  const phase = view.phase;
  useEffect(() => {
    setTo(null);
    setFrom((f) => (f !== null && view.owner[f] === seat && phase === "attack" && view.army[f] > 1 ? f : null));
  }, [view.owner, phase, seat]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setCards([]), [view.cards.length, view.turn]);
  useEffect(() => {
    if (phase === "place") setN(view.left);
    if (phase === "occupy") setN(view.occupy.max);
  }, [phase, view.left, view.turn]); // eslint-disable-line react-hooks/exhaustive-deps

  const W = 30;
  const Hy = 26;
  const center = (x: number, y: number): [number, number] => [x * W + (y % 2 ? W / 2 : 0) + 22, y * Hy + 24];
  const hexes: number[][] = view.hexes;
  const labels = useMemo(() => {
    const done: [number, number][] = [];
    view.names.forEach((_: string, l: number) => {
      const own = hexes.filter((h) => h[2] === l).map((h) => center(h[0], h[1]));
      const cx = own.reduce((a, c) => a + c[0], 0) / own.length;
      const cy = own.reduce((a, c) => a + c[1], 0) / own.length;
      // Beschriftung möglichst mittig, aber mit Abstand zu schon gesetzten Nachbarn
      const cost = (p: [number, number]) =>
        Math.hypot(p[0] - cx, p[1] - cy) + (done.some((q) => Math.abs(q[0] - p[0]) < 44 && Math.abs(q[1] - p[1]) < 36) ? 1000 : 0);
      done.push(own.sort((a, b) => cost(a) - cost(b))[0]);
    });
    return done;
  }, [hexes, view.names]);
  // Größe der Karte aus den Feldern, damit jede Karte passt
  const width = Math.max(...hexes.map((h) => center(h[0], h[1])[0])) + 25;
  const height = Math.max(...hexes.map((h) => center(h[0], h[1])[1])) + 28;
  const landAt = useMemo(() => new Map(hexes.map(([x, y, l]) => [`${x},${y}`, l])), [hexes]);
  const regionOf = (l: number) => view.regions.findIndex((r: { lands: number[] }) => r.lands.includes(l));
  const corner = (cx: number, cy: number, k: number): [number, number] => {
    const a = (Math.PI / 180) * (60 * k - 90);
    return [cx + 17.4 * Math.cos(a), cy + 17.4 * Math.sin(a)];
  };
  const mine = (l: number) => view.owner[l] === seat;
  const targets: number[] =
    !myTurn || from === null ? [] : phase === "attack" ? view.borders[from].filter((l: number) => !mine(l)) : phase === "move" ? view.reach[from] : [];
  const click = (l: number) => {
    if (!myTurn) return;
    if (phase === "place") {
      if (mine(l) && view.cards.length < 5) move({ t: "place", at: l, n: Math.min(n, view.left) });
    } else if (targets.includes(l)) {
      setTo(l);
      if (phase === "move" && from !== null) setN(view.army[from] - 1);
    } else if (mine(l) && view.army[l] > 1) {
      setFrom(l);
      setTo(null);
    } else setFrom(null);
  };
  const phaseText: Record<string, string> = {
    place: t("Place armies: {{n}} left. Click one of your territories.", { n: view.left }),
    attack: t("Attack: choose your territory, then a neighbor. Or end the attack."),
    occupy: t("Conquered! How many armies move in?"),
    move: t("Move armies once between connected territories, or end your turn."),
  };
  const setOk = cards.length === 3 && [1, 3].includes(new Set(cards.map((i) => view.cards[i])).size);
  return (
    <Stack gap="xs">
      <svg viewBox={`0 0 ${width} ${height}`} className={classes.svg}>
        <rect width={width} height={height} rx={12} fill="#a5d8ff" />
        {view.sea.map(([a, b]: number[]) => (
          <line key={`${a}-${b}`} x1={labels[a][0]} y1={labels[a][1]} x2={labels[b][0]} y2={labels[b][1]} stroke="#1864ab" strokeWidth={2} strokeDasharray="5 5" />
        ))}
        {hexes.map(([x, y, l]) => {
          const [cx, cy] = center(x, y);
          const hot = targets.includes(l) || (myTurn && phase === "place" && mine(l));
          return (
            <polygon
              key={`${x},${y}`} points={range(6).map((k) => corner(cx, cy, k).join()).join(" ")}
              fill={SEAT_COLORS[view.owner[l]]} fillOpacity={from === l || to === l ? 1 : hot ? 0.85 : 0.6}
              className={myTurn ? classes.hit : undefined} onClick={() => click(l)}
            />
          );
        })}
        {hexes.flatMap(([x, y, l]) => {
          const [cx, cy] = center(x, y);
          const odd = y % 2;
          // Kanten zu anderen Gebieten nachziehen, zwischen Regionen dicker
          const next = [[odd ? 1 : 0, -1], [1, 0], [odd ? 1 : 0, 1], [odd ? 0 : -1, 1], [-1, 0], [odd ? 0 : -1, -1]];
          return next.map(([dx, dy], k) => {
            const o = landAt.get(`${x + dx},${y + dy}`);
            if (o === l) return null;
            const [a, b] = [corner(cx, cy, k), corner(cx, cy, k + 1)];
            const border = o === undefined || regionOf(o) !== regionOf(l);
            return <line key={`${x},${y},${k}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={border ? "#212529" : "#fff"} strokeWidth={border ? 3 : 1.5} pointerEvents="none" />;
          });
        })}
        {labels.map(([x, y], l) => (
          <g key={l} role="button" tabIndex={myTurn ? 0 : -1} onClick={() => click(l)} onKeyDown={(e) => e.key === "Enter" && click(l)} className={myTurn ? classes.hit : undefined} aria-label={`${view.names[l]}: ${nameOf(view.owner[l])}, ${view.army[l]}`}>
            <circle cx={x} cy={y} r={11} fill={REGION_COLORS[regionOf(l)]} stroke={from === l || to === l ? "#1c7ed6" : targets.includes(l) ? "#fa5252" : "#212529"} strokeWidth={from === l || to === l || targets.includes(l) ? 4 : 1.5} />
            <text x={x} y={y + 4} fontSize={12} fontWeight={800} textAnchor="middle" fill="#212529">{view.army[l]}</text>
            <text x={x} y={y + 20} fontSize={8.5} fontWeight={700} textAnchor="middle" fill="#fff" stroke="#212529" strokeWidth={2.2} paintOrder="stroke" pointerEvents="none">{view.names[l]}</text>
          </g>
        ))}
      </svg>
      <SeatChips game={game} turn={view.turn} nameOf={nameOf} info={(i) => `${view.lands[i]}/${view.needed} · +${view.income[i]} · 🎴${view.cardCounts[i]}`} />
      <Group gap={6} justify="center">
        {view.regions.map((r: { name: string; bonus: number }, i: number) => (
          <Badge key={r.name} size="sm" color={REGION_COLORS[i]} autoContrast>{r.name} +{r.bonus}</Badge>
        ))}
      </Group>
      {view.dice && (
        <Group justify="center" gap="xs">
          <Text size="xs">{view.names[view.dice.from]}</Text>
          {view.dice.a.map((d: number, i: number) => <Die key={i} n={d} size={28} color="#e03131" />)}
          <Text size="xs">:</Text>
          {view.dice.d.map((d: number, i: number) => <Die key={i} n={d} size={28} color="#1971c2" />)}
          <Text size="xs">{view.names[view.dice.to]}</Text>
        </Group>
      )}
      {myTurn && (
        <Group justify="center" gap="sm">
          <Text size="sm" fw={600}>{phaseText[phase]}</Text>
          {phase === "place" && view.left > 1 && <NumberInput w={80} size="xs" min={1} max={view.left} value={n} onChange={(v) => setN(Number(v) || 1)} aria-label={t("Armies")} />}
          {phase === "attack" && from !== null && to !== null && (
            <>
              {ownDice(game) ? (
                <OwnFight key={`${from}-${to}-${view.army[from]}-${view.army[to]}`} attack={Math.min(3, view.army[from] - 1)} defend={game.seats[view.owner[to]].bot ? 0 : Math.min(2, view.army[to])} foe={nameOf(view.owner[to])} busy={busy} onRoll={(x) => move({ t: "attack", from, to, ...x })} />
              ) : (
                <Button size="xs" loading={busy} onClick={() => move({ t: "attack", from, to })}>{t("Attack once")}</Button>
              )}
              <Button size="xs" color="red" loading={busy} onClick={() => move({ t: "attack", from, to, all: true })}>{ownDice(game) ? t("App rolls until decided") : t("Attack until decided")}</Button>
            </>
          )}
          {(phase === "occupy" || (phase === "move" && from !== null && to !== null)) && (
            <>
              <NumberInput
                w={80} size="xs" min={phase === "occupy" ? view.occupy.min : 1} max={phase === "occupy" ? view.occupy.max : view.army[from!] - 1}
                value={n} onChange={(v) => setN(Number(v) || 1)} aria-label={t("Armies")}
              />
              <Button size="xs" loading={busy} onClick={() => move(phase === "occupy" ? { n } : { t: "move", from, to, n })}>{t("Move armies")}</Button>
            </>
          )}
          {(phase === "attack" || phase === "move") && (
            <Button size="xs" variant="default" loading={busy} onClick={() => move({ t: "end" })}>{phase === "attack" ? t("End attack") : t("End turn")}</Button>
          )}
        </Group>
      )}
      {seat !== null && view.cards.length > 0 && (
        <Group justify="center" gap="xs">
          <Text size="xs">{t("Your cards")}:</Text>
          {view.cards.map((c: number, i: number) => (
            <Checkbox key={i} size="xs" label={SYMBOLS[c]} checked={cards.includes(i)} disabled={!myTurn || phase !== "place"} onChange={() => setCards((x) => (x.includes(i) ? x.filter((y) => y !== i) : [...x, i]))} />
          ))}
          {myTurn && phase === "place" && (
            <Button size="compact-xs" disabled={!setOk} loading={busy} onClick={() => move({ t: "trade", cards })}>{t("Trade 3 cards for {{n}} armies", { n: view.nextSet })}</Button>
          )}
        </Group>
      )}
      {seat !== null && myTurn && phase === "place" && view.cards.length > 0 && !setOk && (
        <Text size="xs" ta="center" c={cards.length >= 3 ? "orange" : "dimmed"}>{t("Three equal or three different cards are needed")}</Text>
      )}
    </Stack>
  );
}

// ----------------------------------------------------------------- Billard

const BALL_COLORS = ["#fff", "#f6c90e", "#1c4fd6", "#d62828", "#6a2c91", "#f3722c", "#1b8a3f", "#7b2d26", "#111"];
function BallShape({ i, r }: { i: number; r: number }) {
  const c = BALL_COLORS[i > 8 ? i - 8 : i];
  return (
    <>
      <circle r={r} fill={i > 8 ? "#fff" : c} stroke="#00000055" />
      {i > 8 && <path d={`M${-r * 0.8} ${-r * 0.6}h${r * 1.6}a${r} ${r} 0 0 1 0 ${r * 1.2}h${-r * 1.6}a${r} ${r} 0 0 1 0 ${-r * 1.2}z`} fill={c} />}
      {i > 0 && (
        <>
          <circle r={r * 0.52} fill="#fff" />
          <text y={r * 0.34} fontSize={r * 0.95} fontWeight={700} textAnchor="middle" fill="#111">{i}</text>
        </>
      )}
    </>
  );
}

export function PoolBoard({ view, game, seat, myTurn, busy, move, nameOf }: BoardProps) {
  const { t } = useTranslation();
  const { w, h, r } = view.table;
  const svg = useRef<SVGSVGElement>(null);
  const [aim, setAim] = useState(0);
  const [locked, setLocked] = useState(false);
  const [power, setPower] = useState(50);
  const [cue, setCue] = useState<{ x: number; y: number } | null>(null);
  const [placing, setPlacing] = useState(false);
  const [frame, setFrame] = useState<number[] | null>(null);
  const shown = useRef<number | null>(view.shot?.id ?? null);

  // Neuen Stoß abspielen, zwischen den Bildern weich überblenden
  useEffect(() => {
    const shot = view.shot;
    const before = shown.current ?? 0;
    shown.current = shot?.id ?? null;
    // Nach „Rückgängig“ den alten Stoß nicht noch einmal abspielen
    if (!shot || shot.id <= before) return;
    setCue(null);
    setLocked(false);
    const start = performance.now();
    let raf = 0;
    let heard = 0;
    playSound("golf", 0.9);
    const tick = () => {
      const pos = (performance.now() - start) / view.frameMs;
      // Kugel rollt neu los: Stoß. Kugel verschwindet: Tasche
      for (; heard < Math.min(Math.floor(pos), shot.frames.length - 2); heard++) {
        const [p, q, r] = [shot.frames[Math.max(0, heard - 1)], shot.frames[heard], shot.frames[heard + 1]];
        for (let i = 0; i < q.length; i += 2) {
          if (q[i] !== -99 && r[i] === -99) playSound("pocket");
          else if (i && r[i] !== -99 && p[i] === q[i] && p[i + 1] === q[i + 1] && (r[i] !== q[i] || r[i + 1] !== q[i + 1])) playSound("clack");
        }
      }
      const a = shot.frames[Math.floor(pos)];
      const b = shot.frames[Math.floor(pos) + 1];
      if (!a || !b) return setFrame(null);
      const k = pos % 1;
      setFrame(a.map((v: number, i: number) => (b[i] === -99 ? -99 : v + (b[i] - v) * k)));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf);
      setFrame(null);
    };
  }, [view.shot?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const canShoot = myTurn && !frame;
  useEffect(() => setPlacing(canShoot && view.hand && !view.breaking), [canShoot, view.hand, view.breaking]);

  const balls: { x: number; y: number; on: boolean }[] = frame
    ? range(16).map((i) => ({ x: frame[i * 2], y: frame[i * 2 + 1], on: frame[i * 2] !== -99 }))
    : view.balls.map((b: any, i: number) => (i === 0 && cue ? { ...cue, on: true } : b));
  const white = balls[0];
  const point = (e: React.PointerEvent) => {
    const m = svg.current!.getScreenCTM()!.inverse();
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!canShoot || placing || locked) return;
    const p = point(e);
    setAim(Math.atan2(p.y - white.y, p.x - white.x));
  };
  const onClick = (e: React.PointerEvent) => {
    if (!canShoot) return;
    const p = point(e);
    if (placing) {
      const x = Math.min(view.breaking ? 250 : w - r, Math.max(r, p.x));
      const y = Math.min(h - r, Math.max(r, p.y));
      if (view.balls.every((b: any, i: number) => i === 0 || !b.on || Math.hypot(b.x - x, b.y - y) >= 2 * r)) {
        setCue({ x, y });
        setPlacing(false);
      }
      return;
    }
    if (locked) setLocked(false);
    else {
      setAim(Math.atan2(p.y - white.y, p.x - white.x));
      setLocked(true);
    }
  };
  // Zielhilfe: bis zur ersten Kugel oder Bande
  const line = (() => {
    if (!canShoot || placing) return null;
    const [dx, dy] = [Math.cos(aim), Math.sin(aim)];
    let best = Math.min(
      dx > 0 ? (w - r - white.x) / dx : dx < 0 ? (r - white.x) / dx : Infinity,
      dy > 0 ? (h - r - white.y) / dy : dy < 0 ? (r - white.y) / dy : Infinity,
    );
    let hit: { x: number; y: number } | null = null;
    balls.forEach((b, i) => {
      if (!i || !b.on) return;
      const along = (b.x - white.x) * dx + (b.y - white.y) * dy;
      const off2 = (b.x - white.x) ** 2 + (b.y - white.y) ** 2 - along * along;
      if (along <= 0 || off2 >= 4 * r * r) return;
      const d = along - Math.sqrt(4 * r * r - off2);
      if (d < best) {
        best = d;
        hit = b;
      }
    });
    return { x: white.x + dx * best, y: white.y + dy * best, hit: hit as { x: number; y: number } | null };
  })();
  const nudge = (d: number) => {
    setAim((a) => a + d);
    setLocked(true);
  };
  return (
    <Stack gap="xs">
      <svg ref={svg} viewBox={`-45 -45 ${w + 90} ${h + 90}`} className={classes.svg} style={{ touchAction: "none", cursor: canShoot ? "crosshair" : "default" }} onPointerMove={onMove} onPointerDown={onClick} role="application" aria-label={t("Pool table")}>
        <rect x={-45} y={-45} width={w + 90} height={h + 90} rx={26} fill="#5c3317" />
        <rect x={-14} y={-14} width={w + 28} height={h + 28} rx={8} fill="#0b5d3b" />
        <rect width={w} height={h} fill="#14794f" />
        <line x1={250} x2={250} y1={0} y2={h} stroke="#ffffff33" strokeWidth={2} />
        {view.pockets.map((p: any, i: number) => <circle key={i} cx={p.x} cy={p.y} r={p.r} fill="#0b0b0b" />)}
        {line && (
          <g pointerEvents="none">
            <line x1={white.x} y1={white.y} x2={line.x} y2={line.y} stroke="#fff" strokeWidth={2} strokeDasharray="8 6" />
            <circle cx={line.x} cy={line.y} r={r} fill="none" stroke="#fff" strokeWidth={1.5} />
            {line.hit && <line x1={line.hit.x} y1={line.hit.y} x2={line.hit.x + (line.hit.x - line.x) * 3} y2={line.hit.y + (line.hit.y - line.y) * 3} stroke="#ffd43b" strokeWidth={2.5} />}
            <line x1={white.x - Math.cos(aim) * (r + 6 + power)} y1={white.y - Math.sin(aim) * (r + 6 + power)} x2={white.x - Math.cos(aim) * (r + 206 + power)} y2={white.y - Math.sin(aim) * (r + 206 + power)} stroke="#e8b77a" strokeWidth={7} strokeLinecap="round" />
          </g>
        )}
        {balls.map((b, i) => b.on && (
          <g key={i} transform={`translate(${b.x},${b.y})`} pointerEvents="none">
            {canShoot && !view.breaking && view.targets.includes(i) && <circle r={r + 4} fill="none" stroke="#ffd43b" strokeWidth={2} />}
            <BallShape i={i} r={r} />
          </g>
        ))}
      </svg>
      <SeatChips
        game={game} turn={game.status === "running" ? view.turn : null} nameOf={nameOf}
        info={(s) => {
          const g = view.group[s];
          if (g === null) return "–";
          const left = range(16).filter((i) => i && i !== 8 && (i < 8 ? 0 : 1) === g && view.balls[i].on).length;
          return `${g === 0 ? t("Solids") : t("Stripes")}: ${left || "8"}`;
        }}
      />
      {view.foul && !frame && <Text size="sm" ta="center" c="red">{t(view.foul)}</Text>}
      {canShoot && (
        <Stack gap={6} maw={560} mx="auto" w="100%">
          {placing ? (
            <Text size="sm" ta="center" fw={600}>{t("Click where the cue ball should lie.")}</Text>
          ) : (
            <Text size="xs" ta="center" c="dimmed">{locked ? t("Aim is fixed. Set the power and shoot. Click the table to aim again.") : t("Aim with the pointer and click to fix the direction.")}</Text>
          )}
          <Group wrap="nowrap" gap="sm">
            <Button size="xs" variant="default" onClick={() => nudge(-0.004)} aria-label={t("Aim a little to the left")}>↺</Button>
            <Button size="xs" variant="default" onClick={() => nudge(0.004)} aria-label={t("Aim a little to the right")}>↻</Button>
            <Slider style={{ flex: 1 }} min={5} max={100} value={power} onChange={setPower} label={(v) => `${v} %`} thumbLabel={t("Shot power")} />
            <Button loading={busy} disabled={placing} onClick={() => move({ angle: aim, power: power / 100, ...(cue ? { cue } : {}) })}>{t("Shoot")}</Button>
          </Group>
          {view.hand && !placing && <Button size="compact-xs" variant="subtle" mx="auto" onClick={() => setPlacing(true)}>{t("Move the cue ball")}</Button>}
        </Stack>
      )}
      {seat === null && <Text size="xs" ta="center" c="dimmed">{t("You are watching.")}</Text>}
    </Stack>
  );
}

// ------------------------------------------------------- Schiffe versenken

type Place = { x: number; y: number; down: boolean };
const N = 10;
const cellsOf = (p: Place, len: number) => range(len).map((k) => (p.down ? [p.x, p.y + k] : [p.x + k, p.y]));
const fits = (all: (Place | null)[], fleet: number[], i: number, p: Place) =>
  cellsOf(p, fleet[i]).every(([x, y]) => x >= 0 && y >= 0 && x < N && y < N &&
    all.every((q, j) => !q || j === i || cellsOf(q, fleet[j]).every(([a, b]) => Math.max(Math.abs(a - x), Math.abs(b - y)) > 1)));
function randomFleet(fleet: number[]): (Place | null)[] {
  for (;;) {
    const all: (Place | null)[] = fleet.map(() => null);
    const ok = fleet.every((_, i) => {
      for (let k = 0; k < 200; k++) {
        const p = { x: Math.floor(Math.random() * N), y: Math.floor(Math.random() * N), down: Math.random() < 0.5 };
        if (fits(all, fleet, i, p)) {
          all[i] = p;
          return true;
        }
      }
      return false;
    });
    if (ok) return all;
  }
}
function Sea({ ships, hits = [], misses = [], last, onCell, title, selected, valid }: {
  ships: number[][];
  hits?: number[];
  misses?: number[];
  last?: number | null;
  onCell?: (i: number) => void;
  title: string;
  selected?: number[];
  valid?: (i: number) => boolean;
}) {
  return (
    <Stack gap={4} style={{ flex: "1 1 280px", maxWidth: 440 }}>
      <Text size="sm" fw={600} ta="center">{title}</Text>
      <svg viewBox="0 0 330 330" className={classes.svg}>
        <rect x={28} y={28} width={300} height={300} fill="#74c0fc" />
        {range(10).map((i) => (
          <g key={i} fontSize={13} fill="currentColor" textAnchor="middle">
            <text x={43 + i * 30} y={20}>{"ABCDEFGHIJ"[i]}</text>
            <text x={13} y={48 + i * 30}>{i + 1}</text>
          </g>
        ))}
        {ships.map((s, k) => {
          const x = Math.min(...s.map((c) => c % N));
          const y = Math.min(...s.map((c) => Math.floor(c / N)));
          const down = s.length > 1 && s[1] - s[0] === N;
          return <rect key={k} x={28 + x * 30 + 3} y={28 + y * 30 + 3} width={down ? 24 : s.length * 30 - 6} height={down ? s.length * 30 - 6 : 24} rx={11} fill={selected?.join() === s.join() ? "#1c7ed6" : "#495057"} stroke="#fff" strokeWidth={1.5} />;
        })}
        {range(100).map((i) => {
          const x = 28 + (i % N) * 30;
          const y = 28 + Math.floor(i / N) * 30;
          const hit = hits.includes(i);
          const miss = misses.includes(i);
          const ok = onCell && (valid?.(i) ?? true);
          return (
            <g key={i} onClick={ok ? () => onCell(i) : undefined} tabIndex={ok ? 0 : undefined} role={ok ? "button" : undefined} onKeyDown={ok ? (e) => e.key === "Enter" && onCell(i) : undefined} className={ok ? classes.hit : undefined} aria-label={`${"ABCDEFGHIJ"[i % N]}${Math.floor(i / N) + 1}${hit ? " ✕" : miss ? " •" : ""}`}>
              <rect x={x} y={y} width={30} height={30} fill={last === i ? "#ffd43b88" : "transparent"} stroke="#ffffff99" />
              {hit && <path d={`M${x + 8} ${y + 8}l14 14m0-14l-14 14`} stroke="#fa5252" strokeWidth={4.5} strokeLinecap="round" />}
              {miss && <circle cx={x + 15} cy={y + 15} r={4} fill="#fff" />}
            </g>
          );
        })}
      </svg>
    </Stack>
  );
}
export function BattleshipBoard({ view, seat, myTurn, busy, move, nameOf }: BoardProps) {
  const { t } = useTranslation();
  const [all, setAll] = useState<(Place | null)[]>(() => randomFleet(view.fleet));
  const [sel, setSel] = useState<number | null>(null);
  if (view.placing && seat !== null && !view.boards[seat].ready) {
    const cells = all.map((p, i) => (p ? cellsOf(p, view.fleet[i]).map(([x, y]) => y * N + x) : []));
    const put = (i: number, p: Place) => {
      if (!fits(all, view.fleet, i, p)) return false;
      setAll((a) => a.map((q, j) => (j === i ? p : q)));
      return true;
    };
    const click = (c: number) => {
      const hit = cells.findIndex((s) => s.includes(c));
      if (hit >= 0) return setSel(hit === sel ? null : hit);
      if (sel !== null && put(sel, { ...all[sel]!, x: c % N, y: Math.floor(c / N) })) setSel(null);
    };
    const rotate = () => {
      const p = all[sel!]!;
      const turned = { ...p, down: !p.down };
      // passt es nicht, das nächste freie Feld nehmen
      if (put(sel!, turned)) return;
      const spots = range(100).map((c) => ({ ...turned, x: c % N, y: Math.floor(c / N) })).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
      const free = spots.find((q) => fits(all, view.fleet, sel!, q));
      if (free) put(sel!, free);
    };
    return (
      <Stack gap="xs" align="center">
        <Sea ships={cells} onCell={click} title={t("Place your ships")} selected={sel === null ? undefined : cells[sel]} />
        <Text size="sm" c="dimmed" ta="center">{t("Click a ship, then a free field to move it. Ships must not touch.")}</Text>
        <Group>
          <Button variant="default" onClick={() => { setAll(randomFleet(view.fleet)); setSel(null); }}>{t("Shuffle ships")}</Button>
          <Button variant="default" disabled={sel === null} onClick={rotate}>{t("Rotate ship")}</Button>
          <Button loading={busy} onClick={() => move({ ships: all })}>{t("Ready")}</Button>
        </Group>
      </Stack>
    );
  }
  const me = seat ?? 0;
  const foe = 1 - me;
  const fired = [...view.boards[foe].hits, ...view.boards[foe].misses];
  const lastOn = (p: number) => ([...view.boards[p].hits, ...view.boards[p].misses].includes(view.last) && (view.turn !== p || p === foe) ? view.last : null);
  return (
    <Stack gap="xs">
      {view.placing && <Text size="sm" ta="center">{t("Waiting for the other fleet …")}</Text>}
      <Group align="flex-start" justify="center" gap="lg">
        <Sea {...view.boards[foe]} last={lastOn(foe)} title={t("Fleet of {{name}}", { name: nameOf(foe) })} onCell={myTurn && !view.placing ? (i) => move({ shot: i }) : undefined} valid={(i) => !fired.includes(i)} />
        <Sea {...view.boards[me]} last={lastOn(me)} title={seat === null ? t("Fleet of {{name}}", { name: nameOf(me) }) : t("Your fleet")} />
      </Group>
      <Text size="xs" ta="center" c="dimmed">{t("Ships")}: {view.fleet.join(", ")}</Text>
    </Stack>
  );
}

// ------------------------------------------------------------ Paare finden

const MOTIFS = [..."🦊🐸🦉🐙🦋🐢🦁🐧🍓🍋🍇🥕🍄🌵🌻🍀🚀🚲⛵🎈🎸🥁🎨📚🔑💡⚽🧩🏰🌈🔔🧸"];
export function PairsBoard({ view, game, myTurn, move, nameOf }: BoardProps) {
  const { t } = useTranslation();
  const n = view.cards.length;
  const cols = n <= 24 ? 6 : n <= 36 ? 6 : 8;
  return (
    <Stack gap="xs">
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 6, maxWidth: cols * 84, margin: "0 auto", width: "100%" }}>
        {view.cards.map((c: number | null, i: number) => {
          const owner = view.owner[i];
          const open = c !== null;
          const can = myTurn && (!open || (view.open.length === 2 && owner < 0));
          return (
            <button
              key={i} type="button" disabled={!can} onClick={() => move({ card: i })}
              className={[classes.pairCard, !open && classes.pairBack, owner >= 0 && classes.pairGone].filter(Boolean).join(" ")}
              style={owner >= 0 ? { borderColor: SEAT_COLORS[owner] } : undefined}
              aria-label={open ? MOTIFS[c] : t("Card {{n}}", { n: i + 1 })}
            >
              {open ? MOTIFS[c] : ""}
            </button>
          );
        })}
      </div>
      <SeatChips game={game} turn={view.turn} nameOf={nameOf} info={(i) => view.score[i]} />
      <Text size="xs" ta="center" c="dimmed">{t("Attempts: {{n}}", { n: view.moves })}</Text>
    </Stack>
  );
}
