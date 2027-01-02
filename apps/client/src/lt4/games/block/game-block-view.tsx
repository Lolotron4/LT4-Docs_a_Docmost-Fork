// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Spiel-Block auf Seiten: Karte mit Spiel, Einstellungen und Hinweis. „Lokal“ spielt jede Person für sich,
 * „Zusammen“ alle auf der Seite dieselbe Partie (page-game.tsx). Gäste geteilter Seiten spielen ohne Konto mit: ihr
 * eigenes Spiel läuft im Browser, das gemeinsame auf dem Server. Auf Wunsch suchen Lesende das Spiel selbst aus.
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
import { type GameBlockAttributes, normalizeGameBlockAttrs, normalizeGameOptions, stopFieldDragStart } from "@docmost/editor-ext";
import { useEditable } from "../../code-run/use-editable";
import { errorText } from "../../friends/friends-service";
import { gameInfo, type GameInfo, type GameOptions, startOptions } from "../catalog";
import { useOptionText } from "../game-names";
import { inlineGameAtom, openGameAtom, startGame, useCreateGame, useGameAction, useMyGames } from "../games-service";
import { ONE_DEVICE, oneDevice } from "../place";
import { type AllowedGames, useAllowedGames } from "../use-allowed-games";
import { aloneOptions, botsFor, canTogether, needsPeople, runningGame } from "./block-rules";
import { PageGame } from "./page-game";
import classes from "./game-block.module.css";

const GameBlockEdit = lazy(() => import("./game-block-edit"));
const InlineGame = lazy(() => import("./inline-game"));
const GamePicker = lazy(() => import("../game-picker").then((m) => ({ default: m.GamePicker })));

type Editing = "pick" | "settings" | null;

