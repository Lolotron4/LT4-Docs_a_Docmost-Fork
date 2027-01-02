// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Persönliche Spielstände und Konzepte (Server: game-saves.service.ts).
import { useState } from "react";
import { ActionIcon, Badge, Button, Group, Modal, Stack, Text, TextInput } from "@mantine/core";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { IconDeviceFloppy, IconTrash } from "@tabler/icons-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { formattedDate } from "@/lib/time.ts";
import { errorText } from "../friends/friends-service";
import { formatBig } from "./big-number";
import type { GameTarget } from "./games-service";
import { oneDevice } from "./place";
import { gamePost, pageOf } from "./transport";
import { useMoney } from "./use-money";

export interface GameSave {
  id: string;
  kind: "save" | "auto";
  name: string;
  info: { year?: number; quarter?: number; coop?: boolean; firms?: string[]; value?: number; players?: number; chips?: number; generation?: number; sectors?: number; credits?: number; center?: number; day?: number; debt?: number; caps?: number; kiosk?: number; orders?: number; cables?: number; pieces?: number; vault?: number; reputation?: number; points?: number };
  updatedAt: string;
}
export interface GameConcept<T = any> {
  id: string;
  name: string;
  data: T;
  updatedAt: string;
}
const post = async <T,>(url: string, body: object) => gamePost<T>(`saves/${url}`, body);
/** Hinweis beim Fortsetzen: mit Einladung aus dem Freunde-Menü, sonst im Chat */
const RETURN_TEXT: Record<string, [string, string]> = {
  clicker: ["Friends you invite below get their factory back if they played. The others' factories stand still.", "Everyone who played and is in this chat gets their factory back. The others' factories stand still."],
  patterns: ["Friends you invite below get their factory back if they played. The others' factories stand still.", "Everyone who played and is in this chat gets their factory back. The others' factories stand still."],
  dataworks: ["Friends you invite below get their data center back if they played. The others' data centers stand still.", "Everyone who played and is in this chat gets their data center back. The others' data centers stand still."],
  coldaisle: ["Friends you invite below get their data center back if they played. The others' data centers stand still.", "Everyone who played and is in this chat gets their data center back. The others' data centers stand still."],
  scratch: ["Friends you invite below get their kiosk back if they played. The others' kiosks stay closed.", "Everyone who played and is in this chat gets their kiosk back. The others' kiosks stay closed."],
  vault: ["Friends you invite below get their vault back if they played. The others' vaults stay closed.", "Everyone who played and is in this chat gets their vault back. The others' vaults stay closed."],
  scrap: ["Friends you invite below get their scrapyard back if they played. The others' scrapyards close.", "Everyone who played and is in this chat gets their scrapyard back. The others' scrapyards close."],
  heap: ["Friends you invite below are back in the hall if they played.", "Everyone who played and is in this chat is back in the hall."],
  sweep: ["Friends you invite below get their drives back if they played.", "Everyone who played and is in this chat gets their drives back."],
  dash: ["Friends you invite below get their upgrades and coins back if they played.", "Everyone who played and is in this chat gets their upgrades and coins back."],
  other: ["Friends you invite below get their place back if they played. The computer takes over for the others.", "Everyone who played and is in this chat gets their place back. The computer takes over for the others."],
};
const KEY = "lt4-game-saves";

export function useGameSaves(game: string) {
  return useQuery({ queryKey: [KEY, game], queryFn: () => post<{ saves: GameSave[]; concepts: GameConcept[] }>("list", { game }), staleTime: 0 });
}
function useAction<T, R = unknown>(fn: (x: T) => Promise<R>, done?: string) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [KEY] });
      if (done) notifications.show({ message: t(done) });
    },
    onError: (err) => notifications.show({ color: "red", message: t(errorText(err)) }),
  });
}
export const useSaveGame = () => useAction((x: { id: string; name: string }) => post("save", x), "Game saved");
export const useLoadGame = () => useAction((x: { id: string } & GameTarget) => post<{ id: string }>("load", x));
export const useSaveConcept = () => useAction((x: { game: string; name: string; data: object }) => post("concept", x), "Concept saved");
export const useDeleteSave = () => useAction((id: string) => post("delete", { id }));

export function DeleteSave({ id, name }: { id: string; name: string }) {
  const { t } = useTranslation();
  const remove = useDeleteSave();
  const ask = () =>
    modals.openConfirmModal({
      title: t("Delete \"{{name}}\"?", { name }), labels: { confirm: t("Delete"), cancel: t("Cancel") }, confirmProps: { color: "red" }, zIndex: 600, onConfirm: () => remove.mutate(id),
    });
  return <ActionIcon variant="subtle" color="red" loading={remove.isPending} onClick={ask} aria-label={t("Delete \"{{name}}\"?", { name })}><IconTrash size={16} /></ActionIcon>;
}

