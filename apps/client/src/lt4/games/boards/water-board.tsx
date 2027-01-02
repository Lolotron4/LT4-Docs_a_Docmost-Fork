// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Wasser sortieren": Glas antippen, dann das Ziel. Die Zeichen in den Farben helfen ohne Farbsehen.
import { useEffect, useMemo, useRef, useState } from "react";
import { Badge, Button, Group, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { runWater, WATER_SIZE, waterAmount, waterDone, waterExtra, waterStep } from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { useDirections } from "../use-directions";
import { formatClock, SeatChips, useNow } from "../parts";
import { playSound } from "../game-sound";
import classes from "../games.module.css";

const WATER: [string, string][] = [
  ["#e03131", "●"], ["#1c7ed6", "▲"], ["#fcc419", "■"], ["#2f9e44", "◆"], ["#9c36b5", "★"], ["#fd7e14", "✚"], ["#3bc9db", "♥"], ["#f783ac", "♣"], ["#868e96", "♠"], ["#8a5a34", "✖"], ["#a9e34b", "▼"],
];
const SAVE_MS = 6000;

export function WaterBoard({ view, game, seat, myTurn, busy, move, nameOf, clockOffset }: BoardProps) {
  const { t } = useTranslation();
  const now = useNow(myTurn, clockOffset, 1000);
  const solved: number[] = seat === null ? [] : view.seats[seat].solved;
  const at = Math.min(solved.length, view.levels.length - 1);
  const [saved, setSteps] = useState<string>(view.steps);
  const [from, setFrom] = useState<number | null>(null);
  const sent = useRef(view.steps);
  // Neue Stufe
  const [shownAt, setShownAt] = useState(at);
  if (shownAt !== at) {
    setShownAt(at);
    setSteps("");
    setFrom(null);
    sent.current = "";
  }
  // React führt diesen Durchlauf noch zu Ende: Die alten Schritte passen nicht zur neuen Stufe
  const steps = shownAt === at ? saved : "";
  const level = view.levels[at];
  const tubes = useMemo(() => runWater(level, steps)!, [level, steps]);
  const done = waterDone(tubes);
  const extra = waterExtra(steps);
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
  const can = myTurn && !done;
  const click = (i: number) => {
    if (!can) return;
    if (from === null) {
      if (tubes[i].length) {
        playSound("tick");
        setFrom(i);
      }
      return;
    }
    if (from !== i && waterAmount(tubes, from, i)) {
      const next = runWater(level, steps + waterStep(from, i))!;
      playSound("pour", 0.8 + tubes[i].length * 0.12);
      if (waterDone(next)) window.setTimeout(() => playSound("done"), 350);
      else if (next[i].length === WATER_SIZE && next[i].every((c) => c === next[i][0])) window.setTimeout(() => playSound("good"), 330);
      setSteps(steps + waterStep(from, i));
      setFrom(null);
    } else setFrom(from === i || !tubes[i].length ? null : i);
  };
  const back = () => {
    if (!can) return;
    setSteps((s) => s.slice(0, -2));
    setFrom(null);
  };
  useDirections(can, () => {}, (k) => (k === "z" || k === "u" || k === "backspace" ? (back(), true) : false));
  const mine = seat === null ? null : view.seats[seat].done;
  const poured = steps.replace("++", "").length / 2;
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
        <Badge size="lg" variant="light">{formatClock(mine ?? now - view.started + (seat === null ? 0 : view.seats[seat].penalty))}</Badge>
        <Text size="sm">{t("Moves")}: <b>{poured}</b></Text>
      </Group>
      <div className={classes.water} style={{ ["--cols" as string]: Math.ceil(tubes.length / 2), ["--wide" as string]: tubes.length > 8 ? Math.ceil(tubes.length / 2) : tubes.length }}>
        {tubes.map((g, i) => {
          const full = g.length === WATER_SIZE && g.every((c) => c === g[0]);
          return (
            <button
              key={i} type="button" className={classes.tube} data-tube={i} data-on={from === i || undefined} data-full={full || undefined} disabled={!can} aria-pressed={from === i}
              data-goal={(from !== null && from !== i && waterAmount(tubes, from, i) > 0) || undefined} onClick={() => click(i)}
              aria-label={`${t("Glass {{n}}", { n: i + 1 })}: ${g.length ? g.map((c) => WATER[c][1]).join(" ") : t("Empty")}`}
            >
              <span className={classes.tubeGlass}>
                {g.map((c, k) => <span key={k} style={{ background: WATER[c][0] }} data-c={c}>{WATER[c][1]}</span>)}
              </span>
            </button>
          );
        })}
      </div>
      {done && myTurn && <Text fw={700} c="green" aria-live="polite">{t("Level solved!")}</Text>}
      {myTurn && (
        <>
          <Group gap="xs" justify="center">
            <Button size="xs" variant="default" disabled={!steps || done} onClick={back}>{t("One step back")}</Button>
            <Button size="xs" variant="default" disabled={!steps || done} onClick={() => { setSteps(""); setFrom(null); }}>{t("Restart level")}</Button>
            <Button size="xs" variant="default" disabled={extra || done} onClick={() => setSteps(`${steps}++`)}>{t("One more glass (+30 s)")}</Button>
            <Button size="xs" variant="subtle" color="gray" disabled={busy || done} onClick={() => move({ t: "skip", at })}>{t("Skip level")}</Button>
          </Group>
          <Text size="xs" c="dimmed" ta="center">{t("Tap a glass, then the glass to pour into. Water only goes onto the same color or into an empty glass.")}</Text>
        </>
      )}
    </Stack>
  );
}
