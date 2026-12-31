// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Weitergeben am gemeinsamen Gerät: verdeckt Karten und Schiffe, bis die nächste Person bereit ist.
import { Button, Paper, Stack, Text } from "@mantine/core";
import { IconEye } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { IGame } from "./games-service";

export interface LogEntry {
  s: number | null;
  k: string;
  v?: Record<string, string | number>;
}
/** Deutsche Kürzel der Schachfiguren (Felder sind immer klein geschrieben). */
const germanMove = (move: string) => move.replace(/[QRBN]/g, (c) => ({ Q: "D", R: "T", B: "L", N: "S" })[c]!);

/** Zeile aus dem Spielverlauf */
export function LogLine({ entry: e, game, nameOf }: { entry: LogEntry; game: string; nameOf: (seat: number) => string }) {
  const { t, i18n } = useTranslation();
  const german = !!i18n.language?.startsWith("de");
  return (
    <Text size="xs">
      {e.s !== null && <b>{nameOf(e.s)}: </b>}
      {t(e.k, { ...e.v, ...(e.v?.tech ? { tech: t(String(e.v.tech)) } : {}), ...(e.v?.goal ? { goal: t(String(e.v.goal)) } : {}), ...(german && game === "chess" && e.v?.move ? { move: germanMove(String(e.v.move)) } : {}), ...(e.v?.other === undefined ? {} : { other: nameOf(Number(e.v.other)) }) })}
    </Text>
  );
}

/** Der Verlauf ist für alle sichtbar, darum steht hier auch, was gerade geschah (z. B. ob der Schuss traf). */
export function HandOver({ game, log, name, nameOf, onShow }: { game: IGame; log: LogEntry[]; name: string; nameOf: (seat: number) => string; onShow: () => void }) {
  const { t } = useTranslation();
  return (
    <Paper withBorder p="xl" radius="md" data-hand-over>
      <Stack align="center" gap="md">
        <Text size="40px" lh={1} aria-hidden>🤝</Text>
        <Text fw={700} size="lg" ta="center">{t("Pass the device to {{name}}", { name })}</Text>
        {log.length > 0 && <Stack gap={2} align="center">{log.slice(-3).map((e, i) => <LogLine key={i} entry={e} game={game.game} nameOf={nameOf} />)}</Stack>}
        <Button size="md" leftSection={<IconEye size={18} />} onClick={onShow}>{t("I am {{name}}, show my side", { name })}</Button>
      </Stack>
    </Paper>
  );
}
