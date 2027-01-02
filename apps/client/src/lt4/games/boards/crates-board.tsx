// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Kistenschieber": gespielt wird im Browser, mit eigenem Zurücknehmen. Der Server bekommt die Schritte
// der Stufe zum Nachspielen und zwischendurch zum Merken.
import { useEffect, useMemo, useRef, useState } from "react";
import { Badge, Button, Group, Stack, Text } from "@mantine/core";
import { IconArrowDown, IconArrowLeft, IconArrowRight, IconArrowUp } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { CRATE_PAR, CRATE_TURN, CrateField, crateLevel, crateSolved, crateStep, runCrates } from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { useDirections } from "../use-directions";
import { formatClock, SeatChips, useNow } from "../parts";
import { useSoundOn } from "../game-sound";
import classes from "../games.module.css";

const DIRS = "urdl";
const SAVE_MS = 6000;
const MAX_STEPS = 5000;
const S = 50;

/** Schritte zu einem freien Feld, ohne Kisten zu schieben */
function walk(f: CrateField, to: number): string | null {
  const prev = new Map<number, [number, string] | null>([[f.man, null]]);
  const queue = [f.man];
  while (queue.length) {
    const at = queue.shift()!;
    if (at === to) break;
    [-f.w, 1, f.w, -1].forEach((d, i) => {
      const n = at + d;
      if (f.walls[n] || f.boxes.includes(n) || prev.has(n)) return;
      prev.set(n, [at, DIRS[i]]);
      queue.push(n);
    });
  }
  if (!prev.has(to)) return null;
  let out = "";
  for (let p = prev.get(to); p; p = prev.get(p[0])) out = p[1] + out;
  return out;
}

