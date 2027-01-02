// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Eingabezeile des Chats: Text, Emoji, GIF, Datei, Sprachnachricht, Umfrage.
import { useEffect, useRef, useState } from "react";
import {
  ActionIcon,
  Box,
  Button,
  Checkbox,
  Group,
  Loader,
  Menu,
  Modal,
  Popover,
  ScrollArea,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import {
  IconChartBar,
  IconDeviceGamepad2,
  IconFileDescription,
  IconGif,
  IconMicrophone,
  IconMoodSmile,
  IconPaperclip,
  IconPlayerStopFilled,
  IconPlus,
  IconSend,
  IconTrash,
  IconX,
} from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { useTranslation } from "react-i18next";
import EmojiPicker from "@/components/ui/emoji-picker.tsx";
import {
  errorText,
  gifMediaUrl,
  IChatFeatures,
  IGif,
  MAX_MESSAGE_LENGTH,
  useGifFavorites,
  useGifSearch,
  useSendMessage,
  useUploadChatFile,
} from "./friends-service";
import { GamePicker } from "../games/game-picker";
import { PageLinkPicker } from "./page-link-picker";
import { formatSize } from "./chat-message";
import { GifStar } from "./gif-star";
import { StickerButton } from "./sticker-picker";
import classes from "./friends.module.css";

const VOICE_MAX_MS = 10 * 60 * 1000;

function GifPicker({ onPick }: { onPick: (g: IGif) => void }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [debounced] = useDebouncedValue(query, 350);
  const [view, setView] = useState<"search" | "favorites">("search");
  const search = useGifSearch(debounced, view === "search");
  const favorites = useGifFavorites();
  const q = query.trim().toLowerCase();
  const items =
    view === "search"
      ? (search.data?.items ?? [])
      : favorites.items.filter((g) => g.title.toLowerCase().includes(q));
  return (
    <Stack gap="xs">
      <SegmentedControl
        size="xs"
        fullWidth
        value={view}
        onChange={(v) => setView(v as typeof view)}
        data={[
          { value: "search", label: t("Search") },
          { value: "favorites", label: t("Favorites") },
        ]}
      />
      <TextInput
        size="xs"
        placeholder={view === "search" ? t("Search GIFs…") : t("Search favorites…")}
        value={query}
        onChange={(e) => setQuery(e.currentTarget.value)}
        data-autofocus
      />
      <ScrollArea h={260}>
        {(view === "search" ? search.isLoading : favorites.loading) ? (
          <Loader size="sm" mx="auto" display="block" my="md" />
        ) : view === "search" && search.isError ? (
          <Text size="xs" c="red">
            {t(errorText(search.error))}
          </Text>
        ) : items.length === 0 ? (
          <Text size="xs" c="dimmed" ta="center" my="md">
            {view === "favorites" && !favorites.items.length
              ? t("No favorites yet. Click the star on a GIF to keep it here.")
              : t("No GIFs found")}
          </Text>
        ) : (
          <SimpleGrid cols={2} spacing={4}>
            {items.map((g) => (
              <div key={g.id} className={classes.gifItem}>
                <UnstyledButton onClick={() => onPick(g)} title={g.title} className={classes.gifTile}>
                  <img src={gifMediaUrl(g.previewUrl)} alt={g.title || "GIF"} loading="lazy" />
                </UnstyledButton>
                <GifStar favorite={favorites.isFavorite(g.url)} onToggle={() => favorites.toggle(g)} />
              </div>
            ))}
          </SimpleGrid>
        )}
      </ScrollArea>
      <Text size="10px" c="dimmed" ta="right">
        {t("GIFs are loaded through the server.")}
      </Text>
    </Stack>
  );
}

function PollModal({
  opened,
  onClose,
  onSubmit,
  loading,
}: {
  opened: boolean;
  onClose: () => void;
  onSubmit: (poll: { question: string; options: string[]; multiple: boolean }) => void;
  loading: boolean;
}) {
  const { t } = useTranslation();
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [multiple, setMultiple] = useState(false);
  useEffect(() => {
    if (opened) {
      setQuestion("");
      setOptions(["", ""]);
      setMultiple(false);
    }
  }, [opened]);
  const filled = options.map((o) => o.trim()).filter(Boolean);
  const valid = question.trim().length > 0 && filled.length >= 2;
  return (
    <Modal opened={opened} onClose={onClose} title={t("New poll")} zIndex={400}>
      <Stack gap="sm">
        <TextInput
          label={t("Question")}
          value={question}
          maxLength={300}
          onChange={(e) => setQuestion(e.currentTarget.value)}
          data-autofocus
        />
        {options.map((o, i) => (
          <Group key={i} gap={4} wrap="nowrap">
            <TextInput
              style={{ flex: 1 }}
              placeholder={t("Option {{n}}", { n: i + 1 })}
              value={o}
              maxLength={100}
              onChange={(e) => {
                const v = e.currentTarget.value;
                setOptions((cur) => cur.map((x, j) => (j === i ? v : x)));
              }}
              aria-label={t("Option {{n}}", { n: i + 1 })}
            />
            {options.length > 2 && (
              <ActionIcon
                variant="subtle"
                color="gray"
                onClick={() => setOptions((cur) => cur.filter((_, j) => j !== i))}
                aria-label={t("Remove option")}
              >
                <IconX size={14} />
              </ActionIcon>
            )}
          </Group>
        ))}
        {options.length < 10 && (
          <Button
            variant="subtle"
            size="xs"
            leftSection={<IconPlus size={14} />}
            onClick={() => setOptions((cur) => [...cur, ""])}
            style={{ alignSelf: "flex-start" }}
          >
            {t("Add option")}
          </Button>
        )}
        <Checkbox
          label={t("Allow multiple answers")}
          checked={multiple}
          onChange={(e) => setMultiple(e.currentTarget.checked)}
        />
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button
            disabled={!valid}
            loading={loading}
            onClick={() => onSubmit({ question: question.trim(), options: filled, multiple })}
          >
            {t("Create poll")}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

function pickMime(): string {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
  for (const c of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported?.(c)) return c;
  }
  return "";
}

/** Aufnahme einer Sprachnachricht. */
function useVoiceRecorder(onDone: (blob: Blob, durationMs: number, mime: string) => void) {
  const { t } = useTranslation();
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const started = useRef(0);
  const cancelled = useRef(false);
  const timer = useRef<number | undefined>(undefined);

  const cleanup = () => {
    window.clearInterval(timer.current);
    rec.current?.stream.getTracks().forEach((tr) => tr.stop());
    rec.current = null;
    setRecording(false);
    setElapsed(0);
  };

  useEffect(() => () => {
    cancelled.current = true;
    if (rec.current?.state === "recording") rec.current.stop();
    cleanup();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      notifications.show({ color: "red", message: t("Voice recording is not supported in this browser.") });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = pickMime();
      const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunks.current = [];
      cancelled.current = false;
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = () => {
        const duration = Date.now() - started.current;
        const type = (r.mimeType || mime || "audio/webm").split(";")[0];
        const blob = new Blob(chunks.current, { type });
        cleanup();
        if (!cancelled.current && blob.size > 0) onDone(blob, duration, type);
      };
      rec.current = r;
      started.current = Date.now();
      r.start(1000);
      setRecording(true);
      timer.current = window.setInterval(() => {
        const ms = Date.now() - started.current;
        setElapsed(ms);
        if (ms >= VOICE_MAX_MS && r.state === "recording") r.stop();
      }, 250);
    } catch {
      notifications.show({ color: "red", message: t("Microphone access was denied.") });
    }
  };
  const stop = () => {
    if (rec.current?.state === "recording") rec.current.stop();
  };
  const cancel = () => {
    cancelled.current = true;
    stop();
  };
  return { recording, elapsed, start, stop, cancel };
}

export function ChatComposer({
  conversationId,
  features,
  onSent,
}: {
  conversationId: string;
  features: IChatFeatures;
  onSent: () => void;
}) {
  const { t } = useTranslation();
  const send = useSendMessage(conversationId);
  const upload = useUploadChatFile(conversationId);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [gifOpen, setGifOpen] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);
  const [gameOpen, setGameOpen] = useState(false);
  const [pageOpen, setPageOpen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const maxBytes = features.maxFileSizeMb * 1024 * 1024;

  const voice = useVoiceRecorder((blob, durationMs, mime) => {
    const ext = mime.includes("ogg") ? "ogg" : mime.includes("mp4") ? "m4a" : "webm";
    if (blob.size > maxBytes) {
      notifications.show({
        color: "red",
        message: t("The file is larger than {{size}}.", { size: formatSize(maxBytes) }),
      });
      return;
    }
    onSent();
    upload.mutate({ file: blob, fileName: `voice.${ext}`, kind: "voice", durationMs });
  });

  const tooLong = text.length > MAX_MESSAGE_LENGTH;
  const busy = send.isPending || upload.isPending;

  const submit = () => {
    if (busy || tooLong) return;
    const body = text.trim();
    if (file) {
      onSent();
      upload.mutate(
        { file, fileName: file.name, kind: "file", caption: body },
        {
          onSuccess: () => {
            setFile(null);
            setText("");
          },
        },
      );
      return;
    }
    if (!body) return;
    onSent();
    send.mutate({ body }, { onSuccess: () => setText("") });
  };

  const insertText = (emoji: string) => {
    const el = textRef.current;
    if (!el) {
      setText((cur) => cur + emoji);
      return;
    }
    const s = el.selectionStart ?? text.length;
    const e = el.selectionEnd ?? text.length;
    const next = text.slice(0, s) + emoji + text.slice(e);
    setText(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + emoji.length, s + emoji.length);
    });
  };

  const chooseFile = (f: File | null) => {
    if (!f) return;
    if (f.size > maxBytes) {
      notifications.show({
        color: "red",
        message: t("The file is larger than {{size}}.", { size: formatSize(maxBytes) }),
      });
      return;
    }
    setFile(f);
    textRef.current?.focus();
  };

  if (voice.recording) {
    const s = Math.floor(voice.elapsed / 1000);
    return (
      <Box className={classes.composer}>
        <Group gap="xs" wrap="nowrap" justify="space-between">
          <Tooltip label={t("Discard")} withArrow>
            <ActionIcon variant="subtle" color="gray" size="lg" onClick={voice.cancel} aria-label={t("Discard")}>
              <IconTrash size={18} />
            </ActionIcon>
          </Tooltip>
          <Group gap={6}>
            <span className={classes.recDot} />
            <Text size="sm" ff="monospace">
              {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")} / 10:00
            </Text>
          </Group>
          <Button size="xs" color="red" leftSection={<IconPlayerStopFilled size={14} />} onClick={voice.stop}>
            {t("Stop and send")}
          </Button>
        </Group>
      </Box>
    );
  }

  return (
    <Box className={classes.composer}>
      {file && (
        <Group gap="xs" wrap="nowrap" mb={6} className={classes.fileCard}>
          <IconPaperclip size={16} />
          <Text size="xs" truncate style={{ flex: 1 }}>
            {file.name} · {formatSize(file.size)}
          </Text>
          <ActionIcon size="sm" variant="subtle" color="gray" onClick={() => setFile(null)} aria-label={t("Remove file")}>
            <IconX size={14} />
          </ActionIcon>
        </Group>
      )}
      <Group gap={4} align="flex-end" wrap="nowrap">
        <Group gap={0} wrap="nowrap" pb={4}>
          <EmojiPicker
            onEmojiSelect={(e) => insertText(e.native)}
            icon={<IconMoodSmile size={18} />}
            readOnly={false}
            actionIconProps={{ size: "md", variant: "subtle", c: "gray" }}
          />
          {features.gifEnabled && (
            <Popover opened={gifOpen} onChange={setGifOpen} width={300} position="top-start" shadow="md" zIndex={400} trapFocus>
              <Popover.Target>
                <Tooltip label={t("GIF")} withArrow disabled={gifOpen}>
                  <ActionIcon variant="subtle" color="gray" onClick={() => setGifOpen((o) => !o)} aria-label={t("GIF")}>
                    <IconGif size={20} />
                  </ActionIcon>
                </Tooltip>
              </Popover.Target>
              <Popover.Dropdown>
                <GifPicker
                  onPick={(g) => {
                    setGifOpen(false);
                    onSent();
                    send.mutate({
                      kind: "gif",
                      gif: { url: g.url, width: g.width, height: g.height, title: g.title },
                    });
                  }}
                />
              </Popover.Dropdown>
            </Popover>
          )}
          {features.stickersEnabled && (
            <StickerButton
              onSend={(stickerId) => {
                onSent();
                send.mutate({ kind: "sticker", stickerId });
              }}
            />
          )}
          {features.filesEnabled && (
            <>
              <Tooltip label={t("Attach file (max. {{size}})", { size: formatSize(maxBytes) })} withArrow>
                <ActionIcon variant="subtle" color="gray" onClick={() => fileInput.current?.click()} aria-label={t("Attach file")}>
                  <IconPaperclip size={18} />
                </ActionIcon>
              </Tooltip>
              <input
                ref={fileInput}
                type="file"
                hidden
                data-testid="chat-file-input"
                onChange={(e) => {
                  chooseFile(e.currentTarget.files?.[0] ?? null);
                  e.currentTarget.value = "";
                }}
              />
            </>
          )}
          <Menu position="top-start" withinPortal zIndex={400}>
            <Menu.Target>
              <ActionIcon variant="subtle" color="gray" aria-label={t("More")}>
                <IconPlus size={18} />
              </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item leftSection={<IconFileDescription size={16} />} onClick={() => setPageOpen(true)}>
                {t("Link a page")}
              </Menu.Item>
              {features.pollsEnabled && (
                <Menu.Item leftSection={<IconChartBar size={16} />} onClick={() => setPollOpen(true)}>
                  {t("Poll")}
                </Menu.Item>
              )}
              {features.gamesEnabled && (
                <Menu.Item leftSection={<IconDeviceGamepad2 size={16} />} onClick={() => setGameOpen(true)}>
                  {t("Play a game")}
                </Menu.Item>
              )}
            </Menu.Dropdown>
          </Menu>
        </Group>
        <Textarea
          ref={textRef}
          style={{ flex: 1 }}
          autosize
          minRows={1}
          maxRows={6}
          placeholder={file ? t("Add a caption…") : t("Write a message…")}
          value={text}
          error={tooLong ? t("Too long") : undefined}
          onChange={(e) => setText(e.currentTarget.value)}
          onPaste={(e) => {
            const f = e.clipboardData?.files?.[0];
            if (f && features.filesEnabled) {
              e.preventDefault();
              chooseFile(f);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          aria-label={t("Message")}
          data-autofocus
        />
        {!text.trim() && !file && features.voiceEnabled ? (
          <Tooltip label={t("Record voice message")} withArrow>
            <ActionIcon size="lg" variant="light" onClick={voice.start} loading={upload.isPending} aria-label={t("Record voice message")}>
              <IconMicrophone size={18} />
            </ActionIcon>
          </Tooltip>
        ) : (
          <ActionIcon
            size="lg"
            onClick={submit}
            loading={busy}
            disabled={(!text.trim() && !file) || tooLong}
            aria-label={t("Send")}
          >
            <IconSend size={18} />
          </ActionIcon>
        )}
      </Group>
      <Text size="xs" c="dimmed" mt={4}>
        {t("Messages are deleted automatically after {{days}} days.", { days: features.retentionDays })}
        {(features.filesEnabled || features.voiceEnabled) &&
          features.fileRetentionDays < features.retentionDays &&
          " " + t("Files after {{days}} days.", { days: features.fileRetentionDays })}
      </Text>
      <PageLinkPicker
        opened={pageOpen}
        onClose={() => setPageOpen(false)}
        onPick={(url) => {
          setPageOpen(false);
          insertText(text && !/\s$/.test(text) ? ` ${url} ` : `${url} `);
        }}
      />
      <GamePicker
        opened={gameOpen}
        onClose={() => setGameOpen(false)}
        conversationId={conversationId}
        disabledGames={features.disabledGames}
        onCreated={onSent}
      />
      <PollModal
        opened={pollOpen}
        onClose={() => setPollOpen(false)}
        loading={send.isPending}
        onSubmit={(poll) => {
          onSent();
          send.mutate(
            {
              kind: "poll",
              poll: { question: poll.question, options: poll.options, multiple: poll.multiple },
            },
            { onSuccess: () => setPollOpen(false) },
          );
        }}
      />
    </Box>
  );
}
