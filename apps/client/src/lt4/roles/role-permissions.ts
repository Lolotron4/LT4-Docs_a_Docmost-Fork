// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
export const LT4_PERMISSIONS = [
  "settings",
  "members",
  "members_all",
  "members_lower",
  "members_same",
  "members_email",
  "members_invites",
  "edit_timeouts",
  "spaces",
  "groups",
  "groups_all",
  "groups_own",
  "roles",
  "announcements",
  "templates_create",
  "templates",
  "pages_root",
  "pages_delete",
  "pages_copy",
  "shares_unrestricted",
  "assignments",
  "homework",
  "albums_create",
  "albums",
  "ai_manage",
  "ai_use",
  "api_use",
  "api",
  "audit",
  "page_stats",
  "files_use",
  "files",
  "history_delete",
  "friends",
  "presence_all",
  "chat_all",
  "grades",
  "attendance",
  "emojis",
  "webhooks",
  "backups",
  "storage",
  "scim",
] as const;

export type Lt4Permission = (typeof LT4_PERMISSIONS)[number];

/**
 * Sichtbarkeit in Stufen, von weit nach eng. Eine Rolle hat höchstens eine
 * Stufe; ohne Stufe ist der Punkt in den Einstellungen ausgeblendet.
 */
export type PermissionLevel = {
  id: string;
  label: string;
  description: string;
  options: Lt4Permission[];
  noneLabel: string;
};

export const MEMBER_LEVEL: PermissionLevel = {
  id: "members",
  label: "Members in the workspace settings",
  description:
    "Who this role sees in the member list. A person's highest role counts. People from shared spaces can still be mentioned and shown on pages.",
  options: ["members_all", "members_lower", "members_same"],
  noneLabel: "Nobody (Members is hidden)",
};

export const GROUP_LEVEL: PermissionLevel = {
  id: "groups",
  label: "Groups in the workspace settings",
  description: "Which groups this role sees in the group list.",
  options: ["groups_all", "groups_own"],
  noneLabel: "None (Groups is hidden)",
};

/** Verwaltungsrechte enthalten die passenden Grundrechte (wie im Server). */
export const IMPLIED_BY: Partial<Record<Lt4Permission, Lt4Permission>> = {
  members_all: "members",
  members_invites: "members",
  groups_all: "groups",
  api_use: "api",
  files_use: "files",
  albums_create: "albums",
};

/** Gruppen für die Anzeige im Rollen-Dialog. */
export const PERMISSION_GROUPS: {
  label: string;
  levels?: PermissionLevel[];
  items: Lt4Permission[];
}[] = [
  { label: "Visibility", levels: [MEMBER_LEVEL, GROUP_LEVEL], items: ["members_email", "members_invites"] },
  { label: "Workspace", items: ["settings", "announcements", "emojis", "webhooks", "audit", "page_stats", "files_use", "files", "history_delete", "backups", "storage", "scim"] },
  { label: "People", items: ["members", "groups", "roles", "edit_timeouts", "presence_all", "friends", "chat_all"] },
  { label: "Pages", items: ["pages_root", "pages_delete", "pages_copy"] },
  { label: "Content and tools", items: ["spaces", "shares_unrestricted", "assignments", "homework", "grades", "attendance", "albums_create", "albums", "templates_create", "templates", "ai_use", "ai_manage", "api_use", "api"] },
];

export const PERMISSION_LABELS: Record<
  Lt4Permission,
  { label: string; description: string }
