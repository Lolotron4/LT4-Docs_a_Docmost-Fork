// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Text einer Chat-Nachricht mit klickbaren Links, Seiten-Links und YouTube-Player.
import { useMemo, useState } from "react";
import { ActionIcon, Anchor, Box, Group, Modal, Stack, Text, Button, UnstyledButton } from "@mantine/core";
import {
  IconExternalLink,
  IconFileDescription,
  IconLock,
  IconPlayerPlayFilled,
  IconX,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useSetAtom } from "jotai";
import { buildPageUrl, getPageTitle } from "@/features/page/page.utils";
import { friendsDrawerAtom } from "./friends-atoms";
import { ChatTextPart, parseYoutube, splitChatText } from "./chat-links";
import { usePageLink, usePrivacy, useYoutubeInfo, youtubeThumbUrl } from "./friends-service";
import classes from "./friends.module.css";

const MAX_VIDEOS = 3;

const isPlainClick = (e: React.MouseEvent) =>
  e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey;

function openExternal(url: string) {
  window.open(url, "_blank", "noopener,noreferrer");
}

/** Externer Link: erst nachfragen (abschaltbar unter Meine Einstellungen), dann neuer Tab. */
function ExternalLink({ url, text }: { url: string; text: string }) {
  const { t } = useTranslation();
  const { data: privacy } = usePrivacy();
  const [asking, setAsking] = useState(false);
  const confirm = privacy?.confirmLinks !== false;
  const host = new URL(url).hostname;

  const ask = (e: React.MouseEvent) => {
    if (!confirm) return;
    e.preventDefault();
    setAsking(true);
  };

  return (
    <>
      <Anchor
        href={url}
        target="_blank"
        rel="noopener noreferrer nofollow"
        inherit
        className={classes.link}
        onClick={ask}
        onAuxClick={(e) => e.button === 1 && ask(e)}
      >
        {text}
      </Anchor>
      <Modal
        opened={asking}
        onClose={() => setAsking(false)}
        title={t("Open external link?")}
        size="sm"
        zIndex={400}
        centered
      >
        <Stack gap="sm">
          <Text size="sm">
            {t("This link leaves LT4-Docs and opens the following website:")}
          </Text>
          <Box className={classes.linkTarget}>
            <Text fw={600}>{host}</Text>
            <Text size="xs" c="dimmed" style={{ overflowWrap: "anywhere" }} lineClamp={6}>
              {url}
            </Text>
          </Box>
          <Text size="xs" c="dimmed">
            {t(
              "Only open links you trust and never enter your password there. You can turn off this question under Settings > Preferences.",
            )}
          </Text>
          <Group justify="flex-end" gap="xs">
            <Button variant="default" onClick={() => setAsking(false)}>
              {t("Cancel")}
            </Button>
            <Button
              data-autofocus
              leftSection={<IconExternalLink size={16} />}
              onClick={() => {
                setAsking(false);
                openExternal(url);
              }}
            >
              {t("Open link")}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
}

/** Interner Link: bleibt in der App, das Freunde-Menü schließt sich. */
function InternalAnchor({ to, children }: { to: string; children: React.ReactNode }) {
  const navigate = useNavigate();
  const setOpen = useSetAtom(friendsDrawerAtom);
  return (
    <Anchor
      href={to}
      inherit
      className={classes.link}
      onClick={(e) => {
        if (!isPlainClick(e)) return;
        e.preventDefault();
        setOpen(false);
        navigate(to);
      }}
    >
      {children}
    </Anchor>
  );
}

/** Seiten-Link: Titel und Klick nur, wenn die lesende Person die Seite öffnen darf. */
function PageLink({ part }: { part: Extract<ChatTextPart, { kind: "page" }> }) {
  const { t } = useTranslation();
  const { data, isLoading, isError } = usePageLink(part.pageId);
  if (isLoading) {
    return (
      <span className={classes.pageLink}>
        <IconFileDescription size={14} /> …
      </span>
    );
  }
  if (isError || !data) {
    return (
      <span
        className={`${classes.pageLink} ${classes.pageLinkLocked}`}
        title={t("The page does not exist or you are not allowed to open it.")}
      >
        <IconLock size={14} /> {t("Page without access")}
      </span>
    );
  }
  return (
    <InternalAnchor
      to={buildPageUrl(data.spaceSlug, data.slugId, data.title ?? undefined) + part.hash}
    >
      <span className={classes.pageLink} title={data.spaceName ?? undefined}>
        {data.icon ? <span>{data.icon}</span> : <IconFileDescription size={14} />}{" "}
        {getPageTitle(data.title, undefined, t)}
      </span>
    </InternalAnchor>
  );
}

/** YouTube: Vorschau vom eigenen Server, der Player lädt erst nach dem Klick. */
function YoutubeEmbed({ id, start }: { id: string; start: number }) {
  const { t } = useTranslation();
  const [playing, setPlaying] = useState(false);
  const [thumb, setThumb] = useState(true);
  const { data } = useYoutubeInfo(id);
  const title = data?.title ?? t("YouTube video");

  return (
    <Box className={classes.youtube}>
      <Box className={classes.youtubeFrame}>
        {playing ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0${start ? `&start=${start}` : ""}`}
            title={title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <UnstyledButton
            className={classes.youtubePlay}
            onClick={() => setPlaying(true)}
            aria-label={t("Play video: {{title}}", { title })}
          >
            {thumb && <img src={youtubeThumbUrl(id)} alt="" onError={() => setThumb(false)} />}
            <span className={classes.youtubeIcon}>
              <IconPlayerPlayFilled size={22} />
            </span>
          </UnstyledButton>
        )}
      </Box>
      <Group gap={4} wrap="nowrap" px={8} py={4}>
        <Box style={{ flex: 1, minWidth: 0 }}>
          <Text size="xs" fw={600} lineClamp={2}>
            {title}
          </Text>
          <Text size="10px" opacity={0.75}>
            {playing
              ? (data?.author ?? "YouTube")
              : t("Playing connects your browser to YouTube.")}
          </Text>
        </Box>
        {playing && (
          <ActionIcon
            size="sm"
            variant="subtle"
            color="gray"
            onClick={() => setPlaying(false)}
            aria-label={t("Close video")}
          >
            <IconX size={14} />
          </ActionIcon>
        )}
      </Group>
    </Box>
  );
}

function LinkedParts({ parts }: { parts: ChatTextPart[] }) {
  return (
    <>
      {parts.map((p, i) => {
        switch (p.kind) {
          case "external":
            return <ExternalLink key={i} url={p.url} text={p.text} />;
          case "page":
            return <PageLink key={i} part={p} />;
          case "internal":
            return (
              <InternalAnchor key={i} to={p.path}>
                {p.text}
              </InternalAnchor>
            );
          default:
            return <span key={i}>{p.text}</span>;
        }
      })}
    </>
  );
}

/** Text mit klickbaren Links wie im Chat, ohne Videos (z. B. für Notizen auf Seiten). */
export function LinkedText({ text }: { text: string }) {
  const parts = useMemo(() => splitChatText(text, window.location.origin), [text]);
  return <LinkedParts parts={parts} />;
}

export function ChatText({ text }: { text: string }) {
  const parts = useMemo(() => splitChatText(text, window.location.origin), [text]);
  const videos = useMemo(() => {
    const found = new Map<string, { id: string; start: number }>();
    for (const p of parts) {
      const video = p.kind === "external" ? parseYoutube(p.url) : null;
      if (video && !found.has(video.id)) found.set(video.id, video);
    }
    return [...found.values()].slice(0, MAX_VIDEOS);
  }, [parts]);

  return (
    <>
      <Text size="sm" component="div" className={classes.bubbleText}>
        <LinkedParts parts={parts} />
      </Text>
      {videos.map((v) => (
        <YoutubeEmbed key={v.id} id={v.id} start={v.start} />
      ))}
    </>
  );
}
