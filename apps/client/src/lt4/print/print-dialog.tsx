// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Druckdialog: Druckvorlage wählen oder anpassen, Blätter ansehen, drucken.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Accordion,
  ActionIcon,
  Alert,
  Box,
  Button,
  Center,
  FileButton,
  Group,
  Loader,
  Modal,
  NumberInput,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  Text,
  TextInput,
  Tooltip,
} from "@mantine/core";
import { useDebouncedValue, useElementSize, useMediaQuery } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import {
  IconChevronLeft,
  IconChevronRight,
  IconDeviceFloppy,
  IconDownload,
  IconMoon,
  IconPrinter,
  IconSun,
  IconTrash,
  IconUpload,
} from "@tabler/icons-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { saveAs } from "file-saver";
import {
  normalizePrintConfig,
  PRINT_FORMATS,
  PRINT_LIMITS,
  type PrintConfig,
  type PrintFormat,
} from "@docmost/editor-ext";
import type { IPage } from "@/features/page/types/page.types.ts";
import { uploadFile } from "@/features/page/services/page-service.ts";
import useCurrentUser from "@/features/user/hooks/use-current-user";
import { formattedDate } from "@/lib/time.ts";
import { usePrintBlockReason } from "@/lt4/security/hooks/use-disable-print.ts";
import { PrintDocument, type PrintContext } from "./print-document";
import { guessPdfFormat } from "./pdf-format";
import {
  BUILTIN_TEMPLATES,
  createPrintTemplate,
  deletePrintTemplate,
  listPrintTemplates,
  PRINT_TEMPLATES_KEY,
  updatePrintTemplate,
  type PrintTemplateScope,
} from "./print-service";

const LAST_USED_KEY = "lt4-print-last-template";

interface Props {
  page: IPage;
  /** Editor-Element der offenen Seite */
  getSource: () => HTMLElement | null;
  opened: boolean;
  onClose: () => void;
}

const errorMessage = (err: any) => {
  const msg = err?.response?.data?.message ?? err?.message;
  return Array.isArray(msg) ? msg.join(", ") : msg;
};

export default function PrintDialog({ page, getSource, opened, onClose }: Props) {
  const { t } = useTranslation();
  const small = useMediaQuery("(max-width: 62em)");
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={t("Print / PDF")}
      size={1180}
      fullScreen={small}
      closeButtonProps={{ "aria-label": t("Close") }}
    >
      <PrintDialogBody page={page} getSource={getSource} stacked={!!small} />
    </Modal>
  );
}

type SaveForm = { name: string; scope: PrintTemplateScope; file?: File; config?: PrintConfig };

