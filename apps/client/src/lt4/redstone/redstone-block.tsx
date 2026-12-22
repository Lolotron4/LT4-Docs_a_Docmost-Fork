// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Redstone-Simulator-Block: bauen in 2D (Ebenen) und 3D, simulieren mit
 * Pause und Einzelschritten. Web + Client-App (nur relative Importe).
 * Wer schreiben darf, baut am gespeicherten Plan; Lesende an einer eigenen
 * Kopie, die nirgends gespeichert wird.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { type NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import {
  ActionIcon,
  Badge,
  Button,
  Group,
  Loader,
  Menu,
  Popover,
  SegmentedControl,
  Select,
  Slider,
  Switch,
  Table,
  Text,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import {
  IconArrowBackUp,
  IconArrowForwardUp,
  IconChevronDown,
  IconChevronUp,
  IconCube,
  IconEraser,
  IconFocusCentered,
  IconHammer,
  IconHandFinger,
  IconList,
  IconMarquee2,
  IconMaximize,
  IconMinimize,
  IconPencil,
  IconPlayerPause,
  IconPlayerPlay,
  IconPlayerSkipForward,
  IconPlayerTrackNext,
  IconRefresh,
  IconRotateClockwise,
  IconTemplate,
  IconTrash,
  IconVolume,
  IconVolumeOff,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  decodeRsMap,
  encodeRsMap,
  normalizeRedstoneView,
  normalizeRsBlock,
  normalizeRsSize,
  type RedstoneAttributes,
  redstoneExample,
  RS_COLORS,
  RS_EXAMPLES,
  RS_MAX_BLOCKS,
  rsAllowedDirs,
  rsAutoAttach,
  type RsBlock,
  rsCopyArea,
  type RsDir,
  rsInside,
  rsKey,
  rsMakeCell,
  type RsMap,
  rsMaterials,
  rsPasteArea,
  rsPatch,
  rsPlace,
  rsPos,
  rsRange,
  rsRemove,
  rsRotateBlock,
  rsRotateClip,
  type RsSize,
  type RsType,
} from "@docmost/editor-ext";
import { clsx, useEditable } from "../science/sci-task";
import sciClasses from "../science/science.module.css";
import RedstoneCanvas2D from "./redstone-canvas2d";
import { drawIcon } from "./redstone-draw2d";
import RedstoneSettingsModal, { clampHeight } from "./redstone-settings-modal";
import { RS_DIR_LABEL, RS_EXAMPLE_LABEL, RS_LABEL, RS_PALETTE, rsBlockLabel, rsNoteName } from "./redstone-texts";
import type { RsCellPos, RsCursor, RsPointerEvent, RsSelection, RsToolKind } from "./redstone-tools";
import { useRedstoneSim } from "./use-redstone-sim";
import classes from "./redstone.module.css";

const RedstoneView3D = lazy(() => import("./redstone-view3d"));

const SPEEDS = ["0.1", "0.25", "0.5", "1", "2", "5"];
const ATTACHED: RsType[] = ["torch", "lever", "button"];
const TURN_ORDER: RsDir[] = [2, 5, 3, 4, 1, 0];

/** Zwischenablage für Ausschnitte, gilt für alle Redstone-Blöcke der Seite */
let clipboard: { blocks: RsMap; l: number } | null = null;

function BlockIcon({ block, dir }: { block: RsBlock; dir: RsDir }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) drawIcon(ref.current, block, dir);
  }, [block, dir]);
  return <canvas ref={ref} width={48} height={48} />;
}

