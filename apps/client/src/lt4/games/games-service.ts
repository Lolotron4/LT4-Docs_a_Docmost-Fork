// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Mini-Games im Chat: Typen und Abfragen. Regeln und Spielstand liegen auf dem Server.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { atom, PrimitiveAtom } from "jotai";
import { useTranslation } from "react-i18next";
import api from "@/lib/api-client";
import { errorText, FRIENDS_SUMMARY_KEY } from "../friends/friends-service";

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
}
/** Wo gespielt wird: in einem Chat oder ohne Chat mit eingeladenen Personen (leer = allein) */
export type GameTarget = { conversationId: string } | { invite: string[] };
export interface IGameState {
  game: IGame;
  /** eigener Platz, null = nur zuschauen */
  seat: number | null;
  /** Uhrzeit des Servers beim Abruf */
  now: number;
  view: any;
  /** so viele eigene Züge lassen sich zurücknehmen, null = in diesem Spiel nicht möglich */
  undo?: number | null;
}

export const GAME_KEY = "lt4-game";
export const MY_GAMES_KEY = "lt4-my-games";

/** Geöffnetes Spielfenster (Spiel-ID). */
export const openGameAtom: PrimitiveAtom<string | null> = atom<string | null>(null) as PrimitiveAtom<string | null>;

const post = async <T>(url: string, body: object = {}) => (await api.post<T>(`/lt4-games/${url}`, body)).data;

export function useGame(id: string) {
  return useQuery({
    queryKey: [GAME_KEY, id],
    queryFn: () => post<IGameState>("get", { id }),
    refetchInterval: 30_000,
  });
}

export function useMyGames(enabled: boolean) {
  return useQuery({
    queryKey: [MY_GAMES_KEY],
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
    }) => post<{ id: string; status: IGame["status"] }>("create", input),
    onError,
  });
}

export function useGameAction(id: string) {
  const queryClient = useQueryClient();
  const onError = useError();
  return useMutation({
    mutationFn: ({ action, ...body }: { action: "join" | "decline" | "start" | "leave" | "replace" | "come-back"; seat?: number }) =>
      post(action, { id, ...body }),
    onSettled: () => {
      notifications.hide(inviteToast(id));
      queryClient.invalidateQueries({ queryKey: [GAME_KEY, id] });
      queryClient.invalidateQueries({ queryKey: [MY_GAMES_KEY] });
      queryClient.invalidateQueries({ queryKey: [FRIENDS_SUMMARY_KEY] });
    },
    onError,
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
