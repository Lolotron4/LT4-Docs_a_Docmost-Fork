// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Dialoge des Musik-Players: Web-Stream hinzufügen, Titel bearbeiten und
 * Einstellungen. Auch von der LT4-Docs-App genutzt (nur relative Importe).
 */
import { useEffect, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Group,
  Modal,
  SegmentedControl,
  Stack,
  Switch,
  Text,
  TextInput,
} from "@mantine/core";
import { IconAlertTriangle, IconCheck, IconRadio } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  createMusicId,
  isPlaylistUrl,
  normalizeMusicTrack,
  normalizeStreamUrl,
  type MusicPlayerSettings,
  type MusicRepeat,
  type MusicTrack,
} from "@docmost/editor-ext";

export interface MusicStreamInfo {
  kind: "audio" | "hls" | "playlist" | "unknown";
  /** endgültige Adresse nach Weiterleitungen */
  url?: string;
  contentType?: string;
  name?: string;
  genre?: string;
  bitrate?: number;
  entries?: { url: string; title: string }[];
  /** Stream sendet "Jetzt läuft"-Titel */
  icyMeta?: boolean;
}

export type MusicStreamInspector = (url: string) => Promise<MusicStreamInfo>;

function isMixedContent(url: string) {
  try {
    return typeof window !== "undefined" && window.location.protocol === "https:" && new URL(url).protocol === "http:";
  } catch {
    return false;
  }
}

type StreamProps = {
  opened: boolean;
  onClose: () => void;
  onAdd: (tracks: MusicTrack[]) => void;
  inspect?: MusicStreamInspector | null;
  zIndex?: number;
};

