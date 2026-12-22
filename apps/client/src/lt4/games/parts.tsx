// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Gemeinsame Bausteine der Spielbretter: Würfel, Spielkarten, Pause zwischen Runden.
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

// ------------------------------------------------------------ Spielkarten

const SUITS = ["♠", "♥", "♦", "♣"];
const SUIT_COLORS = ["#212529", "#c92a2a", "#c92a2a", "#212529"];
interface CardProps {
  onClick?: () => void;
  selected?: boolean;
  dim?: boolean;
  small?: boolean;
  label?: string;
}
function CardShell({ onClick, selected, dim, small, label, children, style }: CardProps & { children?: ReactNode; style?: React.CSSProperties }) {
  const cls = [classes.card, small && classes.cardSmall, selected && classes.cardSelected, dim && classes.cardDim].filter(Boolean).join(" ");
  return onClick ? (
    <button type="button" className={`${cls} ${classes.cardClickable}`} onClick={onClick} aria-label={label} aria-pressed={selected} style={style}>
      {children}
    </button>
  ) : (
    <div className={cls} role="img" aria-label={label} style={style}>
      {children}
    </div>
  );
}
export const CardBack = (p: CardProps) => <CardShell {...p} style={{ background: "repeating-linear-gradient(45deg,#364fc7 0 6px,#5c7cfa 6px 12px)" }} label={p.label ?? "?"} />;
export const CardSlot = (p: CardProps & { children?: ReactNode }) => (
  <CardShell {...p} style={{ background: "transparent", borderStyle: "dashed" }} label={p.label ?? "–"}>
    <span className={classes.slotText}>{p.children}</span>
  </CardShell>
);
/** Französisches Blatt. ranks: Beschriftung je Wert (Poker beginnt bei 2, Solitär beim Ass). */
export function FrenchCard({ card, aceLow, ...p }: CardProps & { card: number | null; aceLow?: boolean }) {
  if (card === null) return <CardBack {...p} />;
  const s = Math.floor(card / 13);
  const r = (aceLow ? ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"] : ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"])[card % 13];
  return (
    <CardShell {...p} label={r + SUITS[s]}>
      <span className={classes.cardCorner} style={{ color: SUIT_COLORS[s] }}>
        {r}
        <br />
        {SUITS[s]}
      </span>
      <span className={classes.cardBig} style={{ color: SUIT_COLORS[s] }}>{SUITS[s]}</span>
    </CardShell>
  );
}

/** Vier Kartenfarben mit eigenem Zeichen, damit sie auch ohne Farbsehen unterscheidbar sind. */
export const DECK_COLORS = ["#e03131", "#1971c2", "#2b8a3e", "#e8890c"];
export const DECK_SHAPES = ["●", "▲", "■", "◆"];
export const DECK_NAMES = ["Red", "Blue", "Green", "Orange"];
export function ColorCard({ color, text, ...p }: CardProps & { color: number | null; text: string }) {
  const { t } = useTranslation();
  const wild = color === null;
  return (
    <CardShell
      {...p}
      label={p.label ?? `${wild ? "" : t(DECK_NAMES[color]) + " "}${text}`}
      style={{ background: wild ? "conic-gradient(#e03131 0 25%,#1971c2 0 50%,#2b8a3e 0 75%,#e8890c 0)" : DECK_COLORS[color], color: "#fff", borderColor: "#fff" }}
    >
      <span className={classes.cardCorner}>{wild ? "✱" : DECK_SHAPES[color]}</span>
      <span className={classes.cardFace} style={{ fontSize: text.length > 2 ? 15 : text.length > 1 ? 21 : 26 }}>{text}</span>
    </CardShell>
  );
}

/** Kleine Punktetafel für Spiele mit mehreren Personen. */
export function SeatChips({ game, turn, nameOf, info }: { game: BoardProps["game"]; turn: number | null; nameOf: (s: number) => string; info: (s: number) => ReactNode }) {
  return (
    <Group gap={6} justify="center">
      {game.seats.map((_, i) => (
        <Paper key={i} withBorder px={8} py={3} radius="md" className={turn === i ? classes.chipTurn : undefined}>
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
export function PauseBar({ view, seat, busy, move, clockOffset, children }: BoardProps & { children?: ReactNode }) {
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
              {t("Next round")}
            </Button>
          )}
          <Badge variant="light">{formatClock(view.pause.until - now)}</Badge>
        </Group>
      </Stack>
    </Paper>
  );
}
