// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Endlos-Modus der Rätselspiele (Server: endless.ts): legt sich um das gewöhnliche Spielbrett, zeigt die eben
// beendete Stufe noch einen Moment und dann die nächste.
import { ReactNode, useEffect, useState } from "react";
import { Badge, Button, Group, Paper, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { BoardProps } from "./board-types";
import { SeatChips } from "./parts";

const NEXT_MS = 1800;
interface EndlessView {
  /** laufende Stufe ab 0 */
  at: number;
  coop: boolean;
  /** Es gibt Punkte und nicht nur gelöste Stufen */
  scored: boolean;
  /** Das Brett hat einen eigenen Knopf zum Überspringen */
  ownSkip: boolean;
  last: { solved: boolean; points: number; view: unknown } | null;
  seats: { out: boolean; at: number; solved: number; points: number }[];
}

export function EndlessBoard({ Board, ...p }: BoardProps & { Board: (p: BoardProps) => ReactNode }) {
  const { view, game, seat, myTurn, busy, move, nameOf } = p;
  const { t } = useTranslation();
  const e: EndlessView = view.endless;
  // Bis zu dieser Stufe ist das Ergebnis der vorigen schon weggeklickt; beim Öffnen geht es gleich weiter
  const [passed, setPassed] = useState(e.at);
  const last = myTurn && e.last && passed < e.at ? e.last : null;
  const solved = !!last?.solved;
  useEffect(() => {
    // Nach „Rückgängig" kann die Stufe wieder kleiner sein
    if (!last) return setPassed(e.at);
    if (!solved) return;
    const timer = window.setTimeout(() => setPassed(e.at), NEXT_MS);
    return () => window.clearTimeout(timer);
  }, [!last, solved, e.at]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = last ? e.at - 1 : e.at;
  const own = seat === null ? null : e.seats[seat];
  return (
    <Stack gap="xs">
      {game.seats.length > 1 && (
        <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => (e.coop ? (e.seats[i].out ? "🏳️" : "") : `${e.scored ? `${e.seats[i].points} · ` : ""}${e.seats[i].solved} ✓${e.seats[i].out ? " 🏳️" : ""}`)} />
      )}
      {own && (
        <Group gap="xs" justify="center" data-endless={e.at}>
          <Badge size="lg" variant="filled" tt="none">♾️ {t("Level {{n}}", { n: shown + 1 })}</Badge>
          <Badge size="lg" variant="light" color="green" tt="none">{t("{{n}} solved", { n: own.solved })}</Badge>
          {e.scored && <Badge size="lg" variant="light" color="yellow" tt="none">{t("Points")}: {own.points}</Badge>}
          {myTurn && !last && !e.ownSkip && <Button size="compact-sm" variant="subtle" color="gray" disabled={busy} onClick={() => move({ t: "pass", lv: e.at })}>{t("Skip level")}</Button>}
        </Group>
      )}
      {last && (
        <Paper withBorder p="xs" radius="md" aria-live="polite">
          <Group justify="center" gap="sm">
            <Text fw={700} c={solved ? "green" : "red"}>{solved ? t("Level solved!") : t("This level is over.")}{e.scored && last.points > 0 ? ` +${last.points}` : ""}</Text>
            <Button size="xs" onClick={() => setPassed(e.at)} data-autofocus>{t("Next level")}</Button>
          </Group>
        </Paper>
      )}
      {own ? (
        <Board
          key={shown} {...p} view={last ? last.view : view.board} myTurn={myTurn && !last} move={(m) => move({ ...m, lv: shown })}
          {...(e.coop ? {} : { seat: 0, game: { ...game, seats: [game.seats[seat!]], active: myTurn ? [0] : [] }, nameOf: () => nameOf(seat!) })}
        />
      ) : <Text ta="center" size="sm" c="dimmed">{t("You are watching.")}</Text>}
    </Stack>
  );
}
