// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Zettel auf der Seite. Die Ebene liegt um den Editor und misst, wo die Blöcke
// gerade stehen; am Dokument selbst wird nichts geändert.
import { ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ActionIcon, Text, Tooltip } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { IconGripVertical, IconMinus, IconNote } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import clsx from "clsx";
import {
  IGuestNote,
  INotePosition,
  useGuestNotes,
  usePageNotes,
  useUpdateNote,
} from "./page-notes-service";
import {
  AnchorBox,
  NOTES_LAYER_ATTR,
  NOTE_ATTR,
  NOTE_ICON_SIZE,
  NOTE_WIDTH,
  placeNote,
  positionFromPixels,
  readAnchors,
  readBounds,
} from "./note-position";
import {
  collapsedNotesAtom,
  highlightedNoteAtom,
  notesVisibleAtom,
  openedNotesAtom,
  setNoteOpenAtom,
} from "./note-atoms";
import { NoteBody } from "./note-card";
import { GuestText } from "./guest-text";
import { GuestNoteBody } from "@/lt4/guest-write/guest-note-body";
import { useUpdateGuestNote } from "@/lt4/guest-write/guest-write-service";
import classes from "./page-notes.module.css";

/** Beim Tippen nicht nach jedem Zeichen messen */
const MEASURE_DELAY_MS = 60;

interface Layout {
  width: number;
  bounds: { left: number; right: number };
  anchors: Map<string, number>;
  list: AnchorBox[];
}

