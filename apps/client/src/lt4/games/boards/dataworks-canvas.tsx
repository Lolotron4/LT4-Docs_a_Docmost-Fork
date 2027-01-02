// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Arbeitsfläche von "Datenwerk": Module ziehen, Anschlüsse verbinden, Ausschnitt verschieben und vergrößern.
import { KeyboardEvent, PointerEvent, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { Ref } from "react";
import { ActionIcon, Group } from "@mantine/core";
import { IconFocusCentered, IconMarquee2, IconMinus, IconPlus } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { dwArea, DW_AREA, DwCable, DW_FILES, DwFlow, DW_KINDS, DwNode, DW_NODE, dwPlace, dwRoom, DwRun, dwShift } from "@docmost/editor-ext";
import { fileOf, FILES, keyIcons, KINDS, mixIcons } from "./dataworks-names";
import classes from "./dataworks.module.css";

const { w: NODE_W, h: NODE_H } = DW_NODE;
const PORT_Y = 48;
const PORT_GAP = 24;
const DRAG = 5;
/** Kabel oder Modul, das gerade ausgewählt ist */
export type DwPick = { node: number } | { cable: DwCable } | null;
/** Angefasster Anschluss: Ausgang (out) oder Eingang */
interface Plug {
  id: number;
  port: number;
  out: boolean;
}
export interface CanvasHandle {
  /** freier Platz für ein neues Modul, möglichst in der Mitte des Ausschnitts */
  free: () => [number, number];
  /** Ausschnitt so weit schieben, dass diese Module zu sehen sind */
  show: (nodes: DwNode[]) => void;
}
interface View {
  x: number;
  y: number;
  z: number;
}

const portAt = (n: DwNode, port: number, out: boolean): [number, number] => [n.x + (out ? NODE_W : 0), n.y + PORT_Y + port * PORT_GAP];
function curve([ax, ay]: [number, number], [bx, by]: [number, number]): string {
  const bend = Math.max(40, Math.min(160, Math.abs(bx - ax) / 2 + (bx < ax ? 60 : 0)));
  return `M${ax} ${ay}C${ax + bend} ${ay} ${bx - bend} ${by} ${bx} ${by}`;
}
const same = (a: DwCable, b: DwCable) => a.every((v, i) => v === b[i]);
const nextZoom = (z: number) => Math.min(1.6, Math.max(0.3, z));

export function DataworksCanvas({ r, flow, can, pick, onPick, marked, onMark, onMove, onCopy, onConnect, onRemove, big, ref }: {
  r: DwRun;
  flow: DwFlow;
  can: boolean;
  pick: DwPick;
  onPick: (p: DwPick) => void;
  /** Mehrere ausgewählte Module; ein einzelnes steht in pick */
  marked: number[];
  onMark: (ids: number[]) => void;
  onCopy: (ids: number[]) => void;
  onMove: (ids: number[], dx: number, dy: number) => void;
  onConnect: (c: DwCable) => void;
  onRemove: (p: NonNullable<DwPick>) => void;
  big: (n: number, small?: number) => string;
  ref?: Ref<CanvasHandle>;
}) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const [view, setState] = useState<View>({ x: 0, y: 0, z: 1 });
  const live = useRef(view);
  const setView = useCallback((v: View) => {
    live.current = v;
    setState(v);
  }, []);
  const [moving, setMoving] = useState<{ ids: number[]; dx: number; dy: number } | null>(null);
  /** Mit Strg + C gemerkte Module */
  const clip = useRef<number[]>([]);
  const group = marked.filter((id) => r.nodes.some((n) => n.id === id));
  /** Auswahlmodus für Finger, mit der Maus reicht die Umschalttaste */
  const [many, setMany] = useState(false);
  /** Auswahlrahmen: zwei Ecken auf der Arbeitsfläche */
  const [band, setBand] = useState<[number, number, number, number] | null>(null);
  const [plug, setPlug] = useState<Plug | null>(null);
  const [tip, setTip] = useState<[number, number] | null>(null);
  /** Was der Zeiger gerade tut */
  const hand = useRef<{ sx: number; sy: number; moved: boolean; node?: DwNode; multi?: boolean; ids?: number[]; plug?: Plug; old?: Plug | null } | null>(null);
  const fingers = useRef(new Map<number, [number, number]>());

  const world = (cx: number, cy: number): [number, number] => {
    const b = box.current!.getBoundingClientRect();
    const v = live.current;
    return [(cx - b.left - v.x) / v.z, (cy - b.top - v.y) / v.z];
  };
  const zoomAt = useCallback((factor: number, px: number, py: number) => {
    const v = live.current;
    const z = nextZoom(v.z * factor);
    setView({ z, x: px - ((px - v.x) * z) / v.z, y: py - ((py - v.y) * z) / v.z });
  }, [setView]);
  const zoomMid = (factor: number) => zoomAt(factor, box.current!.clientWidth / 2, box.current!.clientHeight / 2);
  /** Alles ins Bild holen */
  const fit = useCallback((nodes: DwNode[]) => {
    const el = box.current;
    if (!el || !nodes.length) return;
    const [x0, y0] = [Math.min(...nodes.map((n) => n.x)) - 40, Math.min(...nodes.map((n) => n.y)) - 40];
    const [w, h] = [Math.max(...nodes.map((n) => n.x)) + NODE_W + 40 - x0, Math.max(...nodes.map((n) => n.y)) + NODE_H + 40 - y0];
    const z = Math.min(1, nextZoom(Math.min(el.clientWidth / w, el.clientHeight / h)));
    setView({ z, x: (el.clientWidth - w * z) / 2 - x0 * z, y: (el.clientHeight - h * z) / 2 - y0 * z });
  }, [setView]);
  useEffect(() => fit(r.nodes), []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = box.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const b = el.getBoundingClientRect();
      const lines = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
      zoomAt(Math.exp(-Math.min(Math.max(e.deltaY * lines, -240), 240) * 0.002), e.clientX - b.left, e.clientY - b.top);
    };
    // React meldet das Mausrad passiv an, dann rollte das Fenster mit
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [zoomAt]);

  useImperativeHandle(ref, () => ({
    free: () => {
      const el = box.current!.getBoundingClientRect();
      const [mx, my] = world(el.left + el.width / 2 - (NODE_W / 2) * live.current.z, el.top + el.height / 2 - (NODE_H / 2) * live.current.z);
      const end = dwPlace(r, Infinity, Infinity);
      const empty = (x: number, y: number) => x >= 0 && y >= 0 && x <= end.x && y <= end.y && dwRoom(r, x, y);
      // In Ringen um die Mitte suchen
      for (let ring = 0; ring < 20; ring++) {
        for (let a = 0; a < Math.max(1, ring * 8); a++) {
          const angle = (a / Math.max(1, ring * 8)) * 2 * Math.PI;
          const x = Math.round((mx + Math.cos(angle) * ring * 60) / DW_AREA.grid) * DW_AREA.grid;
          const y = Math.round((my + Math.sin(angle) * ring * 60) / DW_AREA.grid) * DW_AREA.grid;
          if (empty(x, y)) return [x, y];
        }
      }
      // Ausschnitt weit daneben oder fast alles belegt: überall suchen
      for (let y = 0; y <= end.y; y += DW_AREA.grid) for (let x = 0; x <= end.x; x += DW_AREA.grid) if (empty(x, y)) return [x, y];
      const p = dwPlace(r, mx, my);
      return [p.x, p.y];
    },
    show: (nodes) => {
      const el = box.current!;
      const { x, y, z } = live.current;
      const xs = nodes.map((n) => n.x * z + x);
      const ys = nodes.map((n) => n.y * z + y);
      if (Math.min(...xs) < 0 || Math.min(...ys) < 0 || Math.max(...xs) + NODE_W * z > el.clientWidth || Math.max(...ys) + NODE_H * z > el.clientHeight) fit(nodes);
    },
  }));

  const chosen = group.length ? group : pick && "node" in pick ? [pick.node] : [];
  const choose = (ids: number[]) => (ids.length === 1 ? onPick({ node: ids[0] }) : onMark(ids));
  const toggle = (id: number) => choose(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);

  const join = (a: Plug, b: Plug) => {
    if (a.out === b.out) return;
    const [from, to] = a.out ? [a, b] : [b, a];
    onConnect([from.id, from.port, to.id, to.port]);
  };
  const tapPort = (p: Plug, held: Plug | null | undefined) => {
    if (held && held.out !== p.out) {
      join(held, p);
      setPlug(null);
    } else setPlug(held && held.id === p.id && held.port === p.port ? null : p);
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button && e.pointerType === "mouse") return;
    fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.current.size > 1) {
      // Zweiter Finger: ab jetzt wird vergrößert, nichts mehr gezogen
      hand.current = { sx: 0, sy: 0, moved: true };
      setMoving(null);
      setBand(null);
      setTip(null);
      return;
    }
    const el = e.target as HTMLElement;
    if (el.closest("[data-tools]")) return void fingers.current.delete(e.pointerId);
    const port = el.closest<HTMLElement>("[data-port]");
    const card = el.closest<HTMLElement>("[data-node]");
    const node = card ? r.nodes.find((n) => n.id === Number(card.dataset.node)) : undefined;
    const multi = can && (many || e.shiftKey || e.ctrlKey || e.metaKey);
    hand.current = { sx: e.clientX, sy: e.clientY, moved: false, node: port ? undefined : node, multi };
    if (node) hand.current.ids = chosen.includes(node.id) ? chosen : multi ? [...chosen, node.id] : [node.id];
    if (port && node && can) {
      hand.current.plug = { id: node.id, port: Number(port.dataset.port), out: port.dataset.side === "out" };
      hand.current.old = plug;
    }
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const h = hand.current;
    const old = fingers.current.get(e.pointerId);
    if (!h || !old) return;
    if (fingers.current.size === 2) {
      const before = [...fingers.current.values()];
      fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
      const after = [...fingers.current.values()];
      const gap = (l: [number, number][]) => Math.max(20, Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]));
      const mid = (l: [number, number][]) => [(l[0][0] + l[1][0]) / 2, (l[0][1] + l[1][1]) / 2];
      const b = box.current!.getBoundingClientRect();
      const [[ax, ay], [bx, by]] = [mid(before), mid(after)];
      setView({ ...live.current, x: live.current.x + bx - ax, y: live.current.y + by - ay });
      zoomAt(gap(after) / gap(before), bx - b.left, by - b.top);
      return;
    }
    if (!h.moved) {
      if (Math.hypot(e.clientX - h.sx, e.clientY - h.sy) < DRAG) return;
      h.moved = true;
      // Erst jetzt festhalten, damit ein einfacher Klick beim Kabel ankommt
      box.current!.setPointerCapture(e.pointerId);
      if (h.plug) setPlug(h.plug);
      else if (h.node && can && h.ids!.some((id) => !chosen.includes(id))) choose(h.ids!);
    }
    fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (h.plug) setTip(world(e.clientX, e.clientY));
    else if (h.node && can) {
      const z = live.current.z;
      const ids = h.ids!.filter((id) => r.nodes.some((n) => n.id === id));
      if (!ids.length) return;
      const [dx, dy] = dwShift(r, ids, (e.clientX - h.sx) / z, (e.clientY - h.sy) / z);
      setMoving({ ids, dx, dy });
    } else if (h.multi) setBand([...world(h.sx, h.sy), ...world(e.clientX, e.clientY)]);
    else setView({ ...live.current, x: live.current.x + e.clientX - old[0], y: live.current.y + e.clientY - old[1] });
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const h = hand.current;
    fingers.current.delete(e.pointerId);
    if (!h || fingers.current.size) return;
    hand.current = null;
    if (h.plug) {
      if (h.moved) {
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const card = el?.closest<HTMLElement>("[data-node]");
        const target = card && r.nodes.find((n) => n.id === Number(card.dataset.node));
        let port = el?.closest<HTMLElement>("[data-port]") ?? null;
        // Auf dem Modul losgelassen, aber neben dem Anschluss: der nächste passende zählt
        if (!port && card) {
          const y = (x: HTMLElement) => Math.abs(x.getBoundingClientRect().top + 10 - e.clientY);
          port = [...card.querySelectorAll<HTMLElement>(`[data-side=${h.plug.out ? "in" : "out"}]`)].sort((a, b) => y(a) - y(b))[0] ?? null;
        }
        if (target && port) join(h.plug, { id: target.id, port: Number(port.dataset.port), out: port.dataset.side === "out" });
        setPlug(null);
      } else tapPort(h.plug, h.old);
      setTip(null);
    } else if (h.moved) {
      if (moving && (moving.dx || moving.dy)) onMove(moving.ids, moving.dx, moving.dy);
      if (band) {
        const [x0, x1] = [Math.min(band[0], band[2]), Math.max(band[0], band[2])];
        const [y0, y1] = [Math.min(band[1], band[3]), Math.max(band[1], band[3])];
        const hit = r.nodes.filter((n) => n.x < x1 && n.x + NODE_W > x0 && n.y < y1 && n.y + NODE_H > y0).map((n) => n.id);
        choose([...new Set([...chosen, ...hit])]);
      }
      setMoving(null);
      setBand(null);
    } else if (h.node && h.multi) toggle(h.node.id);
    else if (h.node) choose([h.node.id]);
    else if (!(e.target as Element).closest("[data-cable]")) {
      if (!h.multi) choose([]);
      setPlug(null);
    }
  };
  const cancel = (e: PointerEvent<HTMLDivElement>) => {
    fingers.current.delete(e.pointerId);
    hand.current = null;
    setMoving(null);
    setBand(null);
    setTip(null);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.key === "Delete" || e.key === "Backspace") && pick && can) {
      e.preventDefault();
      onRemove(pick);
    }
    if (e.key === "Escape" && plug) {
      e.stopPropagation();
      setPlug(null);
    }
    if (e.key === "Escape" && !plug && (group.length || many)) {
      e.stopPropagation();
      if (group.length) choose([]);
      setMany(false);
    }
    if (e.key.toLowerCase() === "a" && (e.ctrlKey || e.metaKey) && can) {
      e.preventDefault();
      choose(r.nodes.map((n) => n.id));
    }
    if (e.key.toLowerCase() === "c" && (e.ctrlKey || e.metaKey) && can && chosen.length) {
      e.preventDefault();
      clip.current = chosen;
    }
    if (e.key.toLowerCase() === "v" && (e.ctrlKey || e.metaKey) && can) {
      const ids = clip.current.filter((id) => r.nodes.some((n) => n.id === id));
      e.preventDefault();
      if (ids.length) onCopy(ids);
    }
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (chosen.length && way && can) {
      e.preventDefault();
      const [dx, dy] = dwShift(r, chosen, way[0] * DW_AREA.grid, way[1] * DW_AREA.grid);
      if (dx || dy) onMove(chosen, dx, dy);
    }
  };

  const nodes = r.nodes.map((n) => (moving?.ids.includes(n.id) ? { ...n, x: n.x + moving.dx, y: n.y + moving.dy } : n));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const free = plug && tip && byId.get(plug.id);
  const cell = DW_AREA.grid * view.z;
  const area = dwArea(r);
  return (
    <div
      ref={box} className={classes.canvas} data-plug={plug ? (plug.out ? "in" : "out") : undefined} role="group" aria-label={t("Work area")}
      // Klick auf Kabel oder Modul holt den Tastaturfokus hierher, sonst käme Entf nicht an
      tabIndex={-1}
      style={{ backgroundPosition: `${view.x}px ${view.y}px`, backgroundSize: `${cell}px ${cell}px` }}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={cancel} onKeyDown={onKeyDown}
    >
      <div className={classes.floor} style={{ left: view.x, top: view.y, width: area.w * view.z, height: area.h * view.z, backgroundSize: `${cell}px ${cell}px` }} />
      <div className={classes.world} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})` }}>
        <svg className={classes.cables} width={area.w} height={area.h}>
          {r.cables.map((c, i) => {
            const f = flow.cables[i];
            const a = portAt(byId.get(c[0])!, c[1], true);
            const b = portAt(byId.get(c[2])!, c[3], false);
            const d = curve(a, b);
            // Auf kurzen Kabeln wäre die Beschriftung über den Modulen
            const on = !!pick && "cable" in pick && same(pick.cable, c);
            const color = f.wrong ? "#ff6b6b" : f.key < 0 ? "#868e96" : fileOf(f.key).color;
            return (
              <g key={c.join("-")} data-cable={c.join("-")} data-on={on || undefined} onClick={() => onPick(on ? null : { cable: c })}>
                <path d={d} className={classes.touch} />
                <path d={d} className={classes.cable} stroke={color} />
                {f.mb > 0 && <path d={d} className={classes.dots} />}
                {(on || f.wrong || Math.hypot(b[0] - a[0], b[1] - a[1]) > 130) && <text x={(a[0] + b[0]) / 2} y={(a[1] + b[1]) / 2 - 8} className={classes.rate}>{f.wrong ? "✕" : f.mb > 0 ? `${f.mix.length > 1 ? mixIcons(f.mix) : keyIcons(f.key)} · ${big(f.mb, 1)} MB/s` : ""}</text>}
              </g>
            );
          })}
          {free && <path d={plug.out ? curve(portAt(free, plug.port, true), tip) : curve(tip, portAt(free, plug.port, false))} className={classes.loose} />}
        </svg>
        {nodes.map((n) => {
          const kind = DW_KINDS[n.k];
          const look = KINDS[kind.id];
          const f = flow.nodes[n.id];
          const Icon = look.icon;
          const file = kind.id === "down" || kind.id === "studio" ? FILES[DW_FILES[n.set].id] : null;
          const on = chosen.includes(n.id);
          const port = (i: number, out: boolean) => (
            <button
              key={`${out}${i}`} type="button" className={classes.port} data-port={i} data-side={out ? "out" : "in"} style={{ top: PORT_Y + i * PORT_GAP - 13 }} disabled={!can}
              data-held={(plug && plug.id === n.id && plug.port === i && plug.out === out) || undefined} data-bad={(kind.id === "scan" && out && i === 1) || undefined}
              aria-label={`${t(look.name)} ${n.id}: ${out ? t("Output {{n}}", { n: i + 1 }) : t("Input {{n}}", { n: i + 1 })}`}
              // Nur Tastatur, Zeiger laufen über die Fläche
              onClick={(e) => e.detail === 0 && tapPort({ id: n.id, port: i, out }, plug)}
            >
              <span>{kind.id === "studio" && !out ? FILES[DW_FILES[DW_FILES[n.set].parts![i]].id].icon : kind.id === "scan" && out && i === 1 ? "🦠" : ""}</span>
            </button>
          );
          return (
            <div key={n.id} data-node={n.id} data-kind={kind.id} data-state={f.state} data-on={on || undefined} className={classes.node} style={{ left: n.x, top: n.y, width: NODE_W, height: NODE_H, ["--kind" as string]: look.color }}>
              <button type="button" className={classes.head} onClick={(e) => e.detail === 0 && (e.shiftKey && can ? toggle(n.id) : choose([n.id]))} aria-pressed={on}>
                <Icon size={15} aria-hidden /><b>{t(look.name)}</b><span>{n.level}</span>
              </button>
              <div className={classes.body}>
                <div>{file ? <>{file.icon} {t(file.name)}</> : " "}</div>
                <div className={classes.bar} title={t("Load")}><i style={{ width: `${Math.min(100, (f.use / f.cap) * 100)}%` }} /></div>
                <div className={classes.small}>{f.state === "wrong" ? `⚠ ${t("wrong file")}` : f.state === "none" ? `⚠ ${t("no files")}` : `${big(f.use, 1)} / ${big(f.cap, 1)} MB/s`}</div>
              </div>
              {Array.from({ length: kind.ins }, (_, i) => port(i, false))}
              {Array.from({ length: kind.outs }, (_, i) => port(i, true))}
            </div>
          );
        })}
        {band && <div className={classes.band} style={{ left: Math.min(band[0], band[2]), top: Math.min(band[1], band[3]), width: Math.abs(band[2] - band[0]), height: Math.abs(band[3] - band[1]), borderWidth: 2 / view.z }} />}
      </div>
      {(many || group.length > 0) && <div className={classes.note} aria-live="polite">{group.length ? t("{{n}} modules selected, drag one to move them all", { n: group.length }) : t("Tap modules or draw a frame around them")}</div>}
      <Group gap={4} className={classes.tools} data-tools>
        {can && <ActionIcon variant={many ? "filled" : "default"} size="md" onClick={() => setMany(!many)} aria-pressed={many} aria-label={t("Select several modules")} title={t("Select several modules (or hold Shift)")}><IconMarquee2 size={16} /></ActionIcon>}
        <ActionIcon variant="default" size="md" onClick={() => zoomMid(1 / 1.25)} aria-label={t("Zoom out")}><IconMinus size={16} /></ActionIcon>
        <ActionIcon variant="default" size="md" onClick={() => zoomMid(1.25)} aria-label={t("Zoom in")}><IconPlus size={16} /></ActionIcon>
        <ActionIcon variant="default" size="md" onClick={() => fit(r.nodes)} aria-label={t("Show everything")}><IconFocusCentered size={16} /></ActionIcon>
      </Group>
    </div>
  );
}
