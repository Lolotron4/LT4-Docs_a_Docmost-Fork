// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Lückenfüller": Form auf das Feld ziehen oder antippen und dann das Feld antippen.
import { useRef, useState } from "react";
import { Group, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { gapCells, gapColor, gapFits, gapPlace, GAP_SHAPES, GAPS_N, GapsRun, GapStep } from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { useQueue } from "../use-queue";
import { SeatChips } from "../parts";
import { playSound } from "../game-sound";
import classes from "../games.module.css";

const COLORS = ["", "#e8590c", "#1c7ed6", "#2f9e44", "#ae3ec9", "#f08c00", "#e03131", "#1098ad"];
/** So weit schwebt die gezogene Form über dem Finger (in Feldern) */
const LIFT = 1.6;

function Shape({ shape, size, color = COLORS[gapColor(shape)] }: { shape: number; size: number; color?: string }) {
  const cells = GAP_SHAPES[shape];
  const w = Math.max(...cells.map(([x]) => x)) + 1;
  const h = Math.max(...cells.map(([, y]) => y)) + 1;
  return (
    <svg width={w * size} height={h * size} viewBox={`0 0 ${w * 10} ${h * 10}`} aria-hidden style={{ display: "block" }}>
      {cells.map(([x, y]) => <Block key={`${x}-${y}`} x={x * 10} y={y * 10} color={color} />)}
    </svg>
  );
}
const Block = ({ x, y, color, className }: { x: number; y: number; color: string; className?: string }) => (
  <g className={className}>
    <rect x={x + 0.4} y={y + 0.4} width={9.2} height={9.2} rx={1.8} fill={color} />
    <path d={`M${x + 1.4} ${y + 2.6}q0-1.2 1.2-1.2h4.8q1.2 0 1.2 1.2`} fill="none" stroke="#fff" strokeWidth={0.9} opacity={0.55} />
  </g>
);
function Field({ run, ghost, bad, gone, label, onCell }: { run: GapsRun; ghost?: number[] | null; bad?: boolean; gone?: { id: number; cells: number[] } | null; label: string; onCell?: (i: number) => void }) {
  return (
    <svg viewBox={`0 0 ${GAPS_N * 10} ${GAPS_N * 10}`} className={classes.gapsField} role="img" aria-label={`${label}: ${run.cells.filter(Boolean).length}/64`}>
      {run.cells.map((c, i) => {
        const [x, y] = [(i % GAPS_N) * 10, Math.floor(i / GAPS_N) * 10];
        return (
          <g key={i} data-cell={i} onClick={onCell && (() => onCell(i))}>
            <rect x={x + 0.4} y={y + 0.4} width={9.2} height={9.2} rx={1.8} className={classes.gapsCell} />
            {c > 0 && <Block x={x} y={y} color={COLORS[c]} />}
            {ghost?.includes(i) && <rect x={x + 0.8} y={y + 0.8} width={8.4} height={8.4} rx={1.6} fill={bad ? "#fa525255" : "#40c05799"} stroke={bad ? "#e03131" : "#2b8a3e"} strokeWidth={0.7} pointerEvents="none" />}
          </g>
        );
      })}
      {gone && gone.cells.map((i) => <rect key={`${gone.id}-${i}`} className={classes.gapsGone} x={(i % GAPS_N) * 10 + 0.5} y={Math.floor(i / GAPS_N) * 10 + 0.5} width={9} height={9} rx={1.8} fill="#ffe066" pointerEvents="none" />)}
    </svg>
  );
}

export function GapsBoard({ view, game, seat, myTurn, busy, move, nameOf }: BoardProps) {
  const { t } = useTranslation();
  const own = seat === null ? null : view.seats[seat];
  const { run, play } = useQueue<GapsRun, GapStep, { gone: number[]; points: number }>({
    view, run: own?.run ?? null, done: !!own?.done, busy, myTurn, send: (from, q) => move({ t: "go", from, q }), apply: (r, s) => gapPlace(r, view.seed, s),
  });
  const [picked, setPicked] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ slot: number; x: number; y: number; moved: boolean } | null>(null);
  const [gone, setGone] = useState<{ id: number; cells: number[]; points: number } | null>(null);
  const field = useRef<HTMLDivElement>(null);
  const start = useRef({ x: 0, y: 0 });
  const full = !run || run.over || (view.limit > 0 && run.n >= view.limit);
  const can = myTurn && !full;
  const put = (slot: number, at: number) => {
    const r = play([slot, at]);
    if (!r) return false;
    setPicked(null);
    playSound(r.gone.length ? "line" : "place", r.gone.length > 8 ? 1.3 : 1);
    setGone({ id: Date.now(), cells: r.gone, points: r.points });
    return true;
  };
  const size = () => (field.current?.getBoundingClientRect().width ?? 320) / GAPS_N;
  /** Feld unter der gezogenen Form: ihre Mitte liegt über dem Finger */
  const under = (d: { slot: number; x: number; y: number }) => {
    const r = field.current!.getBoundingClientRect();
    const s = r.width / GAPS_N;
    const cells = GAP_SHAPES[run!.hand[d.slot]!];
    const w = Math.max(...cells.map(([x]) => x)) + 1;
    const h = Math.max(...cells.map(([, y]) => y)) + 1;
    const x = Math.round((d.x - r.left) / s - w / 2);
    const y = Math.round((d.y - r.top) / s - h / 2 - LIFT);
    return x < 0 || y < 0 || x >= GAPS_N || y >= GAPS_N ? null : y * GAPS_N + x;
  };
  const target = drag?.moved && run && run.hand[drag.slot] !== null ? under(drag) : null;
  const ghost = target === null ? null : gapCells(run!.cells, run!.hand[drag!.slot]!, target);
  // Angetippt: Feld antippen legt die Form mit einem ihrer Kästchen dorthin
  const tap = (i: number) => {
    if (!can || picked === null || run!.hand[picked] === null) return;
    const spots = GAP_SHAPES[run!.hand[picked]!].map(([x, y]) => [(i % GAPS_N) - x, Math.floor(i / GAPS_N) - y]).filter(([x, y]) => x >= 0 && y >= 0);
    for (const [x, y] of spots) if (put(picked, y * GAPS_N + x)) return;
  };
  const others = game.seats.map((_, i) => i).filter((i) => i !== seat);
  return (
    <Stack gap="xs" align="center">
      {game.seats.length > 1 && <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => `${view.seats[i].run.score}${view.seats[i].done ? " ✓" : ""}`} />}
      {run && (
        <>
          <Group gap="lg" justify="center">
            <Text size="sm">{t("Points")}: <b>{run.score}</b></Text>
            <Text size="sm">{t("Shapes")}: <b>{run.n}{view.limit > 0 ? `/${view.limit}` : ""}</b></Text>
            {run.streak > 1 && <Text size="sm" fw={700} c="orange">{t("Series × {{n}}", { n: Math.min(run.streak, 5) })}</Text>}
          </Group>
          <div className={classes.gapsWrap} ref={field}>
            <Field run={run} ghost={ghost} gone={gone} label={t("Gap Filler")} onCell={picked !== null ? tap : undefined} />
            {gone && gone.cells.length > 0 && <span key={gone.id} className={classes.floatPoints}>+{gone.points}</span>}
          </div>
          {can && (
            <div className={classes.gapsHand}>
              {run.hand.map((shape, slot) => (
                <button
                  key={slot} type="button" className={classes.gapsSlot} data-on={picked === slot || undefined} data-slot={slot} disabled={shape === null}
                  aria-label={shape === null ? t("Empty") : t("Shape with {{n}} boxes", { n: GAP_SHAPES[shape].length })} aria-pressed={picked === slot}
                  style={{ opacity: shape === null || (drag?.moved && drag.slot === slot) ? 0.15 : gapFits(run.cells, shape) ? 1 : 0.4 }}
                  onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); start.current = { x: e.clientX, y: e.clientY }; setDrag({ slot, x: e.clientX, y: e.clientY, moved: false }); }}
                  onPointerMove={(e) => drag && setDrag({ slot, x: e.clientX, y: e.clientY, moved: drag.moved || Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 8 })}
                  onPointerUp={() => { if (drag?.moved && target !== null && ghost) put(slot, target); setDrag(null); }}
                  onPointerCancel={() => setDrag(null)}
                  onClick={() => !drag?.moved && shape !== null && setPicked(picked === slot ? null : slot)}
                >
                  {shape !== null && <Shape shape={shape} size={20} />}
                </button>
              ))}
            </div>
          )}
          {drag?.moved && run.hand[drag.slot] !== null && (
            <div className={classes.gapsDrag} style={{ left: drag.x, top: drag.y - LIFT * size() }}><Shape shape={run.hand[drag.slot]!} size={size()} /></div>
          )}
          {can && <Text size="xs" c="dimmed" ta="center">{t("Drag a shape onto the board. Or tap a shape and then a field.")}</Text>}
          {myTurn && full && <Text fw={600}>{t("The result is coming …")}</Text>}
        </>
      )}
      {others.length > 0 && (
        <Group justify="center" gap="md">
          {others.map((i) => <Stack key={i} gap={2} align="center"><Text size="xs">{nameOf(i)}</Text><div className={classes.gapsMini}><Field run={view.seats[i].run} label={nameOf(i)} /></div></Stack>)}
        </Group>
      )}
    </Stack>
  );
}
