// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** Einstellungen des Stream-Players. Auch in der LT4-Docs-App (nur relative Importe). */
import { useState } from "react";
import {
  Alert,
  Button,
  Divider,
  FileButton,
  Group,
  Modal,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import { IconUpload } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  type StreamFallback,
  type StreamPlayerAttributes,
  STREAM_REFRESH_CHOICES_SEC,
  isChannelRef,
  isLiveSource,
  isVideoRef,
  normalizeStreamFallback,
  normalizeStreamRefresh,
  parseStreamRef,
  streamRefLabel,
} from "@docmost/editor-ext";
import { probeDirect } from "./direct-video";
import type { StreamFile, StreamLookups } from "./stream-player-block";

type Props = {
  attrs: StreamPlayerAttributes;
  lookups: StreamLookups | null;
  upload: ((file: File) => Promise<StreamFile>) | null;
  /** Client-App: Anbieter werden im Browser geöffnet */
  external: boolean;
  onClose: () => void;
  onSave: (next: Partial<StreamPlayerAttributes>) => void;
};

const NO_FILE: StreamFile = { src: "", attachmentId: null, fileName: "" };

export default function StreamPlayerEditModal({ attrs, lookups, upload, external, onClose, onSave }: Props) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(attrs.title || "");
  const [source, setSource] = useState(attrs.source || "");
  const [fallback, setFallback] = useState<StreamFallback>(normalizeStreamFallback(attrs.fallback));
  const [videoUrl, setVideoUrl] = useState(attrs.videoUrl || "");
  const [file, setFile] = useState<StreamFile>({
    src: attrs.src || "",
    attachmentId: attrs.attachmentId || null,
    fileName: attrs.fileName || "",
  });
  const [channelUrl, setChannelUrl] = useState(attrs.channelUrl || "");
  const [offlineTitle, setOfflineTitle] = useState(attrs.offlineTitle || "");
  const [message, setMessage] = useState(attrs.message || "");
  const [links, setLinks] = useState(attrs.links || "");
  const [autoplay, setAutoplay] = useState(attrs.autoplay !== false);
  const [muted, setMuted] = useState(attrs.muted !== false);
  const [loop, setLoop] = useState(attrs.loop !== false);
  const [autoSwitch, setAutoSwitch] = useState(attrs.autoSwitch !== false);
  const [refreshSec, setRefreshSec] = useState(String(normalizeStreamRefresh(attrs.refreshSec)));
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState<{ color: string; text: string } | null>(null);

  const sourceRef = parseStreamRef(source);
  const videoRef = parseStreamRef(videoUrl);
  const channelRef = parseStreamRef(channelUrl || source);
  const https = window.location.protocol === "https:";

  const sourceError =
    source.trim() && !isLiveSource(sourceRef)
      ? t("Please enter a channel or a stream, e.g. twitch.tv/name or youtube.com/@name.")
      : null;
  const videoError =
    fallback === "video" && !file.src && videoUrl.trim() && !isVideoRef(videoRef)
      ? t("Please enter the address of a video, not of a channel.")
      : null;
  const channelError =
    fallback === "random" &&
    (channelUrl.trim() || source.trim()) &&
    !(isChannelRef(channelRef) && channelRef.platform !== "direct")
      ? t("Please enter a channel on YouTube, Twitch or Odysee.")
      : null;

  const runTest = async () => {
    if (!sourceRef) return;
    setTesting(true);
    setTest(null);
    try {
      if (sourceRef.platform === "direct") {
        const { live } = await probeDirect(sourceRef.id, external);
        setTest(
          live
            ? { color: "green", text: t("The stream is live.") }
            : {
                color: "yellow",
                text: t("Nothing playable answered. The stream is offline, or its server does not allow playback on other websites (CORS)."),
              },
        );
        return;
      }
      const r = await lookups!.live({ blockId: attrs.blockId, source, channelUrl });
      const name = r.channelName || streamRefLabel(sourceRef);
      if (r.status === "live") setTest({ color: "green", text: t("{{name}} is live: {{title}}", { name, title: r.title || "–" }) });
      else if (r.status === "offline") setTest({ color: "blue", text: t("{{name}} was found and is offline right now.", { name }) });
      else if (r.error === "not_found") setTest({ color: "red", text: t("This channel was not found. Please check the address.") });
      else setTest({ color: "yellow", text: t("Whether the stream is live could not be checked right now.") });
    } catch {
      setTest({ color: "yellow", text: t("Whether the stream is live could not be checked right now.") });
    } finally {
      setTesting(false);
    }
  };

  const pickFile = async (f: File | null) => {
    if (!f || !upload) return;
    setUploading(true);
    setUploadError(null);
    try {
      setFile(await upload(f));
    } catch (e: any) {
      setUploadError(e?.message || t("Upload failed"));
    } finally {
      setUploading(false);
    }
  };

  const save = () =>
    onSave({
      title: title.trim(),
      source: source.trim(),
      fallback,
      videoUrl: videoError ? "" : videoUrl.trim(),
      // Eine nicht mehr gezeigte Datei soll auch nicht mit der Seite geteilt werden
      ...(fallback === "video" ? file : NO_FILE),
      channelUrl: channelError ? "" : channelUrl.trim(),
      offlineTitle: offlineTitle.trim(),
      message: message.trim(),
      links: links.trim(),
      autoplay,
      muted,
      loop,
      autoSwitch,
      refreshSec: Number(refreshSec) || 0,
    });

  const refreshLabel = (sec: number) =>
    sec === 0
      ? t("Only when opening the page")
      : sec < 60
        ? t("every {{count}} seconds", { count: sec })
        : sec === 60
          ? t("every minute")
          : t("every {{count}} minutes", { count: sec / 60 });

  return (
    <Modal opened onClose={onClose} title={t("Stream player")} size="lg" centered>
      <Stack gap="md">
        <TextInput
          label={t("Title")}
          placeholder={t("Empty: name of the channel")}
          value={title}
          onChange={(e) => setTitle(e.currentTarget.value)}
          maxLength={120}
        />
        <div>
          <Group align="flex-end" gap="sm" wrap="nowrap">
            <TextInput
              style={{ flex: 1 }}
              label={t("Stream")}
              description={t("Channel on Twitch, YouTube or Odysee, or a direct address (HLS, .m3u8)")}
              placeholder="twitch.tv/name"
              value={source}
              onChange={(e) => {
                setSource(e.currentTarget.value);
                setTest(null);
              }}
              maxLength={2000}
              data-autofocus
            />
            <Button
              variant="default"
              onClick={runTest}
              loading={testing}
              disabled={!isLiveSource(sourceRef) || (sourceRef.platform !== "direct" && !lookups)}
            >
              {t("Test")}
            </Button>
          </Group>
          {sourceError && (
            <Text size="xs" c="red" mt={4}>
              {sourceError}
            </Text>
          )}
        </div>
        {test && (
          <Alert color={test.color} py="xs">
            {test.text}
          </Alert>
        )}
        {https && /^http:/i.test(source.trim()) && sourceRef?.platform === "direct" && (
          <Alert color="yellow" py="xs">
            {t("Browsers block http streams on https pages. Please use an https address.")}
          </Alert>
        )}
        {!external && !https && window.location.hostname !== "localhost" && sourceRef?.platform === "twitch" && (
          <Alert color="yellow" py="xs">
            {t("Twitch only plays on pages with https.")}
          </Alert>
        )}

        <Divider label={t("While the stream is offline")} labelPosition="left" />
        <SegmentedControl
          fullWidth
          value={fallback}
          onChange={(v) => setFallback(v as StreamFallback)}
          data={[
            { value: "message", label: t("Offline message") },
            { value: "video", label: t("Specific video") },
            { value: "random", label: t("Random video") },
          ]}
        />

        {fallback === "video" && (
          <div>
            {file.src ? (
              <Group justify="space-between" wrap="nowrap">
                <Text size="sm" truncate>
                  {file.fileName}
                </Text>
                <Button variant="subtle" color="red" size="compact-sm" onClick={() => setFile(NO_FILE)}>
                  {t("Remove")}
                </Button>
              </Group>
            ) : (
              <>
                <Group align="flex-end" gap="sm" wrap="nowrap">
                  <TextInput
                    style={{ flex: 1 }}
                    label={t("Video")}
                    description={t("Link to YouTube, Twitch, Odysee or a video file, or your own file")}
                    placeholder="youtube.com/watch?v=…"
                    value={videoUrl}
                    onChange={(e) => setVideoUrl(e.currentTarget.value)}
                    maxLength={2000}
                  />
                  {upload && (
                    <FileButton onChange={pickFile} accept="video/*">
                      {(p) => (
                        <Button {...p} variant="default" leftSection={<IconUpload size={16} />} loading={uploading}>
                          {t("Upload file")}
                        </Button>
                      )}
                    </FileButton>
                  )}
                </Group>
                {(videoError || uploadError) && (
                  <Text size="xs" c="red" mt={4}>
                    {videoError || uploadError}
                  </Text>
                )}
              </>
            )}
          </div>
        )}
        {fallback === "random" && (
          <TextInput
            label={t("Channel")}
            description={t("A random video of this channel is played. Empty: channel of the stream.")}
            placeholder={isChannelRef(sourceRef) ? source : "youtube.com/@name"}
            value={channelUrl}
            onChange={(e) => setChannelUrl(e.currentTarget.value)}
            error={channelError}
            maxLength={2000}
          />
        )}

        {fallback !== "message" && (
          <Text size="xs" c="dimmed">
            {t("If the video cannot be played, this message appears:")}
          </Text>
        )}
        <TextInput
          label={t("Heading")}
          placeholder={t("Currently offline")}
          value={offlineTitle}
          onChange={(e) => setOfflineTitle(e.currentTarget.value)}
          maxLength={120}
        />
        <Textarea
          label={t("Message")}
          placeholder={t("As soon as a stream starts, the player appears here automatically.")}
          value={message}
          onChange={(e) => setMessage(e.currentTarget.value)}
          autosize
          minRows={2}
          maxRows={6}
          maxLength={1000}
        />
        <Textarea
          label={t("Links")}
          description={t("One link per line, with a name in front if you like")}
          placeholder={"twitch.tv/name\nDiscord https://discord.gg/…"}
          value={links}
          onChange={(e) => setLinks(e.currentTarget.value)}
          autosize
          minRows={2}
          maxRows={6}
          maxLength={2000}
        />

        <Divider label={t("Playback")} labelPosition="left" />
        <Switch
          label={t("Start automatically")}
          checked={autoplay}
          onChange={(e) => setAutoplay(e.currentTarget.checked)}
        />
        <Switch
          label={t("Start muted")}
          description={autoplay && !muted ? t("Many browsers only start videos with sound after a click.") : undefined}
          checked={muted}
          onChange={(e) => setMuted(e.currentTarget.checked)}
        />
        {fallback === "video" && (
          <Switch label={t("Repeat the video")} checked={loop} onChange={(e) => setLoop(e.currentTarget.checked)} />
        )}
        {fallback !== "message" && (
          <Switch
            label={t("Switch to the stream as soon as it starts")}
            description={t("Otherwise a button appears above the video.")}
            checked={autoSwitch}
            onChange={(e) => setAutoSwitch(e.currentTarget.checked)}
          />
        )}
        <Select
          label={t("Check whether the stream is live")}
          value={refreshSec}
          onChange={(v) => setRefreshSec(v ?? "60")}
          allowDeselect={false}
          data={STREAM_REFRESH_CHOICES_SEC.map((s) => ({ value: String(s), label: refreshLabel(s) }))}
          comboboxProps={{ withinPortal: true }}
        />

        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button onClick={save} disabled={!!(sourceError || videoError || channelError) || uploading}>
            {t("Save")}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