function PrintDialogBody({
  page,
  getSource,
  stacked,
}: Pick<Props, "page" | "getSource"> & { stacked: boolean }) {
  const { t } = useTranslation();
  const { data: me } = useCurrentUser();
  const blockReason = usePrintBlockReason();
  const queryClient = useQueryClient();
  const { data: list, isLoading } = useQuery({
    queryKey: [PRINT_TEMPLATES_KEY, page.id],
    queryFn: () => listPrintTemplates(page.id),
    staleTime: 0,
    retry: 1,
  });

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [config, setConfig] = useState<PrintConfig>(BUILTIN_TEMPLATES[0].config);
  const [form, setForm] = useState<SaveForm | null>(null);
  const [busy, setBusy] = useState(false);

  const items = useMemo(() => list?.items ?? [], [list]);
  const selected = items.find((i) => i.id === selectedId) ?? null;
  const file = selected?.file ?? null;

  const select = (id: string, available = items) => {
    const next =
      available.find((i) => i.id === id) ?? BUILTIN_TEMPLATES.find((b) => b.id === id);
    if (!next) return false;
    setSelectedId(id);
    setConfig(next.config);
    setForm(null);
    return true;
  };

  // Vorauswahl: an der Seite hinterlegt > zuletzt benutzt > A4 hell
  useEffect(() => {
    if (isLoading || selectedId) return;
    const forPage = items.find((i) => i.scope === "page");
    if (forPage && select(forPage.id)) return;
    let last: string | null = null;
    try {
      last = localStorage.getItem(LAST_USED_KEY);
    } catch {
      // Speicher gesperrt: ohne Vorauswahl weiter
    }
    if (!last || !select(last)) select(BUILTIN_TEMPLATES[0].id);
  }, [isLoading, items, selectedId]);

  const savedConfig = selected?.config ?? BUILTIN_TEMPLATES.find((b) => b.id === selectedId)?.config;
  const changed =
    !file &&
    !!savedConfig &&
    JSON.stringify(normalizePrintConfig(config)) !== JSON.stringify(savedConfig);

  const patch = (p: Partial<PrintConfig>) => setConfig((c) => ({ ...c, ...p }));

  const describe = (c: PrintConfig) =>
    [
      c.format === "custom" ? `${c.width} × ${c.height} mm` : c.format,
      c.orientation === "landscape" ? t("Landscape") : null,
      c.scheme === "dark" ? t("Dark") : t("Light"),
    ]
      .filter(Boolean)
      .join(", ");

  const options = useMemo(() => {
    const group = (label: string, entries: typeof items) => ({
      group: label,
      items: entries.map((i) => ({ value: i.id, label: `${i.name} (${describe(i.config)})` })),
    });
    const groups = [
      group(t("Print files of this page (PDF)"), items.filter((i) => i.file)),
      group(t("Templates of this page"), items.filter((i) => i.scope === "page" && !i.file)),
      {
        group: t("Generated from the page"),
        items: BUILTIN_TEMPLATES.map((b) => ({ value: b.id, label: t(b.name) })),
      },
      group(t("Shared templates"), items.filter((i) => i.scope === "workspace")),
      group(t("My templates"), items.filter((i) => i.scope === "private")),
    ];
    return groups.filter((g) => g.items.length);
  }, [items, t]);

  const run = async (action: () => Promise<string | void>, success: string) => {
    setBusy(true);
    try {
      const id = await action();
      const fresh = await queryClient.fetchQuery({
        queryKey: [PRINT_TEMPLATES_KEY, page.id],
        queryFn: () => listPrintTemplates(page.id),
        // sonst käme bis zum Ablauf der globalen Frist die alte Liste zurück
        staleTime: 0,
      });
      select(id || BUILTIN_TEMPLATES[0].id, fresh.items);
      notifications.show({ message: success });
    } catch (err) {
      notifications.show({ color: "red", message: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(async () => {
      await updatePrintTemplate({ id: selected!.id, config: normalizePrintConfig(config) });
      return selected!.id;
    }, t("Print template saved"));

  const submitForm = () =>
    run(async () => {
      const { name, scope, file: upload } = form!;
      const attachment = upload ? await uploadFile(upload, { pageId: page.id }) : null;
      const created = await createPrintTemplate({
        name: name.trim(),
        scope,
        config: normalizePrintConfig(form!.config ?? config),
        pageId: scope === "page" ? page.id : undefined,
        attachmentId: attachment?.id,
      });
      return created.id;
    }, form!.file ? t("Print file added") : t("Print template saved"));

  const remove = () =>
    run(() => deletePrintTemplate(selected!.id), file ? t("Print file deleted") : t("Print template deleted"));

  const pickFile = async (upload: File | null) => {
    if (!upload) return;
    setForm({
      name: upload.name.replace(/\.pdf$/i, "").slice(0, PRINT_LIMITS.maxName),
      scope: "page",
      file: upload,
      config: normalizePrintConfig(guessPdfFormat(await upload.arrayBuffer())),
    });
  };

  const remember = () => {
    if (!selectedId || selected?.scope === "page") return;
    try {
      localStorage.setItem(LAST_USED_KEY, selectedId);
    } catch {
      // Speicher gesperrt: nächstes Mal ohne Vorauswahl
    }
  };

  const context = useMemo<PrintContext>(
    () => ({
      title: page.title || t("Untitled"),
      space: page.space?.name ?? "",
      author: page.creator?.name ?? "",
      user: me?.user?.name ?? "",
      updated: formattedDate(new Date(page.updatedAt)),
      date: new Date().toLocaleDateString(document.documentElement.lang || undefined, {
        dateStyle: "medium",
      }),
      labels: { name: t("Name"), class: t("Class"), date: t("Date") },
    }),
    [page.id, page.title, page.updatedAt, me?.user?.name, t],
  );

  const settings = (
    <Stack gap="sm" w={stacked ? "100%" : 370} style={{ flexShrink: 0 }}>
      <Select
        label={t("Print template")}
        data={options}
        value={selectedId}
        onChange={(id) => id && select(id)}
        allowDeselect={false}
        maxDropdownHeight={360}
        disabled={!selectedId}
      />

      {!file && !form?.file && (
        <PrintSettings config={config} onChange={patch} />
      )}

      {form ? (
        <SaveTemplateForm
          form={form}
          onChange={setForm}
          onCancel={() => setForm(null)}
          onSubmit={submitForm}
          busy={busy}
          canShare={!!list?.canShare}
          canEditPage={!!list?.canEditPage}
        />
      ) : (
        <Group gap="xs">
          {selected?.canEdit && changed && (
            <Button
              size="xs"
              variant="light"
              leftSection={<IconDeviceFloppy size={14} />}
              onClick={save}
              loading={busy}
            >
              {t("Save")}
            </Button>
          )}
          {!file && list && (
            <Button
              size="xs"
              variant="default"
              onClick={() =>
                setForm({
                  name: "",
                  scope: list.canEditPage && selected?.scope === "page" ? "page" : "private",
                })
              }
            >
              {t("Save as template…")}
            </Button>
          )}
          {list?.canEditPage && (
            <FileButton accept="application/pdf,.pdf" onChange={pickFile}>
              {(props) => (
                <Tooltip label={t("Store a finished PDF for this page, e.g. adapted for A3 or A5")} withArrow>
                  <Button {...props} size="xs" variant="default" leftSection={<IconUpload size={14} />}>
                    {t("Add print file (PDF)")}
                  </Button>
                </Tooltip>
              )}
            </FileButton>
          )}
          {selected?.canEdit && (
            <DeleteButton
              key={selected.id}
              label={file ? t("Delete print file") : t("Delete print template")}
              onDelete={remove}
              busy={busy}
            />
          )}
        </Group>
      )}
    </Stack>
  );

  return (
    <Group align="flex-start" gap="lg" wrap={stacked ? "wrap" : "nowrap"}>
      {settings}
      <Box style={{ flex: 1, minWidth: 0 }} w={stacked ? "100%" : undefined}>
        {blockReason ? (
          <Alert color="yellow">{blockReason}</Alert>
        ) : !selectedId ? (
          <Center h={400}>
            <Loader size="sm" />
          </Center>
        ) : file ? (
          <FilePreview key={file.id} file={file} />
        ) : (
          <PagePreview config={config} context={context} getSource={getSource} onPrint={remember} />
        )}
      </Box>
    </Group>
  );
}

function DeleteButton({
  label,
  onDelete,
  busy,
}: {
  label: string;
  onDelete: () => void;
  busy: boolean;
}) {
  const { t } = useTranslation();
  const [confirm, setConfirm] = useState(false);
  return (
    <Button
      size="xs"
      color="red"
      variant={confirm ? "filled" : "subtle"}
      leftSection={<IconTrash size={14} />}
      onClick={() => (confirm ? onDelete() : setConfirm(true))}
      onBlur={() => setConfirm(false)}
      loading={busy}
    >
      {confirm ? t("Really delete?") : label}
    </Button>
  );
}

function SchemeControl({
  value,
  onChange,
}: {
  value: PrintConfig["scheme"];
  onChange: (v: PrintConfig["scheme"]) => void;
}) {
  const { t } = useTranslation();
  return (
    <SegmentedControl
      fullWidth
      aria-label={t("Colors")}
      value={value}
      onChange={(v) => onChange(v as PrintConfig["scheme"])}
      data={[
        {
          value: "light",
          label: (
            <Group gap={6} justify="center" wrap="nowrap">
              <IconSun size={16} />
              {t("Light")}
            </Group>
          ),
        },
        {
          value: "dark",
          label: (
            <Group gap={6} justify="center" wrap="nowrap">
              <IconMoon size={16} />
              {t("Dark")}
            </Group>
          ),
        },
      ]}
    />
  );
}

function PaperControl({
  config,
  onChange,
}: {
  config: PrintConfig;
  onChange: (p: Partial<PrintConfig>) => void;
}) {
  const { t } = useTranslation();
  const mm = (key: "width" | "height", label: string) => (
    <NumberInput
      label={label}
      suffix=" mm"
      min={PRINT_LIMITS.minSize}
      max={PRINT_LIMITS.maxSize}
      decimalScale={1}
      value={config[key]}
      onChange={(v) => typeof v === "number" && onChange({ [key]: v })}
    />
  );
  return (
    <>
      <Select
        label={t("Paper size")}
        allowDeselect={false}
        value={config.format}
        onChange={(v) => v && onChange({ format: v as PrintFormat })}
        data={[
          ...Object.entries(PRINT_FORMATS).map(([value, [w, h]]) => ({
            value,
            label: `${value} (${w} × ${h})`,
          })),
          { value: "custom", label: t("Custom size") },
        ]}
      />
      <SegmentedControl
        fullWidth
        aria-label={t("Orientation")}
        value={config.orientation}
        onChange={(v) => onChange({ orientation: v as PrintConfig["orientation"] })}
        data={[
          { value: "portrait", label: t("Portrait") },
          { value: "landscape", label: t("Landscape") },
        ]}
      />
      {config.format === "custom" && (
        <Group grow gap="xs">
          {mm("width", t("Width"))}
          {mm("height", t("Height"))}
        </Group>
      )}
    </>
  );
}

function PrintSettings({
  config,
  onChange,
}: {
  config: PrintConfig;
  onChange: (p: Partial<PrintConfig>) => void;
}) {
  const { t } = useTranslation();
  const margin = (key: keyof PrintConfig["margins"], label: string) => (
    <NumberInput
      size="xs"
      label={label}
      suffix=" mm"
      min={0}
      max={PRINT_LIMITS.maxMargin}
      decimalScale={1}
      value={config.margins[key]}
      onChange={(v) =>
        typeof v === "number" && onChange({ margins: { ...config.margins, [key]: v } })
      }
    />
  );
  const line = (key: "header" | "footer", label: string) => (
    <div>
      <Text size="xs" fw={500} mb={4}>
        {label}
      </Text>
      <Group grow gap={6}>
        {(["left", "center", "right"] as const).map((pos) => {
          const place = t(pos === "left" ? "Left" : pos === "center" ? "Center" : "Right");
          return (
            <TextInput
              key={pos}
              size="xs"
              aria-label={`${label}: ${place}`}
              placeholder={place}
              maxLength={PRINT_LIMITS.maxText}
              value={config[key][pos]}
              onChange={(e) =>
                onChange({ [key]: { ...config[key], [pos]: e.currentTarget.value } })
              }
            />
          );
        })}
      </Group>
    </div>
  );
  const toggle = (
    key: "showTitle" | "showInfo" | "nameLine" | "headingBreak" | "openDetails",
    label: string,
  ) => (
    <Switch
      size="sm"
      label={label}
      checked={config[key]}
      onChange={(e) => onChange({ [key]: e.currentTarget.checked })}
    />
  );

  return (
    <>
      <SchemeControl value={config.scheme} onChange={(scheme) => onChange({ scheme })} />
      <PaperControl config={config} onChange={onChange} />
      <Accordion variant="contained" multiple defaultValue={["content"]}>
        <Accordion.Item value="content">
          <Accordion.Control>{t("Content")}</Accordion.Control>
          <Accordion.Panel>
            <Stack gap="xs">
              <NumberInput
                size="xs"
                label={t("Content size")}
                suffix=" %"
                min={PRINT_LIMITS.minScale}
                max={PRINT_LIMITS.maxScale}
                step={5}
                value={config.scale}
                onChange={(v) => typeof v === "number" && onChange({ scale: v })}
              />
              {toggle("showTitle", t("Page title"))}
              {toggle("showInfo", t("Author and last change"))}
              {toggle("nameLine", t("Fields for name, class and date"))}
              {toggle("headingBreak", t("New sheet for each heading 1"))}
              {toggle("openDetails", t("Print collapsed sections too"))}
            </Stack>
          </Accordion.Panel>
        </Accordion.Item>
        <Accordion.Item value="layout">
          <Accordion.Control>{t("Margins, header and footer")}</Accordion.Control>
          <Accordion.Panel>
            <Stack gap="xs">
              <Group grow gap={6}>
                {margin("top", t("Top"))}
                {margin("bottom", t("Bottom"))}
                {margin("left", t("Left"))}
                {margin("right", t("Right"))}
              </Group>
              {line("header", t("Header line"))}
              {line("footer", t("Footer line"))}
              <Text size="xs" c="dimmed">
                {t("Placeholders")}{" "}
                {"{title} {space} {author} {user} {date} {updated} {page} {pages}"}
              </Text>
            </Stack>
          </Accordion.Panel>
        </Accordion.Item>
      </Accordion>
    </>
  );
}

function SaveTemplateForm({
  form,
  onChange,
  onCancel,
  onSubmit,
  busy,
  canShare,
  canEditPage,
}: {
  form: SaveForm;
  onChange: (f: SaveForm) => void;
  onCancel: () => void;
  onSubmit: () => void;
  busy: boolean;
  canShare: boolean;
  canEditPage: boolean;
}) {
  const { t } = useTranslation();
  const fileConfig = form.file ? form.config! : null;
  const patchFile = (p: Partial<PrintConfig>) =>
    onChange({ ...form, config: { ...form.config!, ...p } });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (form.name.trim()) onSubmit();
      }}
    >
      <Stack gap="xs">
        {form.file && (
          <Text size="sm" c="dimmed" truncate>
            {form.file.name}
          </Text>
        )}
        <TextInput
          label={form.file ? t("Name of the print file") : t("Name of the template")}
          data-autofocus
          autoFocus
          required
          maxLength={PRINT_LIMITS.maxName}
          value={form.name}
          onChange={(e) => onChange({ ...form, name: e.currentTarget.value })}
        />
        {fileConfig ? (
          <>
            <SchemeControl value={fileConfig.scheme} onChange={(scheme) => patchFile({ scheme })} />
            <PaperControl config={fileConfig} onChange={patchFile} />
          </>
        ) : (
          <Select
            label={t("Available for")}
            allowDeselect={false}
            value={form.scope}
            onChange={(v) => v && onChange({ ...form, scope: v as PrintTemplateScope })}
            data={[
              { value: "private", label: t("Only me") },
              { value: "page", label: t("This page (everyone who can open it)"), disabled: !canEditPage },
              { value: "workspace", label: t("Everyone, on all pages"), disabled: !canShare },
            ]}
          />
        )}
        <Group gap="xs">
          <Button type="submit" size="xs" loading={busy} disabled={!form.name.trim()}>
            {form.file ? t("Upload") : t("Save")}
          </Button>
          <Button size="xs" variant="default" onClick={onCancel} disabled={busy}>
            {t("Cancel")}
          </Button>
        </Group>
      </Stack>
    </form>
  );
}

function PagePreview({
  config,
  context,
  getSource,
  onPrint,
}: {
  config: PrintConfig;
  context: PrintContext;
  getSource: () => HTMLElement | null;
  onPrint: () => void;
}) {
  const { t } = useTranslation();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const { ref: areaRef, width: areaWidth } = useElementSize();
  const [doc, setDoc] = useState<PrintDocument | null>(null);
  const [failed, setFailed] = useState(false);
  const [sheet, setSheet] = useState<{ width: number; height: number; pages: number } | null>(null);
  const [pageNo, setPageNo] = useState(1);
  const [debounced] = useDebouncedValue(config, 200);
  const effective = useMemo(() => normalizePrintConfig(debounced), [debounced]);

  useEffect(() => {
    let active = true;
    const source = getSource();
    if (!source || !frameRef.current) {
      setFailed(true);
      return;
    }
    setFailed(false);
    setDoc(null);
    PrintDocument.create(frameRef.current, source, context)
      .then((d) => active && setDoc(d))
      .catch((err) => {
        console.error("Print preview failed", err);
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [context]);

  useEffect(() => {
    if (!doc) return;
    const next = doc.apply(effective);
    setSheet(next);
    setPageNo((n) => Math.min(n, next.pages));
  }, [doc, effective]);

  // neues Papierformat: wieder beim ersten Blatt anfangen
  useEffect(() => setPageNo(1), [effective.format, effective.orientation]);

  useEffect(() => {
    if (doc && sheet) doc.showPage(pageNo);
  }, [doc, sheet, pageNo]);

  const areaHeight = 620;
  const zoom = sheet && areaWidth ? Math.min((areaWidth - 8) / sheet.width, (areaHeight - 8) / sheet.height, 1) : 1;

  if (failed) return <Alert color="red">{t("The print preview could not be created.")}</Alert>;

  return (
    <Stack gap="sm">
      <Box
        ref={areaRef}
        h={areaHeight}
        pos="relative"
        style={{ overflow: "hidden", display: "grid", placeItems: "center" }}
      >
        {!sheet && <Loader size="sm" />}
        <div
          style={{
            width: sheet ? sheet.width * zoom : 0,
            height: sheet ? sheet.height * zoom : 0,
            overflow: "hidden",
            boxShadow: "0 0 0 1px var(--mantine-color-default-border), var(--mantine-shadow-md)",
            visibility: sheet ? "visible" : "hidden",
          }}
        >
          <iframe
            ref={frameRef}
            title={t("Print preview")}
            tabIndex={-1}
            style={{
              border: 0,
              display: "block",
              transform: `scale(${zoom})`,
              transformOrigin: "0 0",
              pointerEvents: "none",
            }}
          />
        </div>
      </Box>
      <Group justify="space-between">
        <Group gap="xs">
          <ActionIcon
            variant="default"
            aria-label={t("Previous sheet")}
            disabled={pageNo <= 1}
            onClick={() => setPageNo((n) => n - 1)}
          >
            <IconChevronLeft size={16} />
          </ActionIcon>
          <Text size="sm" aria-live="polite">
            {t("Sheet {{page}} of {{pages}}", { page: pageNo, pages: sheet?.pages ?? 1 })}
          </Text>
          <ActionIcon
            variant="default"
            aria-label={t("Next sheet")}
            disabled={!sheet || pageNo >= sheet.pages}
            onClick={() => setPageNo((n) => n + 1)}
          >
            <IconChevronRight size={16} />
          </ActionIcon>
        </Group>
        <Button
          leftSection={<IconPrinter size={16} />}
          disabled={!sheet}
          onClick={() => {
            // auch direkt nach einer Änderung (vor Ablauf der Verzögerung) aktuell drucken
            setSheet(doc!.apply(normalizePrintConfig(config)));
            onPrint();
            doc!.print();
          }}
        >
          {t("Print or save as PDF")}
        </Button>
      </Group>
      <Text size="xs" c="dimmed">
        {t(
          "The paper size is passed to the print window. For an A3 or custom template, the printer must support that paper; saving as PDF always works.",
        )}
      </Text>
    </Stack>
  );
}

function FilePreview({ file }: { file: { id: string; name: string } }) {
  const { t } = useTranslation();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    let objectUrl: string | null = null;
    fetch(`/api/files/${file.id}/${encodeURIComponent(file.name)}`, {
      credentials: "include",
      signal: abort.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const data = new Blob([await res.arrayBuffer()], { type: "application/pdf" });
        if (abort.signal.aborted) return;
        objectUrl = URL.createObjectURL(data);
        setBlob(data);
        setUrl(objectUrl);
      })
      .catch(() => !abort.signal.aborted && setError(true));
    return () => {
      abort.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file.id, file.name]);

  const print = () => {
    try {
      frameRef.current!.contentWindow!.focus();
      frameRef.current!.contentWindow!.print();
    } catch {
      // PDF-Ansicht des Browsers lässt sich nicht fernsteuern: dort drucken
      window.open(url!, "_blank");
    }
  };

  if (error) return <Alert color="red">{t("The print file could not be loaded.")}</Alert>;

  return (
    <Stack gap="sm">
      {url ? (
        <iframe
          ref={frameRef}
          src={url}
          title={file.name}
          style={{ width: "100%", height: 620, border: "1px solid var(--mantine-color-default-border)" }}
        />
      ) : (
        <Center h={620}>
          <Loader size="sm" />
        </Center>
      )}
      <Group justify="flex-end">
        <Button
          variant="default"
          leftSection={<IconDownload size={16} />}
          disabled={!blob}
          onClick={() => saveAs(blob!, file.name)}
        >
          {t("Download")}
        </Button>
        <Button leftSection={<IconPrinter size={16} />} disabled={!url} onClick={print}>
          {t("Print")}
        </Button>
      </Group>
    </Stack>
  );
}
