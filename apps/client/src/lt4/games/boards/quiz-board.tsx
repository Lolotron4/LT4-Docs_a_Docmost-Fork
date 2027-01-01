// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Quizduell: Frage, Antworten und Auflösung.
import { useEffect, useRef, useState } from "react";
import { Button, Group, Paper, Progress, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { BoardProps } from "../board-types";
import { PauseBar, ReadyScreen, SeatChips, SeatDot, useNow, countText } from "../parts";
import { playSound, useSoundOn } from "../game-sound";
import classes from "../games.module.css";

export function QuizBoard(p: BoardProps) {
  const { view, game, seat, myTurn, busy, move, nameOf, clockOffset } = p;
  const { t } = useTranslation();
  const now = useNow(view.phase === "ask", clockOffset, 100);
  const [chosen, setChosen] = useState<number[]>([]);
  useEffect(() => setChosen([]), [view.at]);
  const asking = view.phase === "ask" && myTurn;
  const item = view.item;
  const pick = (i: number) => {
    if (!asking || i >= item.o.length) return;
    playSound("tick");
    if (item.multi) setChosen((x) => (x.includes(i) ? x.filter((k) => k !== i) : [...x, i]));
    else if (!chosen.length) {
      setChosen([i]);
      move({ t: "pick", at: view.at, a: [i] });
    }
  };
  const pickRef = useRef(pick);
  pickRef.current = pick;
  // Antworten auch über die Ziffern
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? "")) return;
      if (/^[1-9]$/.test(e.key) && !e.repeat) pickRef.current(Number(e.key) - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useSoundOn(`${view.phase}|${view.at}`, () => !!item?.c && seat !== null && (view.gained[seat] > 0 ? "good" : "error"));
  if (view.phase === "ready") {
    return <ReadyScreen {...p}>{view.count ? t("{{n}} questions. Choose the right answer, quick answers count more.", { n: view.count }) : t("Questions until you stop. Choose the right answer, quick answers count more.")}</ReadyScreen>;
  }
  const left = view.start + view.limit * 1000 - now;
  const open = !!item.c;
  const mine: number[] = view.mine ?? chosen;
  const gained = open && seat !== null ? view.gained[seat] : 0;
  return (
    <Stack gap="sm" maw={680} mx="auto" w="100%">
      {game.seats.length > 1 && <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => `${view.score[i]}${view.phase === "ask" && view.answered[i] ? " ✓" : ""}`} />}
      <Group justify="space-between">
        <Text size="sm">{countText(t, "Question", view.at + 1, view.count)}</Text>
        {seat !== null && <Text size="sm">{t("Points")}: <b>{view.score[seat]}</b> · ✓ {view.right[seat]}</Text>}
      </Group>
      <Progress
        value={open ? 0 : Math.max(0, Math.min(100, (left / (view.limit * 1000)) * 100))} color={left < 5000 ? "red" : "blue"} transitionDuration={100}
        aria-label={t("Time left")}
      />
      <Paper withBorder p="lg" radius="md">
        <Text fw={700} size="lg" ta="center" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{item.q}</Text>
        {item.multi && <Text size="sm" c="dimmed" ta="center">{t("Several answers are correct.")}</Text>}
      </Paper>
      <div className={classes.quizAnswers}>
        {item.o.map((o: string, i: number) => {
          const right = open && item.c.includes(i);
          return (
            <button
              key={i} type="button" className={classes.quizAnswer} data-on={mine.includes(i) || undefined} data-right={right || undefined}
              data-wrong={(open && !right && mine.includes(i)) || undefined} aria-pressed={mine.includes(i)} disabled={!asking} onClick={() => pick(i)}
            >
              <span className={classes.quizLetter}>{open ? (right ? "✓" : mine.includes(i) ? "✗" : "") : String.fromCharCode(65 + i)}</span>
              <span style={{ flex: 1, overflowWrap: "anywhere" }}>{o}</span>
              {open && game.seats.length > 1 && <Group gap={2}>{view.picks.map((x: number[] | null, s: number) => x?.includes(i) && <SeatDot key={s} seat={s} />)}</Group>}
            </button>
          );
        })}
      </div>
      {asking && item.multi && <Button mx="auto" disabled={!chosen.length} loading={busy} onClick={() => move({ t: "pick", at: view.at, a: chosen })}>{t("Send answer")}</Button>}
      {view.phase === "ask" && !asking && <Text ta="center" size="sm" c="dimmed">{t("Waiting for the others …")}</Text>}
      {open && (
        <Stack gap="xs">
          {seat !== null && <Text ta="center" fw={700} c={gained ? "green" : "red"} aria-live="polite">{gained ? t("Correct! +{{n}} points", { n: gained }) : view.mine ? t("Not correct") : t("The time is up")}</Text>}
          {item.e && <Text size="sm" ta="center">{item.e}</Text>}
          {view.pause && <PauseBar {...p} label={!view.count || view.at + 1 < view.count ? "Next question" : "Show the result"} />}
        </Stack>
      )}
    </Stack>
  );
}
