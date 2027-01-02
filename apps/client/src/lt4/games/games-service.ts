// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Mini-Games im Chat: Typen und Abfragen. Regeln und Spielstand liegen auf dem Server.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { atom, PrimitiveAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { errorText, FRIENDS_SUMMARY_KEY } from "../friends/friends-service";
import { savedLooks } from "./chess-looks";
import { guestPlace } from "./place";
import { gamePost as post, pagePost } from "./transport";

export interface IGameResult {
  winners: number[];
  scores?: number[];
  reason?: string;
}
export interface IGameSeat {
  userId: string | null;
  name: string | null;
  avatarUrl: string | null;
  bot: boolean;
  left: boolean;
  away: boolean;
  /** gewähltes Design der Figuren, null = Standard */
  look: string | null;
  /** Gast einer geteilten Seite, ohne Konto */
  guest?: boolean;
  /** Platz am gemeinsamen Gerät: eingegebener Name, leer = Standardname; null = gewöhnlicher Platz */
  local: string | null;
}
export interface IGame {
  id: string;
  conversationId: string;
  messageId: string | null;
  game: string;
  options: Record<string, string | number | boolean>;
  status: "open" | "running" | "finished" | "cancelled";
  min: number;
  max: number;
  seats: IGameSeat[];
  active: number[];
  seq: number;
  turnAt: string;
  turnMinutes: number;
  result: IGameResult | null;
  createdBy: string | null;
  /** aus dem Freunde-Menü gestartet, ohne Chat */
  round: boolean;
  /** nur ohne Chat: Eingeladene, die (noch) keinen Platz haben */
  invited: { userId: string; name: string | null }[];
  /** gemeinsames Spiel eines Blocks auf einer Seite */
  page?: PageKey | null;
}
export interface PageKey {
  pageId: string;
  blockId: string;
}
/** Gemeinsames Spiel eines Blocks, null = noch keines */
export interface IPageGame {
  game: IGame | null;
  meId: string;
  /** nur Gäste: zuletzt benutzter Name */
  guestName: string | null;
  /** Darf diese Person die angefangene Partie durch eine neue ersetzen? */
  replace: boolean;
  /** Zu viele warten schon: später wieder fragen */
  busy?: boolean;
}
/** Wo gespielt wird: in einem Chat oder ohne Chat mit eingeladenen Personen (leer = allein) */
export type GameTarget = { conversationId: string } | { invite: string[] };
export interface IGameState {
  game: IGame;
  /** eigener Platz, null = nur zuschauen. Am gemeinsamen Gerät der Platz, der gerade dran ist */
  seat: number | null;
  /** Uhrzeit des Servers beim Abruf */
  now: number;
  view: any;
  /** so viele eigene Züge lassen sich zurücknehmen, null = in diesem Spiel nicht möglich */
  undo?: number | null;
}

export const GAME_KEY = "lt4-game";
export const MY_GAMES_KEY = "lt4-my-games";
export const PAGE_GAME_KEY = "lt4-page-game";

/** Spielen hier mehrere Personen an einem Gerät? */
export const isShared = (game: Pick<IGame, "seats">) => game.seats.some((s) => typeof s.local === "string");

/** Geöffnetes Spielfenster (Spiel-ID). */
export const openGameAtom: PrimitiveAtom<string | null> = atom<string | null>(null) as PrimitiveAtom<string | null>;

/** Spiel, das gerade in einem Block auf der Seite läuft. Höchstens eines, damit Tasten eindeutig bleiben. */
export const inlineGameAtom: PrimitiveAtom<{ block: string; id: string } | null> = atom<{ block: string; id: string } | null>(null) as PrimitiveAtom<{ block: string; id: string } | null>;

export function useGame(id: string) {
  return useQuery({
    queryKey: [GAME_KEY, id],
    queryFn: () => post<IGameState>("get", { id }),
    refetchInterval: 30_000,
  });
}

export function useMyGames(enabled: boolean) {
  return useQuery({
    queryKey: [MY_GAMES_KEY, guestPlace() ? "guest" : "account"],
    queryFn: () => post<{ items: (IGame & { myTurn: boolean })[]; invites: IGame[] }>("mine"),
    enabled,
    refetchInterval: enabled ? 60_000 : false,
  });
}