/** Misst Blöcke und Platz neu, sobald sich am Inhalt oder an der Breite etwas ändert. */
function useLayerLayout(active: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<Layout | null>(null);

  useLayoutEffect(() => {
    const layer = ref.current;
    if (!active || !layer) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const measure = () => {
      timer = null;
      const list = readAnchors(layer);
      setLayout({
        width: layer.getBoundingClientRect().width,
        bounds: readBounds(layer),
        anchors: new Map(list.map((a) => [a.id, a.top])),
        list,
      });
    };
    const schedule = () => {
      timer ??= setTimeout(measure, MEASURE_DELAY_MS);
    };
    measure();

    const content = layer.firstElementChild ?? layer;
    const resize = new ResizeObserver(schedule);
    resize.observe(layer);
    const main = layer.closest("main");
    if (main) resize.observe(main);
    const mutation = new MutationObserver(schedule);
    mutation.observe(content, { childList: true, subtree: true });
    // Seitenleisten ändern nur den Innenabstand und fahren animiert ein
    main?.addEventListener("transitionend", schedule);
    window.addEventListener("resize", schedule);
    return () => {
      if (timer) clearTimeout(timer);
      resize.disconnect();
      mutation.disconnect();
      main?.removeEventListener("transitionend", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [active]);

  return { ref, layout };
}

/** Angemeldete Personen: umschließt den Editor. */
export function PageNotesLayer({ pageId, children }: { pageId: string; children: ReactNode }) {
  const visible = useAtomValue(notesVisibleAtom);
  const { data } = usePageNotes(pageId);
  const update = useUpdateNote(pageId);
  const pinned = visible ? (data?.items.filter((n) => n.position) ?? []) : [];
  const { ref, layout } = useLayerLayout(pinned.length > 0);

  return (
    <div ref={ref} className={classes.layer} {...{ [NOTES_LAYER_ATTR]: "" }}>
      {children}
      {layout &&
        data &&
        pinned.map((note) => (
          <StickyNote
            key={note.id}
            note={note}
            layout={layout}
            onMove={
              note.isOwn
                ? (position) => update.mutate({ noteId: note.id, position })
                : undefined
            }
          >
            {(leading, trailing) => (
              <NoteBody
                pageId={pageId}
                note={note}
                allowed={data.allowed}
                canPin
                leading={leading}
                trailing={trailing}
              />
            )}
          </StickyNote>
        ))}
    </div>
  );
}

/**
 * Gäste: geteilte Seiten und veröffentlichte Bereiche, nur öffentliche Notizen.
 * Mit erweitertem Zugriff lassen sich die eigenen Zettel verschieben und ändern.
 */
export function GuestNotesLayer({
  pageId,
  spaceSlug,
  children,
}: {
  pageId: string;
  spaceSlug?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { data } = useGuestNotes(pageId, spaceSlug);
  const update = useUpdateGuestNote(pageId);
  const items = data?.items ?? [];
  const pinned = items.filter((n) => n.position);
  const others = items.filter((n) => !n.position);
  const { ref, layout } = useLayerLayout(pinned.length > 0);

  return (
    <>
      <div ref={ref} className={classes.layer} {...{ [NOTES_LAYER_ATTR]: "" }}>
        {children}
        {layout &&
          pinned.map((note) => (
            <StickyNote
              key={note.id}
              note={note}
              layout={layout}
              onMove={
                note.isOwn
                  ? (position) => update.mutate({ noteId: note.id, position })
                  : undefined
              }
            >
              {(leading, trailing) => (
                <GuestNoteBody pageId={pageId} note={note} leading={leading} trailing={trailing} />
              )}
            </StickyNote>
          ))}
      </div>
      {others.length > 0 && (
        <section className={clsx("print-hide", classes.guestList)} aria-label={t("Page notes")}>
          <Text fw={600} size="sm">
            {t("Page notes")}
          </Text>
          {others.map((note) => (
            <article key={note.id} className={classes.card} data-note-color={note.color}>
              <div className={classes.text}>
                <GuestText text={note.text} />
              </div>
            </article>
          ))}
        </section>
      )}
    </>
  );
}

interface StickyNoteProps {
  note: IGuestNote;
  layout: Layout;
  onMove?: (position: INotePosition) => void;
  children: (leading: ReactNode, trailing: ReactNode) => ReactNode;
}

function StickyNote({ note, layout, onMove, children }: StickyNoteProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLElement>(null);
  const small = useMediaQuery("(max-width: 48em)", false, { getInitialValueInEffect: false });
  const collapsed = useAtomValue(collapsedNotesAtom).includes(note.id);
  const opened = useAtomValue(openedNotesAtom).includes(note.id);
  const setOpen = useSetAtom(setNoteOpenAtom);
  const [highlighted, setHighlighted] = useAtom(highlightedNoteAtom);
  const [drag, setDrag] = useState<{ left: number; top: number } | null>(null);
  const start = useRef<{ x: number; y: number; left: number; top: number } | null>(null);

  const position = note.position!;
  const anchorTop = position.anchorId ? (layout.anchors.get(position.anchorId) ?? null) : null;
  const placed = placeNote(position, anchorTop, layout.width, layout.bounds);
  const open = opened || (!collapsed && !placed.crowded && !small);
  const isHighlighted = highlighted === note.id;

  useEffect(() => {
    if (!isHighlighted) return;
    ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    const timer = setTimeout(() => setHighlighted(""), 1600);
    return () => clearTimeout(timer);
  }, [isHighlighted, setHighlighted]);

  const moveTo = useCallback(
    (left: number, top: number) =>
      onMove?.(positionFromPixels(left, Math.max(0, top), layout.width, layout.list)),
    [onMove, layout],
  );

  if (!open) {
    // Bei Platzmangel an den Rand, sonst dort, wo der Zettel lag
    const left = placed.crowded
      ? position.x < 0.5
        ? layout.bounds.left
        : layout.bounds.right - NOTE_ICON_SIZE
      : placed.left;
    return (
      <Tooltip label={note.text.slice(0, 120)} multiline maw={260} withArrow>
        <button
          type="button"
          {...{ [NOTE_ATTR]: "" }}
          className={clsx("print-hide", classes.icon)}
          data-note-color={note.color}
          style={{ left, top: placed.top }}
          aria-label={t("Open note: {{text}}", { text: note.text.slice(0, 60) })}
          onClick={() => setOpen({ id: note.id, open: true })}
        >
          <IconNote size={18} aria-hidden />
        </button>
      </Tooltip>
    );
  }

  const at = drag ?? placed;

  const handle = onMove && (
    <button
      type="button"
      className={classes.handle}
      aria-label={t("Move note (drag or arrow keys)")}
      title={t("Move note (drag or arrow keys)")}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { x: e.clientX, y: e.clientY, left: placed.left, top: placed.top };
      }}
      onPointerMove={(e) => {
        const s = start.current;
        if (!s) return;
        setDrag({
          left: Math.max(
            layout.bounds.left,
            Math.min(s.left + e.clientX - s.x, layout.bounds.right - NOTE_WIDTH),
          ),
          top: Math.max(0, s.top + e.clientY - s.y),
        });
      }}
      onPointerUp={() => {
        start.current = null;
        if (drag) moveTo(drag.left, drag.top);
        setDrag(null);
      }}
      onPointerCancel={() => {
        start.current = null;
        setDrag(null);
      }}
      onKeyDown={(e) => {
        const step = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[e.key];
        if (!step) return;
        e.preventDefault();
        moveTo(placed.left + step[0], placed.top + step[1]);
      }}
    >
      <IconGripVertical size={15} aria-hidden />
    </button>
  );

  return (
    <article
      ref={ref}
      {...{ [NOTE_ATTR]: "" }}
      className={clsx("print-hide", classes.sticky)}
      data-note-color={note.color}
      data-dragging={drag ? "" : undefined}
      data-highlighted={isHighlighted ? "" : undefined}
      style={{ left: at.left, top: at.top, width: NOTE_WIDTH }}
      aria-label={t("Page note")}
    >
      {children(
        handle,
        <Tooltip label={t("Minimize")} withArrow>
          <ActionIcon
            size="sm"
            variant="transparent"
            className={classes.action}
            aria-label={t("Minimize")}
            onClick={() => setOpen({ id: note.id, open: false })}
          >
            <IconMinus size={15} />
          </ActionIcon>
        </Tooltip>,
      )}
    </article>
  );
}