export function MusicStreamModal({ opened, onClose, onAdd, inspect, zIndex }: StreamProps) {
  const { t } = useTranslation();
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<MusicStreamInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);

  useEffect(() => {
    if (!opened) return;
    setUrl("");
    setName("");
    setInfo(null);
    setError(null);
    setPicked([]);
  }, [opened]);

  const normalized = normalizeStreamUrl(url);

  const check = async () => {
    if (!normalized || !inspect) return;
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const res = await inspect(normalized);
      setInfo(res);
      if (res.name && !name) setName(res.name);
      if (res.kind === "playlist") setPicked((res.entries ?? []).slice(0, 1).map((e) => e.url));
    } catch (e: any) {
      setError(e?.message || t("The address could not be checked."));
    } finally {
      setBusy(false);
    }
  };

  const add = () => {
    if (!normalized) return;
    if (info?.kind === "playlist" && info.entries?.length) {
      const chosen = info.entries.filter((e) => picked.includes(e.url));
      if (!chosen.length) return;
      onAdd(
        chosen.map((e, i) =>
          normalizeMusicTrack({
            trackId: createMusicId(),
            kind: "stream",
            src: e.url,
            name: (chosen.length === 1 ? name.trim() : "") || e.title || info.name || `Stream ${i + 1}`,
          }),
        ),
      );
      return;
    }
    const finalUrl = info?.url && normalizeStreamUrl(info.url) ? normalizeStreamUrl(info.url)! : normalized;
    onAdd([
      normalizeMusicTrack({
        trackId: createMusicId(),
        kind: "stream",
        src: finalUrl,
        name: name.trim() || info?.name || new URL(finalUrl).hostname,
        artist: info?.genre || "",
      }),
    ]);
  };

  const needsCheck = !!inspect && isPlaylistUrl(normalized || "") && info?.kind !== "playlist";

  return (
    <Modal zIndex={zIndex} opened={opened} onClose={onClose} title={t("Add web stream")} size="lg">
      <Stack gap="md">
        <Text size="sm" c="dimmed">
          {t("Internet radio or another audio stream (MP3, AAC, OGG, HLS .m3u8). Playlists (.m3u, .pls) are resolved when checking.")}
        </Text>
        <TextInput
          label={t("Stream address")}
          placeholder="https://stream.example.org/live.mp3"
          value={url}
          onChange={(e) => {
            setUrl(e.currentTarget.value);
            setInfo(null);
            setError(null);
          }}
          error={url && !normalized ? t("Please enter an http(s) address.") : undefined}
          data-autofocus
          onKeyDown={(e) => {
            if (e.key === "Enter" && inspect) void check();
          }}
        />
        <TextInput
          label={t("Name")}
          placeholder={t("e.g. School radio")}
          value={name}
          onChange={(e) => setName(e.currentTarget.value)}
          maxLength={300}
        />
        {normalized && isMixedContent(normalized) && (
          <Alert color="yellow" icon={<IconAlertTriangle size={18} />}>
            {t("This address starts with http://. Browsers block unencrypted streams on https pages; use the https address of the station if there is one.")}
          </Alert>
        )}
        {error && (
          <Alert color="red" icon={<IconAlertTriangle size={18} />}>
            {error}
          </Alert>
        )}
        {info && info.kind !== "playlist" && (
          <Alert color={info.kind === "unknown" ? "yellow" : "teal"} icon={info.kind === "unknown" ? <IconAlertTriangle size={18} /> : <IconCheck size={18} />}>
            <Stack gap={4}>
              <Text size="sm" fw={600}>
                {info.kind === "unknown" ? t("The address answers, but it does not look like an audio stream.") : t("Stream found")}
              </Text>
              <Group gap={6}>
                {info.contentType && <Badge variant="light">{info.contentType}</Badge>}
                {info.bitrate ? <Badge variant="light">{info.bitrate} kbit/s</Badge> : null}
                {info.genre && <Badge variant="light" color="gray">{info.genre}</Badge>}
                {info.icyMeta && <Badge variant="light" color="grape">{t("Shows current song")}</Badge>}
              </Group>
            </Stack>
          </Alert>
        )}
        {info?.kind === "playlist" && (
          <Stack gap={6}>
            <Text size="sm" fw={600}>
              {t("The playlist contains {{count}} streams. Which should be added?", { count: info.entries?.length ?? 0 })}
            </Text>
            {(info.entries ?? []).map((e) => (
              <Checkbox
                key={e.url}
                checked={picked.includes(e.url)}
                onChange={(ev) =>
                  setPicked((p) => (ev.currentTarget.checked ? [...p, e.url] : p.filter((x) => x !== e.url)))
                }
                label={
                  <Text size="sm" style={{ wordBreak: "break-all" }}>
                    {e.title ? <b>{e.title} </b> : null}
                    {e.url}
                  </Text>
                }
              />
            ))}
          </Stack>
        )}
        <Group justify="space-between">
          {inspect ? (
            <Button variant="default" leftSection={<IconRadio size={16} />} onClick={check} loading={busy} disabled={!normalized}>
              {t("Check stream")}
            </Button>
          ) : (
            <span />
          )}
          <Group gap="xs">
            <Button variant="default" onClick={onClose}>
              {t("Cancel")}
            </Button>
            <Button
              onClick={add}
              disabled={!normalized || needsCheck || (info?.kind === "playlist" && !picked.length)}
            >
              {t("Add")}
            </Button>
          </Group>
        </Group>
        {needsCheck && (
          <Text size="xs" c="dimmed">
            {t("Playlist files have to be checked first so the streams inside can be added.")}
          </Text>
        )}
      </Stack>
    </Modal>
  );
}

type TrackProps = {
  opened: boolean;
  track: MusicTrack | null;
  onClose: () => void;
  onSave: (track: MusicTrack) => void;
};

