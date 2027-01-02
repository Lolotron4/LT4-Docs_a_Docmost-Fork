// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Darstellung des Stream-Players: Stream, Ersatzvideo oder Offline-Nachricht.
 * Wird von der Web-Version und der LT4-Docs-App genutzt, darum nur relative
 * Importe. Woher Live-Stand und Videolisten kommen, entscheidet der Aufrufer.
 */
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { ActionIcon, Badge, Button, Group, Loader, Text, Tooltip } from "@mantine/core";
import {
  IconArrowsShuffle,
  IconBrandTwitch,
  IconBrandYoutube,
  IconBroadcast,
  IconExternalLink,
  IconPencil,
  IconPlayerPlay,
  IconRefresh,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  type StreamLiveResult,
  type StreamPlayerAttributes,
  type StreamRef,
  type StreamVideo,
  type StreamVideosResult,
  STREAM_PLATFORM_LABEL,
  isVideoRef,
  normalizeStreamFallback,
  parseStreamLinks,
  parseStreamRef,
  pickStreamVideo,
  streamEmbedUrl,
  streamPageUrl,
  streamRefLabel,
} from "@docmost/editor-ext";
import { DirectVideo } from "./direct-video";
import { EmbedFrame } from "./embed-frame";
import StreamPlayerEditModal from "./stream-player-edit-modal";
import { useStream } from "./use-stream";
import classes from "./stream-player.module.css";

export type StreamFile = Pick<StreamPlayerAttributes, "src" | "attachmentId" | "fileName">;
type LookupAttrs = Pick<StreamPlayerAttributes, "blockId" | "source" | "channelUrl">;
export interface StreamLookups {
  live: (a: LookupAttrs) => Promise<StreamLiveResult>;
  videos: (a: LookupAttrs) => Promise<StreamVideosResult>;
}

type Props = NodeViewProps & {
  canEdit: boolean;
  /** null: keine Abfragen möglich, dann zeigt der Block den Player des Anbieters */
  lookups: StreamLookups | null;
  resolveFile: (f: StreamFile) => Promise<string | null>;
  upload: ((file: File) => Promise<StreamFile>) | null;
  /** Nur Client-App: Player der Anbieter im Browser öffnen statt einbetten */
  openExternal?: (url: string) => void;
};

/** So viele Videos hintereinander dürfen scheitern, bevor die Nachricht kommt */
const MAX_BAD_VIDEOS = 4;

const ICONS = { twitch: IconBrandTwitch, youtube: IconBrandYoutube, odysee: IconPlayerPlay, direct: IconBroadcast };
const clsx = (...c: unknown[]) => c.filter(Boolean).join(" ");

