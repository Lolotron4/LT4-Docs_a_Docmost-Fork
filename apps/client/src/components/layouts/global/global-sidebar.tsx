import useUserRole from "@/hooks/use-user-role.tsx";
import { useEffect, useState } from "react";
import { ScrollArea, Text, Divider, Modal, UnstyledButton, Tooltip, Badge } from "@mantine/core";
import {
  IconHome,
  IconClock,
  IconStar,
  IconLayoutGrid,
  IconSettings,
  IconUserPlus,
  IconTemplate,
  IconRosetteDiscountCheck,
  IconChecklist,
  IconClockExclamation,
  IconInbox,
  IconCalendarEvent,
  IconCloudDown,
  IconTransform,
  IconSchool,
  IconFiles,
} from "@tabler/icons-react";
import { Link, useLocation } from "react-router-dom";
import classes from "./global-sidebar.module.css";
import { useTranslation } from "react-i18next";
import { useAtom } from "jotai";
import { mobileSidebarAtom } from "@/components/layouts/global/hooks/atoms/sidebar-atom";
import { useToggleSidebar } from "@/components/layouts/global/hooks/hooks/use-toggle-sidebar";
import {
  prefetchFavorites,
  useFavoritesQuery,
} from "@/features/favorite/queries/favorite-query";
import {
  prefetchSpace,
  prefetchSpacesPage,
} from "@/features/space/queries/space-query";
import { prefetchTemplates } from "@/lt4/template/queries/template-query";
import { getSpaceUrl } from "@/lib/config";
import { useDisclosure } from "@mantine/hooks";
import { WorkspaceInviteForm } from "@/features/workspace/components/members/components/workspace-invite-form";
import { CustomAvatar } from "@/components/ui/custom-avatar";
import { AvatarIconType } from "@/features/attachments/types/attachment.types";
import { useHasFeature } from "@/lt4/hooks/use-feature";
import { Feature } from "@/lt4/features";
import { useUpgradeLabel } from "@/lt4/hooks/use-upgrade-label";
import { useTaskCounts } from "@/lt4/tasks/task-service";
import { useHomeworkCounts } from "@/lt4/homework/homework-service";
import { useGradeSpaces } from "@/lt4/grades/grades-service";
import { useDeleteRequestCount } from "@/lt4/page-policy/page-policy";
import { IconMusic, IconTrashX } from "@tabler/icons-react";

