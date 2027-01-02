// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Gemeinsame Bausteine der Spielbretter: Würfel, Punktetafel, Pause zwischen Runden.
import { ReactNode, useEffect, useRef, useState } from "react";
import { Badge, Button, Group, Paper, Stack, Text } from "@mantine/core";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { BoardProps } from "./board-types";
import { SEAT_COLORS } from "./catalog";
import classes from "./games.module.css";

const DOTS: Record<number, [number, number][]> = {
  1: [[2, 2]],
  2: [[1, 1], [3, 3]],
  3: [[1, 1], [2, 2], [3, 3]],
  4: [[1, 1], [1, 3], [3, 1], [3, 3]],
  5: [[1, 1], [1, 3], [2, 2], [3, 1], [3, 3]],
  6: [[1, 1], [1, 2], [1, 3], [3, 1], [3, 2], [3, 3]],
};
export function Die({ n, size = 44, color, faded }: { n: number; size?: number; color?: string; faded?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" role="img" aria-label={String(n)} opacity={faded ? 0.35 : 1}>
      <rect x="2" y="2" width="36" height="36" rx="8" fill="#fff" stroke={color ?? "#495057"} strokeWidth="2.5" />
      {DOTS[n]?.map(([x, y]) => <circle key={`${x}${y}`} cx={x * 10} cy={y * 10} r="3.6" fill="#212529" />)}
    </svg>
  );
}

/** Spielt die Runde mit echten Würfeln? */
export const ownDice = (game: BoardProps["game"]) => game.options?.dice === "own";

/** Ergebnis echter Würfel antippen oder mit den Ziffern eingeben. Ein einzelner Würfel gilt sofort, mehrere nach „Übernehmen“. */
export function DiceEntry({ count, busy, onRoll, label }: { count: number; busy: boolean; onRoll: (dice?: number[]) => void; label?: string }) {
  const { t } = useTranslation();
  const [dice, setDice] = useState<number[]>([]);
  const add = (n: number) => {
    if (busy || dice.length >= count) return;
    if (count === 1) onRoll([n]);
    else setDice([...dice, n]);
  };
  const submit = () => {
    if (busy || !dice.length || dice.length < count) return;
    setDice([]);
    onRoll(dice);
  };
  const live = useRef(add);
  live.current = add;
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || (e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable=true]")) return;
      if (/^[1-6]$/.test(e.key)) live.current(Number(e.key));
      else if (e.key === "Backspace") setDice((d) => d.slice(0, -1));
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);
  return (
    <Stack gap={6} align="center" data-dice-entry>
      <Text size="sm" fw={600}>{label ?? (count === 1 ? t("Roll your die and tap the result.") : t("Roll your {{n}} dice and tap the results.", { n: count }))}</Text>
      {count > 1 && (
        <Group gap={6} mih={34} aria-live="polite">
          {dice.map((n, i) => (
            <button key={i} type="button" className={classes.dieButton} onClick={() => setDice((d) => d.filter((_, j) => j !== i))} aria-label={t("Remove {{n}}", { n })}><Die n={n} size={32} color="#2f9e44" /></button>
          ))}
          {dice.length < count ? <Text size="xs" c="dimmed">{dice.length}/{count}</Text> : <Button size="xs" autoFocus loading={busy} onClick={submit}>{t("Use this result")}</Button>}
        </Group>
      )}
      <Group gap={6} justify="center">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <button key={n} type="button" className={classes.dieButton} disabled={busy || dice.length >= count} onClick={(e) => { e.currentTarget.blur(); add(n); }} aria-label={String(n)} data-enter={n}><Die n={n} size={42} /></button>
        ))}
      </Group>
      <Button size="compact-xs" variant="subtle" color="gray" disabled={busy} onClick={() => { setDice([]); onRoll(); }}>{t("Let the app roll")}</Button>
    </Stack>
  );
}

/** Würfel mit Knopf für Laufspiele. */
export function DiceBar({ view, game, myTurn, busy, move, nameOf }: BoardProps) {
  const { t } = useTranslation();
  const shown = view.shown;
  return (
    <Group justify="center" gap="md" mih={52}>
      {shown && (
        <Group gap="xs">
          <Die n={shown.die} color={SEAT_COLORS[shown.seat]} />
          <Text size="sm">{nameOf(shown.seat)}</Text>
        </Group>
      )}
      {myTurn && view.die === null && !view.place && (ownDice(game) ? <DiceEntry count={1} busy={busy} onRoll={(dice) => move({ t: "roll", dice })} /> : (
        <Button onClick={() => move({ t: "roll" })} loading={busy} size="md" data-autofocus>
          🎲 {t("Roll the dice")}
        </Button>
      ))}
    </Group>
  );
}