export default function StreamPlayerBlock(props: Props) {
  const { node, editor, selected, updateAttributes, canEdit, lookups, resolveFile, upload, openExternal } = props;
  const { t, i18n } = useTranslation();
  const attrs = node.attrs as StreamPlayerAttributes;
  const fallback = normalizeStreamFallback(attrs.fallback);
  const source = useMemo(() => parseStreamRef(attrs.source), [attrs.source]);
  const channel = useMemo(() => parseStreamRef(attrs.channelUrl || attrs.source), [attrs.channelUrl, attrs.source]);
  const [editOpen, setEditOpen] = useState(false);

  const ids = { blockId: attrs.blockId, source: attrs.source, channelUrl: attrs.channelUrl };
  const stream = useStream(source, Number(attrs.refreshSec) || 0, lookups ? () => lookups.live(ids) : null, !!openExternal);
  const { result } = stream;
  const isLive = result?.status === "live";

  // ---- Stream startet mitten im Ersatzvideo: wechseln oder erst fragen ----
  const [waiting, setWaiting] = useState(false);
  const wasOffline = useRef(false);
  useEffect(() => {
    if (!result) {
      // Anderer Stream eingetragen: von vorn
      wasOffline.current = false;
      setWaiting(false);
      return;
    }
    if (result.status === "offline") {
      wasOffline.current = true;
      setWaiting(false);
    } else if (isLive && wasOffline.current) {
      wasOffline.current = false;
      if (attrs.autoSwitch === false && fallback !== "message") setWaiting(true);
    }
  }, [result]);

  // ---- Ersatz ----
  const needsFallback = result?.status === "offline" || waiting;
  const [pool, setPool] = useState<StreamVideo[] | null>(null);
  const [pick, setPick] = useState<StreamVideo | null>(null);
  const [broken, setBroken] = useState(false);
  const recent = useRef<string[]>([]);
  const bad = useRef(0);

  const choose = useCallback((videos: StreamVideo[]) => {
    const v = pickStreamVideo(videos, recent.current);
    if (v) recent.current = [...recent.current, v.ref.id].slice(-Math.max(1, Math.min(20, Math.floor(videos.length / 2))));
    setPick(v);
  }, []);

  useEffect(() => {
    setPool(null);
    setPick(null);
    setBroken(false);
    recent.current = [];
    bad.current = 0;
  }, [fallback, attrs.channelUrl, attrs.source, attrs.videoUrl, attrs.attachmentId]);

  useEffect(() => {
    if (!needsFallback || fallback !== "random" || pool || broken) return;
    let gone = false;
    (lookups ? lookups.videos(ids) : Promise.reject(new Error("no lookup")))
      .then((r) => {
        if (gone) return;
        if (!r.videos.length) return setBroken(true);
        setPool(r.videos);
        choose(r.videos);
      })
      .catch(() => !gone && setBroken(true));
    return () => {
      gone = true;
    };
  }, [needsFallback, fallback, pool, broken, lookups, attrs.blockId]);

  const nextVideo = () => pool && choose(pool);
  const videoFailed = () => {
    if (fallback === "random" && pool && pool.length > 1 && ++bad.current < MAX_BAD_VIDEOS) nextVideo();
    else setBroken(true);
  };

  const [fileUrl, setFileUrl] = useState<string | null>(null);
  useEffect(() => {
    setFileUrl(null);
    if (fallback !== "video" || !attrs.src) return;
    let gone = false;
    resolveFile(attrs)
      .then((u) => !gone && (u ? setFileUrl(u) : setBroken(true)))
      .catch(() => !gone && setBroken(true));
    return () => {
      gone = true;
    };
  }, [fallback, attrs.src, attrs.attachmentId]);

  // Nach dem Einfügen gleich die Einstellungen öffnen
  useEffect(() => {
    const storage = (editor.storage as any)?.streamPlayer;
    if (storage?.autoOpenId && storage.autoOpenId === attrs.blockId && canEdit) {
      storage.autoOpenId = null;
      setEditOpen(true);
    }
  }, [attrs.blockId]);

  const play = { autoplay: attrs.autoplay !== false, muted: attrs.muted !== false };
  const embed = (ref: StreamRef, loop = false) =>
    streamEmbedUrl(ref, { ...play, loop, parent: window.location.hostname, origin: window.location.origin });

  const external = (ref: StreamRef, title: string, label: string) => (
    <Stage>
      <Text fw={700} size="lg" c="white" ta="center">
        {title}
      </Text>
      <Button
        mt="md"
        leftSection={<IconExternalLink size={16} />}
        onClick={() => openExternal?.(streamPageUrl(ref))}
        data-stream-interactive
      >
        {label}
      </Button>
    </Stage>
  );

  const message = (
    <OfflineMessage
      title={attrs.offlineTitle?.trim() || t("Currently offline")}
      text={
        attrs.message?.trim() ||
        (Number(attrs.refreshSec) > 0
          ? t("As soon as a stream starts, the player appears here automatically.")
          : t("Please check again later."))
      }
      links={parseStreamLinks(attrs.links)}
      openExternal={openExternal}
    />
  );

  const renderLive = (): ReactNode => {
    if (!source) return null;
    const title = result?.title || streamRefLabel(source);
    if (source.platform === "direct") {
      if (!isLive) return message;
      return <DirectVideo key={source.id} url={source.id} title={title} live {...play} native={!!openExternal} onFail={stream.failed} onSteady={stream.steady} />;
    }
    const ref = result?.video ?? source;
    if (openExternal) return external(ref, title, isLive ? t("Watch the stream in the browser") : t("Open channel in the browser"));
    const url = embed(ref);
    return url ? <EmbedFrame key={url} url={url} title={title} /> : message;
  };

  const renderFallback = (): ReactNode => {
    if (fallback === "message" || broken) return message;
    if (fallback === "video" && attrs.src) {
      return fileUrl ? (
        <DirectVideo key={fileUrl} url={fileUrl} title={attrs.fileName} {...play} native={!!openExternal} loop={attrs.loop !== false} onFail={videoFailed} />
      ) : (
        <Waiting />
      );
    }
    const fixed = fallback === "video" ? parseStreamRef(attrs.videoUrl) : null;
    const ref = fallback === "video" ? fixed : pick?.ref;
    if (fallback === "random" && !ref) return <Waiting />;
    if (!isVideoRef(ref ?? null)) return message;
    const loop = fallback === "video" && attrs.loop !== false;
    const title = pick?.title || t("Replacement video");
    if (ref!.platform === "direct") {
      return <DirectVideo key={ref!.id} url={ref!.id} title={title} {...play} native={!!openExternal} loop={loop} onFail={videoFailed} />;
    }
    if (openExternal) return external(ref!, title, t("Watch the video in the browser"));
    const url = embed(ref!, loop);
    return url ? (
      <EmbedFrame
        key={url}
        url={url}
        title={title}
        onEnded={fallback === "random" ? nextVideo : undefined}
        onFail={videoFailed}
      />
    ) : (
      message
    );
  };

  let body: ReactNode;
  if (!source) {
    body = (
      <Stage>
        <Text c="white" size="sm" ta="center">
          {canEdit ? t("Enter the address of your stream with the pencil.") : t("No stream has been set yet.")}
        </Text>
      </Stage>
    );
  } else if (!result) body = <Waiting />;
  else body = needsFallback ? renderFallback() : renderLive();

  const Icon = ICONS[source?.platform ?? "direct"];
  const replaced = needsFallback && !broken && fallback !== "message";
  const subtitle = !source
    ? ""
    : replaced
      ? fallback === "random"
        ? pick?.title
        : t("Replacement video")
      : isLive
        ? [result.title, result.category].filter(Boolean).join(" · ")
        : STREAM_PLATFORM_LABEL[source.platform];

  return (
    <NodeViewWrapper
      className={clsx(classes.wrapper, selected && editor.isEditable && classes.selected)}
      contentEditable={false}
      data-block-id={attrs.blockId}
      data-stream-status={result?.status}
    >
      <Group justify="space-between" wrap="nowrap" gap="sm" className={classes.header}>
        <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
          <span className={classes.icon} data-platform={source?.platform}>
            <Icon size={20} />
          </span>
          <div style={{ minWidth: 0 }}>
            <Text fw={700} truncate>
              {attrs.title?.trim() || result?.channelName || streamRefLabel(source) || t("Stream player")}
            </Text>
            {subtitle && (
              <Text size="xs" c="dimmed" truncate title={subtitle}>
                {subtitle}
              </Text>
            )}
          </div>
        </Group>
        <Group gap={6} wrap="nowrap" data-stream-interactive>
          {isLive ? (
            <Badge color="red" variant="filled" style={{ flexShrink: 0 }}>
              {t("Live")}
              {result.viewers != null && ` · ${result.viewers.toLocaleString(i18n.language)}`}
            </Badge>
          ) : (
            result?.status === "offline" && (
              <Badge color="gray" variant="light" style={{ flexShrink: 0 }}>
                {t("Offline")}
              </Badge>
            )
          )}
          {replaced && fallback === "random" && (pool?.length ?? 0) > 1 && (
            <IconButton label={t("Another video")} onClick={nextVideo}>
              <IconArrowsShuffle size={18} />
            </IconButton>
          )}
          {source && (
            <IconButton label={t("Check now")} onClick={stream.recheck} loading={stream.checking && !!result}>
              <IconRefresh size={18} />
            </IconButton>
          )}
          {source && source.platform !== "direct" && (
            <Tooltip label={t("Open on {{name}}", { name: STREAM_PLATFORM_LABEL[source.platform] })} withArrow>
              <ActionIcon
                component="a"
                href={streamPageUrl(source)}
                target="_blank"
                rel="noopener noreferrer"
                variant="subtle"
                color="gray"
                aria-label={t("Open on {{name}}", { name: STREAM_PLATFORM_LABEL[source.platform] })}
                onClick={(e) => {
                  if (!openExternal) return;
                  e.preventDefault();
                  openExternal(streamPageUrl(source));
                }}
              >
                <IconExternalLink size={18} />
              </ActionIcon>
            </Tooltip>
          )}
          {canEdit && (
            <IconButton label={t("Edit")} onClick={() => setEditOpen(true)}>
              <IconPencil size={18} />
            </IconButton>
          )}
        </Group>
      </Group>

      {waiting && (
        <Group justify="space-between" gap="sm" className={classes.banner} data-stream-interactive>
          <Text size="sm" fw={600}>
            {t("The stream is live now.")}
          </Text>
          <Button size="compact-sm" color="red" onClick={() => setWaiting(false)}>
            {t("Watch")}
          </Button>
        </Group>
      )}

      <div className={classes.frame}>{body}</div>

      {result?.status === "unknown" && canEdit && lookups && (
        <Text size="xs" c="dimmed" mt={6}>
          {result.error === "not_found"
            ? t("This channel was not found. Please check the address.")
            : t("Whether the stream is live could not be checked right now.")}
        </Text>
      )}
      {broken && needsFallback && canEdit && (
        <Text size="xs" c="dimmed" mt={6}>
          {fallback === "random"
            ? t("No video of {{name}} could be loaded, so the message is shown.", { name: streamRefLabel(channel) })
            : t("The replacement video cannot be played, so the message is shown.")}
        </Text>
      )}

      {editOpen && (
        <StreamPlayerEditModal
          attrs={attrs}
          lookups={lookups}
          upload={upload}
          external={!!openExternal}
          onClose={() => setEditOpen(false)}
          onSave={(next) => {
            updateAttributes(next);
            setEditOpen(false);
          }}
        />
      )}
    </NodeViewWrapper>
  );
}

