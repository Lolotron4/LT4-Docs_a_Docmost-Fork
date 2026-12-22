// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Freunde-Menü bzw. eine Unterhaltung von außen öffnen (Glocke, Push).
import { useCallback } from "react";
import { useSetAtom } from "jotai";
import { useQueryClient } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { useTranslation } from "react-i18next";
import { activeChatAtom, friendsDrawerAtom } from "./friends-atoms";
import { CONVERSATIONS_KEY, fetchConversations } from "./friends-service";

export function useOpenChat() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const setChat = useSetAtom(activeChatAtom);
  const setOpen = useSetAtom(friendsDrawerAtom);

  /** Ohne ID öffnet sich die Liste (z. B. bei Freundschaftsanfragen). */
  return useCallback(
    async (conversationId?: string | null) => {
      setChat(null);
      setOpen(true);
      if (!conversationId) return;
      try {
        const { items } = await queryClient.fetchQuery({
          queryKey: [CONVERSATIONS_KEY],
          queryFn: fetchConversations,
        });
        const c = items.find((x) => x.id === conversationId);
        if (!c) throw new Error("not found");
        setChat({
          conversationId: c.id,
          kind: c.kind,
          name: c.name,
          avatarUrl: c.avatarUrl,
          otherUserId: c.otherUserId,
        });
      } catch {
        notifications.show({ color: "red", message: t("This chat is not available.") });
      }
    },
    [queryClient, setChat, setOpen, t],
  );
}
