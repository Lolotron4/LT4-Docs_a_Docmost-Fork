// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Bretter für Stadt Land Fluss, Galgenmännchen und Sudoku.
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Button, Group, Stack, Switch, Table, Text, TextInput, Title } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { BoardProps } from "../board-types";
import { formatClock, SeatChips, useNow } from "../parts";
import classes from "../games.module.css";

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const DEFAULT_CATS = ["Stadt", "Land", "Fluss", "Name", "Tier", "Beruf"];
const CAT_KEYS: Record<string, string> = { Stadt: "City", Land: "Country", Fluss: "River", Name: "Name", Tier: "Animal", Beruf: "Profession" };

export function CategoriesBoard({ view, game, seat, myTurn, busy, move, nameOf, clockOffset }: BoardProps) {
  const { t } = useTranslation();
  const [a, setA] = useState<string[]>(view.mine ?? []);
  const state = useRef({ a, view, myTurn });
  state.current = { a, view, myTurn };
  const now = useNow(view.phase === "write", clockOffset);
  const left = view.deadline === null ? null : view.deadline - now;
  const sentAtEnd = useRef<number | null>(null);
  useEffect(() => {
    setA(view.mine ?? []);
  }, [view.round]); // eslint-disable-line react-hooks/exhaustive-deps

  // Entwurf sichern, damit bei Zeitablauf nichts verloren geht
  useEffect(() => {
    if (view.phase !== "write" || !myTurn || a.every((x) => !x)) return;
    const id = window.setTimeout(() => {
      if (state.current.myTurn && state.current.view.phase === "write") move({ t: "draft", a: state.current.a });
    }, 1500);
    return () => window.clearTimeout(id);
  }, [a]); // eslint-disable-line react-hooks/exhaustive-deps
  // Zeit um: letzten Stand abschicken
  useEffect(() => {
    if (left === null || left > 0 || !myTurn || view.phase !== "write" || sentAtEnd.current === view.deadline) return;
    sentAtEnd.current = view.deadline;
    move({ t: "send", a });
  }, [left, myTurn, view.phase, view.deadline]); // eslint-disable-line react-hooks/exhaustive-deps

  // Vorgegebene Kategorien in der Sprache der Person zeigen
  const standard = view.cats.join() === DEFAULT_CATS.join();
  const cat = (c: string) => (standard ? t(CAT_KEYS[c]) : c);
  const full = view.cats.every((_: string, i: number) => (a[i] ?? "").trim());
  const results = view.prev;
  return (
    <Stack gap="sm">
      <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => `${view.score[i]}${view.phase === "write" ? (view.sent[i] ? " ✓" : " ✍️") : view.phase === "review" && view.ready[i] ? " ✓" : ""}`} />
      {view.phase !== "done" && (
        <Group justify="center" gap="lg">
          <Text size="sm">{t("Round {{n}} of {{m}}", { n: view.round + 1, m: view.rounds })}</Text>
          <Title order={1} c="blue">{view.letter}</Title>
          {left !== null && <Badge size="xl" color={left < 11_000 ? "red" : "blue"}>{formatClock(left)}</Badge>}
        </Group>
      )}
      {view.phase === "write" && (seat !== null && myTurn ? (
        <Stack gap="xs" maw={480} mx="auto" w="100%">
          {view.cats.map((c: string, i: number) => (
            <TextInput
              key={`${view.round}-${i}`} label={cat(c)} value={a[i] ?? ""} maxLength={40} placeholder={`${view.letter}…`} data-autofocus={i === 0 || undefined}
              onChange={(e) => {
                const v = e.currentTarget.value;
                setA((x) => view.cats.map((_: string, k: number) => (k === i ? v : (x[k] ?? ""))));
              }}
            />
          ))}
          <Group justify="center">
            <Button color="red" disabled={!full} loading={busy} onClick={() => move({ t: "stop", a })}>✋ {t("Stop!")}</Button>
            {!view.deadline && <Button variant="default" loading={busy} onClick={() => move({ t: "send", a })}>{t("Hand in")}</Button>}
          </Group>
          <Text size="xs" ta="center" c="dimmed">{t("After “Stop!” the others have 10 seconds left.")}</Text>
        </Stack>
      ) : (
        <Text ta="center">{t("Waiting for the others …")}</Text>
      ))}
      {view.phase === "review" && (
        <>
          <Text ta="center" size="sm">{t("Check the answers together: click an answer to reject it. It counts as wrong when more than half of the others reject it.")}</Text>
          <Answers cats={view.cats.map(cat)} answers={view.answers} points={view.points} nameOf={nameOf} no={view.no} seat={seat} onReject={myTurn ? (s, c) => move({ t: "reject", seat: s, cat: c }) : undefined} />
          {myTurn && <Button mx="auto" loading={busy} onClick={() => move({ t: "ready" })}>{t("Checked, continue")}</Button>}
        </>
      )}
      {results && (
        <Stack gap={4}>
          <Text size="sm" fw={600}>{t("Last round: {{letter}}", { letter: results.letter })}</Text>
          <Answers cats={view.cats.map(cat)} answers={results.answers} points={results.points} nameOf={nameOf} />
        </Stack>
      )}
    </Stack>
  );
}
function Answers({ cats, answers, points, nameOf, no = {}, seat, onReject }: {
  cats: string[];
  answers: string[][];
  points: number[][];
  nameOf: (s: number) => string;
  no?: Record<string, number[]>;
  seat?: number | null;
  onReject?: (s: number, c: number) => void;
}) {
  return (
    <Table.ScrollContainer minWidth={400}>
      <Table withTableBorder withColumnBorders>
        <Table.Thead><Table.Tr><Table.Th />{cats.map((c) => <Table.Th key={c}>{c}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>
          {answers.map((row, s) => (
            <Table.Tr key={s}>
              <Table.Th>{nameOf(s)}</Table.Th>
              {row.map((x, c) => {
                const votes = no[`${s}:${c}`] ?? [];
                const text = (
                  <Text size="sm" td={x && !points[s][c] ? "line-through" : undefined} c={points[s][c] ? undefined : "red"}>
                    {x || "–"} <Text span size="xs" c="dimmed">{points[s][c]}{votes.length ? ` · 👎${votes.length}` : ""}</Text>
                  </Text>
                );
                return (
                  <Table.Td key={c}>
                    {onReject && s !== seat && x ? <Button variant={seat !== null && seat !== undefined && votes.includes(seat) ? "light" : "subtle"} color="red" size="compact-sm" onClick={() => onReject(s, c)}>{text}</Button> : text}
                  </Table.Td>
                );
              })}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}

const GALLOWS = [
  "M10 190h100", "M40 190V20", "M40 20h90", "M40 50l30-30", "M130 20v22",
  "M130 42a16 16 0 1 0 .1 0", "M130 74v52", "M130 86l-24 20M130 86l24 20", "M130 126l-20 34", "M130 126l20 34",
];
export function HangmanBoard({ view, game, seat, myTurn, busy, move, nameOf }: BoardProps) {
  const { t } = useTranslation();
  const [word, setWord] = useState("");
  useEffect(() => setWord(""), [view.round, view.choosing]);
  const guess = myTurn && !view.choosing;
  const send = useCallback((letter: string) => move({ letter }), [move]);
  // Buchstaben auch direkt über die Tastatur
  useEffect(() => {
    if (!guess) return;
    const on = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "TEXTAREA") return;
      const c = e.key.toUpperCase();
      if (/^[A-ZÄÖÜ]$/.test(c) && !view.guessed.includes(c)) send(c);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [guess, view.guessed, send]);
  return (
    <Stack gap="sm">
      <SeatChips game={game} turn={game.status === "running" ? (view.choosing ? view.setter : view.turn) : null} nameOf={nameOf} info={(i) => `${view.score[i]}${view.setter === i ? " ✏️" : ""}`} />
      <Text ta="center" size="sm">{t("Round {{n}} of {{m}}", { n: Math.min(view.round + 1, view.rounds), m: view.rounds })}</Text>
      {view.prev && <Text ta="center" size="sm">{t("Last word")}: <b>{view.prev.word}</b> {view.prev.solver === null ? "✗" : `✓ ${nameOf(view.prev.solver)}`}</Text>}
      {game.status === "running" && (view.choosing ? (
        myTurn ? (
          <Stack gap="xs" maw={420} mx="auto" w="100%">
            <TextInput label={t("Think of a word for the others")} value={word} maxLength={30} onChange={(e) => setWord(e.currentTarget.value)} onKeyDown={(e) => e.key === "Enter" && word.trim().length > 2 && move({ word })} data-autofocus />
            <Button loading={busy} disabled={word.trim().length < 3} onClick={() => move({ word })}>{t("Use this word")}</Button>
          </Stack>
        ) : <Text ta="center">{t("{{name}} is thinking of a word …", { name: nameOf(view.setter) })}</Text>
      ) : (
        <>
          <svg viewBox="0 0 170 200" className={classes.svg} style={{ maxHeight: 210 }} role="img" aria-label={t("{{n}} of {{m}} mistakes", { n: view.wrong, m: view.maxWrong })}>
            {GALLOWS.map((d, i) => <path key={i} d={d} fill="none" stroke="currentColor" strokeWidth={5} strokeLinecap="round" opacity={i < view.wrong ? 1 : 0.08} />)}
          </svg>
          <div className={classes.mask}>{view.mask.map((c: string | null) => c ?? "_").join("")}</div>
          <Text ta="center" size="xs" c="dimmed">{t("{{n}} of {{m}} mistakes", { n: view.wrong, m: view.maxWrong })}</Text>
          {seat !== view.setter && (
            <Group gap={5} justify="center" maw={560} mx="auto">
              {[..."ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ"].map((c) => {
                const used = view.guessed.includes(c);
                return <Button key={c} className={classes.key} px={0} variant={used ? "light" : "default"} color={used ? (view.bad.includes(c) ? "red" : "green") : undefined} disabled={!guess || busy} data-disabled={used || undefined} onClick={() => !used && send(c)}>{c}</Button>;
              })}
            </Group>
          )}
          {guess && (
            <Group justify="center" gap="xs">
              <TextInput placeholder={t("Guess the whole word")} value={word} maxLength={30} onChange={(e) => setWord(e.currentTarget.value)} />
              <Button variant="default" disabled={!word.trim()} loading={busy} onClick={() => { move({ word }); setWord(""); }}>{t("Solve")}</Button>
            </Group>
          )}
        </>
      ))}
    </Stack>
  );
}

export function SudokuBoard({ view, game, seat, myTurn, move, nameOf, clockOffset }: BoardProps) {
  const { t } = useTranslation();
  const n: number = view.n;
  const [bw, bh]: [number, number] = view.box;
  const typed = useRef<{ cell: number; v: number; at: number } | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [noteMode, setNoteMode] = useState(false);
  const [notes, setNotes] = useState<Record<number, number[]>>({});
  // Sofort anzeigen, der Server bestätigt nach
  const [local, setLocal] = useState<Record<number, number>>({});
  useEffect(() => setLocal({}), [view]);
  const now = useNow(myTurn, clockOffset, 1000);
  const grid: number[] = view.grid.map((v: number, i: number) => local[i] ?? v);
  const put = (v: number, typing = false) => {
    if (sel === null || view.puzzle[sel] || !myTurn) return;
    if (noteMode && v) {
      setNotes((old) => {
        const cur = old[sel] ?? [];
        return { ...old, [sel]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] };
      });
      return;
    }
    const next = grid[sel] === v && !typing ? 0 : v;
    setLocal((l) => ({ ...l, [sel]: next }));
    move({ i: sel, v: next });
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (/^\d$/.test(e.key) && sel !== null) {
      // Ab 10: zwei Ziffern kurz nacheinander tippen
      const last = typed.current;
      const two = last?.cell === sel && Date.now() - last.at < 1000 && !noteMode ? last.v * 10 + Number(e.key) : 0;
      const v = two && two <= n ? two : Number(e.key);
      typed.current = { cell: sel, v, at: Date.now() };
      if (v <= n) put(v, n > 9 && v > 0);
    } else if (e.key === "Backspace" || e.key === "Delete") put(0);
    else {
      const d = { ArrowUp: -n, ArrowDown: n, ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!d || sel === null) return;
      const to = sel + d;
      if (to < 0 || to >= n * n || (Math.abs(d) === 1 && Math.floor(to / n) !== Math.floor(sel / n))) return;
      e.preventDefault();
      setSel(to);
      (e.currentTarget.children[to] as HTMLElement)?.focus();
    }
  };
  const row = (i: number) => Math.floor(i / n);
  const box = (i: number) => Math.floor(row(i) / bh) * n + Math.floor((i % n) / bw);
  const near = (i: number) => sel !== null && (row(i) === row(sel) || i % n === sel % n || box(i) === box(sel));
  const mine = seat === null ? null : view.done[seat];
  return (
    <Stack gap="xs">
      {(game.seats.length > 1 || !myTurn) && (
        <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => (view.done[i] === null ? (view.coop ? "" : `${view.progress[i]}/${view.open}`) : view.done[i] < 0 ? t("gave up") : `✓ ${formatClock(view.done[i])}`)} />
      )}
      <div className={classes.sudoku} data-large={n > 9 || undefined} style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }} onKeyDown={onKey} role="grid" aria-label="Sudoku">
        {range(n * n).map((i) => {
          const v = view.solution && mine !== null && mine < 0 ? view.solution[i] : grid[i];
          const flag = (x: boolean) => (x ? true : undefined);
          return (
            <button
              key={i} type="button" className={classes.sudokuCell} onClick={() => setSel(i)} aria-label={`${row(i) + 1}/${(i % n) + 1}: ${v || "–"}`}
              data-right={flag((i + 1) % bw === 0 && (i + 1) % n !== 0)} data-bottom={flag((row(i) + 1) % bh === 0 && row(i) !== n - 1)} data-given={flag(!!view.puzzle[i])}
              data-near={flag(near(i))} data-same={flag(sel !== null && !!v && v === grid[sel])} data-selected={flag(sel === i)} data-wrong={flag(view.wrong.includes(i) && local[i] === undefined)}
            >
              {v || (notes[i]?.length ? <span className={classes.notes} style={{ gridTemplateColumns: `repeat(${bw}, 1fr)` }}>{range(n).map((k) => <span key={k}>{notes[i].includes(k + 1) ? k + 1 : ""}</span>)}</span> : "")}
            </button>
          );
        })}
      </div>
      <Group justify="center" gap={5}>
        {range(n).map((k) => <Button key={k} className={classes.key} px={0} variant={noteMode ? "light" : "default"} disabled={!myTurn || sel === null} onClick={() => put(k + 1)}>{k + 1}</Button>)}
        <Button variant="default" size="sm" disabled={!myTurn || sel === null} onClick={() => put(0)} aria-label={t("Delete")}>⌫</Button>
      </Group>
      <Group justify="center">
        <Switch size="sm" checked={noteMode} onChange={(e) => setNoteMode(e.currentTarget.checked)} label={t("Pencil marks")} disabled={!myTurn} />
        <Badge variant="light" size="lg">{formatClock(mine !== null && mine >= 0 ? mine : now - view.started)}</Badge>
      </Group>
    </Stack>
  );
}