function IconButton(props: { label: string; onClick: () => void; loading?: boolean; children: ReactNode }) {
  return (
    <Tooltip label={props.label} withArrow>
      <ActionIcon variant="subtle" color="gray" onClick={props.onClick} loading={props.loading} aria-label={props.label}>
        {props.children}
      </ActionIcon>
    </Tooltip>
  );
}

function Stage({ children }: { children: ReactNode }) {
  return <div className={classes.stage}>{children}</div>;
}

function Waiting() {
  return (
    <Stage>
      <Loader color="gray" size="sm" />
    </Stage>
  );
}

function OfflineMessage(props: {
  title: string;
  text: string;
  links: { label: string; url: string }[];
  openExternal?: (url: string) => void;
}) {
  const { title, text, links, openExternal } = props;
  const { t } = useTranslation();
  return (
    <Stage>
      <div className={classes.offline} data-stream-offline>
        <span className={classes.offlineDot} aria-hidden />
        <div style={{ minWidth: 0 }}>
          <div className={classes.offlineTitle}>{title}</div>
          <div className={classes.offlineText}>{text}</div>
          {links.length > 0 && (
            <div className={classes.offlineLinks}>
              {t("Follow us for announcements:")}{" "}
              {links.map((l, i) => (
                <span key={i}>
                  {i > 0 && ", "}
                  <a
                    href={l.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      if (!openExternal) return;
                      e.preventDefault();
                      openExternal(l.url);
                    }}
                  >
                    {l.label}
                  </a>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </Stage>
  );
}
