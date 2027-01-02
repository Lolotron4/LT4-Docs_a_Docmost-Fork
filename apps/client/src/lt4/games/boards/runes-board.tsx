// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Brett für "Runenwerkstatt": wechselt zwischen Werkstatt und Kampf.
import { useEffect, useRef } from "react";
import { Button, Group, Paper, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { runeRegion } from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { SeatChips } from "../parts";
import { fighting, LiveArena, SoloArena } from "./runes-arena";
import { REGIONS } from "./runes-names";
import { RuneWorkshop } from "./runes-workshop";

export function RunesBoard(p: BoardProps) {
  const { view, game, seat, myTurn, busy, move, nameOf } = p;
  const { t } = useTranslation();
  const { run, live } = view;
  // Nur wer den Raum in diesem Fenster betreten hat, spielt gleich los. Sonst war er schon angefangen.
  const from = useRef<string | null>(null);
  const place = `${run.depth}${run.room ?? ""}`;
  if (from.current === null) from.current = fighting(view) && !live ? "" : place;
  else if (from.current !== "" && from.current !== place) from.current = place;
  const enter = () => {
    from.current = place;
    move({ t: "again" });
  };
  // Zwischen Werkstatt und Kampf wieder nach oben, am Handy läge das Spielfeld sonst außer Sicht
  const top = useRef<HTMLDivElement>(null);
  const phase = `${place}${run.over}`;
  const shown = useRef(phase);
  useEffect(() => {
    if (shown.current === phase) return;
    shown.current = phase;
    top.current?.scrollIntoView({ block: "start" });
  }, [phase]);
  const versus = game.seats.length > 1 && !view.coop;
  const next = run.depth + (run.over ? 0 : 1);
  return (
    <Stack gap="sm" ref={top} style={{ scrollMarginTop: 64 }}>
      <Text ta="center" size="sm" fw={600}>{t(REGIONS[runeRegion(Math.max(1, next)) % REGIONS.length])} · {t("{{n}} points", { n: run.score })}</Text>
      {versus && (
        <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => { const o = view.others[i]; return `${t("Room {{n}}", { n: o.depth + (o.over && !o.won ? 1 : o.over ? 0 : 1) })} · ${o.score} ${o.won ? "🏆" : o.over ? "✓" : ""}`; }} />
      )}
      {run.over ? (
        <Paper withBorder p="lg" radius="md">
          <Stack align="center" gap={4}>
            <Text size="xl" fw={800}>{run.won ? t("All rooms cleared!") : t("Your run is over")}</Text>
            <Text>{t("{{n}} rooms, {{k}} enemies, {{p}} points", { n: run.depth, k: run.kills, p: run.score })}</Text>
            {game.status === "running" && versus && <Text size="sm" c="dimmed">{t("The others are still playing. The result comes when everyone is done.")}</Text>}
          </Stack>
        </Paper>
      ) : live ? (
        <LiveArena key={live.start} {...p} />
      ) : fighting(view) ? (
        !myTurn ? <Text ta="center" c="dimmed">{t("In a fight right now")}</Text> : from.current === "" ? (
          <Paper withBorder p="lg" radius="md">
            <Stack align="center" gap="xs">
              <Text fw={600} ta="center">{t("You left this room in the middle of the fight.")}</Text>
              <Text size="sm" ta="center">{t("It starts again from the beginning, and you lose 10 life for that.")}</Text>
              <Group><Button loading={busy} onClick={enter}>{t("Enter the room again")}</Button></Group>
            </Stack>
          </Paper>
        ) : <SoloArena key={place + run.heroes[0].hp} {...p} />
      ) : (
        <RuneWorkshop key={run.depth} {...p} seat={seat} />
      )}
    </Stack>
  );
}
