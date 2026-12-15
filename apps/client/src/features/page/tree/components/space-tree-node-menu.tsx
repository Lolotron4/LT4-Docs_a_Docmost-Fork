import useUserRole from "@/hooks/use-user-role.tsx";
import { useAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";
import { ActionIcon, Menu, Tooltip, rem } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import {
  IconArrowRight,
  IconCopy,
  IconDotsVertical,
  IconFileExport,
  IconLink,
  IconStar,
  IconStarFilled,
  IconTrash,
} from "@tabler/icons-react";

import ExportModal from "@/components/common/export-modal";
import MovePageModal from "@/features/page/components/move-page-modal.tsx";
import CopyPageModal from "@/features/page/components/copy-page-modal.tsx";
import { useDeletePageModal } from "@/features/page/hooks/use-delete-page-modal.tsx";
import { buildPageUrl } from "@/features/page/page.utils.ts";
import { getPageTitle } from "@/features/page/page.utils";
import { duplicatePage } from "@/features/page/services/page-service.ts";
import { useClipboard } from "@/hooks/use-clipboard";
import { getAppUrl } from "@/lib/config.ts";
import { useQueryEmit } from "@/features/websocket/use-query-emit.ts";
import {
  useFavoriteIds,
  useAddFavoriteMutation,
  useRemoveFavoriteMutation,
} from "@/features/favorite/queries/favorite-query";
import { useExportDisabled } from "@/lt4/security/hooks/use-export-disabled.ts";
import {
  lt4ErrorMessage,
  MarkForDeletionMenuItem,
  usePagePolicyInfo,
} from "@/lt4/page-policy/page-policy";
import { useState, type ReactElement } from "react";

import { treeDataAtom } from "@/features/page/tree/atoms/tree-data-atom.ts";
import { treeModel } from "@/features/page/tree/model/tree-model";
import {
  spaceRoots,
  updateSpaceRoots,
} from "@/features/page/tree/utils/utils.ts";
import { useTreeMutation } from "@/features/page/tree/hooks/use-tree-mutation.ts";
import type { SpaceTreeNode } from "@/features/page/tree/types.ts";
import classes from "@/features/page/tree/styles/tree.module.css";

export interface NodeMenuProps {
  node: SpaceTreeNode;
  canEdit: boolean;
}

export function NodeMenu({ node, canEdit }: NodeMenuProps) {
  const { t } = useTranslation();
  const { can } = useUserRole();
  const canCopyReadOnly = can("pages_copy");
  const clipboard = useClipboard({ timeout: 500 });
  const { spaceSlug } = useParams();
  const spaceExport = useExportDisabled(spaceSlug);
  // LT4: Seitenschutz und Löschrecht erst laden, wenn das Menü offen ist
  const [menuOpened, setMenuOpened] = useState(false);
  const { data: policy } = usePagePolicyInfo(node.id, menuOpened);
  const protection = policy?.protection;
  const exportDisabled = spaceExport.exportDisabled || !!protection?.noExport;
  const exportDisabledLabel =
    spaceExport.exportDisabledLabel ??
    (protection?.noExport ? t("This page is protected and cannot be exported.") : null);
  const noCopy = !!protection?.noCopy;
  const noOtherSpace = !!protection?.noOtherSpace;
  const copyLabel = t("This page is protected and cannot be copied.");
  const otherSpaceLabel = t(
    "This page is protected and cannot be moved or copied to another space.",
  );
  const navigate = useNavigate();
  const { openDeleteModal } = useDeletePageModal();
  const { handleDelete } = useTreeMutation(node.spaceId);
  const [data, setData] = useAtom(treeDataAtom);
  const emit = useQueryEmit();
  const [exportOpened, { open: openExportModal, close: closeExportModal }] =
    useDisclosure(false);
  const [
    movePageModalOpened,
    { open: openMovePageModal, close: closeMoveSpaceModal },
  ] = useDisclosure(false);
  const [
    copyPageModalOpened,
    { open: openCopyPageModal, close: closeCopySpaceModal },
  ] = useDisclosure(false);
  const favoriteIds = useFavoriteIds("page", node.spaceId);
  const addFavorite = useAddFavoriteMutation();
  const removeFavorite = useRemoveFavoriteMutation();
  const isFavorited = favoriteIds.has(node.id);

  const handleCopyLink = () => {
    const pageUrl =
      getAppUrl() + buildPageUrl(spaceSlug, node.slugId, node.name);
    clipboard.copy(pageUrl);
    notifications.show({ message: t("Link copied") });
  };

  const handleDuplicatePage = async () => {
    try {
      const duplicatedPage = await duplicatePage({ pageId: node.id });

      // figure out parent + insertion index
      const siblings = treeModel.siblingsOf(
        spaceRoots(data, node.spaceId),
        node.id,
      );
      const parentId = siblings?.parentId ?? null;
      const currentIndex = siblings?.index ?? 0;
      const newIndex = currentIndex + 1;

      const treeNodeData: SpaceTreeNode = {
        id: duplicatedPage.id,
        slugId: duplicatedPage.slugId,
        name: duplicatedPage.title,
        position: duplicatedPage.position,
        spaceId: duplicatedPage.spaceId,
        parentPageId: duplicatedPage.parentPageId,
        icon: duplicatedPage.icon,
        hasChildren: duplicatedPage.hasChildren,
        canEdit: true,
        children: [],
      };

      setData((prev) =>
        updateSpaceRoots(prev, node.spaceId, (roots) =>
          treeModel.insert(roots, parentId, treeNodeData, newIndex),
        ),
      );

      setTimeout(() => {
        emit({
          operation: "addTreeNode",
          spaceId: node.spaceId,
          payload: {
            parentId,
            index: newIndex,
            data: treeNodeData,
          },
        });
      }, 50);

      navigate(
        buildPageUrl(spaceSlug, duplicatedPage.slugId, duplicatedPage.title),
      );
      notifications.show({ message: t("Page duplicated successfully") });
    } catch (err: any) {
      notifications.show({
        message: lt4ErrorMessage(err, t, t("An error occurred")),
        color: "red",
      });
    }
  };

  return (
    <>
      <Menu shadow="md" width={220} onChange={setMenuOpened}>
        <Menu.Target>
          <ActionIcon
            variant="subtle"
            color="gray"
            className={classes.actionIcon}
            aria-label={t("Page menu for {{name}}", { name: getPageTitle(node.name, node.isBase, t) })}
            tabIndex={-1}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            <IconDotsVertical
              style={{ width: rem(20), height: rem(20) }}
              stroke={2}
            />
          </ActionIcon>
        </Menu.Target>

        <Menu.Dropdown>
          <Menu.Item
            leftSection={<IconLink size={16} />}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleCopyLink();
            }}
          >
            {t("Copy link")}
          </Menu.Item>

          <Menu.Item
            leftSection={
              isFavorited ? <IconStarFilled size={16} /> : <IconStar size={16} />
            }
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (isFavorited) {
                removeFavorite.mutate({ type: "page", pageId: node.id });
              } else {
                addFavorite.mutate({ type: "page", pageId: node.id });
              }
            }}
          >
            {isFavorited ? t("Remove from favorites") : t("Add to favorites")}
          </Menu.Item>

          <Tooltip
            label={exportDisabledLabel}
            disabled={!exportDisabled}
            position="right"
            withArrow
          >
            <Menu.Item
              leftSection={<IconFileExport size={16} />}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (exportDisabled) return;
                openExportModal();
              }}
              data-disabled={exportDisabled || undefined}
              aria-disabled={exportDisabled || undefined}
            >
              {t("Export page")}
            </Menu.Item>
          </Tooltip>

          {/* LT4-Fork: Rollen-Recht "Seiten kopieren" bei nur Leserecht */}
          {!canEdit && canCopyReadOnly && (
            <ProtectedItem label={noCopy ? copyLabel : otherSpaceLabel} blocked={noCopy || noOtherSpace}>
              <Menu.Item
                leftSection={<IconCopy size={16} />}
                data-disabled={noCopy || noOtherSpace || undefined}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (noCopy || noOtherSpace) return;
                  openCopyPageModal();
                }}
              >
                {t("Copy to space")}
              </Menu.Item>
            </ProtectedItem>
          )}

          {canEdit && (
            <>
              <ProtectedItem label={copyLabel} blocked={noCopy}>
                <Menu.Item
                  leftSection={<IconCopy size={16} />}
                  data-disabled={noCopy || undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (noCopy) return;
                    handleDuplicatePage();
                  }}
                >
                  {t("Duplicate")}
                </Menu.Item>
              </ProtectedItem>

              <ProtectedItem label={otherSpaceLabel} blocked={noOtherSpace}>
                <Menu.Item
                  leftSection={<IconArrowRight size={16} />}
                  data-disabled={noOtherSpace || undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (noOtherSpace) return;
                    openMovePageModal();
                  }}
                >
                  {t("Move")}
                </Menu.Item>
              </ProtectedItem>

              <ProtectedItem label={noCopy ? copyLabel : otherSpaceLabel} blocked={noCopy || noOtherSpace}>
                <Menu.Item
                  leftSection={<IconCopy size={16} />}
                  data-disabled={noCopy || noOtherSpace || undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (noCopy || noOtherSpace) return;
                    openCopyPageModal();
                  }}
                >
                  {t("Copy to space")}
                </Menu.Item>
              </ProtectedItem>

              <Menu.Divider />
              {policy && !policy.canDeleteDirectly ? (
                <MarkForDeletionMenuItem
                  pageId={node.id}
                  marked={!!policy.deleteRequest}
                  onClickCapture={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                />
              ) : (
                <Menu.Item
                  c="red"
                  leftSection={<IconTrash size={16} />}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    openDeleteModal({
                      onConfirm: () => handleDelete(node.id),
                    });
                  }}
                >
                  {t("Move to trash")}
                </Menu.Item>
              )}
            </>
          )}
        </Menu.Dropdown>
      </Menu>

      <MovePageModal
        pageId={node.id}
        slugId={node.slugId}
        currentSpaceSlug={spaceSlug}
        onClose={closeMoveSpaceModal}
        open={movePageModalOpened}
      />

      <CopyPageModal
        pageId={node.id}
        currentSpaceSlug={spaceSlug}
        onClose={closeCopySpaceModal}
        open={copyPageModalOpened}
      />

      <ExportModal
        type="page"
        id={node.id}
        open={exportOpened}
        onClose={closeExportModal}
      />
    </>
  );
}

/** LT4: Tooltip mit Grund, wenn ein Menüpunkt durch den Seitenschutz gesperrt ist. */
function ProtectedItem({
  label,
  blocked,
  children,
}: {
  label: string;
  blocked: boolean;
  children: ReactElement;
}) {
  return (
    <Tooltip label={label} disabled={!blocked} position="right" withArrow multiline w={240}>
      {children}
    </Tooltip>
  );
}
