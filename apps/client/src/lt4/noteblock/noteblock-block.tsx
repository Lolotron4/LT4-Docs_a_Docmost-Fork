// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Notenblock-Musik: Raster-Editor, Notenblock-Ansicht und Wiedergabe. Wird
 * von der Web-Version und der Client-App genutzt, darum nur relative Importe.
 * Wer nur lesen darf, kann abspielen und mit einer eigenen Kopie
 * herumprobieren, die nicht gespeichert wird.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { ActionIcon, Badge, Button, Group, Menu, NumberInput, SegmentedControl, Slider, Text, Tooltip } from "@mantine/core";
import {
  IconArrowBackUp,
  IconArrowForwardUp,
  IconBackspace,
  IconClipboard,
  IconCopy,
  IconDotsVertical,
  IconDownload,
  IconFileMusic,
  IconMaximize,
  IconMinimize,
  IconMusicPlus,
  IconPencil,
  IconPlayerPause,
  IconPlayerPlay,
  IconPlayerSkipBack,
  IconPointer,
  IconRepeat,
  IconScissors,
  IconSettings,
  IconSparkles,
  IconUpload,
  IconVolume,
  IconVolumeOff,
  IconX,
  IconZoomIn,
  IconZoomOut,
} from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { closeHistory } from "@tiptap/pm/history";
import { useTranslation } from "react-i18next";
import {
  buildNbs,
  clampNbBar,
  clampNbTempo,
  decodeNbNotes,
  encodeNbNotes,
  NB_INSTRUMENTS,
  NB_MAX_NOTES,
  NB_MAX_TEMPO,
  NB_MIN_TEMPO,
  NB_PITCHES,
  NB_REDSTONE_TEMPOS,
  nbFromKey,
  nbKey,
  nbMaterials,
  nbNoteName,
  nbSongLength,
  nbSteps,
  normalizeNbNotes,
  normalizeNbVolumes,
  noteblockExample,
  parseNbs,
  stopFieldDragStart,
  type NbExampleId,
  type NbNote,
  type NoteblockAttributes,
} from "@docmost/editor-ext";
import NbRoll, { type NbTool } from "./nb-roll";
import NbBuild from "./nb-build";
import NbTile from "./nb-tile";
import NoteblockSettingsModal from "./noteblock-settings-modal";
import {
  getVolume,
  instrumentPercent,
  previewNote,
  renderWav,
  setVolume,
  startPlayback,
  stopPlayback,
  type PlayerSession,
  type PlayerSource,
} from "./nb-player";
import classes from "./noteblock.module.css";

const clsx = (...c: unknown[]) => c.filter(Boolean).join(" ");
const ZOOMS = [6, 9, 13, 18, 24, 32, 42];