export function MusicTrackModal({ opened, track, onClose, onSave }: TrackProps) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [artist, setArtist] = useState("");
  const [src, setSrc] = useState("");

  useEffect(() => {
    if (!opened || !track) return;
    setName(track.name);
    setArtist(track.artist);
    setSrc(track.src);
  }, [opened, track]);

  if (!track) return null;
  const isStream = track.kind === "stream";
  const streamOk = !isStream || !!normalizeStreamUrl(src);

  return (
    <Modal opened={opened} onClose={onClose} title={isStream ? t("Edit stream") : t("Edit track")} size="md">
      <Stack gap="md">
        <TextInput label={t("Title")} value={name} onChange={(e) => setName(e.currentTarget.value)} maxLength={300} data-autofocus />
        <TextInput
          label={isStream ? t("Description or genre") : t("Artist")}
          value={artist}
          onChange={(e) => setArtist(e.currentTarget.value)}
          maxLength={300}
        />
        {isStream ? (
          <TextInput
            label={t("Stream address")}
            value={src}
            onChange={(e) => setSrc(e.currentTarget.value)}
            error={!streamOk ? t("Please enter an http(s) address.") : undefined}
          />
        ) : (
          track.fileName && (
            <Text size="xs" c="dimmed">
              {t("File")}: {track.fileName}
            </Text>
          )
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button
            disabled={!streamOk}
            onClick={() =>
              onSave(
                normalizeMusicTrack({
                  ...track,
                  name: name.trim(),
                  artist: artist.trim(),
                  src: isStream ? normalizeStreamUrl(src)! : track.src,
                }),
              )
            }
          >
            {t("Save")}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

type SettingsProps = {
  opened: boolean;
  settings: MusicPlayerSettings;
  onClose: () => void;
  onSave: (next: Partial<MusicPlayerSettings>) => void;
};

export function MusicSettingsModal({ opened, settings, onClose, onSave }: SettingsProps) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(settings.title);
  const [shuffle, setShuffle] = useState(settings.shuffle);
  const [repeat, setRepeat] = useState<MusicRepeat>(settings.repeat);
  const [autoNext, setAutoNext] = useState(settings.autoNext);
  const [allowDownload, setAllowDownload] = useState(settings.allowDownload);
  const [mode, setMode] = useState<"personal" | "shared">(settings.mode === "shared" ? "shared" : "personal");

  useEffect(() => {
    if (!opened) return;
    setTitle(settings.title);
    setShuffle(settings.shuffle);
    setRepeat(settings.repeat);
    setAutoNext(settings.autoNext);
    setAllowDownload(settings.allowDownload);
    setMode(settings.mode === "shared" ? "shared" : "personal");
  }, [opened, settings]);

  return (
    <Modal opened={opened} onClose={onClose} title={t("Music player settings")} size="md">
      <Stack gap="md">
        <TextInput label={t("Title")} value={title} onChange={(e) => setTitle(e.currentTarget.value)} maxLength={200} data-autofocus />
        <div>
          <Text size="sm" fw={500} mb={4}>
            {t("Playback")}
          </Text>
          <SegmentedControl
            fullWidth
            value={mode}
            onChange={(v) => setMode(v as "personal" | "shared")}
            data={[
              { value: "personal", label: t("Per person") },
              { value: "shared", label: t("Shared playback") },
            ]}
          />
          <Text size="xs" c="dimmed" mt={4}>
            {mode === "shared"
              ? t("Everyone who listens along hears the same track at the same position. Only people who can edit the page control it.")
              : t("Everyone plays the list for themselves.")}
          </Text>
        </div>
        <div>
          <Text size="sm" fw={500} mb={4}>
            {t("Repeat")}
          </Text>
          <SegmentedControl
            fullWidth
            value={repeat}
            onChange={(v) => setRepeat(v as MusicRepeat)}
            data={[
              { value: "off", label: t("Off") },
              { value: "all", label: t("Whole list") },
              { value: "one", label: t("One track") },
            ]}
          />
        </div>
        <Switch disabled={mode === "shared"} checked={shuffle && mode !== "shared"} onChange={(e) => setShuffle(e.currentTarget.checked)} label={t("Shuffle")} description={t("Plays the tracks in random order.")} />
        <Switch
          checked={autoNext}
          onChange={(e) => setAutoNext(e.currentTarget.checked)}
          label={t("Play next track automatically")}
          description={t("When switched off, playback stops after each track.")}
        />
        <Switch
          checked={allowDownload}
          onChange={(e) => setAllowDownload(e.currentTarget.checked)}
          label={t("Allow download")}
          description={t("Shows a download button next to each file.")}
        />
        <Text size="xs" c="dimmed">
          {t("Listeners can switch shuffle and repeat for themselves; these are the defaults when starting.")}
        </Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button onClick={() =>
              onSave({
                title: title.trim(),
                shuffle,
                repeat,
                autoNext,
                allowDownload,
                mode,
                ...(mode !== settings.mode ? { sharedStatus: "stopped", sharedPlaylistId: "", sharedTrackId: "", sharedPos: 0, sharedAt: 0 } : {}),
              } as any)
            }>{t("Save")}</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