export function CratesBoard({ view, game, seat, myTurn, busy, move, nameOf, clockOffset }: BoardProps) {
  const { t } = useTranslation();
  const now = useNow(myTurn, clockOffset, 1000);
  const solved: number[] = seat === null ? [] : view.seats[seat].solved;
  const at = Math.min(solved.length, view.levels.length - 1);
  const id: number = view.levels[at];
  const level = crateLevel(view.pack, id);
  const [saved, setSteps] = useState<string>(view.steps);
  const [face, setFace] = useState(2);
  const sent = useRef(view.steps);
  // Neue Stufe
  const [shownAt, setShownAt] = useState(at);
  if (shownAt !== at) {
    setShownAt(at);
    setSteps("");
    sent.current = "";
  }
  // React führt diesen Durchlauf noch zu Ende: Die alten Schritte passen nicht zur neuen Stufe
  const steps = shownAt === at ? saved : "";
  const field = useMemo(() => runCrates(level, steps)!, [level, steps]);
  const done = crateSolved(field);
  const live = useRef({ steps, busy, move, at, done });
  live.current = { steps, busy, move, at, done };
  useEffect(() => {
    if (!myTurn) return;
    const save = () => {
      const l = live.current;
      if (l.busy || l.steps === sent.current) return;
      sent.current = l.steps;
      l.move({ t: "steps", at: l.at, steps: l.steps, save: !l.done });
    };
    const timer = window.setInterval(save, SAVE_MS);
    return () => {
      window.clearInterval(timer);
      save();
    };
  }, [myTurn]);
  useEffect(() => {
    if (!done || busy || !myTurn || sent.current === steps) return;
    sent.current = steps;
    move({ t: "steps", at, steps });
  }, [done, busy]); // eslint-disable-line react-hooks/exhaustive-deps

  // Schritte: Hat sich eine Kiste bewegt?
  useSoundOn(`${at}|${steps}`, (now, old) => {
    const [a, b] = [old.split("|"), now.split("|")];
    if (a[0] !== b[0] || b[1].length <= a[1].length) return null;
    if (done) return "done";
    return String(runCrates(level, a[1])?.boxes) === String(field.boxes) ? "step" : "push";
  });
  const go = (d: number) => {
    if (!myTurn || done || steps.length >= MAX_STEPS) return;
    setFace(d);
    setSteps((s) => {
      const f = runCrates(level, s)!;
      return crateSolved(f) || !crateStep(f, DIRS[d]) ? s : s + DIRS[d];
    });
  };
  const back = () => !done && setSteps((s) => s.slice(0, -1));
  const restart = () => !done && setSteps("");
  const swipe = useDirections(myTurn, go, (k) => {
    if (k === "u" || k === "z" || k === "backspace") back();
    else if (k === "r") restart();
    else return false;
    return true;
  });
  const click = (i: number) => {
    const near = [-field.w, 1, field.w, -1].indexOf(i - field.man);
    if (near >= 0) return go(near);
    const way = myTurn && !done ? walk(field, i) : null;
    if (way) setSteps((s) => s + way);
  };
  const w = field.w;
  const h = field.walls.length / w;
  const mine = seat === null ? null : view.seats[seat].done;
  return (
    <Stack gap="xs" align="center">
      {game.seats.length > 1 && (
        <SeatChips
          game={game} turn={null} nameOf={nameOf}
          info={(i) => `${view.seats[i].solved.filter((x: number) => x >= 0).length}/${view.levels.length}${view.seats[i].done === null ? "" : ` ✓ ${formatClock(view.seats[i].done)}`}`}
        />
      )}
      <Group justify="center" gap="md">
        {view.levels.length > 1 && <Badge size="lg" variant="light">{t("Level {{n}} of {{m}}", { n: at + 1, m: view.levels.length })}</Badge>}
        <Badge size="lg" variant="light">{formatClock(mine ?? now - view.started)}</Badge>
        <Text size="sm">{t("Steps")}: <b>{steps.length}</b> <Text span c="dimmed" size="sm">({t("possible in {{n}}", { n: CRATE_PAR[view.pack][id % CRATE_TURN] })})</Text></Text>
        <Badge size="lg" variant="light" color={done ? "green" : "orange"}>📦 {field.boxes.filter((b) => field.goals.includes(b)).length}/{field.goals.length}</Badge>
      </Group>
      <svg {...swipe} viewBox={`0 0 ${w * S} ${h * S}`} className={`${classes.svg} ${classes.crates}`} role="img" aria-label={t("Crate Pusher")}>
        <rect width={w * S} height={h * S} rx={10} fill="#5c677d" />
        {field.walls.map((wall, i) => {
          const [x, y] = [(i % w) * S, Math.floor(i / w) * S];
          return wall ? (
            <g key={i}>
              <rect x={x + 1} y={y + 1} width={S - 2} height={S - 2} rx={6} fill="#7d8597" />
              <path d={`M${x + 4} ${y + 17}h${S - 8}M${x + 4} ${y + 33}h${S - 8}M${x + 25} ${y + 4}v13M${x + 14} ${y + 17}v16M${x + 36} ${y + 17}v16M${x + 25} ${y + 33}v13`} stroke="#5c677d" strokeWidth={2} />
            </g>
          ) : (
            <g key={i} onClick={() => click(i)} className={myTurn ? classes.hit : undefined} data-i={i}>
              <rect x={x} y={y} width={S} height={S} fill="#f1e9da" stroke="#ddd2bd" />
              {field.goals.includes(i) && <circle cx={x + S / 2} cy={y + S / 2} r={9} fill="none" stroke="#e8590c" strokeWidth={4} />}
            </g>
          );
        })}
        {field.boxes.map((b, i) => {
          const home = field.goals.includes(b);
          return (
            <g key={i} className={classes.crateMove} style={{ transform: `translate(${(b % w) * S}px, ${Math.floor(b / w) * S}px)` }} onClick={() => click(b)}>
              <rect x={5} y={5} width={S - 10} height={S - 10} rx={5} fill={home ? "#69db7c" : "#d9a066"} stroke={home ? "#2b8a3e" : "#8f563b"} strokeWidth={3} />
              {home ? <path d="M15 26l7 7 14-16" fill="none" stroke="#2b8a3e" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" /> : <path d="M9 9l32 32M41 9L9 41" stroke="#8f563b" strokeWidth={3} />}
            </g>
          );
        })}
        <g className={classes.crateMove} style={{ transform: `translate(${(field.man % w) * S}px, ${Math.floor(field.man / w) * S}px)` }}>
          <circle cx={25} cy={27} r={16} fill="#1c7ed6" stroke="#fff" strokeWidth={2} />
          <path d="M9 24a16 16 0 0 1 32 0z" fill="#fcc419" stroke="#fff" strokeWidth={1.5} />
          {face !== 0 && [-6, 6].map((d) => <circle key={d} cx={25 + d + (face === 1 ? 5 : face === 3 ? -5 : 0)} cy={31} r={2.6} fill="#fff" />)}
        </g>
      </svg>
      {done && myTurn && <Text fw={700} c="green" aria-live="polite">{t("Level solved!")}</Text>}
      {myTurn && (
        <>
          <Group gap="xs" justify="center">
            <Button size="xs" variant="default" disabled={!steps || done} onClick={back}>{t("One step back")}</Button>
            <Button size="xs" variant="default" disabled={!steps || done} onClick={restart}>{t("Restart level")}</Button>
            <Button size="xs" variant="subtle" color="gray" disabled={busy || done} onClick={() => move({ t: "skip", at })}>{t("Skip level")}</Button>
          </Group>
          <div className={classes.dpad}>
            {[IconArrowUp, IconArrowRight, IconArrowDown, IconArrowLeft].map((Icon, d) => (
              <Button key={d} variant="light" p={0} data-d={d} onClick={() => go(d)} aria-label={t(["Up", "Right", "Down", "Left"][d])}><Icon size={22} /></Button>
            ))}
          </div>
          <Text size="xs" c="dimmed" ta="center">{t("Arrow keys, swiping or clicking a field moves you. U takes a step back, R restarts the level.")}</Text>
        </>
      )}
    </Stack>
  );
}