/** Zwischenablage gilt für alle Notenblock-Blöcke der Seite */
let clipboard: NbNote[] = [];

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const fileBase = (name: string) => name.replace(/[\\/:*?"<>|]+/g, "_").slice(0, 80).trim() || "Notenblock";
const formatTime = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

/**
 * Jede Änderung einzeln rückgängig machen können: sonst fasst der Editor
 * schnell nacheinander gesetzte Noten zu einem Schritt zusammen.
 */
function separateUndoStep(editor: NodeViewProps["editor"]) {
  const yUndo = editor.state.plugins.find((p) => (p as any).key === "y-undo$");
  if (yUndo) (yUndo.getState(editor.state) as any)?.undoManager?.stopCapturing?.();
  else editor.view.dispatch(closeHistory(editor.state.tr));
}

type Patch = Partial<NoteblockAttributes>;

type Props = NodeViewProps & {
  /** Client-App: Datei über den Speichern-Dialog des Systems ablegen */
  onDownload?: (blob: Blob, fileName: string) => Promise<void> | void;
};

export default function NoteblockBlock({ node, editor, updateAttributes, selected, onDownload }: Props) {
  const { t, i18n } = useTranslation();
  const german = (i18n.resolvedLanguage || i18n.language || "").startsWith("de");
  const stored = node.attrs as NoteblockAttributes;

  // Bearbeiten/Lesen-Umschalter der Seite ändert nur contenteditable
  const [canEdit, setCanEdit] = useState(editor.isEditable);
  useEffect(() => {
    const check = () => setCanEdit(editor.isEditable);
    check();
    const dom = editor.view?.dom;
    if (!dom) return;
    const observer = new MutationObserver(check);
    observer.observe(dom, { attributes: true, attributeFilter: ["contenteditable"] });
    return () => observer.disconnect();
  }, [editor]);

  // Eigene Kopie für Lesende; past/future = Rückgängig nur für diese Kopie
  const [sandbox, setSandbox] = useState<{ draft: Patch; past: Patch[]; future: Patch[] } | null>(null);
  useEffect(() => {
    if (canEdit) setSandbox(null);
  }, [canEdit]);
  const attrs: NoteblockAttributes = sandbox && !canEdit ? { ...stored, ...sandbox.draft } : stored;
  const canDraw = canEdit || !!sandbox;

  const [localLoop, setLocalLoop] = useState<boolean | null>(null);
  const notes = useMemo(() => decodeNbNotes(attrs.notes), [attrs.notes]);
  const tempo = clampNbTempo(attrs.tempo);
  const bar = clampNbBar(attrs.bar);
  const loop = canDraw ? !!attrs.loop : (localLoop ?? !!attrs.loop);
  const volumes = useMemo(() => normalizeNbVolumes(attrs.volumes), [attrs.volumes]);
  const length = useMemo(() => nbSongLength(notes, bar), [notes, bar]);
  const byTick = useMemo(() => {
    const m = new Map<number, NbNote[]>();
    for (const n of notes) {
      const list = m.get(n.t);
      if (list) list.push(n);
      else m.set(n.t, [n]);
    }
    return m;
  }, [notes]);
  const counts = useMemo(() => {
    const m = new Array<number>(NB_INSTRUMENTS.length).fill(0);
    for (const n of notes) m[n.i]++;
    return m;
  }, [notes]);
  const build = useMemo(() => nbSteps(notes, tempo), [notes, tempo]);
  const materials = useMemo(() => nbMaterials(notes, tempo), [notes, tempo]);

  const [instrument, setInstrument] = useState(() => notes[0]?.i ?? 0);
  const [muted, setMuted] = useState<Set<number>>(() => new Set());
  const [tool, setTool] = useState<NbTool>("draw");
  const [view, setView] = useState<"grid" | "blocks">("grid");
  const [zoom, setZoom] = useState(4);
  const [selection, setSelection] = useState<Set<number>>(() => new Set());
  const [picked, setPicked] = useState<number | null>(null);
  const [cursor, setCursor] = useState(0);
  const [volume, setVol] = useState(getVolume);
  const [full, setFull] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // ---------- Ändern ----------
  const apply = (patch: Patch) => {
    if (canEdit) {
      separateUndoStep(editor);
      updateAttributes(patch);
    } else if (sandbox) {
      setSandbox({ draft: { ...sandbox.draft, ...patch }, past: [...sandbox.past.slice(-99), sandbox.draft], future: [] });
    }
  };
  const commit = (next: NbNote[]) => {
    const raw = encodeNbNotes(next);
    if (raw === attrs.notes) return;
    if (next.length >= NB_MAX_NOTES) {
      notifications.show({ color: "orange", message: t("The song has reached the maximum of {{count}} notes.", { count: NB_MAX_NOTES }) });
    }
    apply({ notes: raw });
  };
  const undo = () => {
    if (canEdit) editor.commands.undo();
    else if (sandbox?.past.length) {
      const past = [...sandbox.past];
      const draft = past.pop()!;
      setSandbox({ draft, past, future: [sandbox.draft, ...sandbox.future] });
    }
  };
  const redo = () => {
    if (canEdit) editor.commands.redo();
    else if (sandbox?.future.length) {
      const [draft, ...future] = sandbox.future;
      setSandbox({ draft, past: [...sandbox.past, sandbox.draft], future });
    }
  };

  // Verschwundene Noten (Rückgängig, andere Person) aus der Auswahl nehmen
  useEffect(() => {
    const keys = new Set(notes.map(nbKey));
    setSelection((s) => ([...s].every((k) => keys.has(k)) ? s : new Set([...s].filter((k) => keys.has(k)))));
    setPicked((p) => (p !== null && !keys.has(p) ? null : p));
  }, [notes]);

  // ---------- Wiedergabe ----------
  const live = useRef({ byTick, counts, length, tempo, loop, volumes, muted });
  live.current = { byTick, counts, length, tempo, loop, volumes, muted };
  const session = useRef<PlayerSession | null>(null);
  const [playing, setPlaying] = useState(false);

  const source = useMemo<PlayerSource>(
    () => ({
      instruments: () => live.current.counts.flatMap((n, i) => (n > 0 ? [i] : [])),
      notesAt: (tick) => live.current.byTick.get(tick) ?? [],
      length: () => live.current.length,
      tempo: () => live.current.tempo,
      loop: () => live.current.loop,
      percent: (i) => instrumentPercent(live.current.volumes, live.current.muted, i),
      onEnd: () => {
        if (session.current) stopPlayback(session.current);
        session.current = null;
        setPlaying(false);
      },
    }),
    [],
  );
  const position = useCallback(() => session.current?.position() ?? null, []);

  const play = (from = cursor) => {
    if (!notes.length) return;
    session.current = startPlayback(source, from >= length ? 0 : from);
    setPlaying(!!session.current);
  };
  const pause = () => {
    if (!session.current) return;
    setCursor(Math.floor(session.current.position()));
    stopPlayback(session.current);
    session.current = null;
    setPlaying(false);
  };
  const toStart = () => {
    setCursor(0);
    if (playing) play(0);
  };
  const seek = (tick: number) => {
    setCursor(tick);
    if (playing) play(tick);
  };
  useEffect(
    () => () => {
      if (session.current) stopPlayback(session.current);
      session.current = null;
    },
    [],
  );

  const preview = (i: number, p: number) => previewNote(i, p, instrumentPercent(volumes, new Set(), i));

  // Zeitanzeige; die Linie im Raster zeichnet sich selbst
  const [, setClock] = useState(0);
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => setClock((v) => v + 1), 250);
    return () => window.clearInterval(id);
  }, [playing]);
  const shownTime = (position() ?? cursor) / tempo;

  // ---------- Auswahl ----------
  const selectedNotes = () => [...selection].sort((a, b) => a - b).map(nbFromKey);
  const replaceSelection = (map: (n: NbNote) => NbNote) => {
    const moved = selectedNotes().map(map);
    if (moved.some((n) => n.t < 0 || n.p < 0 || n.p >= NB_PITCHES)) return;
    commit(normalizeNbNotes([...notes.filter((n) => !selection.has(nbKey(n))), ...moved]));
    setSelection(new Set(moved.map(nbKey)));
  };
  const move = (dt: number, dp: number) => replaceSelection((n) => ({ ...n, t: n.t + dt, p: n.p + dp }));
  const remove = () => {
    commit(notes.filter((n) => !selection.has(nbKey(n))));
    setSelection(new Set());
  };
  const copy = () => {
    const list = selectedNotes();
    if (!list.length) return;
    const start = Math.floor(list[0].t / 4) * 4;
    // Abstand zum Schlag behalten, damit Eingefügtes im Takt bleibt
    clipboard = list.map((n) => ({ ...n, t: n.t - start }));
  };
  const paste = () => {
    if (!clipboard.length) return;
    const added = clipboard.map((n) => ({ ...n, t: n.t + cursor }));
    commit(normalizeNbNotes([...notes, ...added]));
    setSelection(new Set(added.map(nbKey)));
    setTool("select");
    const end = added[added.length - 1].t + 1;
    setCursor(Math.ceil(end / 4) * 4);
  };
  const setSelectionInstrument = () => replaceSelection((n) => ({ ...n, i: instrument }));

  const onKeyDown = (e: React.KeyboardEvent) => {
    const el = e.target as HTMLElement;
    if (el.closest("input, textarea, [role=slider], [role=menu], [role=dialog]")) return;
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    let used = true;
    if (key === " " && !el.closest("button")) {
      if (playing) pause();
      else play();
    } else if (!canDraw) used = false;
    else if (mod && key === "z") (e.shiftKey ? redo : undo)();
    else if (mod && key === "y") redo();
    else if (mod && key === "a") {
      setTool("select");
      setSelection(new Set(notes.filter((n) => !muted.has(n.i)).map(nbKey)));
    } else if (mod && key === "v") paste();
    else if (selection.size && mod && key === "c") copy();
    else if (selection.size && mod && key === "x") {
      copy();
      remove();
    } else if (selection.size && (key === "delete" || key === "backspace")) remove();
    else if (selection.size && key === "arrowleft") move(-1, 0);
    else if (selection.size && key === "arrowright") move(1, 0);
    else if (selection.size && key === "arrowup") move(0, e.shiftKey ? 12 : 1);
    else if (selection.size && key === "arrowdown") move(0, e.shiftKey ? -12 : -1);
    else if (selection.size && key === "escape") setSelection(new Set());
    else used = false;
    if (used) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  // ---------- Notenblock-Ansicht ----------
  const pickedNote = picked === null ? null : nbFromKey(picked);
  const changeNote = (from: NbNote, to: NbNote) => {
    // Schon belegt (gleicher Ton im selben Schritt): nichts zusammenlegen
    if (notes.some((n) => nbKey(n) === nbKey(to))) return;
    commit(notes.map((n) => (nbKey(n) === nbKey(from) ? to : n)));
    setPicked(nbKey(to));
    preview(to.i, to.p);
  };
  const tune = (n: NbNote, by = 1) => {
    // Wie im Spiel: nach 24 geht es bei 0 weiter; belegte Töne überspringen
    const taken = new Set(notes.filter((x) => x.t === n.t && x.i === n.i).map((x) => x.p));
    let p = n.p;
    for (let k = 0; k < NB_PITCHES; k++) {
      p = (p + by + NB_PITCHES) % NB_PITCHES;
      if (!taken.has(p)) return changeNote(n, { ...n, p });
    }
  };

  // ---------- Dateien ----------
  const title = attrs.title || t("Note block music");
  const save = async (blob: Blob, ext: string) => {
    const name = `${fileBase(title)}.${ext}`;
    if (onDownload) await onDownload(blob, name);
    else downloadBlob(blob, name);
  };
  const exportNbs = () =>
    save(
      new Blob([buildNbs({ title: attrs.title, author: attrs.author, tempo, bar, loop, notes }, volumes) as BlobPart], {
        type: "application/octet-stream",
      }),
      "nbs",
    );
  const exportWav = async () => {
    setBusy(true);
    try {
      await save(await renderWav(notes, tempo, (i) => instrumentPercent(volumes, muted, i)), "wav");
    } catch {
      notifications.show({ color: "red", message: t("The audio file could not be created.") });
    } finally {
      setBusy(false);
    }
  };
  const load = (song: Patch & { notes: string }) => {
    if (playing) pause();
    apply(song);
    setCursor(0);
    setSelection(new Set());
    setInstrument(decodeNbNotes(song.notes)[0]?.i ?? 0);
  };
  const loadExample = (id: NbExampleId) => {
    const s = noteblockExample(id);
    load({ title: s.title, author: s.author, tempo: s.tempo, bar: s.bar, loop: s.loop, notes: encodeNbNotes(s.notes), volumes: {} });
  };
  const importFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      if (file.size > 20 * 1024 * 1024) throw new Error("size");
      const s = parseNbs(new Uint8Array(await file.arrayBuffer()));
      load({
        title: s.title || file.name.replace(/\.nbs$/i, "").slice(0, 200),
        author: s.author,
        tempo: s.tempo,
        bar: s.bar,
        loop: s.loop,
        notes: encodeNbNotes(s.notes),
        volumes: s.volumes,
      });
      const info = [
        t("Notes imported: {{count}}.", { count: s.notes.length }),
        s.shifted > 0 && t("Outside the two octaves and moved by whole octaves: {{count}}.", { count: s.shifted }),
        s.custom > 0 && t("With custom sounds, now played by the harp: {{count}}.", { count: s.custom }),
        s.dropped > 0 && t("Left out (duplicates or song too long): {{count}}.", { count: s.dropped }),
      ].filter(Boolean);
      notifications.show({ message: info.join(" "), autoClose: 9000 });
    } catch {
      notifications.show({ color: "red", message: t("This is not a readable .nbs file.") });
    }
  };

  // ---------- Vollbild ----------
  useEffect(() => {
    const onFs = () => setFull(document.fullscreenElement === wrapRef.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => undefined);
    else wrapRef.current?.requestFullscreen?.().catch(() => undefined);
  };
  /** Menüs müssen im Vollbild innerhalb des Blocks liegen */
  const portal = { portalProps: full && wrapRef.current ? { target: wrapRef.current } : undefined };

  // Farbschema gewechselt: Canvas neu zeichnen
  const [scheme, setScheme] = useState("");
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setScheme(`${root.getAttribute("data-mantine-color-scheme")}|${root.getAttribute("style")}|${root.className}`);
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { attributes: true });
    return () => observer.disconnect();
  }, []);

  const toggleMute = (i: number) =>
    setMuted((m) => {
      const next = new Set(m);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  const ins = NB_INSTRUMENTS[instrument];
  const empty = notes.length === 0;
  const palette = NB_INSTRUMENTS.map((_, i) => i).filter((i) => canDraw || counts[i] > 0);
  const tempoText = (v: number) => (Math.round(v * 100) / 100).toLocaleString(i18n.language);
  const icon = (label: string, node: React.ReactNode, onClick: () => void, o: { disabled?: boolean; active?: boolean } = {}) => (
    <Tooltip label={label} withArrow {...portal}>
      <ActionIcon variant={o.active ? "light" : "subtle"} color={o.active ? undefined : "gray"} onClick={onClick} disabled={o.disabled} aria-label={label} aria-pressed={o.active}>
        {node}
      </ActionIcon>
    </Tooltip>
  );

  return (
    <NodeViewWrapper
      ref={wrapRef}
      className={clsx(classes.wrapper, selected && editor.isEditable && classes.selected, full && classes.full)}
      contentEditable={false}
      onDragStartCapture={stopFieldDragStart}
    >
      <Group justify="space-between" wrap="nowrap" className={classes.header}>
        <Group gap={8} style={{ minWidth: 0 }}>
          <IconMusicPlus size={18} className={classes.headerIcon} />
          <Text fw={600} truncate>
            {title}
          </Text>
          {attrs.author && (
            <Text size="sm" c="dimmed" truncate>
              {attrs.author}
            </Text>
          )}
          {sandbox && (
            <Badge variant="light" color="orange" tt="none" radius="sm" style={{ flexShrink: 0 }}>
              {t("Your copy, not saved")}
            </Badge>
          )}
        </Group>
        <Group gap={4} wrap="nowrap" data-noteblock-interactive>
          {icon(full ? t("Exit full screen") : t("Full screen"), full ? <IconMinimize size={18} /> : <IconMaximize size={18} />, toggleFull)}
          {canDraw && icon(t("Song settings"), <IconSettings size={18} />, () => setSettingsOpen(true))}
          <Menu position="bottom-end" withinPortal {...portal}>
            <Menu.Target>
              <ActionIcon variant="subtle" color="gray" aria-label={t("More")} loading={busy}>
                <IconDotsVertical size={18} />
              </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown data-noteblock-interactive>
              {canDraw && (
                <Menu.Item leftSection={<IconUpload size={16} />} onClick={() => fileRef.current?.click()}>
                  {t("Import .nbs (Note Block Studio)")}
                </Menu.Item>
              )}
              <Menu.Item leftSection={<IconFileMusic size={16} />} disabled={empty} onClick={() => void exportNbs()}>
                {t("Export as .nbs")}
              </Menu.Item>
              <Menu.Item leftSection={<IconDownload size={16} />} disabled={empty} onClick={() => void exportWav()}>
                {t("Export as audio (WAV)")}
              </Menu.Item>
              {canDraw && (
                <>
                  <Menu.Divider />
                  <Menu.Label>{t("Load example")}</Menu.Label>
                  {(["ode", "entchen", "beat"] as const).map((id) => (
                    <Menu.Item key={id} leftSection={<IconSparkles size={16} />} onClick={() => loadExample(id)}>
                      {noteblockExample(id).title}
                    </Menu.Item>
                  ))}
                </>
              )}
            </Menu.Dropdown>
          </Menu>
        </Group>
      </Group>

      <div ref={bodyRef} className={classes.body} tabIndex={0} onKeyDown={onKeyDown} data-noteblock-interactive>
        <Group gap={6}>
          <Button
            size="xs"
            miw={118}
            leftSection={playing ? <IconPlayerPause size={14} /> : <IconPlayerPlay size={14} />}
            onClick={() => (playing ? pause() : play())}
            disabled={empty}
          >
            {playing ? t("Pause song") : t("Play song")}
          </Button>
          {icon(t("Back to start"), <IconPlayerSkipBack size={18} />, toStart)}
          {icon(t("Repeat"), <IconRepeat size={18} />, () => (canDraw ? apply({ loop: !loop }) : setLocalLoop(!loop)), { active: loop })}
          <Text size="sm" className={classes.time}>
            {formatTime(shownTime)} / {formatTime(length / tempo)}
          </Text>
          <Group gap={6} wrap="nowrap">
            <IconVolume size={16} />
            <Slider
              w={80}
              size="xs"
              min={0}
              max={100}
              value={Math.round(volume * 100)}
              onChange={(v) => {
                setVolume(v / 100);
                setVol(v / 100);
              }}
              label={null}
              thumbLabel={t("Volume")}
            />
          </Group>
          {canDraw ? (
            <Group gap={2} wrap="nowrap">
              <NumberInput
                size="xs"
                w={76}
                value={Math.round(tempo * 100) / 100}
                min={NB_MIN_TEMPO}
                max={NB_MAX_TEMPO}
                step={0.5}
                decimalScale={2}
                decimalSeparator={german ? "," : "."}
                aria-label={t("Tempo (steps per second)")}
                onChange={(v) => {
                  if (typeof v === "number" && v >= NB_MIN_TEMPO && Math.abs(v - tempo) > 0.005) apply({ tempo: clampNbTempo(v) });
                }}
              />
              <Menu withinPortal {...portal}>
                <Menu.Target>
                  <Tooltip label={t("Tempos that can be built with repeaters")} withArrow {...portal}>
                    <Button size="compact-xs" variant="subtle" color="gray">
                      {t("steps/s")}
                    </Button>
                  </Tooltip>
                </Menu.Target>
                <Menu.Dropdown data-noteblock-interactive>
                  <Menu.Label>{t("Tempos that can be built with repeaters")}</Menu.Label>
                  {NB_REDSTONE_TEMPOS.map((v, k) => (
                    <Menu.Item key={v} onClick={() => apply({ tempo: v })}>
                      {t("{{tempo}} steps/s (repeater level {{level}})", { tempo: tempoText(v), level: k + 1 })}
                    </Menu.Item>
                  ))}
                </Menu.Dropdown>
              </Menu>
            </Group>
          ) : (
            <Text size="sm" c="dimmed">
              {tempoText(tempo)} {t("steps/s")}
            </Text>
          )}
          <SegmentedControl
            size="xs"
            ml="auto"
            value={view}
            onChange={(v) => setView(v as "grid" | "blocks")}
            data={[
              { value: "grid", label: t("Note grid") },
              { value: "blocks", label: t("Note blocks") },
            ]}
          />
        </Group>

        <div className={classes.palette}>
          {palette.map((i) => {
            const it = NB_INSTRUMENTS[i];
            return (
              <Tooltip key={it.id} label={t("Block below: {{block}}", { block: t(it.blockKey) })} withArrow openDelay={400} {...portal}>
                <button
                  type="button"
                  className={clsx(classes.chip, i === instrument && classes.chipActive, muted.has(i) && classes.chipMuted)}
                  style={{ "--nb-chip": it.color } as React.CSSProperties}
                  aria-pressed={i === instrument}
                  onClick={() => {
                    setInstrument(i);
                    preview(i, 12);
                  }}
                >
                  <NbTile instrument={i} />
                  <span className={classes.dot} />
                  {t(it.nameKey)}
                  {counts[i] > 0 && <span className={classes.count}>{counts[i]}</span>}
                </button>
              </Tooltip>
            );
          })}
        </div>

        {(canDraw || !empty) && (
          <Group gap={6} mb={8}>
            {view === "grid" && canDraw && (
              <SegmentedControl
                size="xs"
                value={tool}
                onChange={(v) => {
                  setTool(v as NbTool);
                  if (v === "draw") setSelection(new Set());
                }}
                data={[
                  { value: "draw", label: <Group gap={4} wrap="nowrap"><IconPencil size={14} />{t("Draw")}</Group> },
                  { value: "select", label: <Group gap={4} wrap="nowrap"><IconPointer size={14} />{t("Select notes")}</Group> },
                ]}
              />
            )}
            {canDraw && (
              <>
                {icon(t("Undo"), <IconArrowBackUp size={18} />, undo, { disabled: !canEdit && !sandbox?.past.length })}
                {icon(t("Redo"), <IconArrowForwardUp size={18} />, redo, { disabled: !canEdit && !sandbox?.future.length })}
                {view === "grid" && icon(t("Paste at the marker"), <IconClipboard size={18} />, paste)}
              </>
            )}
            {view === "grid" && (
              <>
                {icon(t("Zoom out"), <IconZoomOut size={18} />, () => setZoom((z) => Math.max(0, z - 1)), { disabled: zoom === 0 })}
                {icon(t("Zoom in"), <IconZoomIn size={18} />, () => setZoom((z) => Math.min(ZOOMS.length - 1, z + 1)), { disabled: zoom === ZOOMS.length - 1 })}
              </>
            )}
            {palette.includes(instrument) && (
              <Group gap={6} wrap="nowrap" ml="auto">
                <Text size="xs" c="dimmed">
                  {t(ins.nameKey)}
                </Text>
                {icon(
                  muted.has(instrument) ? t("Turn instrument on (only for you)") : t("Mute instrument (only for you)"),
                  muted.has(instrument) ? <IconVolumeOff size={18} /> : <IconVolume size={18} />,
                  () => toggleMute(instrument),
                )}
                {canDraw && (
                  <InstrumentVolume
                    key={ins.id}
                    label={t("Volume of this instrument")}
                    value={volumes[ins.id] ?? 100}
                    onChange={(v) => apply({ volumes: normalizeNbVolumes({ ...volumes, [ins.id]: v }) })}
                  />
                )}
              </Group>
            )}
          </Group>
        )}

        {view === "grid" && selection.size > 0 && canDraw && (
          <Group gap={6} className={classes.bar}>
            <Text size="sm" fw={500}>
              {t("Selected notes: {{count}}", { count: selection.size })}
            </Text>
            {icon(t("Copy"), <IconCopy size={18} />, copy)}
            {icon(t("Cut out"), <IconScissors size={18} />, () => {
              copy();
              remove();
            })}
            {icon(t("Delete"), <IconBackspace size={18} />, remove)}
            <Button size="compact-xs" variant="default" onClick={() => move(0, 1)}>
              {t("Semitone up")}
            </Button>
            <Button size="compact-xs" variant="default" onClick={() => move(0, -1)}>
              {t("Semitone down")}
            </Button>
            <Button size="compact-xs" variant="default" onClick={setSelectionInstrument}>
              {t("Change to {{instrument}}", { instrument: t(ins.nameKey) })}
            </Button>
            {icon(t("Clear selection"), <IconX size={18} />, () => setSelection(new Set()))}
          </Group>
        )}

        {view === "grid" ? (
          empty && !canDraw ? (
            <div className={classes.empty}>
              <Text c="dimmed">{t("No notes yet.")}</Text>
            </div>
          ) : (
            <NbRoll
              notes={notes}
              byTick={byTick}
              instrument={instrument}
              muted={muted}
              bar={bar}
              length={length}
              colW={ZOOMS[zoom]}
              rowH={full ? 22 : 15}
              tool={tool}
              canDraw={canDraw}
              german={german}
              selection={selection}
              cursor={cursor}
              playing={playing}
              position={position}
              onSelect={setSelection}
              onCommit={commit}
              onMove={move}
              onSeek={seek}
              onPreview={preview}
              redrawKey={scheme}
            />
          )
        ) : empty ? (
          <div className={classes.empty}>
            <Text c="dimmed">{t("No notes yet.")}</Text>
          </div>
        ) : (
          <>
            <NbBuild
              steps={build.steps}
              selected={picked}
              playing={playing}
              position={position}
              cursor={cursor}
              onSelect={setPicked}
              onPreview={(n) => preview(n.i, n.p)}
              onTune={canDraw ? tune : undefined}
              onSeek={seek}
              redrawKey={scheme}
            />
            {pickedNote && (
              <Group gap={8} className={classes.bar}>
                <NbTile instrument={pickedNote.i} />
                <Text size="sm">
                  {t("{{instrument}} on {{block}}: {{note}}, right-clicks: {{count}}", {
                    instrument: t(NB_INSTRUMENTS[pickedNote.i].nameKey),
                    block: t(NB_INSTRUMENTS[pickedNote.i].blockKey),
                    note: nbNoteName(pickedNote.i, pickedNote.p, german),
                    count: pickedNote.p,
                  })}
                </Text>
                {canDraw && (
                  <>
                    <Button size="compact-xs" variant="default" onClick={() => tune(pickedNote, -1)}>
                      {t("Semitone down")}
                    </Button>
                    <Button size="compact-xs" variant="default" onClick={() => tune(pickedNote)}>
                      {t("Semitone up")}
                    </Button>
                    {instrument !== pickedNote.i && (
                      <Button size="compact-xs" variant="default" onClick={() => changeNote(pickedNote, { ...pickedNote, i: instrument })}>
                        {t("Change to {{instrument}}", { instrument: t(ins.nameKey) })}
                      </Button>
                    )}
                    {icon(t("Delete"), <IconBackspace size={18} />, () => commit(notes.filter((n) => nbKey(n) !== picked)))}
                  </>
                )}
              </Group>
            )}
            {!build.exact && (
              <Text size="xs" c="orange" mt={8}>
                {t("This tempo cannot be built exactly with repeaters, the delays are rounded. 10, 5, 3.33 or 2.5 steps/s fit exactly.")}
              </Text>
            )}
            <Text size="xs" c="dimmed" mt={8}>
              {t("Notes stacked here sound at the same time. When building, leave air above every note block, otherwise it stays silent.")}
            </Text>
            <div className={classes.materials}>
              <span>
                <b>{materials.noteBlocks}×</b> {t("Note block")}
              </span>
              <span>
                <b>{materials.repeaters}×</b> {t("Repeater")}
              </span>
              {materials.bases.map((b) => (
                <span key={b.i}>
                  <NbTile instrument={b.i} />
                  <b>{b.count}×</b> {t(NB_INSTRUMENTS[b.i].blockKey)}
                </span>
              ))}
            </div>
          </>
        )}

        <Group gap={8} mt={8}>
          <Text size="xs" c="dimmed" style={{ flex: 1, minWidth: 220 }}>
            {view === "blocks"
              ? canDraw
                ? t("Click plays a block, right-click tunes it one semitone up, as in the game. The number is the count of right-clicks.")
                : t("Click plays a block. The number is the count of right-clicks for tuning.")
              : canDraw
                ? tool === "draw"
                  ? t("Click or drag to place notes, click again to remove them. Right-click removes notes of all instruments. Space plays and pauses.")
                  : t("Drag a frame around notes, then move, copy or change them. Click the ruler at the top to set the marker for pasting.")
                : t("Click the ruler at the top to jump to a position.")}
          </Text>
          {!canEdit &&
            (sandbox ? (
              <Button size="compact-xs" variant="subtle" color="gray" onClick={() => setSandbox(null)}>
                {t("Back to the original")}
              </Button>
            ) : (
              <Button size="compact-xs" variant="light" leftSection={<IconPencil size={13} />} onClick={() => setSandbox({ draft: {}, past: [], future: [] })}>
                {t("Try it yourself")}
              </Button>
            ))}
          {canDraw && empty && (
            <Button size="compact-xs" variant="light" leftSection={<IconSparkles size={13} />} onClick={() => loadExample("ode")}>
              {t("Load example")}
            </Button>
          )}
        </Group>
        <input
          ref={fileRef}
          type="file"
          accept=".nbs"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            void importFile(file);
          }}
        />
      </div>

      {settingsOpen && (
        <NoteblockSettingsModal
          attrs={attrs}
          target={full ? wrapRef.current : null}
          onClose={() => setSettingsOpen(false)}
          onSave={(patch) => {
            apply(patch);
            setSettingsOpen(false);
          }}
        />
      )}
    </NodeViewWrapper>
  );
}

/** Erst beim Loslassen speichern, nicht bei jeder Zwischenstellung */
function InstrumentVolume({ value, label, onChange }: { value: number; label: string; onChange: (v: number) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return <Slider w={90} size="xs" min={0} max={100} step={5} value={v} onChange={setV} onChangeEnd={onChange} thumbLabel={label} />;
}
