// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Gemeinsame Bausteine der Spielbretter: Würfel, Punktetafel, Pause zwischen Runden.
import { ReactNode, useEffect, useState } from "react";
import { Badge, Button, Group, Paper, Stack, Text } from "@mantine/core";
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

/** Würfel mit Knopf für Laufspiele. */
export function DiceBar({ view, myTurn, busy, move, nameOf }: BoardProps) {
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
      {myTurn && view.die === null && !view.place && (
        <Button onClick={() => move({ t: "roll" })} loading={busy} size="md" data-autofocus>
          🎲 {t("Roll the dice")}
        </Button>
      )}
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
          <Badge variant="light">{formatClock(view.pause.until - now)}</Badge>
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