export default function RedstoneBlock(props: NodeViewProps) {
  const { node, editor, updateAttributes, selected } = props;
  const { t } = useTranslation();
  const attrs = node.attrs as RedstoneAttributes;
  const editing = useEditable(editor);
  const containerRef = useRef<HTMLDivElement>(null);

  // ---- Bauplan ------------------------------------------------------------
  const size: RsSize = useMemo(
    () => normalizeRsSize(attrs.width, attrs.layers, attrs.depth),
    [attrs.width, attrs.layers, attrs.depth],
  );
  const stored = useMemo(() => decodeRsMap(attrs.blocks, size), [attrs.blocks, size]);
  /** Eigene Kopie der Lesenden */
  const [local, setLocal] = useState<RsMap | null>(null);
  /** Laufender Strich (noch nicht gespeichert) */
  const [draft, setDraft] = useState<RsMap | null>(null);
  const draftRef = useRef<RsMap | null>(null);
  const base = editing ? stored : (local ?? stored);
  const blocks = draft ?? base;
  const [explore, setExplore] = useState(false);
  const building = editing || (explore && attrs.allowExplore);
  /** Darf Einstellungen per Klick ändern (Verzögerung, Modus …) */
  const canTweak = editing || attrs.allowExplore;

  useEffect(() => {
    if (editing) {
      setLocal(null);
      setExplore(false);
    } else setTool("hand");
  }, [editing]);

  const undoStack = useRef<RsMap[]>([]);
  const redoStack = useRef<RsMap[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (!message) return;
    const id = window.setTimeout(() => setMessage(null), 5000);
    return () => window.clearTimeout(id);
  }, [message]);

  const write = (next: RsMap) => {
    if (editing) updateAttributes({ blocks: encodeRsMap(next) });
    else setLocal(next);
  };
  const commit = (next: RsMap | null) => {
    if (!next) {
      setMessage(t("That does not fit here."));
      return;
    }
    if (next === base) return;
    undoStack.current.push(base);
    if (undoStack.current.length > 80) undoStack.current.shift();
    redoStack.current = [];
    write(next);
  };
  const undo = () => {
    const prev = undoStack.current.pop();
    if (!prev) return;
    redoStack.current.push(base);
    write(prev);
  };
  const redo = () => {
    const next = redoStack.current.pop();
    if (!next) return;
    undoStack.current.push(base);
    write(next);
  };

  // ---- Simulation -----------------------------------------------------------
  const [running, setRunning] = useState(true);
  const [speed, setSpeed] = useState(String(attrs.speed));
  useEffect(() => setSpeed(String(attrs.speed)), [attrs.speed]);
  const [sound, setSound] = useState(true);
  const handle = useRedstoneSim({
    blocks,
    size,
    running,
    speed: Number(speed) > 0 ? Number(speed) : 1,
    sound,
    containerRef,
  });
  // Info-Zeile höchstens zehnmal je Sekunde auffrischen
  const [, refresh] = useState(0);
  useEffect(() => {
    let last = 0;
    let timer = 0;
    const off = handle.subscribe(() => {
      const now = performance.now();
      window.clearTimeout(timer);
      if (now - last > 100) {
        last = now;
        refresh((n) => n + 1);
      } else timer = window.setTimeout(() => refresh((n) => n + 1), 120);
    });
    return () => {
      off();
      window.clearTimeout(timer);
    };
  }, [handle]);

  // ---- Werkzeuge -------------------------------------------------------------
  const [tool, setTool] = useState<RsToolKind>("hand");
  const [item, setItem] = useState<RsBlock>(RS_PALETTE[0].items[0]);
  const [color, setColor] = useState(0);
  const [dir, setDir] = useState<RsDir>(5);
  /** Fackel, Hebel, Knopf: Seite zum Befestigen, null = automatisch */
  const [attach, setAttach] = useState<RsDir | null>(null);
  const [layer, setLayer] = useState(0);
  const [cutLayers, setCutLayers] = useState(false);
  const [marked, setMarked] = useState<RsCellPos | null>(null);
  const [selection, setSelection] = useState<RsSelection | null>(null);
  const [allLayers, setAllLayers] = useState(true);
  const [clip, setClip] = useState(clipboard);
  const hover = useRef<RsCellPos | null>(null);
  const [view, setView] = useState(normalizeRedstoneView(attrs.view));
  useEffect(() => setView(normalizeRedstoneView(attrs.view)), [attrs.view]);
  const [fitKey, setFitKey] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  useEffect(() => setLayer((l) => Math.min(l, size.h - 1)), [size.h]);
  const layerTo = (l: number) => setLayer(Math.max(0, Math.min(size.h - 1, l)));

  const isAttached = ATTACHED.includes(item.t);
  const itemDirs = rsAllowedDirs(item.t);
  const itemDir = itemDirs.includes(dir) ? dir : (5 as RsDir);
  const blockFor = (map: RsMap, p: RsCellPos, side?: RsDir): RsBlock => {
    const b: RsBlock = { ...item };
    if (item.t === "solid") b.c = color;
    if (isAttached) {
      const prefer = attach !== null && itemDirs.includes(attach) ? attach : side;
      b.d = rsAutoAttach(map, ...p, item.t, prefer) ?? 0;
    } else if (itemDirs.length) b.d = itemDir;
    return b;
  };

  const cursor: RsCursor = {
    kind: tool,
    ghost: (p, side) => {
      if (tool === "place") {
        if (!rsInside(size, ...p)) return [];
        const b = blockFor(blocks, p, side);
        const cells = [{ pos: p, cell: rsMakeCell(b) }];
        if (b.t === "door") cells.push({ pos: [p[0], p[1] + 1, p[2]], cell: rsMakeCell({ ...b, m: 1 }) });
        return cells;
      }
      if (tool === "paste" && clip)
        return [...clip.blocks]
          .map(([k, b]) => {
            const [x, y, z] = rsPos(k);
            return { pos: [p[0] + x, p[1] + y, p[2] + z] as RsCellPos, cell: rsMakeCell(b) };
          })
          .filter((g) => rsInside(size, ...g.pos));
      return [];
    },
  };

  const operate = (hit: RsCellPos) => {
    const b = blocks.get(rsKey(...hit));
    setMarked(hit);
    // Hebel & Co. wirken nur in der laufenden Simulation, der Plan bleibt gleich
    if (handle.use(...hit) && b?.t !== "note") return;
    if (!b || !canTweak) return;
    const cycle = (k: "n" | "m") => {
      const [min, max] = rsRange(b.t, k)!;
      const v = (b[k] ?? min) + 1;
      commit(rsPatch(base, ...hit, { [k]: v > max ? min : v }));
    };
    if (b.t === "repeater" || b.t === "barrel" || b.t === "note") cycle("n");
    else if (b.t === "comparator") cycle("m");
  };

  const onPointer = (e: RsPointerEvent) => {
    if (tool === "hand") {
      if (e.phase === "click" && e.hit) operate(e.hit);
      return;
    }
    if (!building) return;
    if (tool === "place" || tool === "erase") {
      const apply = (map: RsMap): RsMap | null => {
        if (tool === "erase") return e.hit ? rsRemove(map, ...e.hit) : map;
        if (!e.pos) return map;
        const b = blockFor(map, e.pos, e.side);
        const cur = map.get(rsKey(...e.pos));
        // Gleicher Block liegt schon da: nichts zu tun
        return cur && JSON.stringify(cur) === JSON.stringify(normalizeRsBlock(b)) ? map : rsPlace(map, size, ...e.pos, b);
      };
      if (e.phase === "click") commit(apply(base));
      else if (e.phase === "end") {
        const d = draftRef.current;
        draftRef.current = null;
        setDraft(null);
        if (d) commit(d);
      } else {
        const next = apply(draftRef.current ?? base);
        if (!next) setMessage(blocks.size >= RS_MAX_BLOCKS ? t("Too many blocks.") : t("That does not fit here."));
        draftRef.current = next ?? draftRef.current ?? base;
        setDraft(draftRef.current);
      }
      return;
    }
    if (tool === "select") {
      const p = e.phase === "click" ? (e.hit ?? e.pos) : e.pos;
      if (!p || !rsInside(size, ...p)) return;
      const low = (q: RsCellPos): RsCellPos => (allLayers ? [q[0], 0, q[2]] : q);
      const high = (q: RsCellPos): RsCellPos => (allLayers ? [q[0], size.h - 1, q[2]] : q);
      if (e.phase === "start") setSelection({ a: low(p), b: high(p) });
      else if (e.phase === "move") setSelection((s) => (s ? { a: s.a, b: high(p) } : s));
      else if (e.phase === "click")
        // 3D: erster Klick setzt die eine Ecke, der zweite die andere
        setSelection((s) => (s && String(s.a) === String(s.b) ? { a: s.a, b: p } : { a: p, b: p }));
      return;
    }
    if (tool === "paste" && clip && e.pos && (e.phase === "start" || e.phase === "click"))
      commit(rsPasteArea(base, size, clip.blocks, ...e.pos));
  };

  const copySelection = () => {
    if (!selection) return;
    const part = rsCopyArea(blocks, selection.a, selection.b);
    if (!part.size) return;
    // Leere Ebenen unten weglassen, damit das Einfügen auf der gewählten Ebene beginnt
    const low = Math.min(...[...part.keys()].map((k) => rsPos(k)[1]));
    const flat: RsMap = new Map(
      [...part].map(([k, b]) => {
        const [x, y, z] = rsPos(k);
        return [rsKey(x, y - low, z), b];
      }),
    );
    clipboard = { blocks: flat, l: Math.abs(selection.a[2] - selection.b[2]) + 1 };
    setClip(clipboard);
  };
  const deleteSelection = () => {
    if (!selection) return;
    let next = base;
    for (const k of rsCopyArea(base, selection.a, selection.b).keys()) {
      const [x, y, z] = rsPos(k);
      next = rsRemove(
        next,
        x + Math.min(selection.a[0], selection.b[0]),
        y + Math.min(selection.a[1], selection.b[1]),
        z + Math.min(selection.a[2], selection.b[2]),
      );
    }
    commit(next);
    setSelection(null);
  };
  const startPaste = () => {
    if (!clipboard) return;
    setClip(clipboard);
    setSelection(null);
    setTool("paste");
  };
  const rotate = () => {
    if (tool === "paste" && clip) {
      const w = Math.max(...[...clip.blocks.keys()].map((k) => rsPos(k)[0])) + 1;
      clipboard = { blocks: rsRotateClip(clip.blocks, clip.l), l: w };
      setClip(clipboard);
      return;
    }
    if (tool === "place") {
      if (isAttached) {
        const order: (RsDir | null)[] = [null, ...TURN_ORDER.filter((d) => itemDirs.includes(d))];
        setAttach(order[(order.indexOf(attach) + 1) % order.length]);
      } else if (itemDirs.length) {
        const order = TURN_ORDER.filter((d) => itemDirs.includes(d));
        setDir(order[(order.indexOf(itemDir) + 1) % order.length]);
      }
      return;
    }
    const p = marked ?? hover.current;
    if (p && canTweak) commit(rsRotateBlock(base, ...p));
  };

  const pickTool = (k: RsToolKind) => {
    setTool(k);
    if (k !== "select") setSelection(null);
    if (k !== "hand") setMarked(null);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest("input, textarea, select, [role=dialog], [role=menu], [role=slider], [role=radiogroup]")) return;
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    const act = (fn: () => void) => {
      e.preventDefault();
      e.stopPropagation();
      fn();
    };
    if (k === " " && !target.closest("button")) act(() => setRunning((r) => !r));
    else if (k === "pageup") act(() => layerTo(layer + 1));
    else if (k === "pagedown") act(() => layerTo(layer - 1));
    else if (k === "escape" && tool !== "hand") act(() => pickTool("hand"));
    else if (!mod && k === ".") act(() => step(1));
    else if (!mod && k === "r") act(rotate);
    if (!building) return;
    if (mod && (k === "y" || (k === "z" && e.shiftKey))) act(redo);
    else if (mod && k === "z") act(undo);
    else if (mod && k === "c" && selection) act(copySelection);
    else if (mod && k === "x" && selection)
      act(() => {
        copySelection();
        deleteSelection();
      });
    else if (mod && k === "v" && clipboard) act(startPaste);
    else if ((k === "delete" || k === "backspace") && selection) act(deleteSelection);
    else if ((k === "delete" || k === "backspace") && marked)
      act(() => {
        commit(rsRemove(base, ...marked));
        setMarked(null);
      });
  };

  const step = (n: number) => {
    setRunning(false);
    handle.step(n);
  };

  const loadExample = (id: string) => {
    const ex = redstoneExample(id);
    if (!ex) return;
    setMarked(null);
    setSelection(null);
    setLayer(0);
    const grow = { w: Math.max(size.w, ex.size.w), h: Math.max(size.h, ex.size.h), l: Math.max(size.l, ex.size.l) };
    if (editing) {
      undoStack.current.push(base);
      redoStack.current = [];
      // Eigener Titel/Text bleibt, der eines anderen Beispiels wird ersetzt
      const other = RS_EXAMPLES.map((x) => redstoneExample(x)!);
      const ownTitle = attrs.title && !other.some((o) => o.title === attrs.title);
      const ownPrompt = attrs.prompt && !other.some((o) => o.prompt === attrs.prompt);
      updateAttributes({
        blocks: encodeRsMap(ex.blocks),
        width: grow.w,
        layers: grow.h,
        depth: grow.l,
        ...(ownTitle ? {} : { title: ex.title }),
        ...(ownPrompt ? {} : { prompt: ex.prompt }),
      });
    } else if (ex.size.w <= size.w && ex.size.h <= size.h && ex.size.l <= size.l) setLocal(ex.blocks);
    else {
      setMessage(t("This example is larger than the plot."));
      return;
    }
    window.setTimeout(() => {
      handle.reset();
      setFitKey((n) => n + 1);
    }, 0);
  };

  const resetAll = () => {
    setLocal(null);
    setMarked(null);
    undoStack.current = editing ? undoStack.current : [];
    redoStack.current = editing ? redoStack.current : [];
    // Erst den ursprünglichen Plan übernehmen, dann neu starten
    window.setTimeout(handle.reset, 0);
  };

  // ---- Vollbild ---------------------------------------------------------------
  const [full, setFull] = useState(false);
  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.fullscreenElement) setFull(false);
    };
    const onFs = () => {
      if (!document.fullscreenElement) setFull(false);
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.requestFullscreen?.().catch(() => undefined);
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFs);
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => undefined);
    };
  }, [full]);

  // ---- Anzeige ------------------------------------------------------------------
  const { sim } = handle.runner.current;
  const infoPos = marked ?? hover.current;
  const infoIndex = infoPos ? sim.idx(...infoPos) : -1;
  const infoCell = infoIndex >= 0 ? sim.cells[infoIndex] : null;
  const infoText = () => {
    if (!infoPos) return t("Layer {{n}} of {{total}}", { n: layer + 1, total: size.h });
    const place = `x ${infoPos[0]} · z ${infoPos[2]} · ${t("Layer")} ${infoPos[1] + 1}`;
    if (!infoCell) return place;
    const name =
      infoCell.t === "moving" || infoCell.t === "head" ? t("Piston moving") : t(rsBlockLabel(infoCell as unknown as RsBlock));
    const parts = [name];
    if (infoCell.t === "barrel") parts.push(`${t("Fill level")} ${infoCell.n}`);
    else if (infoCell.t !== "moving" && infoCell.t !== "head") parts.push(t("Signal {{n}}", { n: sim.level(infoIndex) }));
    if (infoCell.lock) parts.push(t("locked"));
    if (infoCell.burnt) parts.push(t("burnt out"));
    return `${parts.join(" · ")} (${place})`;
  };
  const markedBlock = marked ? blocks.get(rsKey(...marked)) : undefined;
  const materials = useMemo(() => rsMaterials(blocks), [blocks]);
  const patchMarked = (p: Partial<RsBlock>) => marked && commit(rsPatch(base, ...marked, p));
  const changed = !editing && !!local;

  const dirName = (type: RsType, d: RsDir | null) => {
    if (d === null) return t("automatic");
    if (ATTACHED.includes(type)) return d === 0 ? t("on the ground") : d === 1 ? t("on the ceiling") : t(RS_DIR_LABEL[d]);
    return t(RS_DIR_LABEL[d]);
  };

  const toolButton = (k: RsToolKind, label: string, icon: React.ReactNode) => (
    <Tooltip label={label} withArrow>
      <ActionIcon variant={tool === k ? "filled" : "default"} onClick={() => pickTool(k)} aria-label={label} aria-pressed={tool === k}>
        {icon}
      </ActionIcon>
    </Tooltip>
  );
  const iconButton = (label: string, icon: React.ReactNode, onClick: () => void, disabled = false) => (
    <Tooltip label={label} withArrow>
      <ActionIcon variant="default" onClick={onClick} disabled={disabled} aria-label={label}>
        {icon}
      </ActionIcon>
    </Tooltip>
  );

  const show2d = view !== "3d";
  const show3d = view !== "2d";

  return (
    <NodeViewWrapper
      className={clsx(sciClasses.wrapper, selected && editing && sciClasses.selected, full && classes.fullscreen)}
      contentEditable={false}
      data-redstone-id={attrs.redstoneId || ""}
      ref={containerRef}
    >
      <Group justify="space-between" wrap="nowrap" className={sciClasses.header}>
        <Group gap={8} wrap="nowrap" style={{ minWidth: 0 }}>
          <IconCube size={18} className={sciClasses.headerIcon} />
          <Text fw={600} truncate>
            {attrs.title || t("Redstone simulator")}
          </Text>
        </Group>
        <Group gap={4} wrap="nowrap" data-redstone-interactive>
          {!editing && attrs.allowExplore && (
            <Button
              size="compact-xs"
              variant={explore ? "filled" : "light"}
              leftSection={<IconHammer size={14} />}
              onClick={() => {
                if (explore) resetAll();
                setExplore(!explore);
                pickTool("hand");
              }}
            >
              {explore ? t("Stop building") : t("Try building")}
            </Button>
          )}
          <Popover position="bottom-end" withArrow shadow="md">
            <Popover.Target>
              <Tooltip label={t("Material list")} withArrow>
                <ActionIcon variant="subtle" color="gray" aria-label={t("Material list")}>
                  <IconList size={16} />
                </ActionIcon>
              </Tooltip>
            </Popover.Target>
            <Popover.Dropdown p="xs" style={{ maxHeight: 340, overflow: "auto" }}>
              {materials.length ? (
                <Table fz="sm" verticalSpacing={3}>
                  <Table.Tbody>
                    {materials.map((m) => (
                      <Table.Tr key={`${m.t}${m.m}`}>
                        <Table.Td ta="right" fw={600}>
                          {m.count}×
                        </Table.Td>
                        <Table.Td>{t(rsBlockLabel(m))}</Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              ) : (
                <Text size="sm" c="dimmed">
                  {t("Nothing built yet.")}
                </Text>
              )}
            </Popover.Dropdown>
          </Popover>
          <Tooltip label={full ? t("Exit full screen (Esc)") : t("Full screen")} withArrow>
            <ActionIcon
              variant="subtle"
              color="gray"
              onClick={() => setFull(!full)}
              aria-label={full ? t("Exit full screen (Esc)") : t("Full screen")}
            >
              {full ? <IconMinimize size={16} /> : <IconMaximize size={16} />}
            </ActionIcon>
          </Tooltip>
          {editing && (
            <Tooltip label={t("Settings")} withArrow>
              <ActionIcon variant="subtle" color="gray" onClick={() => setSettingsOpen(true)} aria-label={t("Settings")}>
                <IconPencil size={16} />
              </ActionIcon>
            </Tooltip>
          )}
        </Group>
      </Group>
      {attrs.prompt && <div className={sciClasses.prompt}>{attrs.prompt}</div>}

      <div data-redstone-interactive onKeyDown={onKeyDown} style={full ? { display: "flex", flexDirection: "column", flex: 1, minHeight: 0 } : undefined}>
        <div className={classes.toolbar}>
          {iconButton(
            running ? t("Pause (space)") : t("Run (space)"),
            running ? <IconPlayerPause size={16} /> : <IconPlayerPlay size={16} />,
            () => setRunning(!running),
          )}
          {iconButton(t("One game tick (.)"), <IconPlayerSkipForward size={16} />, () => step(1))}
          {iconButton(t("One redstone tick (2 game ticks)"), <IconPlayerTrackNext size={16} />, () => step(2))}
          {iconButton(changed ? t("Reset to the original") : t("Restart simulation"), <IconRefresh size={16} />, resetAll)}
          <Select
            size="xs"
            w={88}
            value={speed}
            allowDeselect={false}
            aria-label={t("Simulation speed")}
            comboboxProps={{ withinPortal: true, width: 110, position: "bottom-start" }}
            data={SPEEDS.map((s) => ({ value: s, label: `${Number(s) * 100} %` }))}
            onChange={(v) => {
              if (!v) return;
              setSpeed(v);
              if (editing) updateAttributes({ speed: Number(v) });
            }}
          />
          {iconButton(
            sound ? t("Mute note blocks") : t("Unmute note blocks"),
            sound ? <IconVolume size={16} /> : <IconVolumeOff size={16} />,
            () => setSound(!sound),
          )}
          <span className={classes.sep} />
          {toolButton("hand", t("Hand: operate and select"), <IconHandFinger size={16} />)}
          {building && (
            <>
              {toolButton("place", t("Build"), <IconHammer size={16} />)}
              {toolButton("erase", t("Remove blocks"), <IconEraser size={16} />)}
              {toolButton("select", t("Select area"), <IconMarquee2 size={16} />)}
              <span className={classes.sep} />
              {iconButton(t("Undo"), <IconArrowBackUp size={16} />, undo, !undoStack.current.length)}
              {iconButton(t("Redo"), <IconArrowForwardUp size={16} />, redo, !redoStack.current.length)}
              <Menu shadow="md" withinPortal position="bottom-start">
                <Menu.Target>
                  <Button size="compact-sm" variant="default" leftSection={<IconTemplate size={14} />} rightSection={<IconChevronDown size={12} />}>
                    {t("Examples")}
                  </Button>
                </Menu.Target>
                <Menu.Dropdown mah={340} style={{ overflow: "auto" }}>
                  {RS_EXAMPLES.map((id) => (
                    <Menu.Item key={id} onClick={() => loadExample(id)}>
                      {t(RS_EXAMPLE_LABEL[id] ?? id)}
                    </Menu.Item>
                  ))}
                  <Menu.Divider />
                  <Menu.Item color="red" leftSection={<IconTrash size={14} />} onClick={() => commit(new Map())}>
                    {t("Clear plot")}
                  </Menu.Item>
                </Menu.Dropdown>
              </Menu>
            </>
          )}
          <span style={{ flex: 1 }} />
          <SegmentedControl
            size="xs"
            value={view}
            onChange={(v) => setView(normalizeRedstoneView(v))}
            aria-label={t("View")}
            data={[
              { value: "2d", label: "2D" },
              { value: "split", label: "2D + 3D" },
              { value: "3d", label: "3D" },
            ]}
          />
        </div>

        {building && tool === "place" && (
          <div className={classes.palette}>
            {RS_PALETTE.map((g) => (
              <div key={g.label} className={classes.paletteGroup}>
                <span className={classes.paletteLabel}>{t(g.label)}</span>
                {g.items.map((b) => (
                  <Tooltip key={`${b.t}${b.m ?? ""}`} label={t(rsBlockLabel(b))} withArrow openDelay={250}>
                    <UnstyledButton
                      className={clsx(classes.item, item === b && classes.itemActive)}
                      aria-label={t(rsBlockLabel(b))}
                      aria-pressed={item === b}
                      onClick={() => setItem(b)}
                    >
                      <BlockIcon block={b} dir={b.t === "door" || b.t === "trapdoor" ? 2 : 5} />
                    </UnstyledButton>
                  </Tooltip>
                ))}
              </div>
            ))}
            <div className={classes.paletteGroup}>
              {itemDirs.length > 0 && (
                <Tooltip label={isAttached ? t("Attach to (R)") : t("Turn (R)")} withArrow>
                  <Button size="compact-xs" variant="light" leftSection={<IconRotateClockwise size={14} />} onClick={rotate}>
                    {isAttached ? `${t("Attach")}: ${dirName(item.t, attach)}` : dirName(item.t, itemDir)}
                  </Button>
                </Tooltip>
              )}
              {item.t === "solid" && <Swatches value={color} onChange={setColor} label={t("Colour")} />}
            </div>
          </div>
        )}
        {building && (tool === "select" || tool === "paste") && (
          <div className={classes.palette}>
            {tool === "select" ? (
              <>
                <Switch
                  size="xs"
                  label={t("All layers")}
                  checked={allLayers}
                  onChange={(e) => {
                    const on = e.currentTarget.checked;
                    setAllLayers(on);
                    setSelection((s) =>
                      s ? { a: [s.a[0], on ? 0 : layer, s.a[2]], b: [s.b[0], on ? size.h - 1 : layer, s.b[2]] } : s,
                    );
                  }}
                />
                <Button size="compact-xs" variant="light" disabled={!selection} onClick={copySelection}>
                  {t("Copy")}
                </Button>
                <Button size="compact-xs" variant="light" color="red" disabled={!selection} onClick={deleteSelection}>
                  {t("Delete")}
                </Button>
                <Button size="compact-xs" variant="light" disabled={!clip} onClick={startPaste}>
                  {t("Paste")}
                </Button>
                {!selection && (
                  <Text size="xs" c="dimmed">
                    {t("2D: drag a rectangle. 3D: click two corners.")}
                  </Text>
                )}
              </>
            ) : (
              <>
                <Button size="compact-xs" variant="light" leftSection={<IconRotateClockwise size={14} />} onClick={rotate}>
                  {t("Turn (R)")}
                </Button>
                <Text size="xs" c="dimmed">
                  {t("Click where the north-west corner should go. Esc ends pasting.")}
                </Text>
              </>
            )}
          </div>
        )}

        <div className={clsx(classes.panes, view === "split" && classes.panesSplit)} style={{ height: clampHeight(attrs.height) }}>
          {show2d && (
            <div className={classes.pane}>
              <RedstoneCanvas2D
                handle={handle}
                size={size}
                layer={layer}
                showPower={attrs.showPower}
                panning={tool === "hand"}
                cursor={cursor}
                selection={selection}
                marked={marked}
                onPointer={onPointer}
                onHover={(p) => {
                  hover.current = p;
                  refresh((n) => n + 1);
                }}
                label={t("Redstone circuit from above, layer {{n}}", { n: layer + 1 })}
              />
              <div className={classes.paneTools}>
                <Tooltip label={t("Layer down (Page down)")} withArrow>
                  <ActionIcon size="sm" variant="subtle" color="gray" disabled={layer <= 0} onClick={() => layerTo(layer - 1)} aria-label={t("Layer down (Page down)")}>
                    <IconChevronDown size={14} />
                  </ActionIcon>
                </Tooltip>
                <Text size="xs" fw={600}>
                  {t("Layer")} {layer + 1}
                </Text>
                <Tooltip label={t("Layer up (Page up)")} withArrow>
                  <ActionIcon size="sm" variant="subtle" color="gray" disabled={layer >= size.h - 1} onClick={() => layerTo(layer + 1)} aria-label={t("Layer up (Page up)")}>
                    <IconChevronUp size={14} />
                  </ActionIcon>
                </Tooltip>
              </div>
            </div>
          )}
          {show3d && (
            <div className={classes.pane}>
              <Suspense
                fallback={
                  <div className={classes.noWebgl}>
                    <Loader size="sm" />
                  </div>
                }
              >
                <RedstoneView3D
                  handle={handle}
                  size={size}
                  maxLayer={cutLayers ? layer : size.h - 1}
                  cursor={cursor}
                  selection={selection}
                  marked={marked}
                  onPointer={onPointer}
                  onHover={(p) => {
                    hover.current = p;
                    refresh((n) => n + 1);
                  }}
                  fitKey={fitKey}
                  label={t("Redstone circuit in 3D")}
                  errorText={t("This browser cannot show 3D (WebGL is off). The 2D view still works.")}
                />
              </Suspense>
              <div className={classes.paneTools}>
                <Switch
                  size="xs"
                  label={cutLayers ? t("Up to layer {{n}}", { n: layer + 1 }) : t("Cut layers")}
                  checked={cutLayers}
                  onChange={(e) => setCutLayers(e.currentTarget.checked)}
                />
                {cutLayers && !show2d && (
                  <Slider w={90} size="xs" min={0} max={size.h - 1} value={layer} onChange={layerTo} label={(v) => v + 1} aria-label={t("Layer")} />
                )}
                <Tooltip label={t("Fit view")} withArrow>
                  <ActionIcon size="sm" variant="subtle" color="gray" onClick={() => setFitKey((n) => n + 1)} aria-label={t("Fit view")}>
                    <IconFocusCentered size={14} />
                  </ActionIcon>
                </Tooltip>
              </div>
            </div>
          )}
        </div>

        <div className={classes.status}>
          <Text size="xs" c="dimmed" className={classes.readout}>
            {message ?? infoText()}
          </Text>
          <Group gap={8}>
            {changed && (
              <Badge size="sm" variant="light" color="gray">
                {t("Own copy, not saved")}
              </Badge>
            )}
            {sim.overload && (
              <Badge size="sm" color="red">
                {t("Too many updates, simulation stopped")}
              </Badge>
            )}
            <Text size="xs" c="dimmed" className={classes.readout}>
              {t("Tick {{n}}", { n: sim.time })} · {(sim.time / 20).toFixed(2)} s
            </Text>
          </Group>
        </div>

        {marked && markedBlock && canTweak && (
          <div className={classes.inspector}>
            <Text size="sm" fw={600}>
              {t(rsBlockLabel(markedBlock))}
            </Text>
            {markedBlock.d !== undefined && (
              <Button
                size="compact-xs"
                variant="light"
                leftSection={<IconRotateClockwise size={14} />}
                onClick={() => commit(rsRotateBlock(base, ...marked))}
              >
                {dirName(markedBlock.t, markedBlock.d)}
              </Button>
            )}
            {markedBlock.t === "repeater" && (
              <SegmentedControl
                size="xs"
                aria-label={t("Delay (redstone ticks)")}
                value={String(markedBlock.n)}
                data={["1", "2", "3", "4"]}
                onChange={(v) => patchMarked({ n: Number(v) })}
              />
            )}
            {markedBlock.t === "comparator" && (
              <SegmentedControl
                size="xs"
                value={String(markedBlock.m)}
                data={[
                  { value: "0", label: t("Compare") },
                  { value: "1", label: t("Subtract") },
                ]}
                onChange={(v) => patchMarked({ m: Number(v) })}
              />
            )}
            {(markedBlock.t === "barrel" || markedBlock.t === "note") && (
              <>
                <Slider
                  w={180}
                  size="sm"
                  min={0}
                  max={markedBlock.t === "barrel" ? 15 : 24}
                  value={markedBlock.n}
                  onChange={(v) => patchMarked({ n: v })}
                  label={null}
                  aria-label={markedBlock.t === "barrel" ? t("Fill level") : t("Pitch")}
                />
                <Text size="xs" className={classes.readout}>
                  {markedBlock.t === "barrel" ? `${markedBlock.n} / 15` : `${markedBlock.n} (${rsNoteName(markedBlock.n ?? 0)})`}
                </Text>
              </>
            )}
            {markedBlock.t === "lever" && editing && (
              <Switch size="xs" label={t("On at the start")} checked={!!markedBlock.s} onChange={(e) => patchMarked({ s: e.currentTarget.checked ? 1 : 0 })} />
            )}
            {markedBlock.t === "dust" && (
              <Switch size="xs" label={t("Dot instead of a cross")} checked={!!markedBlock.m} onChange={(e) => patchMarked({ m: e.currentTarget.checked ? 1 : 0 })} />
            )}
            {markedBlock.t === "solid" && <Swatches value={markedBlock.c ?? 0} onChange={(c) => patchMarked({ c })} label={t("Colour")} />}
            {building && (
              <ActionIcon
                variant="subtle"
                color="red"
                aria-label={t("Remove {{name}}", { name: t(RS_LABEL[markedBlock.t]) })}
                onClick={() => {
                  commit(rsRemove(base, ...marked));
                  setMarked(null);
                }}
              >
                <IconTrash size={16} />
              </ActionIcon>
            )}
          </div>
        )}
      </div>

      {settingsOpen && (
        <RedstoneSettingsModal
          attrs={attrs}
          blocks={stored}
          onClose={() => setSettingsOpen(false)}
          onSave={(next) => {
            const s = normalizeRsSize(next.width, next.layers, next.depth);
            updateAttributes({ ...next, blocks: encodeRsMap(decodeRsMap(attrs.blocks, s)) });
            setSettingsOpen(false);
          }}
        />
      )}
    </NodeViewWrapper>
  );
}

function Swatches(props: { value: number; onChange: (c: number) => void; label: string }) {
  return (
    <Group gap={4} role="group" aria-label={props.label}>
      {RS_COLORS.map((c, i) => (
        <UnstyledButton
          key={c}
          className={clsx(classes.swatch, props.value === i && classes.swatchActive)}
          style={{ background: c }}
          aria-label={`${props.label} ${i + 1}`}
          aria-pressed={props.value === i}
          onClick={() => props.onChange(i)}
        />
      ))}
    </Group>
  );
}