> = {
  settings: {
    label: "Manage workspace settings",
    description: "General settings, security, sign-in, integrations and public sharing",
  },
  members: {
    label: "Manage members",
    description:
      "Invite people, create join links, assign roles, deactivate and remove members",
  },
  members_all: {
    label: "Sees all members",
    description: "Everyone",
  },
  members_lower: {
    label: "Sees members of own roles and below",
    description: "Own roles and lower roles",
  },
  members_same: {
    label: "Sees only members of own roles",
    description: "Only own roles",
  },
  groups_all: {
    label: "Sees all groups",
    description: "All groups",
  },
  groups_own: {
    label: "Sees only own groups",
    description: "Only groups they are a member of",
  },
  members_email: {
    label: "See email addresses",
    description:
      "See the email addresses of other people (member lists, profiles, search). Without this right only names are shown.",
  },
  members_invites: {
    label: "See pending invitations",
    description:
      "See the list of pending invitations under Members. Without the right to see email addresses they are shortened.",
  },
  api_use: {
    label: "Use API keys",
    description:
      "Create and use own API keys (also for MCP). Without this right existing keys stop working.",
  },
  files_use: {
    label: "Use the file manager",
    description:
      "Open the file manager (Files) for all spaces and single spaces. Files on pages can always be opened.",
  },
  edit_timeouts: {
    label: "Edit timeouts",
    description:
      "Temporarily stop people or groups from editing pages (for example against trolling), and lift such timeouts. Only people below your own role.",
  },
  spaces: {
    label: "Manage spaces",
    description: "Create spaces and manage all spaces of the workspace",
  },
  groups: {
    label: "Manage groups",
    description: "Create groups and change their members",
  },
  roles: {
    label: "Manage roles",
    description: "Create, rename and edit roles below your own role",
  },
  announcements: {
    label: "Manage announcements",
    description: "Create, change and remove banners for the workspace",
  },
  emojis: {
    label: "Manage own emojis and stickers",
    description: "Upload, rename, hide and delete own emojis and stickers for the workspace",
  },
  templates_create: {
    label: "Create templates",
    description:
      "Create new templates and manage your own templates (where they can be used, delete)",
  },
  templates: {
    label: "Manage templates",
    description:
      "Manage templates of others: change where they can be used, edit and delete them",
  },
  pages_root: {
    label: "Create top-level pages",
    description:
      "Create pages at the top level of a space (also import, move to the top or copy into another space). Without this right only subpages can be created. Admins of a space are not restricted.",
  },
  pages_delete: {
    label: "Delete pages",
    description:
      "Move pages to the trash directly. Without this right pages can only be marked for deletion; an admin of the space or a workspace admin confirms it.",
  },
  pages_copy: {
    label: "Copy pages to other spaces",
    description:
      "Copy pages into a space you can edit, even from spaces where you can only read",
  },
  shares_unrestricted: {
    label: "Public links without restrictions",
    description:
      "Create public links without expiry date or password, even when the workspace rules require them",
  },
  assignments: {
    label: "Manage all assignments",
    description:
      "Unlock locked assignment pages and extend deadlines, also for assignments of others",
  },
  homework: {
    label: "Manage homework calendar",
    description:
      "Add homework, class tests and appointments for all groups, change entries of others and see who has ticked them off. Without this right entries are possible for oneself and for spaces with edit access.",
  },
  albums_create: {
    label: "Create albums",
    description: "Create albums under Music that everyone can play, and change own albums. Everyone can have own playlists.",
  },
  albums: {
    label: "Manage albums",
    description: "Change and delete albums of others",
  },
  ai_manage: {
    label: "Manage AI assistant",
    description: "Set up provider, keys and who may use the AI assistant",
  },
  ai_use: {
    label: "Use AI assistant",
    description: "Always allowed to use the AI assistant, even when it is limited to certain people",
  },
  api: {
    label: "Manage all API keys",
    description: "See and revoke API keys of all members",
  },
  webhooks: {
    label: "Manage webhooks",
    description: "Set up messages to Discord or other services for new pages, comments and more",
  },
  audit: {
    label: "View audit log",
    description: "See who changed what in the workspace",
  },
  page_stats: {
    label: "View page statistics with names",
    description:
      "See for every page who opened it and when, and who has not opened it yet",
  },
  friends: {
    label: "Friends and chat",
    description:
      "Add friends, see which friends are online and chat with them. Messages are deleted automatically after the retention period (default 30 days).",
  },
  presence_all: {
    label: "See everyone's online status",
    description:
      "See in the friends menu who of all members is online and when they were last active (online monitor)",
  },
  chat_all: {
    label: "Message everyone",
    description:
      "Start chats with every member, even without friendship and regardless of their chat settings. Blocking still applies unless the role is a block exception.",
  },
  files: {
    label: "Manage files",
    description:
      "In the file manager, delete any file in all spaces you can see and clean up unused files. Without this right only space admins can, and everyone can delete their own unused uploads.",
  },
  history_delete: {
    label: "Delete page history",
    description:
      "Delete old versions from the page history: single versions, all versions older than a given age, or automatically",
  },
  attendance: {
    label: "View and record all attendance",
    description:
      "See and record attendance in every seating plan you can open, not only on pages you can edit",
  },
  grades: {
    label: "View all grade overviews",
    description:
      "See the points of all people in fill-in-the-blank, quiz and other task blocks in every space, not only on pages you can edit",
  },
  storage: {
    label: "Manage external storage",
    description:
      "Connect external storage (Nextcloud, Storage Box, Dropbox, OneDrive, Google Drive, S3 …) with its access data, and move files between the server and external storage.",
  },
  backups: {
    label: "Manage backups",
    description:
      "Create, download and restore backups of the whole instance. Restoring replaces all data.",
  },
  scim: {
    label: "Manage SCIM provisioning",
    description:
      "Connect an identity provider (Entra ID, Okta, Authentik ...) that creates, changes and removes accounts and groups",
  },
};

/** Für ältere zwischengespeicherte Sitzungen ohne permissions-Feld. */
export function fallbackPermissions(role?: string | null): string[] {
  if (role === "owner") return [...LT4_PERMISSIONS];
  if (role === "admin") return LT4_PERMISSIONS.filter((p) => p !== "backups" && p !== "scim" && p !== "storage");
  // Mit den engeren Stufen, wie der Server sie liefert
  return [...BASIC_PERMISSIONS, "members_lower", "members_same", "groups_own"];
}

/** Grundrechte, die neue Rollen standardmäßig haben (abwählbar). */
export const BASIC_PERMISSIONS: Lt4Permission[] = [
  "members_all",
  "members_email",
  "members_invites",
  "groups_all",
  "pages_root",
  "pages_delete",
  "api_use",
  "files_use",
  "friends",
  "albums_create",
];
