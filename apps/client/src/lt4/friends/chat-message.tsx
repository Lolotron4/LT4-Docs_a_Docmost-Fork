// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Darstellung einer Chat-Nachricht (Text, GIF, Datei, Sprachnachricht, Umfrage).
import { useState } from "react";
import {
  ActionIcon,
  Anchor,
  Box,
  Button,
  Checkbox,
  Group,
  Image,
  Progress,
  Radio,
  Stack,
  Text,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import {
  IconChartBar,
  IconDownload,
  IconFile,
  IconLock,
  IconMicrophone,
  IconTrash,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { isToday } from "date-fns";
import { formatLocalized } from "@/lib/date-locale.ts";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import {
  chatFileUrl,
  gifMediaUrl,
  useGifFavorites,
  IChatMember,
  IChatMessage,
  IPollData,
  useClosePoll,
  useVote,
} from "./friends-service";
import { ChatText } from "./chat-text";
import { GameMessage } from "../games/game-message";
import { GifStar } from "./gif-star";
import { StickerContent } from "./sticker-picker";
import classes from "./friends.module.css";

export function timeLabel(iso: string) {
  const d = new Date(iso);
  return isToday(d)
    ? formatLocalized(d, "h:mm a", "p")
    : formatLocalized(d, "MMM d, h:mm a", "Pp");
}

export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1).replace(/\.0$/, "")} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2).replace(/\.?0+$/, "")} GB`;
}

export function formatDuration(ms: number) {
  const s = Math.round(ms / 1000);
  if (s >= 3600) {
    const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
    return `${Math.floor(s / 3600)}:${mm}:${String(s % 60).padStart(2, "0")}`;
  }
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Text der Gruppen-Ereignisse ("Anna hat Ben hinzugefügt"). */
export function systemText(t: (k: string, o?: any) => string, data: any): string {
  const actor = data?.actorName ?? "?";
  const names = (data?.names ?? []).join(", ");
  switch (data?.event) {
    case "created":
      return t("{{actor}} created the group “{{name}}”", { actor, name: data?.name ?? "" });
    case "renamed":
      return t("{{actor}} renamed the group to “{{name}}”", { actor, name: data?.name ?? "" });
    case "added":
      return t("{{actor}} added {{names}}", { actor, names });
    case "removed":
      return t("{{actor}} removed {{names}}", { actor, names });
    case "left":
      return t("{{actor}} left the group", { actor });
    case "call": {
      if (data?.outcome === "missed") return t("Missed call from {{actor}}", { actor });
      if (data?.outcome === "declined") return t("Call from {{actor}} declined", { actor });
      return t("Voice chat started by {{actor}}, duration {{duration}}", {
        actor,
        duration: formatDuration(Number(data?.durationMs) || 0),
      });
    }
    default:
      return "";
  }
}

function FileContent({ m }: { m: IChatMessage }) {
  const { t } = useTranslation();
  const d = m.data ?? {};
  if (d.expired) {
    return (
      <Text size="sm" fs="italic" c="dimmed">
        {t("This file has expired and was deleted.")}
      </Text>
    );
  }
  const isImage = /^image\/(png|jpeg|gif|webp|avif)$/.test(d.mime ?? "");
  const isVideo = /^video\/(mp4|webm|ogg)$/.test(d.mime ?? "");
  const caption = m.body && m.body !== d.name ? m.body : "";
  return (
    <Stack gap={4}>
      {isImage ? (
        <Anchor href={chatFileUrl(d.fileId)} target="_blank" rel="noopener">
          <Image
            src={chatFileUrl(d.fileId)}
            alt={d.name}
            radius="sm"
            mah={240}
            fit="contain"
            className={classes.media}
          />
        </Anchor>
      ) : isVideo ? (
        <video src={chatFileUrl(d.fileId)} controls preload="metadata" className={classes.media} />
      ) : (
        <Group gap="xs" wrap="nowrap" className={classes.fileCard}>
          <IconFile size={22} />
          <Box style={{ minWidth: 0, flex: 1 }}>
            <Text size="sm" fw={500} truncate>
              {d.name}
            </Text>
            <Text size="xs" opacity={0.7}>
              {formatSize(Number(d.size) || 0)}
            </Text>
          </Box>
          <Tooltip label={t("Download")} withArrow>
            <ActionIcon
              component="a"
              href={chatFileUrl(d.fileId, true)}
              variant="subtle"
              color="gray"
              aria-label={t("Download")}
            >
              <IconDownload size={16} />
            </ActionIcon>
          </Tooltip>
        </Group>
      )}
      {caption && (
        <ChatText text={caption} />
      )}
    </Stack>
  );
}

function VoiceContent({ m }: { m: IChatMessage }) {
  const { t } = useTranslation();
  const d = m.data ?? {};
  if (d.expired) {
    return (
      <Text size="sm" fs="italic" c="dimmed">
        {t("This voice message has expired and was deleted.")}
      </Text>
    );
  }
  return (
    <Group gap={6} wrap="nowrap">
      <IconMicrophone size={16} />
      <audio src={chatFileUrl(d.fileId)} controls preload="metadata" className={classes.audio} />
      {d.durationMs > 0 && (
        <Text size="xs" opacity={0.75}>
          {formatDuration(d.durationMs)}
        </Text>
      )}
    </Group>
  );
}

function PollContent({
  m,
  meId,
  members,
}: {
  m: IChatMessage;
  meId: string;
  members: IChatMember[];
}) {
  const { t } = useTranslation();
  const poll = m.data as IPollData;
  const votes = m.poll?.votes ?? {};
  const vote = useVote(m.conversationId);
  const close = useClosePoll();
  const mine = poll.options.filter((o) => votes[o.id]?.includes(meId)).map((o) => o.id);
  const [multi, setMulti] = useState<string[] | null>(null);
  const voters = new Set(Object.values(votes).flat());
  const total = voters.size;
  const nameOf = (id: string) => members.find((x) => x.userId === id)?.name ?? "?";
  const closed = !!poll.closed;

  return (
    <Stack gap={6} className={classes.poll}>
      <Group gap={6} wrap="nowrap">
        <IconChartBar size={16} />
        <Text size="sm" fw={600}>
          {poll.question}
        </Text>
      </Group>
      {poll.options.map((o) => {
        const ids = votes[o.id] ?? [];
        const pct = total ? Math.round((ids.length / total) * 100) : 0;
        const checked = poll.multiple ? (multi ?? mine).includes(o.id) : mine.includes(o.id);
        const toggle = () => {
          if (closed) return;
          if (poll.multiple) {
            const cur = multi ?? mine;
            setMulti(cur.includes(o.id) ? cur.filter((x) => x !== o.id) : [...cur, o.id]);
          } else {
            vote.mutate({ id: m.id, optionIds: checked ? [] : [o.id] });
          }
        };
        return (
          <Tooltip
            key={o.id}
            label={ids.map(nameOf).join(", ")}
            disabled={!ids.length}
            withArrow
            multiline
            maw={260}
          >
            <UnstyledButton onClick={toggle} disabled={closed} className={classes.pollOption}>
              <Group gap={6} wrap="nowrap" justify="space-between">
                <Group gap={6} wrap="nowrap" style={{ minWidth: 0 }}>
                  {poll.multiple ? (
                    <Checkbox size="xs" checked={checked} readOnly tabIndex={-1} disabled={closed} />
                  ) : (
                    <Radio size="xs" checked={checked} readOnly tabIndex={-1} disabled={closed} />
                  )}
                  <Text size="sm">{o.text}</Text>
                </Group>
                <Text size="xs" opacity={0.75}>
                  {ids.length}
                </Text>
              </Group>
              <Progress value={pct} size="xs" mt={4} />
            </UnstyledButton>
          </Tooltip>
        );
      })}
      <Group justify="space-between" gap={4}>
        <Text size="xs" opacity={0.75}>
          {closed ? (
            <>
              <IconLock size={11} /> {t("Poll closed")} ·{" "}
            </>
          ) : poll.multiple ? (
            `${t("Multiple answers")} · `
          ) : (
            ""
          )}
          {t("{{count}} votes", { count: total })}
        </Text>
        <Group gap={4}>
          {poll.multiple && multi && !closed && (
            <Button
              size="compact-xs"
              loading={vote.isPending}
              onClick={() => vote.mutate({ id: m.id, optionIds: multi }, { onSuccess: () => setMulti(null) })}
            >
              {t("Vote")}
            </Button>
          )}
          {m.senderId === meId && !closed && (
            <Button size="compact-xs" variant="subtle" color="gray" onClick={() => close.mutate(m.id)}>
              {t("Close poll")}
            </Button>
          )}
        </Group>
      </Group>
    </Stack>
  );
}

function GifContent({ gif }: { gif: { url: string; title: string; width: number; height: number } }) {
  const favorites = useGifFavorites();
  const w = Math.min(240, gif.width);
  return (
    <div className={classes.gifItem}>
      <img
        src={gifMediaUrl(gif.url)}
        alt={gif.title || "GIF"}
        width={w}
        height={Math.round((w * gif.height) / gif.width)}
        loading="lazy"
        className={classes.gif}
      />
      {favorites.available && (
        <GifStar favorite={favorites.isFavorite(gif.url)} onToggle={() => favorites.toggle(gif)} />
      )}
    </div>
  );
}

export function ChatMessage({
  m,
  meId,
  isGroup,
  members,
  showSender,
  readLabel,
  onDelete,
}: {
  m: IChatMessage;
  meId: string;
  isGroup: boolean;
  members: IChatMember[];
  showSender: boolean;
  readLabel: string | null;
  onDelete: (id: string) => void;
}) {
  const { t } = useTranslation();
  if (m.kind === "system") {
    return (
      <Text size="xs" c="dimmed" ta="center" my={4}>
        {systemText(t, m.data)} · {timeLabel(m.createdAt)}
      </Text>
    );
  }
  const mine = m.senderId === meId;
  const sender = members.find((x) => x.userId === m.senderId);
  const bubbleClass =
    m.kind === "gif" || m.kind === "sticker"
      ? classes.bubbleGif
      : m.kind === "poll" || m.kind === "game"
        ? `${classes.bubbleTheirs} ${classes.bubblePoll}`
        : mine
        ? classes.bubbleMine
        : classes.bubbleTheirs;

  let content: React.ReactNode;
  if (m.kind === "gif") {
    const d = m.data ?? {};
    content = <GifContent gif={{ url: d.url, title: d.title ?? "", width: d.width || 200, height: d.height || 200 }} />;
  } else if (m.kind === "sticker") {
    content = <StickerContent data={m.data} name={m.body} />;
  } else if (m.kind === "file") {
    content = <FileContent m={m} />;
  } else if (m.kind === "voice") {
    content = <VoiceContent m={m} />;
  } else if (m.kind === "poll") {
    content = <PollContent m={m} meId={meId} members={members} />;
  } else if (m.kind === "game") {
    content = <GameMessage game={m.game} gameId={m.body} meId={meId} />;
  } else {
    content = <ChatText text={m.body} />;
  }

  return (
    <Group
      justify={mine ? "flex-end" : "flex-start"}
      wrap="nowrap"
      gap={6}
      align="flex-end"
      className={classes.messageRow}
    >
      {!mine && isGroup && (
        <Box w={26} style={{ flexShrink: 0 }}>
          {showSender && (
            <CustomAvatar
              avatarUrl={sender?.avatarUrl ?? undefined}
              name={sender?.name ?? "?"}
              size={26}
              radius="xl"
            />
          )}
        </Box>
      )}
      {mine && (
        <ActionIcon
          size="sm"
          variant="subtle"
          color="gray"
          className={classes.deleteBtn}
          aria-label={t("Delete message")}
          title={t("Delete message")}
          onClick={() => onDelete(m.id)}
        >
          <IconTrash size={14} />
        </ActionIcon>
      )}
      <Box className={bubbleClass} style={m.kind === "poll" ? { minWidth: 230 } : undefined}>
        {!mine && isGroup && showSender && (
          <Text size="xs" fw={600} mb={2} c="blue">
            {sender?.name ?? t("Former member")}
          </Text>
        )}
        {content}
        <Text size="10px" className={classes.bubbleTime}>
          {timeLabel(m.createdAt)}
          {readLabel ? ` · ${readLabel}` : ""}
        </Text>
      </Box>
    </Group>
  );
}
