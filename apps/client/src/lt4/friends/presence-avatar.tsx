// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { Indicator } from "@mantine/core";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import { shortTimeAgo } from "@/lib/time.ts";
import i18n from "@/i18n.ts";

export function PresenceAvatar({
  name,
  avatarUrl,
  online,
  size = 36,
}: {
  name: string | null;
  avatarUrl: string | null;
  online: boolean | null;
  size?: number;
}) {
  return (
    <Indicator
      position="bottom-end"
      offset={5}
      size={11}
      withBorder
      color={online ? "green" : "gray"}
      disabled={online === null}
      aria-hidden
    >
      <CustomAvatar avatarUrl={avatarUrl ?? undefined} name={name ?? "?"} size={size} radius="xl" />
    </Indicator>
  );
}

/** "Online" oder "Zuletzt aktiv vor …". */
export function presenceText(online: boolean, lastActiveAt: string | null) {
  if (online) return i18n.t("Online");
  if (!lastActiveAt) return i18n.t("Offline");
  return i18n.t("Last active {{time}}", { time: shortTimeAgo(new Date(lastActiveAt)) });
}
