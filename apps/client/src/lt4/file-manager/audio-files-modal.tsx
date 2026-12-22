// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Audiodateien im Datei-Manager umwandeln: die gespeicherten Dateien ersetzen
// oder das Ergebnis nur herunterladen. Umgewandelt wird im Browser.
import { useEffect, useRef, useState } from "react";
import { Alert, Button, Group, Modal, Progress, Radio, ScrollArea, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import type { AudioConvertOptions } from "../audio-convert/audio-convert";
import { AudioOptions } from "../audio-convert/audio-options";
import { downloadResult, fetchAttachmentFile, zipResults } from "../convert/convert-service";
import { ConvertResultFile, extensionOf } from "../convert/convert-types";
import { formatSize, IManagedFile, replaceAudioFile } from "./file-manager-service";

interface Summary {
  replaced: boolean;
  converted: number;
  before: number;
  after: number;
  kept: string[];
  failed: string[];
}

export function AudioFilesModal({
  files,
  onClose,
  onReplaced,
}: {
  files: IManagedFile[];
  onClose: () => void;
  onReplaced: () => void;
}) {
  const { t } = useTranslation();
  const replaceable = files.filter((f) => f.canReplace);
  const [mode, setMode] = useState<"replace" | "download">(replaceable.length ? "replace" : "download");
  const [options, setOptions] = useState<AudioConvertOptions>({ format: "mp3", quality: "standard" });
  const [progress, setProgress] = useState<{ index: number; count: number; name: string; percent: number } | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const abort = useRef<AbortController | null>(null);
  const targets = mode === "replace" ? replaceable : files;
  const skipped = files.length - targets.length;

  useEffect(() => () => abort.current?.abort(), []);

  const start = async () => {
    const ctrl = new AbortController();
    abort.current = ctrl;
    const replace = mode === "replace";
    const sum: Summary = { replaced: replace, converted: 0, before: 0, after: 0, kept: [], failed: [] };
    const results: ConvertResultFile[] = [];
    const { convertAudio } = await import("../audio-convert/audio-convert");
    for (let i = 0; i < targets.length && !ctrl.signal.aborted; i++) {
      const f = targets[i];
      const show = (percent: number) => setProgress({ index: i + 1, count: targets.length, name: f.fileName, percent });
      show(0);
      try {
        const source = await fetchAttachmentFile(f.url, f.fileName, f.mimeType ?? undefined);
        const out = await convertAudio(source, options, (d, n) => show(Math.round((d / n) * 100)), ctrl.signal);
        if (ctrl.signal.aborted) break;
        // Gleiches Format und nicht kleiner: das Ersetzen würde nur Qualität kosten
        if (replace && extensionOf(f.fileName) === options.format && out.blob.size >= source.size) {
          sum.kept.push(f.fileName);
          continue;
        }
        if (replace) await replaceAudioFile(f.id, new File([out.blob], out.name, { type: out.mime }));
        else results.push(out);
        sum.converted++;
        sum.before += source.size;
        sum.after += out.blob.size;
      } catch {
        if (!ctrl.signal.aborted) sum.failed.push(f.fileName);
      }
    }
    if (results.length && !ctrl.signal.aborted) {
      downloadResult(results.length === 1 ? results[0] : await zipResults(results, "audio"));
    }
    abort.current = null;
    setProgress(null);
    setSummary(sum);
    if (replace && sum.converted) onReplaced();
  };

  const busy = !!progress;
  return (
    <Modal
      opened
      onClose={onClose}
      title={t("Convert and compress audio")}
      size="lg"
      centered
      closeOnClickOutside={!busy}
      closeOnEscape={!busy}
      withCloseButton={!busy}
    >
      <Stack gap="md">
        <ScrollArea.Autosize mah={200} type="auto">
          <Stack gap={4} pr="sm">
            {files.map((f) => (
              <Group key={f.id} gap="xs" wrap="nowrap" justify="space-between">
                <Text size="sm" truncate style={{ minWidth: 0 }}>
                  {f.fileName}
                </Text>
                <Text size="xs" c="dimmed" style={{ flexShrink: 0 }}>
                  {formatSize(f.fileSize)}
                </Text>
              </Group>
            ))}
          </Stack>
        </ScrollArea.Autosize>
        {!summary && (
          <>
            <AudioOptions value={options} onChange={setOptions} disabled={busy} withWav />
            <Radio.Group
              value={mode}
              onChange={(v) => setMode(v as "replace" | "download")}
              label={t("Result")}
            >
              <Stack gap={6} mt={6}>
                <Radio
                  value="replace"
                  disabled={busy || !replaceable.length}
                  label={t("Replace the stored file")}
                  description={
                    replaceable.length
                      ? t("Saves storage. All pages use the new file. The original is deleted permanently.")
                      : t("You can only replace files you uploaded or manage.")
                  }
                />
                <Radio
                  value="download"
                  disabled={busy}
                  label={t("Only download")}
                  description={t("The stored file stays unchanged.")}
                />
              </Stack>
            </Radio.Group>
            {skipped > 0 && (
              <Text size="xs" c="dimmed">
                {t("{{count}} selected files cannot be replaced by you and are skipped.", { count: skipped })}
              </Text>
            )}
          </>
        )}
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
                ? t(
                    summary.replaced
                      ? "{{count}} files replaced: {{before}} → {{after}}"
                      : "{{count}} files converted: {{before}} → {{after}}",
                    {
                      count: summary.converted,
                      before: formatSize(summary.before),
                      after: formatSize(summary.after),
                    },
                  )
                : t("No file was changed.")}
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
          {busy ? (
            <Button variant="default" onClick={() => abort.current?.abort()}>
              {t("Cancel")}
            </Button>
          ) : (
            <>
              <Button variant="default" onClick={onClose}>
                {t("Close")}
              </Button>
              {!summary && (
                <Button disabled={!targets.length} onClick={() => void start()}>
                  {mode === "replace" ? t("Convert and replace") : t("Convert and download")}
                </Button>
              )}
            </>
          )}
        </Group>
      </Stack>
    </Modal>
  );
}
