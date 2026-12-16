import { Menu, ActionIcon } from "@mantine/core";
import React, { useState } from "react";
import { IconDots, IconTrash, IconUserOff, IconUserCheck, IconClockPause } from "@tabler/icons-react";
import { EditTimeoutModal } from "@/lt4/edit-timeout/edit-timeout-modal";
import { ResetMemberMfaItem } from "@/lt4/mfa/components/reset-member-mfa-item";
import { SetMemberPasswordItem } from "@/lt4/accounts/components/set-member-password-item";
import { useTranslation } from "react-i18next";
import useUserRole from "@/hooks/use-user-role.tsx";
import { useMemberActions } from "@/features/workspace/hooks/use-member-actions.tsx";

interface Props {
  userId: string;
  name: string;
  deactivatedAt: Date | null;
}
export default function MemberActionMenu({
  userId,
  name,
  deactivatedAt,
}: Props) {
  const { t } = useTranslation();
  const { can } = useUserRole();
  const isAdmin = can("members");
  // LT4: Bearbeitung sperren (Editor-Timeout)
  const canTimeout = can("edit_timeouts");
  const [timeoutOpen, setTimeoutOpen] = useState(false);

  const isDeactivated = !!deactivatedAt;

  const { openDeactivateModal, openDeleteModal } = useMemberActions({
    userId,
    isDeactivated,
  });

  return (
    <>
      <Menu
        shadow="xl"
        position="bottom-end"
        offset={20}
        width={200}
        withArrow
        arrowPosition="center"
      >
        <Menu.Target>
          <ActionIcon
            variant="subtle"
            c="gray"
            aria-label={t("Member actions for {{name}}", { name })}
          >
            <IconDots size={20} stroke={2} />
          </ActionIcon>
        </Menu.Target>

        <Menu.Dropdown>
          <Menu.Item
            onClick={openDeactivateModal}
            leftSection={
              isDeactivated ? (
                <IconUserCheck size={16} />
              ) : (
                <IconUserOff size={16} />
              )
            }
            disabled={!isAdmin}
          >
            {isDeactivated ? t("Activate member") : t("Deactivate member")}
          </Menu.Item>

          {canTimeout && !isDeactivated && (
            <Menu.Item
              onClick={() => setTimeoutOpen(true)}
              leftSection={<IconClockPause size={16} />}
            >
              {t("Pause editing")}
            </Menu.Item>
          )}

          <SetMemberPasswordItem userId={userId} name={name} disabled={!isAdmin} />

          <ResetMemberMfaItem userId={userId} name={name} disabled={!isAdmin} />

          <Menu.Divider />

          <Menu.Item
            c="red"
            onClick={openDeleteModal}
            leftSection={<IconTrash size={16} />}
            disabled={!isAdmin}
          >
            {t("Delete member")}
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
      {canTimeout && (
        <EditTimeoutModal
          opened={timeoutOpen}
          onClose={() => setTimeoutOpen(false)}
          presetUser={{ id: userId, name }}
        />
      )}
    </>
  );
}
