// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Spiel-Block auf Seiten: Karte mit Spiel, Einstellungen und Hinweis. Wer die Seite liest, spielt allein oder gegen den
 * Computer gleich im Block, mit anderen im Spielfenster. Angefangene Spiele gehen hier weiter.
 * Web und LT4-Docs-App nutzen dieselbe Datei (nur relative Importe). In der App und auf schmalen Bildschirmen öffnet
 * sich immer das Spielfenster.
 */
import { lazy, Suspense, useEffect, useId, useRef, useState } from "react";
import { ActionIcon, Button, Group, Text, Tooltip } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { modals } from "@mantine/modals";
import { IconDeviceGamepad2, IconPlayerPlay, IconRefresh, IconReplace, IconSettings, IconTrash, IconUsers } from "@tabler/icons-react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { useMutation } from "@tanstack/react-query";
import { useAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { type GameBlockAttributes, normalizeGameBots, normalizeGameOptions, stopFieldDragStart } from "@docmost/editor-ext";
import { useEditable } from "../../code-run/use-editable";
import { errorText, useFriendsOverview } from "../../friends/friends-service";
import { gameInfo, type GameInfo, startOptions } from "../catalog";
import { useOptionText } from "../game-names";
import { inlineGameAtom, openGameAtom, startGame, useCreateGame, useGameAction, useMyGames } from "../games-service";
import { ONE_DEVICE } from "../place";
import { aloneOptions, botsFor, needsPeople, runningGame } from "./block-rules";
import classes from "./game-block.module.css";

const GameBlockEdit = lazy(() => import("./game-block-edit"));
const InlineGame = lazy(() => import("./inline-game"));
const GamePicker = lazy(() => import("../game-picker").then((m) => ({ default: m.GamePicker })));

type Editing = "pick" | "settings" | null;

export default function GameBlockView({ node, editor, extension, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const { t } = useTranslation();
  const shared = !!(extension.options as { shared?: boolean }).shared;
  const canEdit = useEditable(editor) && !shared;
  const [editing, setEditing] = useState<Editing>(null);
  const attrs = node.attrs as GameBlockAttributes;
  const game = gameInfo(attrs.game);
  return (
    <NodeViewWrapper className={classes.wrapper} data-drag-handle contentEditable={false} onDragStartCapture={stopFieldDragStart}>
      <div className={classes.card} data-selected={(canEdit && selected) || undefined}>
        {game ? (
          <Card
            game={game} attrs={attrs} shared={shared}
            tools={canEdit && (
              <Group gap={2} wrap="nowrap" className={classes.tools}>
                <Tool label={t("Settings")} onClick={() => setEditing("settings")}><IconSettings size={16} /></Tool>
                <Tool label={t("Choose another game")} onClick={() => setEditing("pick")}><IconReplace size={16} /></Tool>
                <Tool label={t("Delete")} onClick={() => deleteNode()}><IconTrash size={16} /></Tool>
              </Group>
            )}
          />
        ) : (
          <Group wrap="nowrap" p="md">
            <IconDeviceGamepad2 size={28} className={classes.dim} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <Text fw={600}>{attrs.label || t("Mini-game")}</Text>
              <Text size="sm" c="dimmed">{attrs.game ? t("This game is not available in this version. Please reload the page.") : canEdit ? t("Choose a game that everyone can play on this page.") : t("No game has been chosen yet.")}</Text>
            </div>
            {canEdit && <Button size="sm" onClick={() => setEditing("pick")}>{t("Choose game")}</Button>}
          </Group>
        )}
      </div>
      {editing && (
        <Suspense fallback={null}>
          <GameBlockEdit
            attrs={attrs} pick={editing === "pick"} onClose={() => setEditing(null)}
            onSave={(next) => {
              updateAttributes(next);
              setEditing(null);
            }}
          />
        </Suspense>
      )}
    </NodeViewWrapper>
  );
}

function Tool({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <Tooltip label={label} withArrow>
      <ActionIcon variant="subtle" color="gray" aria-label={label} onClick={onClick}>{children}</ActionIcon>
    </Tooltip>
  );
}

function Card({ game, attrs, shared, tools }: { game: GameInfo; attrs: GameBlockAttributes; shared: boolean; tools: React.ReactNode }) {
  const { t } = useTranslation();
  const block = useId();
  const [inline, setInline] = useAtom(inlineGameAtom);
  const playing = inline?.block === block ? inline.id : null;
  const options = startOptions(game, normalizeGameOptions(attrs.options));
  const bots = botsFor(game, normalizeGameBots(attrs.bots));
  const settings = useOptionText()(game.id, options);
  // Verschwindet der Block (andere Seite, gelöscht), ist auch das Spiel darin zu
  const last = useRef(playing);
  last.current = playing;
  useEffect(
    () => () => {
      if (last.current) setInline(null);
    },
    [setInline],
  );
  return (
    <>
      <div className={classes.head}>
        <span className={classes.icon} aria-hidden>{game.icon}</span>
        <div className={classes.about}>
          <Text fw={700} size="lg" lh={1.3}>{t(game.name)}</Text>
          <Text size="sm" c="dimmed">{t(game.about)}</Text>
          {(settings || bots > 0) && (
            <Text size="xs" c="dimmed" mt={2}>{[settings, bots > 0 && t("Computer players: {{n}}", { n: bots })].filter(Boolean).join(" · ")}</Text>
          )}
        </div>
        {tools}
      </div>
      {attrs.note && <Text size="sm" className={classes.note}>{attrs.note}</Text>}
      {playing ? (
        <Suspense fallback={<div style={{ minHeight: 240 }} />}>
          <InlineGame id={playing} onOpen={(id) => setInline({ block, id })} onClose={() => setInline(null)} />
        </Suspense>
      ) : shared ? (
        <Text size="sm" c="dimmed" className={classes.actions}>{t("Sign in to LT4-Docs to play this game.")}</Text>
      ) : (
        <Actions game={game} options={options} bots={bots} onPlay={(id) => setInline({ block, id })} />
      )}
    </>
  );
}

function Actions({ game, options, bots, onPlay }: { game: GameInfo; options: Record<string, string | number | boolean>; bots: number; onPlay: (id: string) => void }) {
  const { t } = useTranslation();
  const small = useMediaQuery("(max-width: 800px)", false, { getInitialValueInEffect: false });
  const [, openWindow] = useAtom(openGameAtom);
  const [inviting, setInviting] = useState(false);
  const mine = useMyGames(true);
  // Erlaubte Spiele einmal nachsehen, nicht alle 30 Sekunden
  const [known, setKnown] = useState(false);
  const overview = useFriendsOverview(!known) as { data?: { chat: { gamesEnabled: boolean; disabledGames: string[] } }; error?: unknown };
  const settled = !!overview.data || !!overview.error;
  useEffect(() => {
    if (settled) setKnown(true);
  }, [settled]);
  const own = aloneOptions(game, options, bots);
  const running = runningGame(mine.data?.items ?? [], game.id, own);
  const create = useCreateGame();
  const old = useGameAction(running?.id ?? "");
  const people = needsPeople(game);
  const play = (id: string) => (ONE_DEVICE || small ? openWindow(id) : onPlay(id));
  const start = useMutation({
    mutationFn: async () => {
      if (running) await old.mutateAsync({ action: "leave" });
      const res = await create.mutateAsync({ invite: [], game: game.id, options: own, bots, turnMinutes: 1440 });
      if (res.status === "open") await startGame(res.id);
      return res.id;
    },
    onSuccess: play,
  });
  const restart = () =>
    modals.openConfirmModal({
      title: t("Start a new game?"),
      children: <Text size="sm">{t("The game you have started ends and counts as it stands now.")}</Text>,
      labels: { confirm: t("Start a new game"), cancel: t("Keep playing") },
      onConfirm: () => start.mutate(),
    });

  const chat = overview.data?.chat;
  const problem = overview.error ? errorText(overview.error) : chat && (!chat.gamesEnabled || chat.disabledGames.includes(game.id)) ? (ONE_DEVICE ? "This game needs several people and only works in LT4-Docs on the web." : "This game is turned off") : null;
  if (problem) return <Text size="sm" c="dimmed" className={classes.actions}>{t(problem)}</Text>;
  return (
    <>
      <Group gap="xs" className={`${classes.actions} ${classes.noPrint}`}>
        {running && <Button leftSection={<IconPlayerPlay size={16} />} onClick={() => play(running.id)}>{t("Continue playing")}</Button>}
        {!people && (
          <Button
            variant={running ? "default" : "filled"} leftSection={running ? <IconRefresh size={16} /> : <IconPlayerPlay size={16} />}
            loading={start.isPending} disabled={!chat || mine.isLoading} onClick={running ? restart : () => start.mutate()}
          >
            {running ? t("Start over") : bots > 0 ? t("Play against the computer") : t("Play this game")}
          </Button>
        )}
        {game.players[1] > 1 && (!ONE_DEVICE || game.local) && (
          <Button variant={people ? "filled" : "default"} leftSection={<IconUsers size={16} />} disabled={!chat} onClick={() => setInviting(true)}>{t("Play with others")}</Button>
        )}
      </Group>
      {inviting && (
        <Suspense fallback={null}>
          <GamePicker opened first={game} preset={{ options, bots: 0 }} onClose={() => setInviting(false)} disabledGames={chat?.disabledGames ?? []} onCreated={() => {}} />
        </Suspense>
      )}
    </>
  );
}
