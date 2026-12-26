// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Liste der eigenen offenen und laufenden Spiele im Freunde-Menü.
import { useState } from "react";
import { Badge, Box, Button, Group, Stack, Text } from "@mantine/core";
import { useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import friendsClasses from "../friends/friends.module.css";
import { IGame, openGameAtom, useMyGames } from "./games-service";
import { useGameLabel, useSeatName } from "./game-names";

/** So viele Spiele stehen ohne Aufklappen da, damit die Freunde sichtbar bleiben. */
const SHOWN = 4;

function Row({ game, myTurn }: { game: IGame; myTurn: boolean }) {
  const { t } = useTranslation();
  const label = useGameLabel()(game.game);
  const nameOf = useSeatName(game);
  const open = useSetAtom(openGameAtom);
  return (
    <Group
      gap="sm" wrap="nowrap" className={`${friendsClasses.person} ${friendsClasses.clickable}`} role="button" tabIndex={0}
      onClick={() => open(game.id)} onKeyDown={(e) => e.key === "Enter" && open(game.id)}
    >
      <Text size="24px" lh={1} aria-hidden>{label.icon}</Text>
      <Box style={{ flex: 1, minWidth: 0 }}>
        <Text size="sm" fw={500} truncate>{label.name}</Text>
        <Text size="xs" c="dimmed" truncate>{game.seats.map((_, i) => nameOf(i)).join(", ")}</Text>
      </Box>
      {myTurn && game.game !== "clicker" ? <Badge size="sm" color="orange">{t("Your turn")}</Badge> : game.status === "open" ? <Badge size="sm" variant="light" color="gray">{t("Waiting")}</Badge> : game.game === "clicker" ? <Badge size="sm" variant="light">{t("Running")}</Badge> : null}
    </Group>
  );
}

export function MyGames() {
  const { t } = useTranslation();
  const { data } = useMyGames(true);
  const [all, setAll] = useState(false);
  if (!data?.items.length) return null;
  return (
    <Stack gap={4}>
      <Text size="xs" fw={700} tt="uppercase" c="dimmed">{t("My games")}</Text>
      {data.items.slice(0, all ? undefined : SHOWN).map((g) => <Row key={g.id} game={g} myTurn={g.myTurn} />)}
      {data.items.length > SHOWN && (
        <Button size="compact-xs" variant="subtle" onClick={() => setAll((x) => !x)}>
          {all ? t("Show less") : t("Show all {{n}} games", { n: data.items.length })}
        </Button>
      )}
    </Stack>
  );
}