export function SeatDot({ seat, size = 14 }: { seat: number; size?: number }) {
  return (
    <span
      className={classes.seatDot}
      style={{ width: size, height: size, background: SEAT_COLORS[seat], fontSize: size * 0.7, lineHeight: `${size}px` }}
      aria-hidden
    >
      {seat + 1}
    </span>
  );
}

/** Kleine Punktetafel für Spiele mit mehreren Personen. */
export function SeatChips({ game, turn, nameOf, info }: { game: BoardProps["game"]; turn: number | null; nameOf: (s: number) => string; info: (s: number) => ReactNode }) {
  return (
    <Group gap={6} justify="center">
      {game.seats.map((_, i) => (
        <Paper key={i} data-anchor={`seat${i}`} withBorder px={8} py={3} radius="md" className={turn === i ? classes.chipTurn : undefined}>
          <Group gap={6} wrap="nowrap">
            <SeatDot seat={i} />
            <Text size="xs" fw={600} maw={110} truncate>{nameOf(i)}</Text>
            <Text size="xs" component="span">{info(i)}</Text>
          </Group>
        </Paper>
      ))}
    </Group>
  );
}

/** „Runde 2 von 5“, im Endlos-Modus (m = 0) nur „Runde 2“ */
export const countText = (t: TFunction, what: "Round" | "Question" | "Hand" | "Wave" | "Level", n: number, m: number) =>
  m ? t(`${what} {{n}} of {{m}}`, { n: Math.min(n, m), m }) : t(`${what} {{n}}`, { n });

export function useNow(active: boolean, offset: number, every = 250) {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now() + offset), every);
    return () => window.clearInterval(id);
  }, [active, offset, every]);
  return now;
}
export function formatClock(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Zwischen zwei Runden: Ergebnis ansehen, dann "Weiter". */
export function PauseBar({ view, seat, busy, move, clockOffset, label = "Next round", children }: BoardProps & { label?: string; children?: ReactNode }) {
  const { t } = useTranslation();
  const now = useNow(!!view.pause, clockOffset);
  if (!view.pause) return null;
  const mine = seat !== null && !view.pause.ready[seat];
  return (
    <Paper withBorder p="sm" radius="md">
      <Stack gap="xs" align="center">
        {children}
        <Group gap="sm">
          {mine && (
            <Button onClick={() => move({ t: "next" })} loading={busy}>
              {t(label)}
            </Button>
          )}
          {/* Im Endlos-Modus wartet das Spiel, wenn in der letzten Runde niemand gespielt hat */}
          {view.pause.until > 0 && <Badge variant="light">{formatClock(view.pause.until - now)}</Badge>}
        </Group>
      </Stack>
    </Paper>
  );
}

/** Vor der ersten Runde: allein "Start", zu mehreren melden sich alle bereit. */
export function ReadyScreen(p: BoardProps & { children: ReactNode }) {
  const { view, game, seat, busy, move, nameOf, children } = p;
  const { t } = useTranslation();
  if (game.seats.length === 1) {
    return (
      <Stack align="center" gap="md" py="xl">
        <Text size="sm" ta="center" maw={440}>{children}</Text>
        {seat !== null && <Button size="lg" loading={busy} onClick={() => move({ t: "next" })} data-autofocus>{t("Start")}</Button>}
      </Stack>
    );
  }
  return (
    <Stack gap="md" py="md">
      <Text size="sm" ta="center" maw={440} mx="auto">{children}</Text>
      <PauseBar {...p} label="I am ready">
        <Text fw={600}>{t("It starts when everyone is ready or the time is up.")}</Text>
        <Group gap="xs" justify="center">
          {game.seats.map((_, i) => <Badge key={i} variant={view.pause.ready[i] ? "filled" : "outline"} color={view.pause.ready[i] ? "green" : "gray"}>{nameOf(i)}{view.pause.ready[i] ? " ✓" : ""}</Badge>)}
        </Group>
      </PauseBar>
    </Stack>
  );
}
