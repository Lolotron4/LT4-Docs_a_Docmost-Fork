// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Einzelne Version aus dem Seitenverlauf löschen (Rollenrecht history_delete).
import { useCallback } from "react";
import { Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { InfiniteData, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import useUserRole from "@/hooks/use-user-role.tsx";
import { formattedDate } from "@/lib/time";
import { IPageHistory } from "@/features/page-history/types/page.types";
import { IPagination } from "@/lib/types.ts";
import { deleteHistoryVersions } from "./page-history-cleanup-service";

export function useHistoryDelete(pageId: string) {
  const { t } = useTranslation();
  const { can } = useUserRole();
  const queryClient = useQueryClient();
  const canDelete = can("history_delete");

  const confirmDelete = useCallback(
    (item: IPageHistory | undefined, onDeleted?: () => void) => {
      if (!item) return;
      modals.openConfirmModal({
        title: t("Delete version?"),
        centered: true,
        children: (
          <Text size="sm">
            {t(
              "The version from {{date}} will be removed from the page history permanently. The current page content does not change.",
              { date: formattedDate(new Date(item.createdAt)) },
            )}
          </Text>
        ),
        labels: { confirm: t("Delete"), cancel: t("Cancel") },
        confirmProps: { color: "red" },
        onConfirm: async () => {
          try {
            await deleteHistoryVersions([item.id]);
            queryClient.setQueryData<InfiniteData<IPagination<IPageHistory>>>(
              ["page-history-list", pageId],
              (old) =>
                old && {
                  ...old,
                  pages: old.pages.map((p) => ({
                    ...p,
                    items: p.items.filter((i) => i.id !== item.id),
                  })),
                },
            );
            queryClient.removeQueries({ queryKey: ["page-history", item.id] });
            onDeleted?.();
            notifications.show({ message: t("Version deleted") });
          } catch (err: any) {
            notifications.show({
              color: "red",
              message: err?.response?.data?.message ?? err?.message,
            });
          }
        },
      });
    },
    [pageId, queryClient, t],
  );

  return { canDelete, confirmDelete };
}
