// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Seitenregeln aus dem Rollensystem in der Oberfläche:
//  - Hauptseiten nur mit Rollenrecht "Hauptseiten erstellen"
//  - Seiten löschen ohne Rollenrecht "Seiten löschen" = zum Löschen markieren
//  - Seitenschutz pro Seite (nicht kopieren / offline / anderer Bereich / Export)
// Bereichs-Admins und Personen mit "Bereiche verwalten" sind ausgenommen.
import React, { useEffect, useState } from "react";
import {
  Alert,
  Anchor,
  Button,
  Checkbox,
  Group,
  Menu,
  Modal,
  Stack,
  Switch,
  Text,
  Textarea,
  Tooltip,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import {
  IconLock,
  IconShieldLock,
  IconTrashX,
} from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { useAtomValue, useSetAtom } from "jotai";
import { treeDataAtom } from "@/features/page/tree/atoms/tree-data-atom.ts";
import { treeModel } from "@/features/page/tree/model/tree-model";
import type { SpaceTreeNode } from "@/features/page/tree/types.ts";
import { useQueryEmit } from "@/features/websocket/use-query-emit.ts";
import { invalidateOnDeletePage } from "@/features/page/queries/page-query.ts";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { queryClient } from "@/main.tsx";
import { userAtom } from "@/features/user/atoms/current-user-atom.ts";
import useUserRole from "@/hooks/use-user-role.tsx";
import { useGetSpaceBySlugQuery } from "@/features/space/queries/space-query.ts";
import { useSpaceAbility } from "@/features/space/permissions/use-space-ability.ts";
import {
  SpaceCaslAction,
  SpaceCaslSubject,
} from "@/features/space/permissions/permissions.type.ts";
import { timeAgo } from "@/lib/time.ts";
import { useDisablePrint } from "@/lt4/security/hooks/use-disable-print.ts";
import { useBlockCopy } from "./block-copy";
import { buildPageUrl } from "@/features/page/page.utils.ts";
import {
  approveDeleteRequest,
  cancelDeleteRequest,
  createDeleteRequest,
  getPagePolicyInfo,
  IDecideResult,
  IProtectionFlags,
  NO_PROTECTION,
  rejectDeleteRequest,
  setPageProtection,
  countDeleteRequests,
} from "./page-policy-service";

export const PAGE_POLICY_KEY = "lt4-page-policy";
export const DELETE_REQUESTS_KEY = "lt4-delete-requests";

/** Text aus einer Server-Fehlermeldung (LT4-Meldungen übersetzt). */
export function lt4ErrorMessage(err: any, t: (s: string) => string, fallback: string) {
  const data = err?.response?.data;
  if (data?.lt4Code && typeof data.message === "string") return t(data.message);
  const msg = data?.message;
  if (typeof msg === "string" && msg) return t(msg);
  return fallback;
}

export function usePagePolicyInfo(pageId?: string | null, enabled = true) {
  return useQuery({
    queryKey: [PAGE_POLICY_KEY, pageId],
    queryFn: () => getPagePolicyInfo(pageId!),
    enabled: !!pageId && enabled,
    staleTime: 30 * 1000,
  });
}

export function invalidatePagePolicy(pageId?: string) {
  queryClient.invalidateQueries({ queryKey: pageId ? [PAGE_POLICY_KEY, pageId] : [PAGE_POLICY_KEY] });
  queryClient.invalidateQueries({ queryKey: [DELETE_REQUESTS_KEY] });
}

/**
 * Rechte im Bereich ohne Serveraufruf: Admin des Bereichs oder "Bereiche
 * verwalten" = Verwaltung; sonst entscheiden die Rollenrechte.
 */
export function useSpacePagePolicy(spaceSlugOrId?: string | null) {
  const { can } = useUserRole();
  const { data: space } = useGetSpaceBySlugQuery(spaceSlugOrId ?? "");
  const ability = useSpaceAbility(space?.membership?.permissions);
  const isManager =
    can("spaces") || ability.can(SpaceCaslAction.Manage, SpaceCaslSubject.Settings);
  return {
    isManager,
    canCreateRootPage: isManager || can("pages_root"),
    canDeleteDirectly: isManager || can("pages_delete"),
  };
}

export function useDeleteRequestCount() {
  return useQuery({
    queryKey: [DELETE_REQUESTS_KEY, "count"],
    queryFn: countDeleteRequests,
    staleTime: 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
  });
}

// ------------------------------------------------------------------ Löschen

/** Dialog "Zum Löschen markieren" mit optionalem Grund. */
export function openMarkForDeletionModal(
  t: (s: string, o?: any) => string,
  pageId: string,
  onDone?: () => void,
) {
  const id = `lt4-mark-delete-${pageId}`;
  modals.open({
    modalId: id,
    title: t("Mark page for deletion"),
    centered: true,
    children: (
      <MarkForDeletionForm
        pageId={pageId}
        onClose={() => modals.close(id)}
        onDone={onDone}
      />
    ),
  });
}

function MarkForDeletionForm({
  pageId,
  onClose,
  onDone,
}: {
  pageId: string;
  onClose: () => void;
  onDone?: () => void;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      await createDeleteRequest(pageId, reason.trim() || null);
      invalidatePagePolicy(pageId);
      notifications.show({ message: t("Page marked for deletion. An admin of the space will confirm it.") });
      onClose();
      onDone?.();
    } catch (err) {
      notifications.show({
        color: "red",
        message: lt4ErrorMessage(err, t, t("Could not mark the page for deletion")),
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Stack gap="sm">
      <Text size="sm">
        {t(
          "Your role cannot delete pages directly. The page stays as it is until an admin of the space or a workspace admin confirms the deletion.",
        )}
      </Text>
      <Textarea
        label={t("Reason (optional)")}
        placeholder={t("e.g. outdated, duplicate, created by mistake")}
        value={reason}
        onChange={(e) => setReason(e.currentTarget.value)}
        maxLength={1000}
        autosize
        minRows={2}
        data-autofocus
      />
      <Group justify="flex-end">
        <Button variant="default" onClick={onClose}>
          {t("Cancel")}
        </Button>
        <Button color="red" loading={busy} onClick={submit} leftSection={<IconTrashX size={16} />}>
          {t("Mark for deletion")}
        </Button>
      </Group>
    </Stack>
  );
}

/**
 * Menüeintrag statt "In den Papierkorb" für Personen ohne Löschrecht:
 * markieren bzw. Markierung zurücknehmen.
 */
export function MarkForDeletionMenuItem({
  pageId,
  marked,
  onClickCapture,
}: {
  pageId: string;
  marked: boolean;
  onClickCapture?: (e: React.MouseEvent) => void;
}) {
  const { t } = useTranslation();
  if (marked) {
    return (
      <Menu.Item
        leftSection={<IconTrashX size={16} />}
        onClick={async (e) => {
          onClickCapture?.(e);
          try {
            await cancelDeleteRequest(pageId);
            invalidatePagePolicy(pageId);
            notifications.show({ message: t("Deletion request withdrawn") });
          } catch (err) {
            notifications.show({ color: "red", message: lt4ErrorMessage(err, t, t("An error occurred")) });
          }
        }}
      >
        {t("Withdraw deletion request")}
      </Menu.Item>
    );
  }
  return (
    <Menu.Item
      color="red"
      leftSection={<IconTrashX size={16} />}
      onClick={(e) => {
        onClickCapture?.(e);
        openMarkForDeletionModal(t, pageId);
      }}
    >
      {t("Mark for deletion")}
    </Menu.Item>
  );
}

/** Löschanfrage bestätigen oder ablehnen (mit Rückfrage beim Bestätigen). */
export function useDecideDeleteRequest(onTrashed?: (r: IDecideResult) => void) {
  const { t } = useTranslation();
  const setTreeData = useSetAtom(treeDataAtom);
  const emit = useQueryEmit();
  /** Seite aus dem Baum nehmen (hier und bei allen anderen). */
  const removeFromTree = (r: IDecideResult) => {
    const parentPageId = r.page.parentPageId;
    setTreeData((prev) => {
      if (!treeModel.find(prev, r.page.id)) return prev;
      let next = treeModel.remove(prev, r.page.id);
      if (parentPageId) {
        const parent = treeModel.find(next, parentPageId);
        if (!parent?.children?.length) {
          next = treeModel.update(next, parentPageId, {
            hasChildren: false,
          } as Partial<SpaceTreeNode>);
        }
      }
      return next;
    });
    invalidateOnDeletePage(r.page.id, r.page.spaceId);
    setTimeout(() => {
      emit({
        operation: "deleteTreeNode",
        spaceId: r.page.spaceId,
        payload: { node: { id: r.page.id, parentPageId } },
      } as any);
    }, 50);
  };
  const approve = (pageId: string, childCount?: number) =>
    new Promise<boolean>((resolve) => {
      modals.openConfirmModal({
        title: t("Delete this page?"),
        centered: true,
        children: (
          <Text size="sm">
            {childCount
              ? t("The page and its {{count}} subpages are moved to the trash.", { count: childCount })
              : t("The page and its subpages are moved to the trash.")}
          </Text>
        ),
        labels: { confirm: t("Move to trash"), cancel: t("Cancel") },
        confirmProps: { color: "red" },
        onCancel: () => resolve(false),
        onConfirm: async () => {
          try {
            const r = await approveDeleteRequest(pageId);
            invalidatePagePolicy(pageId);
            queryClient.invalidateQueries({ predicate: (q) => ["trash-list"].includes(q.queryKey[0] as string) });
            notifications.show({ message: t("Page moved to trash") });
            removeFromTree(r);
            onTrashed?.(r);
            resolve(true);
          } catch (err) {
            notifications.show({ color: "red", message: lt4ErrorMessage(err, t, t("Failed to delete page")) });
            resolve(false);
          }
        },
      });
    });
  const reject = async (pageId: string) => {
    try {
      await rejectDeleteRequest(pageId);
      invalidatePagePolicy(pageId);
      notifications.show({ message: t("Deletion request rejected") });
      return true;
    } catch (err) {
      notifications.show({ color: "red", message: lt4ErrorMessage(err, t, t("An error occurred")) });
      return false;
    }
  };
  return { approve, reject };
}

// ------------------------------------------------------------------ Seitenschutz

const FLAG_LABELS: { key: keyof IProtectionFlags; label: string; description: string }[] = [
  {
    key: "noCopy",
    label: "Do not copy",
    description: "No duplicating, no copy as Markdown; people who can only read cannot copy text",
  },
  {
    key: "noOffline",
    label: "Do not save offline",
    description: "Not kept on devices (offline pages in the web app and the LT4-Docs app)",
  },
  {
    key: "noOtherSpace",
    label: "Do not move or copy to another space",
    description: "Stays in this space",
  },
  {
    key: "noExport",
    label: "Do not export",
    description: "No export (Markdown, HTML, Word, .lt4docs) and no printing or PDF",
  },
  {
    key: "noDelete",
    label: "Only admins can delete",
    description:
      "Only admins of the space can delete it, whatever the role allows. Everyone else can only mark it for deletion.",
  },
];

export const PROTECTION_FLAG_LABELS = FLAG_LABELS;

export function protectionSummary(flags: IProtectionFlags | null | undefined, t: (s: string) => string) {
  if (!flags) return [];
  return FLAG_LABELS.filter((f) => flags[f.key]).map((f) => t(f.label));
}

export function PageProtectionModal({
  pageId,
  opened,
  onClose,
}: {
  pageId: string;
  opened: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { data: info } = usePagePolicyInfo(pageId, opened);
  const [flags, setFlags] = useState<IProtectionFlags>(NO_PROTECTION);
  const [includeChildren, setIncludeChildren] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!opened || !info) return;
    setFlags(info.own ? { ...info.own } : { ...NO_PROTECTION });
    setIncludeChildren(info.own?.includeChildren ?? true);
  }, [opened, info]);

  const save = async () => {
    setBusy(true);
    try {
      const next = await setPageProtection({ pageId, ...flags, includeChildren });
      queryClient.setQueryData([PAGE_POLICY_KEY, pageId], next);
      queryClient.invalidateQueries({ queryKey: [PAGE_POLICY_KEY] });
      queryClient.invalidateQueries({ queryKey: ["pages"] });
      notifications.show({ message: t("Page protection saved") });
      onClose();
    } catch (err) {
      notifications.show({ color: "red", message: lt4ErrorMessage(err, t, t("An error occurred")) });
    } finally {
      setBusy(false);
    }
  };

  const inherited = info?.inheritedFrom;
  const any = FLAG_LABELS.some((f) => flags[f.key]);
  const spaceList = protectionSummary(info?.space, t);

  return (
    <Modal opened={opened} onClose={onClose} title={t("Page protection")} centered size="md">
      <Stack gap="sm">
        <Text size="sm" c="dimmed">
          {t(
            "Applies to everyone who can open the page. Admins of the space and people who manage spaces are not restricted.",
          )}
        </Text>
        {FLAG_LABELS.map((f) => (
          <Switch
            key={f.key}
            label={t(f.label)}
            description={t(f.description)}
            checked={flags[f.key]}
            onChange={(e) => {
              const checked = e.currentTarget.checked;
              setFlags((prev) => ({ ...prev, [f.key]: checked }));
            }}
          />
        ))}
        <Checkbox
          mt="xs"
          label={t("Also applies to all subpages")}
          checked={includeChildren}
          disabled={!any}
          onChange={(e) => setIncludeChildren(e.currentTarget.checked)}
        />
        {inherited && (
          <Alert color="gray" icon={<IconLock size={16} />} p="xs">
            <Text size="sm">
              {t("Protection is also inherited from a parent page")}:{" "}
              <b>{inherited.title || t("Untitled")}</b>{" "}
              ({protectionSummary(info?.effective, t).join(", ")})
            </Text>
          </Alert>
        )}
        {spaceList.length > 0 && (
          <Alert color="gray" icon={<IconLock size={16} />} p="xs">
            <Text size="sm">
              {t("The space protects all its pages")}: {spaceList.join(", ")}
            </Text>
          </Alert>
        )}
        <Text size="xs" c="dimmed">
          {t(
            "Note: anything that can be read can also be photographed or typed off. The protection prevents the usual ways to copy or download the page.",
          )}
        </Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button loading={busy} onClick={save}>
            {t("Save")}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

export function PageProtectionMenuItem({
  pageId,
  onClick,
}: {
  pageId?: string;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  const { data: info } = usePagePolicyInfo(pageId);
  if (!info?.canManage) return null;
  const own = info.own;
  const active = !!own && FLAG_LABELS.some((f) => own[f.key]);
  return (
    <Menu.Item leftSection={<IconShieldLock size={16} />} onClick={onClick}>
      {active ? t("Page protection (on)") : t("Page protection")}
    </Menu.Item>
  );
}

// ------------------------------------------------------------------ Leiste auf der Seite

/**
 * Hinweise oben auf der Seite: Löschanfrage (mit Bestätigen/Ablehnen für
 * Admins) und Seitenschutz. Setzt außerdem Kopier- und Drucksperre.
 */
export function PagePolicyBar({
  pageId,
  editable,
  onTrashed,
}: {
  pageId: string;
  editable: boolean;
  onTrashed?: (r: IDecideResult) => void;
}) {
  const { t } = useTranslation();
  const user = useAtomValue(userAtom);
  const { data: info } = usePagePolicyInfo(pageId);
  const { approve, reject } = useDecideDeleteRequest(onTrashed);
  const mine = info?.protection ?? NO_PROTECTION;

  useBlockCopy(!!mine.noCopy && !editable);
  useDisablePrint(mine.noExport ? t("This page is protected and cannot be exported.") : null);

  if (!info) return null;
  const req = info.deleteRequest;
  const protectedList = protectionSummary(info.effective, t);

  return (
    <>
      {req && (
        <Alert
          color="red"
          variant="light"
          mx="md"
          mb="sm"
          icon={<IconTrashX size={18} />}
          className="print-hide"
          title={t("Marked for deletion")}
        >
          <Stack gap={6}>
            <Text size="sm">
              {t("{{name}} asked to delete this page {{time}}.", {
                name: req.requestedByName ?? t("Someone"),
                time: timeAgo(new Date(req.createdAt)),
              })}{" "}
              {info.canManage
                ? t("Confirm to move it to the trash, or reject the request.")
                : t("An admin of the space has to confirm the deletion.")}
            </Text>
            {req.reason && (
              <Text size="sm" fs="italic">
                „{req.reason}“
              </Text>
            )}
            <Group gap="xs">
              {info.canManage && (
                <>
                  <Button size="xs" color="red" onClick={() => approve(pageId)}>
                    {t("Confirm deletion")}
                  </Button>
                  <Button size="xs" variant="default" onClick={() => reject(pageId)}>
                    {t("Reject")}
                  </Button>
                </>
              )}
              {!info.canManage && req.requestedById === user?.id && (
                <Button
                  size="xs"
                  variant="default"
                  onClick={async () => {
                    await cancelDeleteRequest(pageId);
                    invalidatePagePolicy(pageId);
                  }}
                >
                  {t("Withdraw deletion request")}
                </Button>
              )}
            </Group>
          </Stack>
        </Alert>
      )}
      {protectedList.length > 0 && (
        <Group mx="md" mb="xs" gap={6} className="print-hide">
          <Tooltip
            multiline
            w={300}
            withArrow
            label={
              info.canManage
                ? t("You can change this in the page menu under Page protection. It does not restrict you.")
                : t("The admins of this space protected this page.")
            }
          >
            <Group gap={4} wrap="nowrap" align="flex-start" style={{ cursor: "default" }}>
              <IconLock size={14} color="var(--mantine-color-dimmed)" style={{ flexShrink: 0, marginTop: 2 }} />
              <Text size="xs" c="dimmed">
                {t("Protected page")}: {protectedList.join(" · ")}
              </Text>
            </Group>
          </Tooltip>
        </Group>
      )}
    </>
  );
}

/** Link zu einer Seite aus der Löschanfragen-Liste. */
export function PageLink({
  spaceSlug,
  slugId,
  title,
}: {
  spaceSlug: string;
  slugId: string;
  title: string | null;
}) {
  const { t } = useTranslation();
  return (
    <Anchor component={Link} to={buildPageUrl(spaceSlug, slugId, title ?? "")} fw={500}>
      {title || t("Untitled")}
    </Anchor>
  );
}

