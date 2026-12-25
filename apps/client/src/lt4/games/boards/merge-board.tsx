// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "2048": Der Zug gilt sofort im Browser, der Server rechnet die gesammelten Züge nach.
import { useEffect, useReducer, useRef } from "react";
import { Group, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { MERGE_DIRS, mergeMove, MergeRun } from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { useDirections } from "../use-directions";
import { SeatChips } from "../parts";
import { playSound } from "../game-sound";
import classes from "../games.module.css";

const COLORS = ["", "#e7f5ff", "#d0ebff", "#a5d8ff", "#74c0fc", "#4dabf7", "#228be6", "#7048e8", "#9c36b5", "#c2255c", "#e8590c", "#f08c00", "#2f9e44"];
const color = (v: number) => COLORS[v] ?? "#212529";
interface Tile {
  id: number;
  at: number;
  v: number;
  pop: boolean;
}
interface Local {
  run: MergeRun;
  tiles: Tile[];
  next: number;
  /** noch nicht bestätigte Züge ab Zug base */
  base: number;
  queue: string;
  /** vergebliche Versuche mit demselben Paket */
  tries: number;
}
const fresh = (run: MergeRun): Local => ({
  run: structuredClone(run), tiles: run.cells.flatMap((v, at) => (v ? [{ id: at, at, v, pop: false }] : [])), next: run.cells.length, base: run.n, queue: "", tries: 0,
});

function Field({ run, tiles, label }: { run: MergeRun; tiles: Tile[]; label: string }) {
  const n = run.size;
  return (
    <div className={classes.merge} style={{ ["--n" as string]: n }} role="img" aria-label={`${label}: ${run.cells.map((v) => (v ? 2 ** v : "–")).join(" ")}`}>
      {run.cells.map((_, i) => <span key={i} className={classes.mergeCell} />)}
      {[...tiles].sort((a, b) => a.id - b.id).map((x) => (
        <span key={x.id} className={classes.mergeTile} style={{ transform: `translate(${(x.at % n) * 100}%, ${Math.floor(x.at / n) * 100}%)` }}>
          <span
            key={x.v} data-pop={x.pop || undefined}
            style={{ background: color(x.v), color: x.v > 4 ? "#fff" : "#1c3d5a", fontSize: `calc(var(--s) * ${[0.42, 0.42, 0.42, 0.36, 0.29, 0.24][String(2 ** x.v).length] ?? 0.2})` }}
          >
            {2 ** x.v}
          </span>
        </span>
      ))}
    </div>
  );
}

export function MergeBoard({ view, game, seat, myTurn, busy, move, nameOf }: BoardProps) {
  const { t } = useTranslation();
  const [, draw] = useReducer((x: number) => x + 1, 0);
  const own = seat === null ? null : view.seats[seat];
  const g = useRef<Local | null>(null);
  if (!g.current && own) g.current = fresh(own.run);
  const goal: number = view.goal;
  // Stand des Servers übernehmen; nach „Rückgängig“ liegt er vor dem bestätigten Zug
  useEffect(() => {
    const s = g.current;
    if (!s || !own) return;
    const done = own.run.n - s.base;
    if (done < 0 || done > s.queue.length || own.done) g.current = own.run.n === s.run.n ? { ...s, base: own.run.n, queue: "" } : fresh(own.run);
    else if (done) Object.assign(s, { queue: s.queue.slice(done), base: own.run.n, tries: 0 });
    draw();
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps
  const queue = g.current?.queue.length ?? 0;
  useEffect(() => {
    const s = g.current;
    if (busy || !myTurn || !s?.queue) return;
    if (++s.tries > 3) {
      g.current = fresh(own.run);
      draw();
    } else move({ t: "go", from: s.base, d: s.queue.slice(0, 200) });
  }, [busy, view, queue]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (d: number) => {
    const s = g.current;
    if (!s || !myTurn || (goal && Math.max(...s.run.cells) >= goal)) return;
    const step = mergeMove(s.run, d, view.seed);
    if (!step) return;
    const at = new Map(s.tiles.map((x) => [x.at, x]));
    const tiles: Tile[] = [];
    for (const m of step.moves) {
      const twin = tiles.find((x) => x.at === m.to);
      if (twin) Object.assign(twin, { v: twin.v + 1, pop: true });
      else tiles.push({ ...at.get(m.from)!, at: m.to, pop: false });
    }
    const merged = Math.max(0, ...tiles.filter((x) => x.pop).map((x) => x.v));
    playSound(merged ? "pop" : "slide", merged ? 0.6 + merged * 0.09 : 1);
    tiles.push({ id: s.next++, at: step.added, v: s.run.cells[step.added], pop: true });
    s.tiles = tiles;
    s.queue += MERGE_DIRS[d];
    draw();
  };
  const swipe = useDirections(myTurn, go);
  const others = game.seats.map((_, i) => i).filter((i) => i !== seat);
  const s = g.current;
  return (
    <Stack gap="xs" align="center">
      {game.seats.length > 1 && <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => `${view.seats[i].run.score}${view.seats[i].done ? " ✓" : ""}`} />}
      {s && (
        <>
          <Group gap="lg" justify="center">
            <Text size="sm">{t("Points")}: <b>{s.run.score}</b></Text>
            <Text size="sm">{t("Moves")}: <b>{s.run.n}</b></Text>
            {goal > 0 && <Text size="sm">{t("Goal")}: <b>{2 ** goal}</b></Text>}
          </Group>
          <div {...swipe} className={classes.mergeWrap}>
            <Field run={s.run} tiles={s.tiles} label="2048" />
          </div>
          {myTurn && <Text size="xs" c="dimmed" ta="center">{t("Use the arrow keys or swipe. Equal numbers merge.")}</Text>}
        </>
      )}
      {others.length > 0 && (
        <Group justify="center" gap="md">
          {others.map((i) => (
            <Stack key={i} gap={2} align="center">
              <Text size="xs">{nameOf(i)}</Text>
              <div className={classes.mergeMini}><Field run={view.seats[i].run} tiles={fresh(view.seats[i].run).tiles} label={nameOf(i)} /></div>
            </Stack>
          ))}
        </Group>
      )}
    </Stack>
  );
}