export default function GameBlockView({ node, editor, extension, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const { t } = useTranslation();
  const { shared, sharePageId } = extension.options as { shared?: boolean; sharePageId?: string | null };
  const canEdit = useEditable(editor) && !shared;
  const [editing, setEditing] = useState<Editing>(null);
  const attrs = normalizeGameBlockAttrs(node.attrs);
  const game = gameInfo(attrs.game);
  const storage = editor.storage as { pageId?: string };
  const pageId = (shared ? sharePageId : storage.pageId) ?? null;
  const known = !!game || (attrs.choose && !attrs.game);
  return (
    <NodeViewWrapper className={classes.wrapper} data-drag-handle contentEditable={false} onDragStartCapture={stopFieldDragStart}>
      <div className={classes.card} data-selected={(canEdit && selected) || undefined}>
        {known ? (
          <Card
            suggested={game ?? null} attrs={attrs} pageId={pageId}
            tools={canEdit && (
              <Group gap={2} wrap="nowrap" className={classes.tools}>
                <Tool label={t("Settings")} onClick={() => setEditing("settings")}><IconSettings size={16} /></Tool>
                <Tool label={game ? t("Choose another game") : t("Choose game")} onClick={() => setEditing("pick")}><IconReplace size={16} /></Tool>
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
              // Die Kennung kann inzwischen vergeben sein (Blöcke von früher bekommen sie beim ersten Bearbeiten)
              updateAttributes({ ...next, blockId: node.attrs.blockId });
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

/** Spiel, das diese Person in diesem Block ausgesucht hat. Es bleibt im Browser, auch bei Personen mit Konto. */
function useOwnChoice(key: string, allowed: boolean) {
  const name = `lt4-game-choice:${key}`;
  const [choice, setChoice] = useState<GameBlockAttributes | null>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(name) ?? "null");
      return raw && gameInfo(raw.game) ? normalizeGameBlockAttrs(raw) : null;
    } catch {
      return null;
    }
  });
  const choose = (next: GameBlockAttributes) => {
    setChoice(next);
    try {
      localStorage.setItem(name, JSON.stringify({ game: next.game, options: next.options, bots: next.bots }));
    } catch {
      // Ablage gesperrt: gilt bis zum Neuladen
    }
  };
  return [allowed ? choice : null, choose] as const;
}

function Card({ suggested, attrs, pageId, tools }: { suggested: GameInfo | null; attrs: GameBlockAttributes; pageId: string | null; tools: React.ReactNode }) {
  const { t } = useTranslation();
  const block = useId();
  const small = useMediaQuery("(max-width: 800px)", false, { getInitialValueInEffect: false });
  const [inline, setInline] = useAtom(inlineGameAtom);
  const [, openWindow] = useAtom(openGameAtom);
  const [choosing, setChoosing] = useState(false);
  const playing = inline?.block === block ? inline.id : null;
  const wanted = attrs.mode === "together" && (attrs.choose || canTogether(suggested));
  // Zusammen braucht den Server und die Seite: nicht in der App und nicht in veröffentlichten Bereichen
  const together = wanted && !ONE_DEVICE && !!pageId && !!attrs.blockId;
  const [own, setOwn] = useOwnChoice(attrs.blockId || pageId || "", attrs.choose);
  const ownGame = own && (!together || canTogether(gameInfo(own.game))) ? own : null;
  const source = ownGame ?? attrs;
  const game = ownGame ? gameInfo(ownGame.game)! : suggested;
  const options = game ? startOptions(game, normalizeGameOptions(source.options)) : {};
  const bots = !game ? 0 : together ? (game.bots ? Math.min(source.bots, game.players[1] - 1) : 0) : botsFor(game, source.bots);
  const settings = useOptionText()(game?.id ?? "", options);
  // Erlaubte Spiele einmal nachsehen, nicht alle 30 Sekunden
  const [known, setKnown] = useState(false);
  const allowed = useAllowedGames(!known);
  const settled = !!allowed.data || !!allowed.error;
  useEffect(() => {
    if (settled) setKnown(true);
  }, [settled]);
  // Verschwindet der Block (andere Seite, gelöscht), ist auch das Spiel darin zu
  const last = useRef(playing);
  last.current = playing;
  useEffect(
    () => () => {
      if (last.current) setInline(null);
    },
    [setInline],
  );
  const play = (id: string) => (ONE_DEVICE || small ? openWindow(id) : setInline({ block, id }));
  const off = allowed.data && !allowed.data.gamesEnabled;
  const chooseButton = attrs.choose && !off && (
    <Button variant={game ? "default" : "filled"} leftSection={<IconReplace size={16} />} disabled={!allowed.data} onClick={() => setChoosing(true)}>{game ? t("Choose another game") : t("Choose game")}</Button>
  );
  return (
    <>
      <div className={classes.head}>
        <span className={classes.icon} aria-hidden>{game?.icon ?? "🎮"}</span>
        <div className={classes.about}>
          <Text fw={700} size="lg" lh={1.3}>{game ? t(game.name) : t("Mini-game")}</Text>
          <Text size="sm" c="dimmed">{game ? t(game.about) : t("Choose the game you would like to play.")}</Text>
          {(settings || bots > 0) && (
            <Text size="xs" c="dimmed" mt={2}>{[settings, bots > 0 && t("Computer players: {{n}}", { n: bots })].filter(Boolean).join(" · ")}</Text>
          )}
          {wanted && (
            <Text size="xs" c="dimmed" mt={2}>
              👥 {together ? t("Together: everyone on this page plays the same game") : ONE_DEVICE ? t("Playing together only works in LT4-Docs on the web. Here you play your own game.") : t("Playing together works on pages shared by link or with an account. Here you play your own game.")}
            </Text>
          )}
        </div>
        {tools}
      </div>
      {attrs.note && <Text size="sm" className={classes.note}>{attrs.note}</Text>}
      {allowed.error || off ? (
        <Text size="sm" c="dimmed" className={classes.actions}>{t(allowed.error ? errorText(allowed.error) : "This game is turned off")}</Text>
      ) : together ? (
        <PageGame
          at={{ pageId, blockId: attrs.blockId }} game={game} options={options} bots={bots} playing={playing} turnedOff={allowed.data?.turnedOff ?? []}
          choose={chooseButton} onPlay={play} onStop={() => setInline(null)}
        />
      ) : playing ? null : game ? (
        <Actions game={game} options={options} bots={bots} allowed={allowed.data} choose={chooseButton} onPlay={play} />
      ) : (
        <div className={`${classes.actions} ${classes.noPrint}`}>{chooseButton}</div>
      )}
      {playing && (
        <Suspense fallback={<div style={{ minHeight: 240 }} />}>
          <InlineGame id={playing} onOpen={(id) => setInline({ block, id })} onClose={() => setInline(null)} />
        </Suspense>
      )}
      {choosing && (
        <Suspense fallback={null}>
          <GameBlockEdit
            reader pick attrs={{ ...attrs, game: source.game, options: source.options, bots: source.bots, mode: together ? "together" : "local" }} onClose={() => setChoosing(false)}
            onSave={(next) => {
              setOwn(next);
              setChoosing(false);
            }}
          />
        </Suspense>
      )}
    </>
  );
}

/** Jede Person spielt für sich */
function Actions({ game, options, bots, allowed, choose, onPlay }: {
  game: GameInfo; options: GameOptions; bots: number; allowed?: AllowedGames; choose: React.ReactNode; onPlay: (id: string) => void;
}) {
  const { t } = useTranslation();
  const [inviting, setInviting] = useState(false);
  const mine = useMyGames(true);
  const own = aloneOptions(game, options, bots);
  const running = runningGame(mine.data?.items ?? [], game.id, own);
  const create = useCreateGame();
  const old = useGameAction(running?.id ?? "");
  const people = needsPeople(game);
  const start = useMutation({
    mutationFn: async () => {
      if (running) await old.mutateAsync({ action: "leave" });
      const res = await create.mutateAsync({ invite: [], game: game.id, options: own, bots, turnMinutes: 1440 });
      if (res.status === "open") await startGame(res.id);
      return res.id;
    },
    onSuccess: onPlay,
  });
  const restart = () =>
    modals.openConfirmModal({
      title: t("Start a new game?"),
      children: <Text size="sm">{t("The game you have started ends and counts as it stands now.")}</Text>,
      labels: { confirm: t("Start a new game"), cancel: t("Keep playing") },
      onConfirm: () => start.mutate(),
    });

  const alone = oneDevice();
  if (allowed?.disabledGames.includes(game.id)) {
    const why = allowed.turnedOff.includes(game.id) && !ONE_DEVICE ? "This game is turned off" : ONE_DEVICE ? "This game needs several people and only works in LT4-Docs on the web." : "This game needs several people. Sign in to LT4-Docs to play it with friends.";
    return (
      <div className={classes.actions}>
        <Text size="sm" c="dimmed" mb={choose ? "xs" : 0}>{t(why)}</Text>
        {choose}
      </div>
    );
  }
  return (
    <>
      <Group gap="xs" className={`${classes.actions} ${classes.noPrint}`}>
        {running && <Button leftSection={<IconPlayerPlay size={16} />} onClick={() => onPlay(running.id)}>{t("Continue playing")}</Button>}
        {!people && (
          <Button
            variant={running ? "default" : "filled"} leftSection={running ? <IconRefresh size={16} /> : <IconPlayerPlay size={16} />}
            loading={start.isPending} disabled={!allowed || mine.isLoading} onClick={running ? restart : () => start.mutate()}
          >
            {running ? t("Start over") : bots > 0 ? t("Play against the computer") : t("Play this game")}
          </Button>
        )}
        {game.players[1] > 1 && (!alone || game.local) && (
          <Button variant={people ? "filled" : "default"} leftSection={<IconUsers size={16} />} disabled={!allowed} onClick={() => setInviting(true)}>{t("Play with others")}</Button>
        )}
        {choose}
      </Group>
      {inviting && (
        <Suspense fallback={null}>
          <GamePicker opened first={game} preset={{ options, bots: 0 }} onClose={() => setInviting(false)} disabledGames={allowed?.disabledGames ?? []} onCreated={() => {}} />
        </Suspense>
      )}
    </>
  );
}
