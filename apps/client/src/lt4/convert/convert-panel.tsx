// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Oberfläche von "Dateien umwandeln": Dateien wählen, Ziel + Optionen, Ergebnisse.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  FileButton,
  Group,
  Paper,
  PasswordInput,
  Progress,
  Radio,
  SegmentedControl,
  Select,
  Slider,
  Stack,
  Text,
  TextInput,
  Tooltip,
} from "@mantine/core";
import {
  IconArrowDown,
  IconArrowUp,
  IconDownload,
  IconFile,
  IconFileTypePdf,
  IconFileTypeDocx,
  IconFileZip,
  IconMusic,
  IconPhoto,
  IconPlus,
  IconTransform,
  IconUpload,
  IconX,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { notifications } from "@mantine/notifications";
import { formatBytes } from "@/lib";
import {
  baseName,
  ConvertResultFile,
  ConvertTarget,
  MarginSize,
  Orientation,
  PaperSize,
  possibleTargets,
  sourceKind,
} from "./convert-types";
import { ConvertAbortedError } from "./converters";
import {
  ConvertOptions,
  downloadResult,
  fetchAttachmentFile,
  runConversion,
  useConvertInfo,
  zipResults,
} from "./convert-service";
import type { AudioConvertOptions } from "../audio-convert/audio-convert";
import { AudioOptions } from "../audio-convert/audio-options";
import type { ConvertRequest, ConvertSourceRef } from "./convert-store";

const TARGET_LABEL: Record<ConvertTarget, string> = {
  "pdf-to-word": "PDF to Word",
  "pdf-to-images": "PDF to images",
  "word-to-pdf": "Word to PDF",
  "images-to-pdf": "Images to PDF",
  "audio-convert": "Convert and compress audio",
};

function fileIcon(name: string, type: string) {
  const kind = sourceKind(name, type);
  if (kind === "pdf") return <IconFileTypePdf size={18} />;
  if (kind === "word") return <IconFileTypeDocx size={18} />;
  if (kind === "audio") return <IconMusic size={18} />;
  if (kind === "image") return <IconPhoto size={18} />;
  return <IconFile size={18} />;
}

const ACCEPT =
  ".pdf,.docx,.doc,.odt,.rtf,.txt,.pptx,.ppt,.odp,.xlsx,.xls,.ods,.csv,image/*,.heic,.heif,audio/*,.flac,.opus,.m4a";

export function ConvertPanel({ request, onDone }: { request: ConvertRequest; onDone?: () => void }) {
  const { t } = useTranslation();
  const { data: info } = useConvertInfo();
  const office = !!info?.office;

  const [files, setFiles] = useState<File[]>(request.files ?? []);
  const [loadingSources, setLoadingSources] = useState(false);
  const [target, setTarget] = useState<ConvertTarget | null>(request.target ?? null);
  const [results, setResults] = useState<ConvertResultFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [inserting, setInserting] = useState(false);
  const [progress, setProgress] = useState<{ file: number; done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [noText, setNoText] = useState(false);
  const [needPassword, setNeedPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // Optionen
  const [wordMode, setWordMode] = useState<"text" | "pages">("text");
  const [imgFormat, setImgFormat] = useState<"png" | "jpeg">("png");
  const [dpi, setDpi] = useState("150");
  const [pages, setPages] = useState("");
  const [paper, setPaper] = useState<PaperSize>("a4");
  const [orientation, setOrientation] = useState<Orientation>("auto");
  const [margin, setMargin] = useState<MarginSize>("small");
  const [pdfName, setPdfName] = useState("");
  const [quality, setQuality] = useState(90);
  const [audio, setAudio] = useState<AudioConvertOptions>({ format: "mp3", quality: "standard" });
  const [wordEngine, setWordEngine] = useState<"office" | "builtin">("office");

  const loadSources = useCallback(async (sources: ConvertSourceRef[]) => {
    if (!sources.length) return;
    setLoadingSources(true);
    try {
      const loaded = await Promise.all(sources.map((s) => fetchAttachmentFile(s.url, s.name, s.mime)));
      setFiles((prev) => {
        const names = new Set(prev.map((f) => `${f.name}:${f.size}`));
        return [...prev, ...loaded.filter((f) => !names.has(`${f.name}:${f.size}`))];
      });
    } catch (err: any) {
      setError(err?.message ?? String(err));
    } finally {
      setLoadingSources(false);
    }
  }, []);

  useEffect(() => {
    if (request.sources?.length) loadSources(request.sources);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const kinds = useMemo(() => files.map((f) => sourceKind(f.name, f.type)), [files]);
  const targets = useMemo(() => possibleTargets(kinds, office), [kinds, office]);
  const activeTarget = target && targets.includes(target) ? target : (targets[0] ?? null);
  const unsupported = files.length > 0 && !targets.length;
  const hasOfficeOnly = kinds.includes("office");

  useEffect(() => {
    setResults([]);
    setError(null);
    setNoText(false);
  }, [files, activeTarget, wordMode, imgFormat, dpi, pages, paper, orientation, margin, pdfName, quality, audio, wordEngine]);

  const addFiles = (list: File[] | null) => {
    if (!list?.length) return;
    setFiles((prev) => [...prev, ...list]);
  };

  const move = (i: number, dir: -1 | 1) => {
    setFiles((prev) => {
      const next = [...prev];
      const j = i + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  };

  const options: ConvertOptions = {
    pdfToWord: { mode: wordMode, password: password || undefined },
    pdfToImages: { format: imgFormat, dpi: Number(dpi) || 150, pages, quality: quality / 100, password: password || undefined },
    imagesToPdf: { paper, orientation, margin, name: pdfName },
    audio,
    wordEngine: office ? wordEngine : "builtin",
  };

  const start = async () => {
    if (!activeTarget || !files.length) return;
    setBusy(true);
    setError(null);
    setNoText(false);
    setResults([]);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const out = await runConversion(
        activeTarget,
        files,
        options,
        (file, done, total) => setProgress({ file, done, total }),
        ctrl.signal,
      );
      setResults(out);
      setNeedPassword(false);
    } catch (err: any) {
      if (err instanceof ConvertAbortedError || err?.name === "CanceledError" || err?.name === "AbortError") {
        // abgebrochen
      } else if (err?.name === "PasswordException") {
        setNeedPassword(true);
        setError(password ? t("Wrong password") : t("This PDF is password protected."));
      } else if (err?.message === "AUDIO_DECODE") {
        setError(t("Your browser cannot read this audio file."));
      } else if (err?.message === "NO_TEXT") {
        setNoText(true);
      } else {
        const msg = err?.response?.data?.message ?? err?.message ?? String(err);
        setError(String(msg));
      }
    } finally {
      setBusy(false);
      setProgress(null);
      abortRef.current = null;
    }
  };

  const insert = async () => {
    if (!request.onInsert || !results.length) return;
    setInserting(true);
    try {
      await request.onInsert(results);
      notifications.show({ message: t("Inserted into the page") });
      onDone?.();
    } catch (err: any) {
      notifications.show({ color: "red", message: err?.response?.data?.message ?? err?.message ?? String(err) });
    } finally {
      setInserting(false);
    }
  };

  const downloadAll = async () => {
    if (results.length === 1) return downloadResult(results[0]);
    const name = files.length === 1 ? baseName(files[0].name) : "umgewandelt";
    downloadResult(await zipResults(results, name));
  };

  const percent = progress && progress.total ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <Stack gap="md">
      {/* Dateien */}
      <Paper
        withBorder
        p="sm"
        radius="md"
        style={{
          borderStyle: "dashed",
          background: dragOver ? "var(--mantine-color-blue-light)" : undefined,
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          addFiles(Array.from(e.dataTransfer.files ?? []));
        }}
      >
        <Stack gap={6}>
          {files.length === 0 && !loadingSources && (
            <Text size="sm" c="dimmed" ta="center" py="sm">
              {t("Drop PDF, Word, image or audio files here")}
            </Text>
          )}
          {loadingSources && (
            <Text size="sm" c="dimmed">
              {t("Loading file...")}
            </Text>
          )}
          {files.map((f, i) => (
            <Group key={`${f.name}-${i}`} gap="xs" wrap="nowrap">
              {fileIcon(f.name, f.type)}
              <Text size="sm" truncate="end" style={{ flex: 1, minWidth: 0 }}>
                {f.name}
              </Text>
              <Text size="xs" c="dimmed">
                {formatBytes(f.size)}
              </Text>
              {activeTarget === "images-to-pdf" && files.length > 1 && (
                <>
                  <ActionIcon size="sm" variant="subtle" onClick={() => move(i, -1)} disabled={i === 0 || busy} aria-label={t("Move up")}>
                    <IconArrowUp size={14} />
                  </ActionIcon>
                  <ActionIcon
                    size="sm"
                    variant="subtle"
                    onClick={() => move(i, 1)}
                    disabled={i === files.length - 1 || busy}
                    aria-label={t("Move down")}
                  >
                    <IconArrowDown size={14} />
                  </ActionIcon>
                </>
              )}
              <ActionIcon
                size="sm"
                variant="subtle"
                color="gray"
                disabled={busy}
                onClick={() => setFiles((prev) => prev.filter((_, j) => j !== i))}
                aria-label={t("Remove")}
              >
                <IconX size={14} />
              </ActionIcon>
            </Group>
          ))}
          <Group gap="xs" justify="center">
            <FileButton onChange={(list) => addFiles(list)} accept={ACCEPT} multiple>
              {(props) => (
                <Button {...props} size="xs" variant="light" leftSection={<IconUpload size={14} />} disabled={busy}>
                  {t("Choose files")}
                </Button>
              )}
            </FileButton>
            {request.collectMore && (
              <Button
                size="xs"
                variant="subtle"
                leftSection={<IconPlus size={14} />}
                disabled={busy || loadingSources}
                onClick={() => loadSources(request.collectMore!.load())}
              >
                {t(request.collectMore.label)}
              </Button>
            )}
          </Group>
        </Stack>
      </Paper>

      {unsupported && (
        <Alert color="yellow" variant="light">
          {hasOfficeOnly && !office
            ? t("Only .docx can be converted here. For .doc, .odt, PowerPoint and Excel an administrator has to set up the office service.")
            : t("These files cannot be converted together. Choose only PDFs, only Word files, only images or only audio files.")}
        </Alert>
      )}

      {/* Ziel */}
      {targets.length > 1 && (
        <SegmentedControl
          value={activeTarget ?? undefined}
          onChange={(v) => setTarget(v as ConvertTarget)}
          data={targets.map((v) => ({ value: v, label: t(TARGET_LABEL[v]) }))}
          disabled={busy}
          fullWidth
        />
      )}
      {targets.length === 1 && activeTarget && (
        <Group gap="xs">
          <IconTransform size={18} />
          <Text fw={600}>{t(TARGET_LABEL[activeTarget])}</Text>
        </Group>
      )}

      {/* Optionen */}
      {activeTarget === "pdf-to-word" && (
        <Radio.Group value={wordMode} onChange={(v) => setWordMode(v as "text" | "pages")} label={t("Result")}>
          <Stack gap={6} mt={6}>
            <Radio value="text" label={t("Editable text")} description={t("Text, headings and lists can be edited. Layout and pictures are simplified.")} />
            <Radio value="pages" label={t("Pages as pictures")} description={t("Looks exactly like the PDF, but the text cannot be edited. Good for scans.")} />
          </Stack>
        </Radio.Group>
      )}

      {activeTarget === "pdf-to-images" && (
        <Stack gap="xs">
          <Group grow align="flex-end">
            <Select
              label={t("Format")}
              value={imgFormat}
              onChange={(v) => setImgFormat((v as "png" | "jpeg") ?? "png")}
              data={[
                { value: "png", label: "PNG" },
                { value: "jpeg", label: "JPG" },
              ]}
              allowDeselect={false}
            />
            <Select
              label={t("Resolution")}
              value={dpi}
              onChange={(v) => setDpi(v ?? "150")}
              data={[
                { value: "72", label: t("72 dpi (screen, small)") },
                { value: "150", label: t("150 dpi (standard)") },
                { value: "300", label: t("300 dpi (print)") },
              ]}
              allowDeselect={false}
            />
          </Group>
          <TextInput
            label={t("Pages")}
            placeholder={t("All pages, or e.g. 1-3, 5")}
            value={pages}
            onChange={(e) => setPages(e.currentTarget.value)}
          />
          {imgFormat === "jpeg" && (
            <div>
              <Text size="sm" fw={500}>
                {t("Quality")}: {quality} %
              </Text>
              <Slider min={50} max={100} step={5} value={quality} onChange={setQuality} />
            </div>
          )}
        </Stack>
      )}

      {activeTarget === "images-to-pdf" && (
        <Stack gap="xs">
          <Group grow align="flex-end">
            <Select
              label={t("Page size")}
              value={paper}
              onChange={(v) => setPaper((v as PaperSize) ?? "a4")}
              data={[
                { value: "a4", label: "A4" },
                { value: "a5", label: "A5" },
                { value: "letter", label: "Letter" },
                { value: "image", label: t("Same as image") },
              ]}
              allowDeselect={false}
            />
            <Select
              label={t("Orientation")}
              value={orientation}
              onChange={(v) => setOrientation((v as Orientation) ?? "auto")}
              data={[
                { value: "auto", label: t("Automatic") },
                { value: "portrait", label: t("Portrait") },
                { value: "landscape", label: t("Landscape") },
              ]}
              allowDeselect={false}
              disabled={paper === "image"}
            />
            <Select
              label={t("Margin")}
              value={margin}
              onChange={(v) => setMargin((v as MarginSize) ?? "small")}
              data={[
                { value: "none", label: t("None") },
                { value: "small", label: t("Small") },
                { value: "normal", label: t("Normal") },
              ]}
              allowDeselect={false}
            />
          </Group>
          <TextInput
            label={t("File name")}
            placeholder={files.length === 1 ? baseName(files[0].name) : "bilder"}
            value={pdfName}
            onChange={(e) => setPdfName(e.currentTarget.value)}
            rightSection={<Text size="xs" c="dimmed">.pdf</Text>}
          />
          {files.length > 1 && (
            <Text size="xs" c="dimmed">
              {t("Each image becomes one page, in the order shown above.")}
            </Text>
          )}
        </Stack>
      )}

      {activeTarget === "audio-convert" && <AudioOptions value={audio} onChange={setAudio} disabled={busy} withWav />}

      {activeTarget === "word-to-pdf" && (
        <Stack gap="xs">
          {office ? (
            <Radio.Group value={hasOfficeOnly ? "office" : wordEngine} onChange={(v) => setWordEngine(v as "office" | "builtin")} label={t("Conversion")}>
              <Stack gap={6} mt={6}>
                <Radio value="office" label={t("Office service (LibreOffice)")} description={t("Looks almost like in Word. The file is sent to the office service on this server.")} />
                <Radio
                  value="builtin"
                  disabled={hasOfficeOnly}
                  label={t("In the browser")}
                  description={t("Text, headings, lists, tables and pictures. Page layout, columns and fonts are simplified.")}
                />
              </Stack>
            </Radio.Group>
          ) : (
            <Text size="xs" c="dimmed">
              {t("Converted in the browser: text, headings, lists, tables and pictures. Page layout, columns and fonts are simplified.")}
            </Text>
          )}
        </Stack>
      )}

      {needPassword && (
        <PasswordInput
          label={t("PDF password")}
          value={password}
          onChange={(e) => setPassword(e.currentTarget.value)}
          onKeyDown={(e) => e.key === "Enter" && start()}
        />
      )}

      {noText && (
        <Alert color="yellow" variant="light" title={t("No text found")}>
          <Stack gap="xs">
            <Text size="sm">{t("This PDF contains no text (probably a scan). Convert the pages as pictures instead.")}</Text>
            <Group>
              <Button size="xs" variant="light" onClick={() => setWordMode("pages")}>
                {t("Use pages as pictures")}
              </Button>
            </Group>
          </Stack>
        </Alert>
      )}

      {error && (
        <Alert color="red" variant="light">
          {error}
        </Alert>
      )}

      {busy && (
        <Stack gap={4}>
          <Progress value={percent} animated />
          <Text size="xs" c="dimmed">
            {files.length > 1 && activeTarget !== "images-to-pdf"
              ? t("File {{file}} of {{count}}", { file: (progress?.file ?? 0) + 1, count: files.length }) + " · "
              : ""}
            {progress?.total ? (activeTarget === "audio-convert" ? `${percent} %` : `${progress.done} / ${progress.total}`) : t("Starting...")}
          </Text>
        </Stack>
      )}

      {/* Ergebnisse */}
      {results.length > 0 && (
        <Paper withBorder p="sm" radius="md">
          <Stack gap={6}>
            <Group justify="space-between">
              <Text fw={600} size="sm">
                {t("Result")}
              </Text>
              <Badge variant="light">{results.length}</Badge>
            </Group>
            {results.slice(0, 50).map((r, i) => (
              <Group key={`${r.name}-${i}`} gap="xs" wrap="nowrap">
                {fileIcon(r.name, r.mime)}
                <Text size="sm" truncate="end" style={{ flex: 1, minWidth: 0 }}>
                  {r.name}
                </Text>
                <Text size="xs" c="dimmed">
                  {formatBytes(r.blob.size)}
                </Text>
                <Tooltip label={t("Download")}>
                  <ActionIcon size="sm" variant="subtle" onClick={() => downloadResult(r)} aria-label={t("Download")}>
                    <IconDownload size={14} />
                  </ActionIcon>
                </Tooltip>
              </Group>
            ))}
            {results.length > 50 && (
              <Text size="xs" c="dimmed">
                {t("and {{count}} more", { count: results.length - 50 })}
              </Text>
            )}
          </Stack>
        </Paper>
      )}

      <Group justify="flex-end" gap="xs">
        {busy ? (
          <Button variant="default" onClick={() => abortRef.current?.abort()}>
            {t("Cancel")}
          </Button>
        ) : results.length > 0 ? (
          <>
            <Button
              variant={request.onInsert ? "default" : "filled"}
              leftSection={results.length > 1 ? <IconFileZip size={16} /> : <IconDownload size={16} />}
              onClick={downloadAll}
            >
              {results.length > 1 ? t("Download all (ZIP)") : t("Download")}
            </Button>
            {request.onInsert && (
              <Button leftSection={<IconPlus size={16} />} onClick={insert} loading={inserting}>
                {t("Insert into page")}
              </Button>
            )}
          </>
        ) : (
          <Button
            leftSection={<IconTransform size={16} />}
            onClick={start}
            disabled={!activeTarget || !files.length || loadingSources}
          >
            {t("Convert")}
          </Button>
        )}
      </Group>
    </Stack>
  );
}
