// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Figuren-Design aussuchen: beim Einladen und direkt am Brett.
import { useState } from "react";
import { Button, Group, Paper, SegmentedControl, Stack, Text, UnstyledButton } from "@mantine/core";
import { IconChess } from "@tabler/icons-react";
import { useAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { BoardProps } from "../board-types";
import { chessLooksAtom } from "../chess-looks";
import { isShared, useLook } from "../games-service";
import { CHESS_SETS, chessSet, ChessPiece } from "./chess-sets";
import classes from "../games.module.css";

function ChessSetPicker({ value, white, label, onChange }: { value: string | null | undefined; white: boolean; label: string; onChange: (id: string) => void }) {
  const { t, i18n } = useTranslation();
  const german = !!i18n.language?.startsWith("de");
  const chosen = chessSet(value).id;
  return (
    <div className={classes.chessSets} role="group" aria-label={label}>
      <div className={classes.chessSetGrid}>
        {CHESS_SETS.map((s) => (
          <UnstyledButton key={s.id} className={classes.chessSet} aria-pressed={s.id === chosen} data-set={s.id} onClick={() => onChange(s.id)}>
            <svg viewBox="0 0 100 50" aria-hidden>
              <rect width={50} height={50} fill="#f1dcb8" /><rect x={50} width={50} height={50} fill="#b07f55" />
              {["K", "N"].map((p, i) => <ChessPiece key={p} p={white ? p : p.toLowerCase()} set={s.id} german={german} x={i * 50} />)}
            </svg>
            <Text size="xs" ta="center" lh={1.2} fw={s.id === chosen ? 700 : 400}>{t(s.name)}</Text>
          </UnstyledButton>
        ))}
      </div>
    </div>
  );
}

/** Beim Einladen: Auswahl fürs neue Spiel. Wer einlädt, spielt Weiß. */
export function SavedChessSet() {
  const { t } = useTranslation();
  const [looks, setLooks] = useAtom(chessLooksAtom);
  return (
    <Stack gap={4}>
      <Text size="sm" fw={500}>{t("Your chess pieces")}</Text>
      <ChessSetPicker value={looks.own} white label={t("Your chess pieces")} onChange={(own) => setLooks((x) => ({ ...x, own }))} />
      <Text size="xs" c="dimmed">{t("The other side chooses its own pieces.")}</Text>
    </Stack>
  );
}

/** Am Brett: Wer eingeladen wurde, sucht vor dem ersten Zug aus. Danach und für alle anderen steht dort ein Knopf. */
export function ChessSetBar({ game, view, seat, nameOf }: BoardProps) {
  const { t } = useTranslation();
  const [, setLooks] = useAtom(chessLooksAtom);
  const look = useLook(game.id);
  const [opened, setOpened] = useState<boolean | null>(null);
  const [side, setSide] = useState<"own" | "computer">("own");
  if (seat === null || game.seats[seat].left || game.status !== "running") return null;
  // Am gemeinsamen Gerät sucht jede Seite aus, wenn sie dran ist; gemerkte Figuren der zweiten Person gelten weiter
  const shared = isShared(game);
  const moved = view.log.some((e: { s: number | null }) => e.s === seat);
  if (!(opened ?? (seat === 1 && !moved && !(shared && game.seats[1].look)))) {
    return (
      <Group justify="flex-end">
        <Button size="compact-xs" variant="subtle" color="gray" leftSection={<IconChess size={14} />} onClick={() => setOpened(true)}>{t("Change pieces")}</Button>
      </Group>
    );
  }
  const computer = game.seats[1 - seat]?.bot;
  const at = side === "computer" ? 1 - seat : seat;
  const label = shared ? t("Pieces of {{name}}", { name: nameOf(seat) }) : side === "computer" ? t("Pieces of the computer") : t("Your chess pieces");
  return (
    <Paper withBorder p="xs" radius="md" className={classes.chessSetPanel}>
      <Stack gap="xs">
        <Group justify="space-between" gap="xs">
          {computer ? (
            <SegmentedControl
              size="xs" value={side} onChange={(v) => setSide(v as typeof side)}
              data={[{ value: "own", label: t("Your chess pieces") }, { value: "computer", label: t("Pieces of the computer") }]}
            />
          ) : (
            <Text size="sm" fw={600}>{moved || shared ? label : t("Choose your chess pieces")}</Text>
          )}
          <Button size="compact-sm" onClick={() => setOpened(false)}>{t("Done")}</Button>
        </Group>
        <ChessSetPicker
          value={game.seats[at].look} white={at === 0} label={label}
          onChange={(id) => {
            setLooks((x) => ({ ...x, [shared && seat ? "guest" : side]: id }));
            look.mutate({ seat: at, look: id });
          }}
        />
      </Stack>
    </Paper>
  );
}
