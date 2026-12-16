// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Hält die eigenen Bearbeitungssperren aktuell und zeigt den Hinweis über der Seite.
import { useEffect, useRef, useState } from "react";
import { Alert, Text } from "@mantine/core";
import { IconClockPause } from "@tabler/icons-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { TFunction } from "i18next";
import {
  editTimeoutEpochAtom,
  getMyEditTimeouts,
  IMyEditTimeout,
  MY_EDIT_TIMEOUTS_KEY,
} from "./edit-timeout-service";

export function useMyEditTimeouts() {
  return useQuery({
    queryKey: [MY_EDIT_TIMEOUTS_KEY],
    queryFn: getMyEditTimeouts,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    staleTime: 15_000,
  });
}

/** Wirksame Sperre für einen Bereich (die am längsten laufende). */
export function timeoutForSpace(
  items: IMyEditTimeout[] | undefined,
  spaceId: string | null | undefined,
): IMyEditTimeout | null {
  const list = (items ?? []).filter(
    (t) =>
      (!t.spaceId || t.spaceId === spaceId) &&
      (!t.endsAt || new Date(t.endsAt).getTime() > Date.now()),
  );
  if (!list.length) return null;
  list.sort((a, b) => {
    if (!a.endsAt) return -1;
    if (!b.endsAt) return 1;
    return new Date(b.endsAt).getTime() - new Date(a.endsAt).getTime();
  });
  return list[0];
}

const signature = (items: IMyEditTimeout[] | undefined) =>
  (items ?? [])
    .map((t) => `${t.id}:${t.endsAt ?? ""}:${t.spaceId ?? ""}`)
    .sort()
    .join("|");

/**
 * Einmal global (im UserProvider): lädt die Sperren neu, wenn eine abläuft,
 * und aktualisiert Seiten/Bereiche, sobald sich etwas ändert.
 */
export function useEditTimeoutWatcher(enabled: boolean) {
  const queryClient = useQueryClient();
  const setEpoch = useSetAtom(editTimeoutEpochAtom);
  const { data, refetch } = useQuery({
    queryKey: [MY_EDIT_TIMEOUTS_KEY],
    queryFn: getMyEditTimeouts,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    staleTime: 15_000,
    enabled,
  });
  const last = useRef<string | null>(null);

  // Bei Änderung: Rechte von Seiten und Bereichen neu laden, Editor neu verbinden
  useEffect(() => {
    if (!data) return;
    const sig = signature(data.items);
    if (last.current === null) {
      last.current = sig;
      return;
    }
    if (last.current === sig) return;
    last.current = sig;
    void queryClient.invalidateQueries({ queryKey: ["pages"] });
    void queryClient.invalidateQueries({ queryKey: ["space"] });
    void queryClient.invalidateQueries({ queryKey: ["sidebar-pages"] });
    void queryClient.invalidateQueries({ queryKey: ["root-sidebar-pages"] });
    setEpoch((n) => n + 1);
  }, [data, queryClient, setEpoch]);

  // Kurz nach dem Ablauf der nächsten Sperre neu laden
  useEffect(() => {
    const ends = (data?.items ?? [])
      .map((t) => (t.endsAt ? new Date(t.endsAt).getTime() : null))
      .filter((n): n is number => n !== null && n > Date.now());
    if (!ends.length) return;
    const wait = Math.min(...ends) - Date.now() + 1500;
    if (wait > 2 ** 31 - 1) return;
    const id = window.setTimeout(() => void refetch(), wait);
    return () => window.clearTimeout(id);
  }, [data, refetch]);
}

export function formatRemaining(endsAt: string, t: TFunction): string {
  const ms = new Date(endsAt).getTime() - Date.now();
  const min = Math.max(1, Math.ceil(ms / 60_000));
  if (min < 60) return t("{{count}} min", { count: min });
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h < 48) return m ? t("{{h}} h {{m}} min", { h, m }) : t("{{h}} h", { h });
  return t("{{count}} days", { count: Math.round(h / 24) });
}

export function formatEnd(endsAt: string, lang: string): string {
  return new Date(endsAt).toLocaleString(lang, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/** Hinweis über der Seite, wenn die Person hier gerade nicht bearbeiten darf. */
export function EditTimeoutBar({ spaceId }: { spaceId?: string | null }) {
  const { t, i18n } = useTranslation();
  const { data } = useMyEditTimeouts();
  const timeout = timeoutForSpace(data?.items, spaceId);
  // Restzeit jede Minute neu anzeigen
  const [, tick] = useState(0);
  useEffect(() => {
    if (!timeout?.endsAt) return;
    const id = window.setInterval(() => tick((n) => n + 1), 30_000);
    return () => window.clearInterval(id);
  }, [timeout?.endsAt]);

  if (!timeout) return null;

  return (
    <Alert
      className="print-hide"
      color="orange"
      variant="light"
      mb="md"
      icon={<IconClockPause size={20} />}
      title={t("You cannot edit pages right now")}
      data-testid="lt4-edit-timeout-bar"
    >
      <Text size="sm">
        {timeout.endsAt
          ? t("Editing is paused for you until {{date}} (still {{remaining}}).", {
              date: formatEnd(timeout.endsAt, i18n.language),
              remaining: formatRemaining(timeout.endsAt, t),
            })
          : t("Editing is paused for you until an admin lifts it.")}{" "}
        {timeout.blockComments
          ? t("You can still read pages, but not edit, create, move, delete or comment.")
          : t("You can still read and comment, but not edit, create, move or delete pages.")}
      </Text>
      {timeout.reason && (
        <Text size="sm" mt={4}>
          <b>{t("Reason")}:</b> {timeout.reason}
        </Text>
      )}
    </Alert>
  );
}

/**
 * Darf die Person trotz Bearbeitungssperre kommentieren? Nur bei Sperren ohne
 * "Kommentare auch sperren" und wenn sie im Bereich sonst schreiben dürfte.
 */
export function useCanCommentDuringTimeout(
  spaceId: string | null | undefined,
  spaceRole: string | null | undefined,
): boolean {
  const { data } = useMyEditTimeouts();
  const timeout = timeoutForSpace(data?.items, spaceId);
  if (!timeout || timeout.blockComments) return false;
  return spaceRole === "writer" || spaceRole === "admin";
}