/** Kennung der Meldung "… lädt dich zu einem Spiel ein" */
export const inviteToast = (id: string) => `lt4-game-invite-${id}`;

export const startGame = (id: string) => post("start", { id });

function useError() {
  const { t } = useTranslation();
  return (err: unknown) => notifications.show({ color: "red", message: t(errorText(err)) });
}

export function useCreateGame() {
  const onError = useError();
  return useMutation({
    mutationFn: (input: GameTarget & {
      game: string;
      options: Record<string, unknown>;
      bots: number;
      turnMinutes: number;
      /** Namen aller Personen an diesem Gerät */
      local?: string[];
    }) => {
      const looks = savedLooks();
      return post<{ id: string; status: IGame["status"] }>("create", { ...input, look: looks.own, botLook: input.local ? looks.guest : looks.computer });
    },
    onError,
  });
}

export function useGameAction(id: string) {
  const queryClient = useQueryClient();
  const onError = useError();
  return useMutation({
    mutationFn: ({ action, ...body }: { action: "join" | "decline" | "start" | "leave" | "replace" | "come-back"; seat?: number; name?: string; fill?: boolean }) =>
      post(action, { id, ...body, ...(action === "join" ? { look: savedLooks().own } : {}) }),
    onSettled: () => {
      notifications.hide(inviteToast(id));
      for (const key of [[GAME_KEY, id], [MY_GAMES_KEY], [FRIENDS_SUMMARY_KEY], [PAGE_GAME_KEY]]) queryClient.invalidateQueries({ queryKey: key });
    },
    onError,
  });
}

/** Neue gemeinsame Partie im Block einer Seite. game, options und bots zählen nur, wenn Lesende aussuchen dürfen. */
export function useOpenPageGame(key: PageKey) {
  const queryClient = useQueryClient();
  const onError = useError();
  return useMutation({
    mutationFn: (input: { game: string; options: Record<string, unknown>; bots: number; name?: string }) =>
      pagePost<IPageGame>("open", { ...key, ...input, look: savedLooks().own }),
    onSuccess: (res) => {
      queryClient.setQueryData([PAGE_GAME_KEY, key.pageId, key.blockId], res);
      queryClient.invalidateQueries({ queryKey: [MY_GAMES_KEY] });
    },
    onError,
  });
}

/** Design der eigenen Figuren oder der Figuren des Computers wechseln; sofort sichtbar, auch bei den anderen. */
export function useLook(id: string) {
  const queryClient = useQueryClient();
  const onError = useError();
  return useMutation({
    mutationFn: (input: { seat: number; look: string }) => post("look", { id, ...input }),
    onMutate: ({ seat, look }) => {
      queryClient.setQueryData<IGameState>([GAME_KEY, id], (old) =>
        old && { ...old, game: { ...old.game, seats: old.game.seats.map((s, i) => (i === seat ? { ...s, look } : s)) } },
      );
    },
    onError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: [GAME_KEY, id] }),
  });
}

/** Letzten eigenen Zug zurücknehmen (nur allein oder gegen Computer). */
export function useUndo(id: string) {
  const queryClient = useQueryClient();
  const onError = useError();
  return useMutation({
    mutationFn: () => post<IGameState>("undo", { id }),
    onSuccess: (res) => queryClient.setQueryData<IGameState>([GAME_KEY, id], (old) => (old && old.game.seq > res.game.seq ? old : res)),
    onError: (err) => {
      onError(err);
      queryClient.invalidateQueries({ queryKey: [GAME_KEY, id] });
    },
  });
}

export function useMove(id: string) {
  const queryClient = useQueryClient();
  const onError = useError();
  return useMutation({
    mutationFn: (move: object) => post<IGameState | { ok: true }>("move", { id, move }),
    onSuccess: (res) => {
      if (!("view" in res)) return;
      queryClient.setQueryData<IGameState>([GAME_KEY, id], (old) =>
        old && old.game.seq > res.game.seq ? old : res,
      );
    },
    onError: (err) => {
      onError(err);
      queryClient.invalidateQueries({ queryKey: [GAME_KEY, id] });
    },
  });
}
