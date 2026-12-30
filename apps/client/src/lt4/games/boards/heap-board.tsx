// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Brett für "Strippenzieher". Die 3D-Halle wird erst geladen, wenn jemand spielt.
import { lazy, Suspense } from "react";
import { Center, Loader, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { BoardProps } from "../board-types";
import { formatClock, SeatChips } from "../parts";

const HeapStage = lazy(() => import("./heap-stage"));

export function HeapBoard(p: BoardProps) {
  const { t } = useTranslation();
  const { view, game, nameOf, seat } = p;
  const stats = (i: number) => view.stats[view.coop ? 0 : i];
  return (
    <Stack gap="xs">
      {game.seats.length > 1 && !view.coop && (
        <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => `${t("Cables")}: ${stats(i).total}${view.seats[i].done ? ` ✓${view.seats[i].time !== null ? ` ${formatClock(view.seats[i].time)}` : ""}` : ""}`} />
      )}
      {seat !== null && view.own ? (
        <Suspense fallback={<Center mih={300}><Loader /></Center>}><HeapStage {...p} /></Suspense>
      ) : (
        <Text size="sm" c="dimmed" ta="center">{t("Only those who play can walk through the hall.")}{view.coop ? ` ${t("Cables")}: ${view.stats[0].total}` : ""}</Text>
      )}
    </Stack>
  );
}