/** Knopf im Spiel: Stand unter einem Namen merken, gleicher Name überschreibt */
export function SaveButton({ id, game, suggestion, hint, onOpen }: { id: string; game: string; suggestion: string; hint?: string; onOpen?: () => void }) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);
  const [name, setName] = useState("");
  const save = useSaveGame();
  const list = useGameSaves(game).data?.saves.filter((s) => s.kind === "save") ?? [];
  // Gemeinsames Spiel einer geteilten Seite: Gäste haben dort keine eigenen Spielstände
  if (oneDevice() && pageOf(id)) return null;
  const submit = () => save.mutate({ id, name: name.trim() }, { onSuccess: () => setOpened(false) });
  return (
    <>
      <Button size="xs" variant="default" leftSection={<IconDeviceFloppy size={16} />} onClick={() => { onOpen?.(); setName(suggestion); setOpened(true); }}>{t("Save")}</Button>
      <Modal opened={opened} onClose={() => setOpened(false)} title={t("Save game")} zIndex={450} size="sm">
        <Stack gap="sm">
          <TextInput label={t("Name")} maxLength={60} value={name} onChange={(e) => setName(e.currentTarget.value)} onKeyDown={(e) => e.key === "Enter" && name.trim() && submit()} data-autofocus />
          {list.some((s) => s.name === name.trim()) && <Text size="xs" c="orange">{t("This name exists already and will be overwritten.")}</Text>}
          <Text size="xs" c="dimmed">{oneDevice() ? t("The saved game stays on this device. To continue it, choose this game again from the list.") : hint ?? t("You can continue the saved game from the friends menu or in any chat: Play a game. It stays even if the chat is deleted. The game is also saved automatically once a year.")}</Text>
          <Group justify="flex-end"><Button disabled={!name.trim()} loading={save.isPending} onClick={submit}>{t("Save")}</Button></Group>
        </Stack>
      </Modal>
    </>
  );
}

/** Liste in der Spielauswahl */
export function SavedGames({ game, target, onLoaded }: { game: string; target: GameTarget; onLoaded: (id: string) => void }) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const saves = useGameSaves(game).data?.saves ?? [];
  const load = useLoadGame();
  const [all, setAll] = useState(false);
  if (!saves.length) return null;
  return (
    <Stack gap={6}>
      <Text size="sm" fw={600}>{t("Saved games")}</Text>
      {(all ? saves : saves.slice(0, 4)).map((s) => {
        const title = s.kind === "auto" ? (s.info.firms ?? []).join(", ") || t("Automatic save") : s.name;
        return (
          <Group key={s.id} justify="space-between" wrap="nowrap" gap="xs">
            <div style={{ minWidth: 0 }}>
              <Group gap={6} wrap="nowrap"><Text size="sm" fw={500} truncate>{title}</Text>{s.kind === "auto" && <Badge size="xs" variant="light" color="gray" style={{ flexShrink: 0 }}>{t("Automatic")}</Badge>}</Group>
              <Text size="xs" c="dimmed">
                {[s.info.year, s.info.chips !== undefined && t("{{n}} chips made", { n: formatBig(s.info.chips, i18n.language) }), s.info.credits !== undefined && t("{{n}} credits earned", { n: formatBig(s.info.credits, i18n.language) }), s.info.center !== undefined && t("Data center {{n}}", { n: s.info.center }), s.info.caps !== undefined && t("{{n}} bottle caps won", { n: formatBig(s.info.caps, i18n.language) }), s.info.kiosk !== undefined && t("Kiosk no. {{n}}", { n: s.info.kiosk }), s.info.pieces !== undefined && t("{{n}} pieces cleared", { n: formatBig(s.info.pieces, i18n.language) }), s.info.vault !== undefined && t("Vault no. {{n}}", { n: s.info.vault }), s.info.generation !== undefined && `${t("Generation")} ${s.info.generation}`, s.info.sectors !== undefined && t("{{n}} sectors clean", { n: s.info.sectors }), s.info.orders !== undefined && t("Completed orders: {{n}}", { n: s.info.orders }), s.info.cables !== undefined && t("{{n}} cables connected", { n: s.info.cables }), s.info.reputation !== undefined && t("Reputation level {{n}}", { n: s.info.reputation }), s.info.points !== undefined && t("Best run: {{n}} points", { n: s.info.points.toLocaleString(i18n.language) }), s.info.value !== undefined && money(s.info.value), s.info.day !== undefined && t("Day {{n}}", { n: s.info.day }), s.info.debt !== undefined && t("Loan: {{n}}", { n: money(s.info.debt) }), s.info.players! > 1 && t("{{n}} players", { n: s.info.players }), formattedDate(new Date(s.updatedAt))].filter(Boolean).join(" · ")}
              </Text>
            </div>
            <Group gap={4} wrap="nowrap">
              <Button size="compact-sm" variant="light" loading={load.isPending && load.variables?.id === s.id} onClick={() => load.mutate({ id: s.id, ...target }, { onSuccess: (r) => onLoaded(r.id) })}>{t("Continue")}</Button>
              <DeleteSave id={s.id} name={title} />
            </Group>
          </Group>
        );
      })}
      {saves.length > 4 && !all && <Button size="compact-xs" variant="subtle" onClick={() => setAll(true)}>{t("Show all ({{n}})", { n: saves.length })}</Button>}
      {!oneDevice() && <Text size="xs" c="dimmed">{t((RETURN_TEXT[game] ?? RETURN_TEXT.other)["invite" in target ? 0 : 1])}</Text>}
    </Stack>
  );
}
