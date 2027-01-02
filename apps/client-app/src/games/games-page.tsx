// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Seite "Spiele": angefangene Spiele und die Spieleliste aus der Web-Version, alles ohne Internet.
import { useState } from "react";
import { ActionIcon, Badge, Stack, Text, Title, UnstyledButton } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconTrash } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { formattedDate } from "@/lib/time";
import { type GameInfo, isIdle } from "../../../client/src/lt4/games/catalog";
import { GameBrowser } from "../../../client/src/lt4/games/game-browser";
import { useGameLabel, useOptionText, useSeatName } from "../../../client/src/lt4/games/game-names";
import { GamePicker } from "../../../client/src/lt4/games/game-picker";
import { type IGame, isShared, MY_GAMES_KEY, openGameAtom, useMyGames } from "../../../client/src/lt4/games/games-service";
import { NO_FILTER } from "../../../client/src/lt4/games/library";
import { localGames } from ".";
import { NEEDS_PEOPLE } from "./friends";

function Running({ game }: { game: IGame }) {
  const { t } = useTranslation();
  const label = useGameLabel()(game.game);
  const text = useOptionText()(game.game, game.options);
  const nameOf = useSeatName(game);
  const open = useSetAtom(openGameAtom);
  const queryClient = useQueryClient();
  const remove = () =>
    modals.openConfirmModal({
      title: `„${label.name}“ löschen?`,
      centered: true,
      children: <Text size="sm">Das angefangene Spiel ist dann weg. Unter einem Namen gespeicherte Spielstände bleiben.</Text>,
      labels: { confirm: "Löschen", cancel: "Abbrechen" },
      confirmProps: { color: "red" },
      onConfirm: async () => {
        await (await localGames()).handle("remove", { id: game.id });
        queryClient.invalidateQueries({ queryKey: [MY_GAMES_KEY] });
      },
    });
  return (
    <div className="lt4-game-row">
      <UnstyledButton className="lt4-game-open" onClick={() => open(game.id)}>
        <Text size="24px" lh={1} aria-hidden>{label.icon}</Text>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Text size="sm" fw={600} truncate>{label.name}</Text>
          <Text size="xs" c="dimmed" truncate>{[formattedDate(new Date(game.turnAt)), isShared(game) && game.seats.map((_, i) => nameOf(i)).join(", "), text].filter(Boolean).join(" · ")}</Text>
        </div>
        <Badge size="sm" variant="light" color={isIdle(game.game) ? "blue" : "gray"} style={{ flexShrink: 0 }}>{isIdle(game.game) ? t("Running") : "Angehalten"}</Badge>
      </UnstyledButton>
      <ActionIcon variant="subtle" color="gray" aria-label={`${label.name} löschen`} onClick={remove}><IconTrash size={16} /></ActionIcon>
    </div>
  );
}

export default function GamesPage() {
  const [filter, setFilter] = useState(NO_FILTER);
  const [game, setGame] = useState<GameInfo | null>(null);
  const items = useMyGames(true).data?.items ?? [];
  return (
    <Stack gap="lg" py="xs">
      <div>
        <Title order={2}>Spiele</Title>
        <Text size="sm" c="dimmed">
          Allein, gegen den Computer oder zu mehreren an diesem Gerät, ganz ohne Internet. Angefangene Spiele bleiben auf diesem Gerät gespeichert.
        </Text>
      </div>
      {items.length > 0 && (
        <section aria-label="Weiterspielen">
          <Text size="sm" fw={700} mb={6}>Weiterspielen</Text>
          <div className="lt4-game-rows">{items.map((g) => <Running key={g.id} game={g} />)}</div>
        </section>
      )}
      <GameBrowser disabledGames={NEEDS_PEOPLE} filter={filter} onFilter={setFilter} onPick={setGame} />
      {game && <GamePicker opened first={game} onClose={() => setGame(null)} disabledGames={NEEDS_PEOPLE} onCreated={() => {}} />}
    </Stack>
  );
}
