// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Spielfenster: links das Brett, rechts Mitspielende, Aktionen, Verlauf und Regeln.
import { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Accordion, ActionIcon, Avatar, Badge, Button, Center, Group, Loader, Modal, Paper, Stack, Text, Tooltip } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { IconArrowBackUp, IconArrowsMaximize, IconArrowsMinimize, IconLayoutSidebarRight } from "@tabler/icons-react";
import { modals } from "@mantine/modals";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { CustomAvatar } from "@/components/ui/custom-avatar";
import { userAtom } from "@/features/user/atoms/current-user-atom.ts";
import { formattedDate } from "@/lib/time.ts";
import { errorText } from "../friends/friends-service";
import { PageLobby } from "./block/page-lobby";
import { AudioControl } from "./audio-control";
import { BoardProps } from "./board-types";
import { gameInfo, isIdle } from "./catalog";
import { useFullScreen } from "./full-screen";
import { GamePicker } from "./game-picker";
import { GameMusicPlayer, useHasMusic } from "./game-music-player";
import { useStateSounds } from "./game-sound";
import { IGame, IGameState, isShared, useCreateGame, useGame, useGameAction, useMove, useOpenPageGame, useUndo } from "./games-service";
import { useGameLabel, useOptionText, useResultText, useSeatName } from "./game-names";
import { HandOver, LogEntry, LogLine } from "./hand-over";
import { endsByHand, useGameShelf } from "./library";
import { SeatDot } from "./parts";
import { guestPlace } from "./place";
import { RULES } from "./rules";
import { CheckersBoard, ChessBoard, Connect4Board, MillBoard, TicTacToeBoard } from "./boards/classic-boards";
import { BackgammonBoard, BarricadeBoard, LudoBoard } from "./boards/race-boards";
import { BattleshipBoard, ConquestBoard, PairsBoard, PoolBoard } from "./boards/table-boards";
import { ColorsBoard, ElevensBoard, PokerBoard, SolitaireBoard, StacksBoard, StagesBoard } from "./boards/card-boards";
import { CategoriesBoard, HangmanBoard, SudokuBoard } from "./boards/word-boards";
import { BitBattleBoard, BlocksBoard, MinesBoard } from "./boards/arcade-boards";
import { EstateBoard } from "./boards/estate-board";
import { PinballBoard } from "./boards/pinball-board";
import { SnakeBoard } from "./boards/snake-board";
import { BricksBoard } from "./boards/bricks-board";
import { CablesBoard } from "./boards/cables-board";
import { DrawingBoard } from "./boards/drawing-board";
import { QuizBoard } from "./boards/quiz-board";
import { MergeBoard } from "./boards/merge-board";
import { CratesBoard } from "./boards/crates-board";
import { CodebreakerBoard } from "./boards/codebreaker-board";
import { DiceBoard } from "./boards/dice-board";
import { DotsBoard, ReversiBoard } from "./boards/area-boards";
import { GolfBoard } from "./boards/golf-board";
import { PortsBoard, SubnetsBoard } from "./boards/network-boards";
import { TypingBoard } from "./boards/typing-board";
import { BlackjackBoard } from "./boards/blackjack-board";
import { CratersBoard } from "./boards/craters-board";
import { GapsBoard } from "./boards/gaps-board";
import { WaterBoard } from "./boards/water-board";
import { LandBoard } from "./boards/land-board";
import { DefenseBoard } from "./boards/defense-board";
import { BubblesBoard } from "./boards/bubbles-board";
import { CipherBoard } from "./boards/cipher-board";
import { PlanetsBoard } from "./boards/planets-board";
import { ClickerBoard } from "./boards/clicker-board";
import { DataworksBoard } from "./boards/dataworks-board";
import { formatBig } from "./big-number";
import { TycoonBoard } from "./boards/tycoon-board";
import { RedPhoneBoard } from "./boards/redphone-board";
import { OutbreakBoard } from "./boards/outbreak-board";
import { SweepBoard } from "./boards/sweep-board";
import { DashBoard } from "./boards/dash-board";
import { MarchBoard } from "./boards/march-board";
import { RunesBoard } from "./boards/runes-board";
import { ScrapBoard } from "./boards/scrap-board";
import { ScratchBoard } from "./boards/scratch-board";
import { VaultBoard } from "./boards/vault-board";
import { PatternsBoard } from "./boards/patterns-board";
import { HeapBoard } from "./boards/heap-board";
import { ColdAisleBoard } from "./boards/coldaisle-board";
import { FirewallBoard } from "./boards/firewall-board";
import { PostBoard } from "./boards/post-board";
import { StarwatchBoard } from "./boards/starwatch-board";
import { DuelBoard } from "./boards/duel-board";
import { FeudBoard } from "./boards/feud-board";
import { EndlessBoard } from "./endless-board";
import { useAllowedGames } from "./use-allowed-games";
import { useMoney } from "./use-money";
import classes from "./games.module.css";

