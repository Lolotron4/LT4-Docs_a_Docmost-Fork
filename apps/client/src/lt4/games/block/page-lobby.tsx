// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Vor dem Start einer gemeinsamen Partie: Wer ist dabei, mitspielen, starten. Im Block und im Spielfenster.
import { Badge, Button, Group, Stack, Text, TextInput } from "@mantine/core";
import { IconPlayerPlay, IconRobot, IconUserPlus } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { atom, type PrimitiveAtom, useAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { gameInfo } from "../catalog";
import { useSeatName } from "../game-names";
import { type IGame, type IPageGame, PAGE_GAME_KEY, useGameAction } from "../games-service";
import { guestPlace } from "../place";

/** Gilt für alle Blöcke der Seite und bleibt stehen, wenn inzwischen jemand anderes das Spiel öffnet */
const typedNameAtom = atom<string | null>(null) as PrimitiveAtom<string | null>;

/** Name, unter dem Gäste mitspielen; mit Konto steht er fest */
export function useGuestName(known: string | null | undefined) {
  const { t } = useTranslation();
  const [typed, setTyped] = useAtom(typedNameAtom);
  const guest = guestPlace();
  const name = (typed ?? known ?? "").trim();
  return {
    name: guest ? name : undefined,
    missing: guest && !name,
    field: guest && (
      <TextInput
        size="sm" w={220} label={t("Your name in the game")} placeholder={t("e.g. Alex")} maxLength={30} value={typed ?? known ?? ""}
        onChange={(e) => setTyped(e.currentTarget.value)}
      />
    ),
  };
}

export function PageLobby({ game, seat }: { game: IGame; seat: number | null }) {
  const { t } = useTranslation();
  const nameOf = useSeatName(game);
  const action = useGameAction(game.id);
  const known = useQueryClient().getQueryData<IPageGame>([PAGE_GAME_KEY, game.page?.pageId, game.page?.blockId]);
  const who = useGuestName(known?.guestName);
  const missing = game.min - game.seats.length;
  const busy = action.isPending;
  return (
    <Stack gap="sm" data-page-lobby>
      <Group gap={6}>
        {game.seats.map((_, i) => <Badge key={i} variant={i === seat ? "filled" : "light"} size="lg" tt="none">{nameOf(i)}</Badge>)}
        <Text size="sm" c="dimmed">{t("{{n}} of max. {{max}} players", { n: game.seats.length, max: game.max })}</Text>
      </Group>
      <Text size="sm" c="dimmed">
        {seat === null ? t("A game is about to start here. Join in!") : missing > 0 ? t("Waiting for others who are reading this page.") : t("You can start now or wait for more people.")}
      </Text>
      {seat === null ? (
        game.seats.length < game.max && (
          <Group align="flex-end" gap="xs">
            {who.field}
            <Button leftSection={<IconUserPlus size={16} />} loading={busy} disabled={who.missing} onClick={() => action.mutate({ action: "join", name: who.name })}>{t("Join game")}</Button>
          </Group>
        )
      ) : (
        <Group gap="xs">
          {missing > 0 && gameInfo(game.game)?.bots ? (
            <Button leftSection={<IconRobot size={16} />} loading={busy} onClick={() => action.mutate({ action: "start", fill: true })}>{t("Start with computer players")}</Button>
          ) : (
            <Button leftSection={<IconPlayerPlay size={16} />} loading={busy} disabled={missing > 0} onClick={() => action.mutate({ action: "start" })}>{t("Start game")}</Button>
          )}
          <Button variant="default" loading={busy} onClick={() => action.mutate({ action: "leave" })}>{t("Leave")}</Button>
        </Group>
      )}
    </Stack>
  );
}
