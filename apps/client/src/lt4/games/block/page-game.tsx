// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Spiel-Block im Modus „Zusammen“: eine Partie für alle, die die Seite sehen.
import { type ReactNode, useEffect, useRef } from "react";
import { Button, Group, Stack, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconEye, IconPlayerPlay, IconRefresh } from "@tabler/icons-react";
import { useAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { errorText } from "../../friends/friends-service";
import type { GameInfo, GameOptions } from "../catalog";
import { useGameLabel, useResultText, useSeatName } from "../game-names";
import { openGameAtom, type PageKey, useOpenPageGame } from "../games-service";
import { PageLobby, useGuestName } from "./page-lobby";
import { usePageGame } from "./use-page-game";
import classes from "./game-block.module.css";

export function PageGame({ at, game, options, bots, playing, turnedOff, choose, onPlay, onStop }: {
  at: PageKey;
  /** Spiel für die nächste Partie, null = erst aussuchen */
  game: GameInfo | null;
  options: GameOptions;
  bots: number;
  /** Spiel, das gerade in diesem Block zu sehen ist */
  playing: string | null;
  turnedOff: string[];
  /** Knopf zum Aussuchen, wenn Lesende das dürfen */
  choose: ReactNode;
  onPlay: (id: string) => void;
  onStop: () => void;
}) {
  const { t } = useTranslation();
  const query = usePageGame(at);
  const [inWindow, openWindow] = useAtom(openGameAtom);
  const open = useOpenPageGame(at);
  const who = useGuestName(query.data?.guestName);
  const label = useGameLabel();
  const now = query.data?.game ?? null;
  const nameOf = useSeatName(now ?? undefined);
  const seat = now ? now.seats.findIndex((s) => s.userId && s.userId === query.data.meId && !s.left) : -1;
  const result = useResultText(now ?? undefined, query.data?.meId);

  // Neue Partie: Die alte gibt es nicht mehr. Und sobald es losgeht, sind alle mit Platz gleich im Spiel.
  const last = useRef<{ id: string; status: string } | null>(null);
  /** gerade losgegangen; den eigenen Platz kennt der Block manchmal erst eine Antwort später */
  const begun = useRef<string | null>(null);
  useEffect(() => {
    const old = last.current;
    last.current = now && { id: now.id, status: now.status };
    if (old && old.id !== now?.id) {
      if (inWindow === old.id) openWindow(null);
      if (playing === old.id) onStop();
    }
    if (old?.id === now?.id && old?.status === "open" && now?.status === "running") begun.current = now.id;
    if (now && begun.current === now.id && seat >= 0) {
      begun.current = null;
      if (!playing && !inWindow) onPlay(now.id);
    }
    // Nur wenn sich die Partie ändert
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now?.id, now?.status, seat >= 0]);

  if (query.isError && !query.data) return <Text size="sm" c="dimmed" className={classes.actions}>{t(errorText(query.error))}</Text>;
  if (!query.data) return <div className={classes.actions} style={{ minHeight: 64 }} />;
  if (playing) return null;
  const over = !now || now.status === "finished" || now.status === "cancelled";
  const off = !!game && turnedOff.includes(game.id);
  const start = () => open.mutate({ game: game!.id, options, bots, name: who.name }, { onSuccess: (r) => r.game?.status === "running" && onPlay(r.game.id) });
  const ask = () =>
    modals.openConfirmModal({
      title: t("Start a new game?"),
      children: <Text size="sm">{t("The game on this page ends for everyone.")}</Text>,
      labels: { confirm: t("Start a new game"), cancel: t("Cancel") },
      onConfirm: start,
    });
  const fresh = (
    <Group align="flex-end" gap="xs">
      {game && !off && seat < 0 && who.field}
      {game && !off && (
        <Button
          variant={over ? "filled" : "default"} leftSection={over ? <IconPlayerPlay size={16} /> : <IconRefresh size={16} />} loading={open.isPending}
          disabled={who.missing} onClick={over ? start : ask}
        >
          {now ? t("Start a new game") : t("Play this game")}
        </Button>
      )}
      {choose}
    </Group>
  );
  return (
    <Stack gap="sm" className={`${classes.actions} ${classes.noPrint}`} data-page-game={now?.status ?? "none"}>
      {now && now.game !== game?.id && !over && <Text size="sm" fw={600}>{label(now.game).icon} {label(now.game).name}</Text>}
      {now?.status === "open" && <PageLobby key={now.id} game={now} seat={seat < 0 ? null : seat} />}
      {now?.status === "running" && (
        <>
          <Text size="sm">{t("Playing now: {{names}}", { names: now.seats.flatMap((s, i) => (s.left ? [] : [nameOf(i)])).join(", ") })}</Text>
          <Group gap="xs">
            <Button leftSection={seat >= 0 ? <IconPlayerPlay size={16} /> : <IconEye size={16} />} onClick={() => onPlay(now.id)}>{seat >= 0 ? t("Continue playing") : t("Watch")}</Button>
          </Group>
        </>
      )}
      {now?.status === "finished" && <Text size="sm">{label(now.game).icon} {t("Last game")}: {result}</Text>}
      {off && over && <Text size="sm" c="dimmed">{t("This game is turned off")}</Text>}
      {over || (query.data.replace && !(now.status === "open" && seat >= 0)) ? fresh : seat < 0 && now.status === "running" && <Text size="xs" c="dimmed">{t("You can start a new game once this one is over or nobody has moved for 10 minutes.")}</Text>}
    </Stack>
  );
}