const BOARDS: Record<string, (p: BoardProps) => ReactNode> = {
  chess: ChessBoard, checkers: CheckersBoard, mill: MillBoard, connect4: Connect4Board, tictactoe: TicTacToeBoard,
  backgammon: BackgammonBoard, ludo: LudoBoard, barricade: BarricadeBoard,
  conquest: ConquestBoard, pool: PoolBoard, battleship: BattleshipBoard, pairs: PairsBoard,
  poker: PokerBoard, colors: ColorsBoard, stacks: StacksBoard, stages: StagesBoard, elevens: ElevensBoard, solitaire: SolitaireBoard,
  categories: CategoriesBoard, hangman: HangmanBoard, sudoku: SudokuBoard,
  estate: EstateBoard, mines: MinesBoard, pinball: PinballBoard, blocks: BlocksBoard, bitbattle: BitBattleBoard,
  drawing: DrawingBoard, snake: SnakeBoard, bricks: BricksBoard, quizduel: QuizBoard, cables: CablesBoard,
  merge: MergeBoard, crates: CratesBoard, codebreaker: CodebreakerBoard, fivedice: DiceBoard, reversi: ReversiBoard, dots: DotsBoard,
  golf: GolfBoard, subnets: SubnetsBoard, ports: PortsBoard, typing: TypingBoard,
  blackjack: BlackjackBoard, craters: CratersBoard, gaps: GapsBoard, water: WaterBoard, land: LandBoard, defense: DefenseBoard, bubbles: BubblesBoard, cipher: CipherBoard, planets: PlanetsBoard, clicker: ClickerBoard, dataworks: DataworksBoard, tycoon: TycoonBoard, redphone: RedPhoneBoard, outbreak: OutbreakBoard, sweep: SweepBoard, march: MarchBoard, runes: RunesBoard, scrap: ScrapBoard, scratch: ScratchBoard, patterns: PatternsBoard, heap: HeapBoard, vault: VaultBoard, coldaisle: ColdAisleBoard, firewall: FirewallBoard, post: PostBoard, starwatch: StarwatchBoard, dash: DashBoard, duel: DuelBoard, feud: FeudBoard,
};

/** Punkte als große Zahl mit Kürzel */
const BIG_SCORES = ["clicker", "dataworks", "scratch", "vault"];
/** Mit „Gemeinsam“ teilen sich alle einen Stand, er läuft ohne die gehende Person weiter */
const TOGETHER = ["patterns", "heap", "vault", "coldaisle"];
/** Rückfrage beim Aufgeben: diese Spiele laufen sonst einfach weiter */
const CLOSE_TEXT: Record<string, string> = {
  clicker: "Your factory closes for good and counts as it stands now. To take a break, simply close the window.",
  patterns: "Your factory closes for good and counts as it stands now. To take a break, simply close the window.",
  coldaisle: "Your data center closes for good and counts as it stands now. To take a break, simply close the window.",
  dataworks: "Your data center closes for good and counts as it stands now. To take a break, simply close the window.",
  scratch: "Your kiosk closes for good and counts as it stands now. To take a break, simply close the window.",
  heap: "Your hall closes for good and counts as it stands now. To take a break, simply close the window.",
  vault: "Your vault closes for good and counts as it stands now. To take a break, simply close the window.",
  dash: "Your runs end for good and count as they are now. To take a break, simply close the window.",
  sweep: "Your drives close for good and count as they are now. To take a break, simply close the window.",
};

