// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import api from "@/lib/api-client";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { useTranslation } from "react-i18next";

export type HomeworkKind = "homework" | "exam" | "event";

export interface IHomework {
  id: string;
  kind: HomeworkKind;
  title: string;
  subject: string | null;
  color: string;
  description: string | null;
  /** YYYY-MM-DD */
  dueDate: string;
  /** HH:MM */
  dueTime: string | null;
  groupId: string | null;
  spaceId: string | null;
  targetName: string | null;
  creatorName: string | null;
  isOwn: boolean;
  done: boolean;
  page: { id: string; slugId: string; title: string | null; icon: string | null; spaceSlug: string } | null;
  hasHiddenPage: boolean;
  canManage: boolean;
  canSeeProgress: boolean;
}

export interface IHomeworkInput {
  kind: HomeworkKind;
  title: string;
  subject: string | null;
  color: string;
  description: string | null;
  dueDate: string;
  dueTime: string | null;
  groupId: string | null;
  spaceId: string | null;
  /** weggelassen = Verknüpfung behalten */
  pageId?: string | null;
  notify: boolean;
}

export interface IHomeworkSettings {
  notifyNew: boolean;
  remind: boolean;
  remindDays: number;
  remindHour: number;
}

export interface IHomeworkOptions {
  canManageAll: boolean;
  spaces: { id: string; name: string }[];
  groups: { id: string; name: string; isDefault: boolean }[];
  subjects: { name: string; color: string }[];
  settings: IHomeworkSettings;
}

export interface IHomeworkPerson {
  id: string;
  name: string | null;
  avatarUrl: string | null;
  doneAt: string | null;
}

/** Der Server meldet Änderungen unter diesem Schlüssel; er umfasst alle Abfragen. */
const KEY = "lt4-homework";

async function post<T>(path: string, body: unknown = {}): Promise<T> {
  const req = await api.post<T>(`/homework/${path}`, body);
  return req.data;
}

export function useHomework(from: string, to: string, allGroups: boolean) {
  return useQuery({
    queryKey: [KEY, "list", from, to, allGroups],
    queryFn: () => post<{ items: IHomework[]; truncated: boolean }>("list", { from, to, allGroups }),
    placeholderData: keepPreviousData,
  });
}

export function useHomeworkOptions() {
  return useQuery({ queryKey: [KEY, "options"], queryFn: () => post<IHomeworkOptions>("options") });
}

export function useHomeworkCounts() {
  return useQuery({
    queryKey: [KEY, "counts"],
    queryFn: () => post<{ open: number; due: number }>("counts"),
    refetchInterval: 5 * 60 * 1000,
    staleTime: 30 * 1000,
  });
}

export function useHomeworkProgress(id: string, enabled: boolean) {
  return useQuery({
    queryKey: [KEY, "progress", id],
    queryFn: () => post<{ people: IHomeworkPerson[] }>("progress", { id }),
    enabled,
  });
}

function useHomeworkMutation<T>(mutationFn: (input: T) => Promise<unknown>) {
  const qc = useQueryClient();
  const { t } = useTranslation();
  return useMutation({
    mutationFn,
    onError: (err: any) => {
      const message = err?.response?.data?.message;
      notifications.show({
        color: "red",
        message: t(Array.isArray(message) ? message[0] : (message ?? "Could not save the entry")),
      });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: [KEY] }),
  });
}

export const useSaveHomework = () =>
  useHomeworkMutation(({ id, ...input }: IHomeworkInput & { id?: string }) =>
    id ? post("update", { id, ...input }) : post("create", input),
  );
export const useMoveHomework = () =>
  useHomeworkMutation((input: { id: string; dueDate: string }) => post("move", input));
export const useDeleteHomework = () => useHomeworkMutation((id: string) => post("delete", { id }));
export const useSetHomeworkDone = () =>
  useHomeworkMutation((input: { id: string; done: boolean }) => post("done", input));
export const useSaveHomeworkSettings = () =>
  useHomeworkMutation((input: Partial<IHomeworkSettings>) => post("settings", input));
