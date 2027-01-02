// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Ersatz für den Avatar aus apps/client: ohne Server gibt es keine Profilbilder.
import { Avatar, type AvatarProps } from "@mantine/core";

export const CustomAvatar = ({ avatarUrl: _, name, ...props }: AvatarProps & { avatarUrl?: string; name: string }) => (
  <Avatar name={name} color="initials" {...props} />
);
