// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Farbcode knacken": Farben mit Zeichen, damit sie sich auch ohne Farbsehen unterscheiden lassen.
import { useState } from "react";
import { Badge, Button, Group, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { BoardProps } from "../board-types";
import { useDirections } from "../use-directions";
import { SeatChips } from "../parts";
import { playSound, useSoundOn } from "../game-sound";
import classes from "../games.module.css";

const PEGS: [string, string, string][] = [
  ["#e03131", "●", "Red"], ["#1971c2", "▲", "Blue"], ["#f59f00", "■", "Yellow"], ["#2f9e44", "◆", "Green"],
  ["#9c36b5", "★", "Purple"], ["#e8590c", "✚", "Orange"], ["#0c8599", "♥", "Teal"], ["#495057", "♣", "Gray"],
];
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
function Peg({ c, onClick, active }: { c: number | null; onClick?: () => void; active?: boolean }) {
  const { t } = useTranslation();
  const [color, sign, name] = c === null ? ["", "", "Empty"] : PEGS[c];
  const Tag = onClick ? "button" : "span";
  return (
    <Tag {...(onClick ? { type: "button" as const, onClick } : { role: "img" })} className={classes.peg} data-empty={c === null || undefined} data-active={active || undefined} style={{ background: color || undefined }} aria-label={t(name)}>
      {sign}
    </Tag>
  );
}
function Hints({ hit, near, length }: { hit: number; near: number; length: number }) {
  const { t } = useTranslation();
  return (
    <span className={classes.hints} style={{ gridTemplateColumns: `repeat(${Math.ceil(length / 2)}, 12px)` }} role="img" aria-label={t("{{n}} right, {{m}} in the wrong place", { n: hit, m: near })}>
      {range(length).map((i) => <i key={i} data-k={i < hit ? "hit" : i < hit + near ? "near" : undefined} />)}
    </span>
  );
}

export function CodebreakerBoard({ view, game, seat, myTurn, busy, move, nameOf }: BoardProps) {
  const { t } = useTranslation();
  const { length, colors, max, rounds } = view as { length: number; colors: number; max: number; rounds: number };
  const me = seat === null ? null : view.seats[seat];
  const round = me ? Math.min(me.round, rounds - 1) : 0;
  const tries: { c: number[]; hit: number; near: number }[] = view.mine[round] ?? [];
  const [draft, setDraft] = useState<(number | null)[]>(() => Array(length).fill(null));
  const [at, setAt] = useState(0);
  const put = (c: number) => {
    if (!myTurn) return;
    playSound("tick");
    const next = draft.map((v, i) => (i === at ? c : v));
    setDraft(next);
    // Weiter zum nächsten leeren Platz
    const free = range(length).map((k) => (at + 1 + k) % length).find((k) => next[k] === null);
    if (free !== undefined) setAt(free);
  };
  useSoundOn(tries.length, (n, old) => n > old && "place");
  const full = draft.every((v) => v !== null);
  const submit = () => {
    if (!full || busy) return;
    move({ c: draft });
    setDraft(Array(length).fill(null));
    setAt(0);
  };
  useDirections(myTurn, (d) => setAt((a) => (a + (d === 1 || d === 2 ? 1 : length - 1)) % length), (k) => {
    if (Number(k) >= 1 && Number(k) <= colors) put(Number(k) - 1);
    else if (k === "enter" && full) submit();
    else if (k === "backspace") {
      const last = draft[at] !== null ? at : Math.max(0, at - 1);
      setDraft((d) => d.map((v, i) => (i === last ? null : v)));
      setAt(last);
    } else return false;
    return true;
  });
  const before = me && me.round > 0 && view.rounds > 1 ? me.round - 1 : null;
  const others = game.seats.map((_, i) => i).filter((i) => i !== seat);
  const Code = ({ r }: { r: number }) => view.codes[r] && (
    <Group gap={4} justify="center"><Text size="sm">{t("Code {{n}}", { n: r + 1 })}:</Text>{view.codes[r].map((c: number, i: number) => <Peg key={i} c={c} />)}</Group>
  );
  return (
    <Stack gap="xs" align="center">
      {game.seats.length > 1 && <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => `${view.seats[i].score}${view.seats[i].out || view.seats[i].round >= rounds ? " ✓" : ""}`} />}
      {myTurn && (
        <Group gap="md" justify="center">
          {rounds > 1 && <Badge size="lg" variant="light">{t("Code {{n}} of {{m}}", { n: round + 1, m: rounds })}</Badge>}
          <Badge size="lg" variant="light" color={tries.length > max - 3 ? "red" : "blue"}>{t("Try {{n}} of {{m}}", { n: tries.length + 1, m: max })}</Badge>
          <Text size="sm">{t("Points")}: <b>{me.score}</b></Text>
        </Group>
      )}
      {myTurn && before !== null && <Code r={before} />}
      <div className={classes.codeBoard}>
        {tries.map((g, i) => (
          <div key={i} className={classes.codeRow} data-try={i}>
            <Text size="xs" c="dimmed" w={18}>{i + 1}</Text>
            {g.c.map((c, k) => <Peg key={k} c={c} />)}
            <Hints hit={g.hit} near={g.near} length={length} />
          </div>
        ))}
        {myTurn && (
          <div className={classes.codeRow} data-now>
            <Text size="xs" c="dimmed" w={18}>{tries.length + 1}</Text>
            {draft.map((c, k) => <Peg key={k} c={c} active={k === at} onClick={() => setAt(k)} />)}
            <Button size="compact-sm" disabled={!full} loading={busy} onClick={submit}>{t("Check")}</Button>
          </div>
        )}
      </div>
      {myTurn ? (
        <>
          <Group gap={6} justify="center" maw={360}>{range(colors).map((c) => <Peg key={c} c={c} onClick={() => put(c)} />)}</Group>
          <Text size="xs" c="dimmed" ta="center" maw={460}>
            {t("Black dot: right color in the right place. White dot: right color in the wrong place.")} {view.repeat ? t("Colors can appear several times.") : t("Each color appears at most once.")}
          </Text>
        </>
      ) : (
        range(rounds).map((r) => <Code key={r} r={r} />)
      )}
      {others.length > 0 && (
        <Group justify="center" gap="lg" align="flex-start">
          {others.map((i) => {
            const p = view.seats[i];
            const r = Math.min(p.round, rounds - 1);
            return (
              <Stack key={i} gap={3} align="center">
                <Text size="xs">{nameOf(i)}{rounds > 1 ? ` · ${r + 1}/${rounds}` : ""}</Text>
                {(p.tries[r] ?? []).map((g: { hit: number; near: number }, k: number) => <Hints key={k} {...g} length={length} />)}
              </Stack>
            );
          })}
        </Group>
      )}
    </Stack>
  );
}