export default function GameWindow({ id, onOpen, onClose }: { id: string; onOpen: (id: string) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const query = useGame(id);
  const small = useMediaQuery("(max-width: 800px)");
  // Solange das Tonmenü oder die Spielauswahl offen ist, schließt Escape nur diese
  const [menu, setMenu] = useState(false);
  const [picking, setPicking] = useState(false);
  const status = query.data?.game.status;
  const chat = useAllowedGames(status === "finished" || status === "cancelled").data;
  const music = useHasMusic();
  const fit = gameInfo(query.data?.game.game ?? "")?.full;
  // Beim Wechsel zum nächsten Spiel bleibt das Vollbild an, solange es noch lädt
  const { full, toggle } = useFullScreen(!query.data || !!fit, !menu && !picking);
  // Breite Spiele starten im Vollbild ohne die rechte Spalte, bei hohen Brettern ist daneben ohnehin Platz
  const [side, setSide] = useState<boolean | null>(null);
  const showSide = !full || (side ?? (fit === "tall" && !small));
  const label = useGameLabel()(query.data?.game.game ?? "");
  const me = useAtomValue(userAtom);
  // Allein ohne Chat gespielt: Fürs nächste Spiel lassen sich wieder Freunde auswählen
  const last = query.data?.game;
  const alone = !!last?.round && !last.invited.length && last.seats.every((s) => !s.userId || s.userId === me?.id);
  // Nur "fade": eine Verschiebung (transform) würde den Mini-Player an das Fenster statt an den Bildschirm heften
  return (
    <Modal.Root transitionProps={{ transition: "fade" }} opened onClose={onClose} size={1120} yOffset="2dvh" fullScreen={small || full} zIndex={350} closeOnClickOutside={false} closeOnEscape={!menu && !picking && !full}>
      <Modal.Overlay />
      <Modal.Content data-game-full={full || undefined} className={full ? `${classes.full} ${music ? classes.withPlayer : ""}` : undefined}>
        <Modal.Header className={full ? classes.fullHeader : undefined}>
          <Modal.Title fw={600}>{query.data ? `${label.icon} ${label.name}` : t("Game")}</Modal.Title>
          <Group gap={4} wrap="nowrap" ml="auto">
            {query.data && <AudioControl game={query.data.game.game} opened={menu} setOpened={setMenu} />}
            {full && <HeaderButton label={showSide ? t("Hide players and rules") : t("Show players and rules")} pressed={showSide} onClick={() => setSide(!showSide)}><IconLayoutSidebarRight size={18} /></HeaderButton>}
            {fit && <HeaderButton label={full ? t("Exit full screen (Esc)") : t("Full screen")} pressed={full} onClick={toggle}>{full ? <IconArrowsMinimize size={18} /> : <IconArrowsMaximize size={18} />}</HeaderButton>}
            <Modal.CloseButton aria-label={t("Close")} />
          </Group>
        </Modal.Header>
        <Modal.Body className={music ? classes.withPlayer : undefined}>
          {query.data ? (
            <GameContent key={id} side={showSide} state={query.data} fetchedAt={query.dataUpdatedAt} onOpen={onOpen} onClose={onClose} onPick={chat?.gamesEnabled && !guestPlace() && !query.data.game.page ? () => setPicking(true) : undefined} />
          ) : (
            <Center mih={200}>{query.isError ? <Text c="red">{t(errorText(query.error))}</Text> : <Loader />}</Center>
          )}
        </Modal.Body>
        {music && <GameMusicPlayer />}
      </Modal.Content>
      {query.data && (
        <GamePicker
          opened={picking} onClose={() => setPicking(false)} conversationId={alone ? undefined : query.data.game.conversationId} round={query.data.game.round}
          disabledGames={chat?.disabledGames ?? []} onCreated={() => {}}
        />
      )}
    </Modal.Root>
  );
}

/** Gibt den Fokus gleich zurück, sonst löst die Leertaste im Spiel den Knopf noch einmal aus */
function HeaderButton({ label, pressed, onClick, children }: { label: string; pressed: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Tooltip label={label} withArrow zIndex={450}>
      <ActionIcon variant="subtle" color="gray" aria-label={label} aria-pressed={pressed} onClick={(e) => { e.currentTarget.blur(); onClick(); }}>{children}</ActionIcon>
    </Tooltip>
  );
}

/** Spiel ohne Fenster drumherum, auch für den Block auf Seiten (block/inline-game.tsx) */
export function GameContent({ state, side, fetchedAt, onOpen, onClose, onPick }: { state: IGameState; side: boolean; fetchedAt: number; onOpen: (id: string) => void; onClose: () => void; onPick?: () => void }) {
  const { t, i18n } = useTranslation();
  const { game, seat, view } = state;
  useStateSounds(state);
  const { played } = useGameShelf();
  const joined = seat !== null && (game.status === "open" || game.status === "running");
  useEffect(() => {
    if (joined) played(game.game);
    // nur beim Öffnen oder Mitspielen merken
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.id, joined]);
  const account = useAtomValue(userAtom)?.id;
  // Gäste haben kein Konto: Sie erkennt man an ihrem Platz
  const meId = seat !== null ? (game.seats[seat].userId ?? account) : account;
  const nameOf = useSeatName(game);
  const move = useMove(game.id);
  const action = useGameAction(game.id);
  const undo = useUndo(game.id);
  const canUndo = (state.undo ?? 0) > 0 && (game.status === "running" || game.status === "finished") && !undo.isPending && !move.isPending;
  const undoRef = useRef(() => {});
  undoRef.current = () => canUndo && undo.mutate();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "z" || !(e.ctrlKey || e.metaKey) || e.shiftKey || /^(INPUT|TEXTAREA)$/.test((e.target as HTMLElement)?.tagName ?? "")) return;
      e.preventDefault();
      if (!e.repeat) undoRef.current();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const clockOffset = useMemo(() => state.now - fetchedAt, [state.now, fetchedAt]);
  const Board = BOARDS[game.game];
  const playing = seat !== null && !game.seats[seat].left;
  const myTurn = playing && game.status === "running" && game.active.includes(seat);
  const german = !!i18n.language?.startsWith("de");
  const rules = RULES[game.game]?.[german ? "de" : "en"] ?? [];
  const optionText = useOptionText()(game.game, game.game === "clicker" && game.status !== "open" ? { ...game.options, guard: undefined } : game.options);

  const together = TOGETHER.includes(game.game) && game.options.mode === "coop";
  const endless = endsByHand(gameInfo(game.game), game.options);
  const closeText = endless ? "Your result so far counts. To take a break, simply close the window." : together && game.seats.length > 1 ? undefined : CLOSE_TEXT[game.game];
  const giveUp = () =>
    modals.openConfirmModal({
      title: endless ? t("End the endless mode?") : t("Give up this game?"),
      ...(closeText ? { children: <Text size="sm">{t(closeText)}</Text> } : {}),
      labels: { confirm: endless ? t("End game") : t("Give up"), cancel: t("Keep playing") },
      confirmProps: { color: "red" },
      zIndex: 450,
      onConfirm: () => action.mutate({ action: "leave" }),
    });
  const solo = gameInfo(game.game)?.players[0] === 1 && !gameInfo(game.game)?.bots;
  const shared = isShared(game);
  // Verdeckte Karten am gemeinsamen Gerät: Erst wer dran ist, deckt sie auf. In der Pause zwischen zwei Runden sehen alle zu.
  const [lookedBy, setLookedBy] = useState<number | null>(null);
  const secret = shared && gameInfo(game.game)?.local === "hidden" && game.status === "running";
  const between = !!view?.pause;
  useEffect(() => {
    if (secret && between) setLookedBy(null);
  }, [secret, between]);
  const covered = secret && !between && seat !== null && seat !== lookedBy;
  const canGiveUp = playing && !covered && (!shared || myTurn) && game.status === "running" && (!solo || myTurn || (!["clicker", "dataworks", "scratch", "patterns", "scrap", "heap", "vault", "coldaisle"].includes(game.game) && !!gameInfo(game.game)?.saves));

  return (
    <div className={classes.layout}>
      <div className={classes.board}>
        <Stack gap="sm">
          <Status state={state} meId={meId} myTurn={myTurn} nameOf={nameOf} onOpen={onOpen} onPick={onPick} />
          {game.status === "open" || !view ? (
            <Lobby game={game} seat={seat} meId={meId} onClose={onClose} />
          ) : covered ? (
            <HandOver game={game} log={view.log ?? []} name={nameOf(seat)} nameOf={nameOf} onShow={() => setLookedBy(seat)} />
          ) : Board ? (
            <PlayBoard
              Board={Board}
              view={view} game={game} seat={seat} myTurn={myTurn} busy={move.isPending} nameOf={nameOf} clockOffset={clockOffset}
              move={(m) => move.mutate(m)}
            />
          ) : (
            <Text c="dimmed">{t("This game is not available in this version. Please reload the page.")}</Text>
          )}
        </Stack>
      </div>
      <Stack gap="sm" className={classes.side} data-hidden={!side || undefined}>
        <Players state={state} nameOf={nameOf} />
        {seat !== null && game.seats[seat].away && game.status === "running" && (
          <Button size="xs" loading={action.isPending} onClick={() => action.mutate({ action: "come-back" })}>{t("I am back, let me play")}</Button>
        )}
        {typeof state.undo === "number" && game.status !== "open" && (
          <Tooltip label={shared ? t("Takes back the last move and the computer moves after it (Ctrl+Z)") : t("Takes back your last move and the computer moves after it (Ctrl+Z)")} withArrow multiline maw={260} zIndex={450}>
            <Button size="xs" variant="default" leftSection={<IconArrowBackUp size={16} />} disabled={!canUndo} loading={undo.isPending} onClick={() => undo.mutate()}>{t("Undo")}</Button>
          </Tooltip>
        )}
        {canGiveUp && <Button size="xs" variant="subtle" color="red" onClick={giveUp}>{endless ? t("End endless mode") : t("Give up")}</Button>}
        {optionText && <Text size="xs" c="dimmed">{optionText}</Text>}
        <Accordion multiple defaultValue={["log"]} variant="separated" chevronPosition="right" styles={{ control: { padding: "0 10px" }, label: { padding: "8px 0" }, content: { padding: "0 10px 10px" } }}>
          {view?.log?.length > 0 && (
            <Accordion.Item value="log">
              <Accordion.Control><Text size="sm" fw={600}>{t("History")}</Text></Accordion.Control>
              <Accordion.Panel>
                <Stack gap={2} className={classes.log}>
                  {[...view.log].reverse().map((e: LogEntry, i: number) => (
                    <LogLine key={view.log.length - i} entry={e} game={game.game} nameOf={nameOf} />
                  ))}
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>
          )}
          <Accordion.Item value="rules">
            <Accordion.Control><Text size="sm" fw={600}>{t("Game rules")}</Text></Accordion.Control>
            <Accordion.Panel>
              <Stack gap={6}>{endless && <Text size="xs" fw={600}>♾️ {t("Endless mode: it goes on until you end it yourself. Then your result counts.")}</Text>}{rules.map((r) => <Text key={r} size="xs">{r}</Text>)}</Stack>
            </Accordion.Panel>
          </Accordion.Item>
        </Accordion>
      </Stack>
    </div>
  );
}