export default function GlobalSidebar() {
  const { t } = useTranslation();
  const { can } = useUserRole();
  const location = useLocation();
  const [active, setActive] = useState(location.pathname);
  const [mobileSidebarOpened] = useAtom(mobileSidebarAtom);
  const toggleMobileSidebar = useToggleSidebar(mobileSidebarAtom);
  const hasTemplates = useHasFeature(Feature.TEMPLATES);
  const hasReviews = useHasFeature(Feature.PAGE_VERIFICATION);
  const upgradeLabel = useUpgradeLabel();
  // LT4: Aufgaben-Zähler (fällig/überfällig rot, sonst offene grau)
  const { data: taskCounts } = useTaskCounts();
  // LT4: offene Hausaufgaben der nächsten 7 Tage, rot = bis morgen
  const { data: homeworkCounts } = useHomeworkCounts();
  // LT4: Notenübersicht nur, wenn man in mindestens einem Bereich Noten sehen darf
  const { data: gradeSpaces } = useGradeSpaces();
  const hasGrades = (gradeSpaces?.items?.length ?? 0) > 0;
  // LT4: Löschanfragen nur für Admins von Bereichen, mit Zähler
  const { data: deleteRequests } = useDeleteRequestCount();
  const mainNavItems: {
    label: string;
    icon: typeof IconHome;
    path: string;
    disabled?: boolean;
    prefetch?: () => void;
    badge?: { count: number; color: string } | null;
  }[] = [
    { label: "Home", icon: IconHome, path: "/home" },
    {
      label: "Favorites",
      icon: IconStar,
      path: "/favorites",
      prefetch: () => prefetchFavorites("page"),
    },
    {
      label: "My tasks",
      icon: IconChecklist,
      path: "/tasks",
      badge: taskCounts?.due
        ? { count: taskCounts.due, color: "red" }
        : taskCounts?.open
          ? { count: taskCounts.open, color: "gray" }
          : null,
    },
    {
      label: "Homework calendar",
      icon: IconCalendarEvent,
      path: "/homework",
      badge: homeworkCounts?.due
        ? { count: homeworkCounts.due, color: "red" }
        : homeworkCounts?.open
          ? { count: homeworkCounts.open, color: "gray" }
          : null,
    },
    // LT4: eigene Playlisten und Alben für alle
    { label: "Music", icon: IconMusic, path: "/music" },
    {
      label: "Spaces",
      icon: IconLayoutGrid,
      path: "/spaces",
      prefetch: () => prefetchSpacesPage(),
    },
    {
      label: "Templates",
      icon: IconTemplate,
      path: "/templates",
      disabled: !hasTemplates,
      prefetch: () => prefetchTemplates(),
    },
    ...(hasReviews
      ? [{ label: "Reviews", icon: IconRosetteDiscountCheck, path: "/reviews" }]
      : []),
    { label: "Outdated pages", icon: IconClockExclamation, path: "/outdated-pages" },
    { label: "Assignments", icon: IconInbox, path: "/assignments" },
    ...(hasGrades ? [{ label: "Grade overview", icon: IconSchool, path: "/grades" }] : []),
    ...(deleteRequests?.canDecide && deleteRequests.count > 0
      ? [
          {
            label: "Deletion requests",
            icon: IconTrashX,
            path: "/delete-requests",
            badge: { count: deleteRequests.count, color: "red" },
          },
        ]
      : []),
    // LT4: Rollenrecht "Datei-Manager nutzen"
    ...(can("files_use") ? [{ label: "Files", icon: IconFiles, path: "/files" }] : []),
    { label: "Offline pages", icon: IconCloudDown, path: "/offline" },
    { label: "Convert files", icon: IconTransform, path: "/convert" },
  ];
  const { data: favoriteSpacesData, isPending: isFavoritesPending } = useFavoritesQuery("space");
  const favoriteSpaces = favoriteSpacesData?.pages.flatMap((p) => p.items) ?? [];
  const sortedFavoriteSpaces = [...favoriteSpaces]
    .filter((fav) => fav.space)
    .sort((a, b) => {
      const cmp = (a.space!.name ?? "").localeCompare(b.space!.name ?? "", undefined, { sensitivity: "base" });
      return cmp !== 0 ? cmp : a.id.localeCompare(b.id);
    });
  const [inviteOpened, { open: openInvite, close: closeInvite }] =
    useDisclosure(false);

  useEffect(() => {
    setActive(location.pathname);
  }, [location.pathname]);

  const handleNavClick = () => {
    if (mobileSidebarOpened) {
      toggleMobileSidebar();
    }
  };

  return (
    <div className={classes.navbar}>
      <ScrollArea w="100%" style={{ flex: 1 }}>
        <div className={classes.section}>
          {mainNavItems.map((item) =>
            item.disabled ? (
              <Tooltip
                key={item.label}
                label={upgradeLabel}
                position="right"
                withArrow
              >
                <UnstyledButton
                  className={classes.link}
                  data-disabled
                  aria-disabled="true"
                  tabIndex={-1}
                >
                  <item.icon className={classes.linkIcon} stroke={2} />
                  <span>{t(item.label)}</span>
                </UnstyledButton>
              </Tooltip>
            ) : (
              <Link
                key={item.label}
                className={classes.link}
                data-active={active === item.path || undefined}
                aria-current={active === item.path ? "page" : undefined}
                to={item.path}
                onClick={handleNavClick}
                onMouseEnter={item.prefetch}
              >
                <item.icon className={classes.linkIcon} stroke={2} />
                <span>{t(item.label)}</span>
                {item.badge && (
                  <Badge size="xs" circle={item.badge.count < 10} variant="filled" color={item.badge.color} ml="auto" mr={6}>
                    {item.badge.count > 99 ? "99+" : item.badge.count}
                  </Badge>
                )}
              </Link>
            ),
          )}
        </div>

        <Divider my="xs" />
        <div className={classes.section}>
          <Text component="h2" className={classes.sectionHeader}>{t("Favorite spaces")}</Text>
          {!isFavoritesPending && sortedFavoriteSpaces.length === 0 ? (
            <Text size="xs" c="dimmed" pl="xs" py={4}>
              {t("Favorite spaces appear here")}
            </Text>
          ) : (
            <>
              {sortedFavoriteSpaces.slice(0, 10).map((fav) => (
                <Link
                  key={fav.id}
                  className={classes.spaceItem}
                  to={getSpaceUrl(fav.space!.slug)}
                  onClick={handleNavClick}
                  onMouseEnter={() =>
                    prefetchSpace(fav.space!.slug, fav.space!.id)
                  }
                >
                  <CustomAvatar
                    name={fav.space!.name}
                    avatarUrl={fav.space!.logo}
                    type={AvatarIconType.SPACE_ICON}
                    color="initials"
                    variant="filled"
                    size={20}
                  />
                  <Text size="sm" fw={500} lineClamp={1}>
                    {fav.space!.name}
                  </Text>
                  {fav.space!.archivedAt && (
                    <Badge
                      size="xs"
                      variant="light"
                      color="gray"
                      style={{ flexShrink: 0 }}
                    >
                      {t("Archived")}
                    </Badge>
                  )}
                </Link>
              ))}
              {sortedFavoriteSpaces.length > 10 && (
                <Link
                  className={classes.spaceItem}
                  to="/spaces"
                  onClick={handleNavClick}
                  onMouseEnter={() => prefetchSpacesPage()}
                >
                  <Text size="xs" c="dimmed">
                    {t("View all")}
                  </Text>
                </Link>
              )}
            </>
          )}
        </div>

      </ScrollArea>

      <div className={classes.bottomSection}>
        {/* LT4: Einladen klappt nur mit dem Recht „Mitglieder verwalten“ */}
        {can("members") && (
          <UnstyledButton
            className={classes.link}
            onClick={openInvite}
          >
            <IconUserPlus className={classes.linkIcon} stroke={2} />
            <span>{t("Invite People")}</span>
          </UnstyledButton>
        )}
        <Link
          className={classes.link}
          data-active={active.startsWith("/settings") || undefined}
          aria-current={active.startsWith("/settings") ? "page" : undefined}
          to="/settings/account/profile"
          onClick={handleNavClick}
        >
          <IconSettings className={classes.linkIcon} stroke={2} />
          <span>{t("Settings")}</span>
        </Link>
      </div>

      <Modal
        size="550"
        opened={inviteOpened}
        onClose={closeInvite}
        title={t("Invite new members")}
        centered
      >
        <Divider size="xs" mb="xs" />
        <ScrollArea h="80%">
          <WorkspaceInviteForm onClose={closeInvite} />
        </ScrollArea>
      </Modal>
    </div>
  );
}
