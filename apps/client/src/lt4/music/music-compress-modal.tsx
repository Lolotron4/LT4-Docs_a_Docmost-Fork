// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Titel des Musik-Players komprimieren: wandelt die gewählten Dateien im
 * Browser um, lädt sie hoch und tauscht sie im Block aus. Name, Interpret und
 * Titelbild bleiben. Auch von der LT4-Docs-App genutzt (nur relative Importe).
 */
import { useEffect, useRef, useState } from "react";
import { Alert, Button, Checkbox, Group, Modal, Progress, ScrollArea, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import type { MusicTrack } from "@docmost/editor-ext";
import { convertAudio, isLosslessAudio, type AudioConvertOptions } from "../audio-convert/audio-convert";
import { AudioOptions } from "../audio-convert/audio-options";
import { formatSize } from "./music-library-modal";
import type { MusicUrlResolver } from "./music-engine";
import type { MusicUploadResult } from "./music-player-block";

type Props = {
  opened: boolean;
  tracks: MusicTrack[];
  /** Nur diesen Titel vorauswählen; sonst alle unkomprimierten */
  preselect: string | null;
  onClose: () => void;
  resolveUrl: MusicUrlResolver;
  upload: (file: File) => Promise<MusicUploadResult>;
  onReplace: (trackId: string, file: MusicUploadResult) => void;
};

interface Summary {
  converted: number;
  before: number;
  after: number;
  /** wären nicht kleiner geworden */
  kept: string[];
  failed: string[];
}

export function MusicCompressModal({ opened, tracks, preselect, onClose, resolveUrl, upload, onReplace }: Props) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<string[]>([]);
  const [options, setOptions] = useState<AudioConvertOptions>({ format: "mp3", quality: "standard" });
  const [progress, setProgress] = useState<{ index: number; count: number; name: string; percent: number } | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const abort = useRef<AbortController | null>(null);
  const files = tracks.filter((x) => x.kind === "file");

  useEffect(() => {
    if (!opened) return;
    setSummary(null);
    setPicked(preselect ? [preselect] : files.filter((f) => isLosslessAudio(f.fileName)).map((f) => f.trackId));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, preselect]);

  useEffect(() => () => abort.current?.abort(), []);

  const start = async () => {
    const list = files.filter((f) => picked.includes(f.trackId));
    const ctrl = new AbortController();
    abort.current = ctrl;
    const sum: Summary = { converted: 0, before: 0, after: 0, kept: [], failed: [] };
    setSummary(null);
    for (let i = 0; i < list.length && !ctrl.signal.aborted; i++) {
      const track = list[i];
      const name = track.name || track.fileName;
      const show = (percent: number) => setProgress({ index: i + 1, count: list.length, name, percent });
      show(0);
      try {
        const url = await resolveUrl(track);
        const res = url ? await fetch(url, { credentials: "include", signal: ctrl.signal }) : null;
        if (!res?.ok) throw new Error("not found");
        const source = new File([await res.blob()], track.fileName, { type: track.mime });
        const out = await convertAudio(source, options, (d, n) => show(Math.round((d / n) * 100)), ctrl.signal);
        if (out.blob.size >= source.size) {
          sum.kept.push(name);
          continue;
        }
        const uploaded = await upload(new File([out.blob], out.name, { type: out.mime }));
        onReplace(track.trackId, uploaded);
        sum.converted++;
        sum.before += source.size;
        sum.after += out.blob.size;
      } catch {
        if (!ctrl.signal.aborted) sum.failed.push(name);
      }
    }
    abort.current = null;
    setProgress(null);
    setPicked([]);
    setSummary(sum);
  };

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={t("Compress audio files")}
      size="lg"
      closeOnClickOutside={!progress}
      closeOnEscape={!progress}
      withCloseButton={!progress}
    >
      <Stack gap="md">
        <ScrollArea.Autosize mah={280} type="auto">
          <Stack gap={8} pr="sm">
            {files.length > 1 && (
              <Checkbox
                label={t("Select all")}
                fw={600}
                disabled={!!progress}
                checked={picked.length === files.length}
                indeterminate={picked.length > 0 && picked.length < files.length}
                onChange={(e) => setPicked(e.currentTarget.checked ? files.map((f) => f.trackId) : [])}
              />
            )}
            {files.map((f) => (
              <Checkbox
                key={f.trackId}
                disabled={!!progress}
                checked={picked.includes(f.trackId)}
                onChange={() =>
                  setPicked((p) => (p.includes(f.trackId) ? p.filter((x) => x !== f.trackId) : [...p, f.trackId]))
                }
                label={f.name || f.fileName}
                description={[(f.fileName.split(".").pop() || "").toUpperCase(), formatSize(f.size)].filter(Boolean).join(" · ")}
                styles={{ label: { wordBreak: "break-word" } }}
              />
            ))}
          </Stack>
        </ScrollArea.Autosize>
        <AudioOptions value={options} onChange={setOptions} disabled={!!progress} />
        <Text size="xs" c="dimmed">
          {t("The original files stay stored and become unused. You can delete them in the file manager with “Clean up”.")}
        </Text>
        {progress && (
          <Stack gap={4}>
            <Progress value={progress.percent} animated />
            <Text size="xs" c="dimmed">
              {t("File {{file}} of {{count}}", { file: progress.index, count: progress.count })} · {progress.name}
            </Text>
          </Stack>
        )}
        {summary && (
          <Alert color={summary.failed.length ? "yellow" : "teal"} variant="light">
            <Text size="sm">
              {summary.converted
                ? t("{{count}} tracks compressed: {{before}} → {{after}}", {
                    count: summary.converted,
                    before: formatSize(summary.before),
                    after: formatSize(summary.after),
                  })
                : t("No track was changed.")}
            </Text>
            {summary.kept.length > 0 && (
              <Text size="sm">{t("Already small enough: {{names}}", { names: summary.kept.join(", ") })}</Text>
            )}
            {summary.failed.length > 0 && (
              <Text size="sm">{t("Could not be converted: {{names}}", { names: summary.failed.join(", ") })}</Text>
            )}
          </Alert>
        )}
        <Group justify="flex-end" gap="xs">
          {progress ? (
            <Button variant="default" onClick={() => abort.current?.abort()}>
              {t("Cancel")}
            </Button>
          ) : (
            <>
              <Button variant="default" onClick={onClose}>
                {t("Close")}
              </Button>
              <Button disabled={!picked.length} onClick={() => void start()}>
                {t("Compress")}
              </Button>
            </>
          )}
        </Group>
      </Stack>
    </Modal>
  );
}