function PlayBoard({ Board, ...p }: BoardProps & { Board: (p: BoardProps) => ReactNode }) {
  return p.view.endless ? <EndlessBoard Board={Board} {...p} /> : <Board {...p} />;
}

function Status({ state, meId, myTurn, nameOf, onOpen, onPick }: {
  state: IGameState; meId?: string; myTurn: boolean; nameOf: (s: number) => string; onOpen: (id: string) => void; onPick?: () => void;
}) {
  const { t } = useTranslation();
  const { game, seat, view } = state;
  const result = useResultText(game, meId);
  const create = useCreateGame();
  const openPage = useOpenPageGame(game.page ?? { pageId: "", blockId: "" });
  if (game.status === "finished" || game.status === "cancelled") {
    const again = () => {
      const bots = game.seats.filter((s) => s.bot).length;
      if (game.page) return openPage.mutate({ game: game.game, options: game.options, bots }, { onSuccess: (r) => r.game && onOpen(r.game.id) });
      create.mutate(
        {
          conversationId: game.conversationId, game: game.game, options: game.options, turnMinutes: game.turnMinutes,
          bots,
          ...(isShared(game) ? { local: game.seats.flatMap((s) => (s.local === null ? [] : [s.local])) } : {}),
        },
        { onSuccess: ({ id }) => onOpen(id) },
      );
    };
    return (
      <Paper withBorder p="sm" radius="md">
        <Group justify="space-between">
          <div>
            <Text fw={700} size="lg">{game.result?.winners.length ? "🏆 " : ""}{result}</Text>
            {game.result?.reason && <Text size="sm" c="dimmed">{t(game.result.reason)}</Text>}
          </div>
          {seat !== null && (
            <Group gap="xs">
              <Button size="xs" loading={create.isPending || openPage.isPending} onClick={again}>{t("Play once more")}</Button>
              {onPick && <Button size="xs" variant="default" onClick={onPick}>{t("Play something else?")}</Button>}
            </Group>
          )}
        </Group>
      </Paper>
    );
  }
  if (game.status === "open") return null;
  const names = game.active.map(nameOf);
  const side = seat !== null ? gameInfo(game.game)?.sides?.[seat] : undefined;
  return (
    <Text ta="center" fw={600} c={myTurn ? "orange" : "dimmed"} aria-live="polite">
      {myTurn
        ? isShared(game) && !view?.pause ? t("{{name}} has to move", { name: `${nameOf(seat!)}${side ? ` (${t(side)})` : ""}` })
        : game.active.length > 1 || game.seats.length === 1 ? t("Go ahead!") : t("It is your turn")
        : names.length > 2 ? t("Waiting for {{n}} players", { n: names.length }) : t("Waiting for {{name}}", { name: names.join(", ") })}
    </Text>
  );
}

