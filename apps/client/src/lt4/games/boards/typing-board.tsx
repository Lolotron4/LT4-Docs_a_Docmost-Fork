// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Tipp-Rennen": alle tippen denselben Text. Ein falsches Zeichen zählt als Fehler und muss noch einmal
// getippt werden, gelöscht werden muss nichts.
import { useEffect, useRef, useState } from "react";
import { Badge, Group, Progress, Stack, Table, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { BoardProps } from "../board-types";
import { formatClock, PauseBar, ReadyScreen, SeatChips, SeatDot, useNow } from "../parts";
import { playSound } from "../game-sound";
import classes from "../games.module.css";

const SEND_MS = 1000;
const wpmOf = (n: number, ms: number) => (ms > 0 ? Math.round(n / 5 / (ms / 60_000)) : 0);

export function TypingBoard(p: BoardProps) {
  const { view, game, nameOf } = p;
  const { t } = useTranslation();
  if (view.pause && !view.round) {
    return <ReadyScreen {...p}>{t("Everyone types the same text. Wrong characters count as mistakes, just type the right one afterwards.")}</ReadyScreen>;
  }
  const running = !view.pause && game.status === "running";
  const results = view.prev && !running && (
    <Table withTableBorder maw={460} mx="auto" aria-label={t("Result of the round")}>
      <Table.Thead><Table.Tr><Table.Th /><Table.Th>{t("Words per minute")}</Table.Th><Table.Th>{t("Accuracy")}</Table.Th><Table.Th>{t("Points")}</Table.Th></Table.Tr></Table.Thead>
      <Table.Tbody>
        {view.prev.map((r: { wpm: number; acc: number; points: number }, i: number) => (
          <Table.Tr key={i}>
            <Table.Td><Group gap={6} wrap="nowrap"><SeatDot seat={i} /><Text size="sm" truncate maw={140}>{nameOf(i)}</Text></Group></Table.Td>
            <Table.Td>{r.wpm}</Table.Td><Table.Td>{r.acc} %</Table.Td><Table.Td><b>{r.points}</b></Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
  return (
    <Stack gap="sm">
      <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => `${view.score[i]}${view.gone[i] ? " 🏳️" : ""}`} />
      {running && <Text ta="center" size="sm" c="dimmed">{t("Round {{n}} of {{m}}", { n: view.round + 1, m: view.rounds })}</Text>}
      {running ? <Play key={view.round} {...p} /> : <>{results}<PauseBar {...p} /></>}
    </Stack>
  );
}

function Play({ view, game, seat, myTurn, busy, move, nameOf, clockOffset }: BoardProps) {
  const { t } = useTranslation();
  const now = useNow(true, clockOffset, 200);
  const text: string = view.text;
  const own = seat === null ? null : view.runs[seat];
  const [n, setN] = useState<number>(own?.n ?? 0);
  const [errors, setErrors] = useState<number>(own?.errors ?? 0);
  const [wrong, setWrong] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const last = useRef("");
  const started = now >= view.start;
  const end = useRef<number | null>(null);
  const live = useRef({ n, errors, busy, move, acked: own?.n ?? 0, myTurn });
  live.current = { n, errors, busy, move, acked: own?.n ?? 0, myTurn };
  const send = () => {
    const l = live.current;
    if (l.busy || !l.myTurn || l.n <= l.acked) return;
    l.move({ t: "type", from: l.acked, text: text.slice(l.acked, l.n), errors: l.errors, ms: (end.current ?? Date.now() + clockOffset) - view.start });
  };
  useEffect(() => {
    const id = window.setInterval(send, SEND_MS);
    return () => window.clearInterval(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (n >= text.length) send();
  }, [n, busy]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (started && myTurn) input.current?.focus();
  }, [started, myTurn]);
  const take = (chars: string) => {
    let at = live.current.n;
    let bad = 0;
    let miss = false;
    for (const c of chars) {
      // Tote Tasten vor einem Umlaut und Zeichen nach dem Ende zählen nicht
      if (at >= text.length || "¨´`^".includes(c)) continue;
      miss = c !== text[at];
      if (miss) bad++;
      else at++;
    }
    if (at >= text.length && end.current === null) end.current = Date.now() + clockOffset;
    setN(at);
    setErrors((x) => x + bad);
    setWrong(miss);
    if (chars) playSound(miss ? "error" : "key", 1, miss ? 0.7 : 1);
  };
  const onInput = (e: React.FormEvent<HTMLInputElement>) => {
    const v = e.currentTarget.value;
    const before = last.current;
    last.current = v;
    if (!started || !myTurn) return;
    if (v.startsWith(before)) take(v.slice(before.length));
    // Aus einer toten Taste ist ein Buchstabe geworden
    else if (v.length === before.length) take(v.slice(-1));
  };
  const mine = seat !== null && !view.gone[seat];
  const finished = n >= text.length;
  const wait = Math.ceil((view.start - now) / 1000);
  return (
    <Stack gap="sm" maw={760} mx="auto" w="100%">
      <Group justify="center" gap="md">
        <Badge size="lg" variant="light">{formatClock(Math.max(0, view.until - Math.max(now, view.start)))}</Badge>
        {mine && <Badge size="lg" variant="light">{t("{{n}} words per minute", { n: started ? wpmOf(n, (end.current ?? now) - view.start) : 0 })}</Badge>}
        {mine && <Badge size="lg" variant="light" color={errors ? "red" : "green"}>{t("Mistakes: {{n}}", { n: errors })}</Badge>}
      </Group>
      <div className={classes.typing} onClick={() => input.current?.focus()} data-wrong={wrong || undefined}>
        {started ? (
          <p lang={/[äöüß]/.test(text) ? "de" : undefined}>
            <span data-k="done">{text.slice(0, n)}</span>
            {!finished && <span data-k="now">{text[n]}</span>}
            <span>{text.slice(n + 1)}</span>
          </p>
        ) : <Text ta="center" fw={800} fz={48} aria-live="assertive">{Math.max(1, wait)}</Text>}
        {mine && (
          <input
            ref={input} className={classes.typingInput} onInput={onInput} onPaste={(e) => e.preventDefault()} onDrop={(e) => e.preventDefault()} readOnly={finished}
            autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} aria-label={t("Type the text here")}
          />
        )}
      </div>
      {mine && <Text ta="center" size="sm" mih={22} c={wrong ? "red" : "dimmed"} aria-live="polite">{finished ? t("Done! Waiting for the others …") : wrong ? t("Wrong, the next character is: {{c}}", { c: text[n] === " " ? t("space") : text[n] }) : started ? t("Keep typing. On a phone tap the text first.") : t("Get ready …")}</Text>}
      {game.seats.map((_, i) => {
        const r = view.runs[i];
        const k = i === seat ? n : r.n;
        return (
          <Group key={i} gap="xs" wrap="nowrap">
            <SeatDot seat={i} />
            <Text size="xs" w={100} truncate>{nameOf(i)}</Text>
            <Progress flex={1} value={(k / text.length) * 100} color={r.ms !== null ? "green" : "blue"} transitionDuration={300} aria-label={nameOf(i)} />
            <Text size="xs" w={54} ta="right">{r.ms !== null ? `✓ ${formatClock(r.ms)}` : `${Math.round((k / text.length) * 100)} %`}</Text>
          </Group>
        );
      })}
    </Stack>
  );
}
