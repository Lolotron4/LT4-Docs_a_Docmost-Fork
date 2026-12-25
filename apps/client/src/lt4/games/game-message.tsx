// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Einladung bzw. Stand eines Mini-Games als Karte im Chatverlauf.
import { Avatar, Badge, Button, Group, Stack, Text, Tooltip } from "@mantine/core";
import { useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { CustomAvatar } from "@/components/ui/custom-avatar";
import { IGame, openGameAtom, useGameAction } from "./games-service";
import { useGameLabel, useOptionText, useResultText, useSeatName } from "./game-names";
import classes from "./games.module.css";

export function GameMessage({ game, gameId, meId }: { game: IGame | null | undefined; gameId: string; meId: string }) {
  const { t } = useTranslation();
  const label = useGameLabel()(game?.game ?? gameId);
  const options = useOptionText();
  const result = useResultText(game ?? undefined, meId);
  const nameOf = useSeatName(game ?? undefined);
  const open = useSetAtom(openGameAtom);
  const action = useGameAction(game?.id ?? "");
  const seat = game ? game.seats.findIndex((s) => s.userId === meId && !s.left) : -1;
  const myTurn = !!game && game.status === "running" && game.active.includes(seat);
  const optionText = game ? options(game.game, game.options) : "";
  const canJoin = game?.status === "open" && seat < 0 && game.seats.length < game.max;
  return (
    <Stack gap={6} className={classes.message}>
      <Group gap="xs" wrap="nowrap">
        <Text size="xl" lh={1} aria-hidden>{label.icon}</Text>
        <div style={{ minWidth: 0 }}>
          <Text size="sm" fw={700} truncate>{label.name}</Text>
          {optionText && <Text size="10px" opacity={0.75} lineClamp={2}>{optionText}</Text>}
        </div>
      </Group>
      {game && (
        <>
          <Group justify="space-between" gap={6}>
            <Avatar.Group spacing={6}>
              {game.seats.slice(0, 8).map((s, i) => (
                <Tooltip key={i} label={nameOf(i)} withArrow>
                  {s.bot ? <Avatar size={24} radius="xl">🤖</Avatar> : <CustomAvatar size={24} radius="xl" name={s.name ?? "?"} avatarUrl={s.avatarUrl ?? undefined} />}
                </Tooltip>
              ))}
            </Avatar.Group>
            {game.status === "open" ? (
              <Text size="xs">{t("{{n}} of max. {{max}} players", { n: game.seats.length, max: game.max })}</Text>
            ) : myTurn ? (
              <Badge size="sm" color="orange">{t("Your turn")}</Badge>
            ) : game.status === "running" ? (
              <Badge size="sm" variant="light">{t("Running")}</Badge>
            ) : null}
          </Group>
          {result && <Text size="sm" fw={600}>{game.result?.winners.length ? "🏆 " : ""}{result}</Text>}
          <Group gap={6} grow>
            {canJoin && (
              <Button size="xs" loading={action.isPending} onClick={() => action.mutate({ action: "join" }, { onSuccess: () => open(game.id) })}>
                {t("Join game")}
              </Button>
            )}
            {game.status !== "cancelled" && (
              <Button size="xs" variant={myTurn ? "filled" : "default"} onClick={() => open(game.id)}>
                {seat < 0 && game.status === "running" ? t("Watch") : game.status === "finished" ? t("View game") : t("Open game")}
              </Button>
            )}
          </Group>
        </>
      )}
    </Stack>
  );
}