function Lobby({ game, seat, meId, onClose }: { game: IGame; seat: number | null; meId?: string; onClose: () => void }) {
  const { t } = useTranslation();
  const action = useGameAction(game.id);
  const mine = game.createdBy === meId;
  if (game.status !== "open") return null;
  if (game.page) return <Paper withBorder p="lg" radius="md"><PageLobby game={game} seat={seat} /></Paper>;
  const missing = game.min - game.seats.length;
  return (
    <Paper withBorder p="xl" radius="md">
      <Stack align="center" gap="md">
        <Text fw={600}>{t("{{n}} of max. {{max}} players", { n: game.seats.length, max: game.max })}</Text>
        {game.invited.length > 0 && (
          <Text size="sm" ta="center">{t("Invited: {{names}}", { names: game.invited.map((p) => p.name ?? t("Former member")).join(", ") })}</Text>
        )}
        <Text size="sm" c="dimmed" ta="center">
          {game.round && missing > 0
            ? game.invited.length ? t("Waiting for others to join.") : t("Nobody is invited anymore. Withdraw the invitation and start a new game.")
            : missing > 0
            ? t("The invitation is in the chat. Waiting for others to join.")
            : mine ? t("You can start now or wait for more people.") : t("Waiting for the start.")}
        </Text>
        <Group>
          {seat === null && game.seats.length < game.max && <Button loading={action.isPending} onClick={() => action.mutate({ action: "join" })}>{t("Join game")}</Button>}
          {seat === null && game.round && (
            <Button variant="default" loading={action.isPending} onClick={() => action.mutate({ action: "decline" }, { onSuccess: onClose })}>{t("Decline")}</Button>
          )}
          {mine && <Button disabled={missing > 0} loading={action.isPending} onClick={() => action.mutate({ action: "start" })}>{t("Start game")}</Button>}
          {seat !== null && (
            <Button variant="default" loading={action.isPending} onClick={() => action.mutate({ action: "leave" })}>{mine ? t("Withdraw invitation") : t("Leave")}</Button>
          )}
        </Group>
      </Stack>
    </Paper>
  );
}

