// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** Umbrechen, Export und kleine Rechenhilfen für den Befehlsblock-Editor. */
import { createMcEntry, mcFlatten, type McCommandEntry } from "@docmost/editor-ext";
import type { McData } from "./mc-data";
import { analyzeCommand } from "./mc-parser";

/** Klammern bis zu dieser Länge bleiben in einer Zeile */
const INLINE_MAX = 44;
/** Kurze Befehle nicht zerlegen */
const SHORT_COMMAND = 60;

/** Befehl lesbar umbrechen. mcFlatten() macht das wieder rückgängig. */
export function formatCommand(raw: string, data: McData): string {
  const flat = mcFlatten(raw);
  if (flat.length <= SHORT_COMMAND) return flat;
  const { tokens } = analyzeCommand(flat, data);
  // Klammerpaare suchen und entscheiden, welche aufgeklappt werden
  const stack: number[] = [];
  const opened = new Map<number, number>();
  tokens.forEach((t, i) => {
    if (t.k !== "bracket") return;
    if ("{[(".includes(flat[t.s])) stack.push(i);
    else {
      const o = stack.pop();
      if (o !== undefined && t.s - tokens[o].s > INLINE_MAX) opened.set(o, i);
    }
  });
  const closes = new Set(opened.values());
  const breaks = new Map<number, { indent: number; skip: number }>(); // Stelle -> Umbruch davor
  let depth = 0;
  let base = 0;
  const expanded: boolean[] = [];
  const spacesAt = (p: number) => /^ */.exec(flat.slice(p))![0].length;
  tokens.forEach((t, i) => {
    if (t.br) {
      base = 1;
      breaks.set(t.s - 1, { indent: 1, skip: 1 });
    } else if (t.k === "bracket" && "{[(".includes(flat[t.s])) {
      const big = opened.has(i);
      expanded.push(big);
      if (big) {
        depth++;
        breaks.set(t.e, { indent: base + depth, skip: spacesAt(t.e) });
      }
    } else if (t.k === "bracket") {
      expanded.pop();
      if (closes.has(i)) {
        depth--;
        breaks.set(t.s, { indent: base + depth, skip: 0 });
      }
    } else if (t.k === "comma" && expanded[expanded.length - 1]) {
      breaks.set(t.e, { indent: base + depth, skip: spacesAt(t.e) });
    }
  });
  let out = "";
  for (let p = 0; p <= flat.length; ) {
    const b = breaks.get(p);
    if (b) {
      out = out.replace(/ +$/, "") + `\n${"  ".repeat(b.indent)}`;
      p += b.skip;
      breaks.delete(p - b.skip);
      if (b.skip) continue;
    }
    if (p < flat.length) out += flat[p];
    p++;
  }
  // Sicherheitsnetz: lieber nicht umbrechen als den Befehl verändern
  const norm = (s: string) => s.replace(/ +/g, "");
  return norm(mcFlatten(out)) === norm(flat) ? out : flat;
}

/* ------------------------------------------------------------------ Export */

const noSlash = (c: string) => mcFlatten(c).replace(/^\//, "");
const nbtString = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
const BLOCK_ID = { impulse: "command_block", chain: "chain_command_block", repeat: "repeating_command_block" } as const;

export function toMcFunction(title: string, entries: McCommandEntry[]): string {
  const lines = title.trim() ? [`# ${title.trim()}`, ""] : [];
  for (const e of entries) {
    const cmd = noSlash(e.command);
    if (!cmd) continue;
    if (e.note.trim()) lines.push(`# ${e.note.trim().replace(/\s*\n\s*/g, " ")}`);
    lines.push(cmd);
  }
  return lines.join("\n") + "\n";
}

export type Facing = "east" | "west" | "south" | "north" | "up";
const STEP: Record<Facing, [number, number, number]> = {
  east: [1, 0, 0],
  west: [-1, 0, 0],
  south: [0, 0, 1],
  north: [0, 0, -1],
  up: [0, 1, 0],
};

/** Ein /setblock je Befehlsblock, als fertige Kette in eine Richtung */
export function toSetblocks(entries: McCommandEntry[], facing: Facing): string[] {
  const [dx, dy, dz] = STEP[facing];
  const rel = (n: number) => (n ? `~${n}` : "~");
  return entries.map((e, i) => {
    // Ein Block Abstand, damit man nicht in der Kette steht
    const n = i + 1;
    return (
      `setblock ${rel(dx * n)} ${rel(dy * n)} ${rel(dz * n)} ${BLOCK_ID[e.kind]}[facing=${facing},conditional=${e.conditional}]` +
      `{Command:${nbtString(noSlash(e.command))},auto:${e.auto ? 1 : 0}b} replace`
    );
  });
}

/** /give für einen fertig ausgefüllten Befehlsblock */
export function toGive(e: McCommandEntry, data: McData): string {
  const nbt = `Command:${nbtString(noSlash(e.command))},auto:${e.auto ? 1 : 0}b`;
  if (data.since("1.20.6")) {
    const state = e.conditional ? 'block_state={conditional:"true"},' : "";
    return `give @s ${BLOCK_ID[e.kind]}[${state}block_entity_data={id:"minecraft:command_block",${nbt}}]`;
  }
  const state = e.conditional ? ',BlockStateTag:{conditional:"true"}' : "";
  return `give @s ${BLOCK_ID[e.kind]}{BlockEntityTag:{${nbt}}${state}}`;
}

/** Zeilen (auch .mcfunction) als Befehlsblöcke: erster Impuls, dann Kette */
export function importCommands(text: string, continueChain = false): McCommandEntry[] {
  const out: McCommandEntry[] = [];
  let note: string[] = [];
  for (const line of text.replace(/\r\n?/g, "\n").replace(/\\\n\s*/g, "").split("\n")) {
    const l = line.trim();
    if (!l) continue;
    if (l.startsWith("#")) {
      note.push(l.replace(/^#+\s*/, ""));
      continue;
    }
    out.push(createMcEntry({ kind: out.length || continueChain ? "chain" : "impulse", command: l, note: note.join(" ") }));
    note = [];
  }
  return out;
}

/* ------------------------------------------------------------- Rechenhilfen */

export type Pos = [number, number, number];

export function parsePos(s: string): Pos | null {
  const m = s.trim().split(/[\s,;/]+/).map(Number);
  return m.length === 3 && s.trim() && m.every((n) => Number.isFinite(n)) ? [Math.floor(m[0]), Math.floor(m[1]), Math.floor(m[2])] : null;
}

/** Selektor-Angaben für den Quader zwischen zwei Eckblöcken (beide zählen mit) */
export function areaSelector(a: Pos, b: Pos): string {
  const min = a.map((v, i) => Math.min(v, b[i]));
  const size = a.map((v, i) => Math.abs(v - b[i]));
  return `x=${min[0]},y=${min[1]},z=${min[2]},dx=${size[0]},dy=${size[1]},dz=${size[2]}`;
}

export function hexToInt(hex: string): number | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  return m ? parseInt(m[1], 16) : null;
}

const round = (n: number) => String(Math.round(n * 10000) / 10000 || 0);
export function degToRad(deg: number): string {
  return `${round((deg * Math.PI) / 180)}f`;
}
/** Drehung um eine Achse als Quaternion [x,y,z,w] (für Display-Entities) */
export function axisQuaternion(axis: "x" | "y" | "z", deg: number): string {
  const h = (deg * Math.PI) / 360;
  const v = ["x", "y", "z"].map((a) => (a === axis ? round(Math.sin(h)) : "0"));
  return `[${[...v, round(Math.cos(h))].map((n) => `${n}f`).join(",")}]`;
}
