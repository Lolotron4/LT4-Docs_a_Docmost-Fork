// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Knopf "Alte Versionen löschen" im Kopf des Verlaufsfensters einer Seite.
import { useState } from "react";
import { Button, Modal } from "@mantine/core";
import { IconHistoryToggle } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useSetAtom } from "jotai";
import useUserRole from "@/hooks/use-user-role.tsx";
import {
  activeHistoryIdAtom,
  activeHistoryPrevIdAtom,
  comparePairAtom,
} from "@/features/page-history/atoms/history-atoms";
import HistoryCleanupForm from "./history-cleanup-form";

export default function HistoryCleanupButton({ pageId }: { pageId: string }) {
  const { t } = useTranslation();
  const { can } = useUserRole();
  const [opened, setOpened] = useState(false);
  const queryClient = useQueryClient();
  const setActive = useSetAtom(activeHistoryIdAtom);
  const setPrev = useSetAtom(activeHistoryPrevIdAtom);
  const setComparePair = useSetAtom(comparePairAtom);

  if (!can("history_delete")) return null;

  return (
    <>
      <Button
        variant="default"
        size="compact-sm"
        leftSection={<IconHistoryToggle size={16} />}
        onClick={() => setOpened(true)}
      >
        {t("Delete old versions")}
      </Button>
      <Modal
        opened={opened}
        onClose={() => setOpened(false)}
        title={t("Delete old versions of this page")}
        size="lg"
        centered
        zIndex={400}
      >
        {opened && (
          <HistoryCleanupForm
            scope={{ pageId }}
            scopeLabel={t("this page")}
            initial={{ olderThanDays: 30, keepLatest: 5, mode: "all" }}
            onDone={() => {
              setComparePair(null);
              setActive("");
              setPrev("");
              queryClient.removeQueries({ queryKey: ["page-history-list", pageId] });
              queryClient.invalidateQueries({ queryKey: ["page-history-list", pageId] });
              setOpened(false);
            }}
          />
        )}
      </Modal>
    </>
  );
}