function Players({ state, nameOf }: { state: IGameState; nameOf: (s: number) => string }) {
  const { t, i18n } = useTranslation();
  const { game, seat, now } = state;
  const action = useGameAction(game.id);
  const until = new Date(game.turnAt).getTime() + game.turnMinutes * 60_000;
  const money = useMoney();
  return (
    <Stack gap={2}>
      <Text size="xs" fw={700} tt="uppercase" c="dimmed">{t("Players")}</Text>
      {game.seats.map((s, i) => {
        const turn = game.status === "running" && game.active.includes(i);
        const canReplace = turn && seat !== null && i !== seat && !game.seats[seat].left && !s.bot && !s.away && !s.left && !(isIdle(game.game) && (game.options.end === "never" || (TOGETHER.includes(game.game) && game.options.mode === "coop")));
        const winner = game.result?.winners.includes(i);
        return (
          <div key={i} className={`${classes.playerRow} ${turn ? classes.playerTurn : ""}`}>
            <Group gap={8} wrap="nowrap">
              <SeatDot seat={i} size={18} />
              {s.bot ? <Avatar size={24} radius="xl">🤖</Avatar> : <CustomAvatar size={24} radius="xl" name={s.local === null ? (s.name ?? "?") : nameOf(i)} avatarUrl={s.avatarUrl ?? undefined} />}
              <Text size="sm" truncate style={{ flex: 1 }} td={s.left ? "line-through" : undefined} fw={i === seat ? 700 : 400}>{nameOf(i)}</Text>
              {winner && <span role="img" aria-label={t("Winner")}>🏆</span>}
              {game.result?.scores && <Badge size="sm" variant="light" color="gray" tt="none">{BIG_SCORES.includes(game.game) ? formatBig(game.result.scores[i], i18n.language) : ["tycoon", "scrap"].includes(game.game) ? money(game.result.scores[i]) : game.result.scores[i]}</Badge>}
            </Group>
            {(s.left || s.away) && game.status === "running" && <Text size="xs" c="dimmed">{t("The computer plays for this person.")}</Text>}
            {canReplace && (
              <Tooltip label={t("Possible from {{time}}", { time: formattedDate(new Date(until)) })} disabled={now >= until} withArrow zIndex={450}>
                <div>
                  <Button size="compact-xs" variant="subtle" disabled={now < until} loading={action.isPending} onClick={() => action.mutate({ action: "replace", seat: i })}>
                    {t("Let the computer play")}
                  </Button>
                </div>
              </Tooltip>
            )}
          </div>
        );
      })}
    </Stack>
  );
}
