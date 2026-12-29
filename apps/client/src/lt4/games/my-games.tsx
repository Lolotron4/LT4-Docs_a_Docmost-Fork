// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Spiele im Freunde-Menü: ohne Chat starten, Einladungen, eigene offene und laufende Spiele.
import { lazy, Suspense, useState } from "react";
import { ActionIcon, Badge, Box, Button, Group, Stack, Text, Tooltip } from "@mantine/core";
import { IconDeviceGamepad2, IconX } from "@tabler/icons-react";
import { useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { isIdle } from "./catalog";
import friendsClasses from "../friends/friends.module.css";
import { gameInfo } from "./catalog";
import { IGame, openGameAtom, useGameAction, useMyGames } from "./games-service";
import { useGameLabel, useSeatName } from "./game-names";

// Das Menü hängt in der Kopfzeile jeder Seite, die Spielauswahl lädt erst beim Öffnen
const GamePicker = lazy(() => import("./game-picker").then((m) => ({ default: m.GamePicker })));

/** So viele Spiele stehen ohne Aufklappen da, damit die Freunde sichtbar bleiben. */
const SHOWN = 4;
/** Hier ist immer man selbst dran: kein Hinweis „Du bist dran“ */
const ENDLESS = ["clicker", "patterns"];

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
      {myTurn && !["clicker", "sweep"].includes(game.game) ? <Badge size="sm" color="orange">{t("Your turn")}</Badge> : game.status === "open" ? <Badge size="sm" variant="light" color="gray">{t("Waiting")}</Badge> : ["clicker", "sweep"].includes(game.game) ? <Badge size="sm" variant="light">{t("Running")}</Badge> : null}
    </Group>
  );
}

/** Einladung ohne Chat: beitreten oder ablehnen, ein Klick auf die Zeile zeigt das Spiel */
function InviteRow({ game }: { game: IGame }) {
  const { t } = useTranslation();
  const label = useGameLabel()(game.game);
  const open = useSetAtom(openGameAtom);
  const action = useGameAction(game.id);
  const from = game.seats.find((s) => s.userId === game.createdBy)?.name ?? t("Former member");
  return (
    <Group
      gap="sm" wrap="nowrap" className={`${friendsClasses.person} ${friendsClasses.clickable}`} role="button" tabIndex={0}
      onClick={() => open(game.id)} onKeyDown={(e) => e.key === "Enter" && open(game.id)}
    >
      <Text size="24px" lh={1} aria-hidden>{label.icon}</Text>
      <Box style={{ flex: 1, minWidth: 0 }}>
        <Text size="sm" fw={700} truncate>{label.name}</Text>
        <Text size="xs" c="dimmed" truncate>{t("Invitation from {{name}}", { name: from })}</Text>
      </Box>
      <Group gap={4} wrap="nowrap" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
        <Button size="compact-xs" loading={action.isPending} onClick={() => action.mutate({ action: "join" }, { onSuccess: () => open(game.id) })}>{t("Join")}</Button>
        <Tooltip label={t("Decline")} withArrow>
          <ActionIcon variant="subtle" color="gray" size="sm" disabled={action.isPending} aria-label={t("Decline")} onClick={() => action.mutate({ action: "decline" })}><IconX size={16} /></ActionIcon>
        </Tooltip>
      </Group>
    </Group>
  );
}

/** Abschnitt im Freunde-Menü: neues Spiel ohne Chat, Einladungen und eigene Spiele */
export function MyGames({ disabledGames }: { disabledGames: string[] }) {
  const { t } = useTranslation();
  const { data } = useMyGames(true);
  const [all, setAll] = useState(false);
  const [picking, setPicking] = useState(false);
  const items = data?.items ?? [];
  return (
    <Stack gap={4}>
      <Group justify="space-between" gap="xs">
        <Text size="xs" fw={700} tt="uppercase" c="dimmed">{t("My games")}</Text>
        <Button size="compact-xs" variant="subtle" leftSection={<IconDeviceGamepad2 size={14} />} onClick={() => setPicking(true)}>{t("Play a game")}</Button>
      </Group>
      {data?.invites.map((g) => <InviteRow key={g.id} game={g} />)}
      {data && !items.length && !data.invites.length && <Text size="sm" c="dimmed">{t("No open games. Play alone, against the computer or with friends.")}</Text>}
      {items.slice(0, all ? undefined : SHOWN).map((g) => <Row key={g.id} game={g} myTurn={g.myTurn} />)}
      {items.length > SHOWN && (
        <Button size="compact-xs" variant="subtle" onClick={() => setAll((x) => !x)}>
          {all ? t("Show less") : t("Show all {{n}} games", { n: items.length })}
        </Button>
      )}
      {picking && (
        <Suspense fallback={null}>
          <GamePicker opened onClose={() => setPicking(false)} disabledGames={disabledGames} onCreated={() => {}} />
        </Suspense>
      )}
    </Stack>
  );
}
