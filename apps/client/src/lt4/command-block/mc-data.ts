// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Befehlsbaum und IDs je Minecraft-Version. Die JSON-Dateien erzeugt
 * scripts/lt4-minecraft-data.mjs; geladen werden sie erst, wenn ein
 * Befehlsblock-Editor auf der Seite steht.
 */
import { MC_COMMAND_VERSIONS, type McCommandVersion } from "@docmost/editor-ext";

export type ArgOpts = {
  players?: 1;
  single?: 1;
  min?: number;
  max?: number;
  reg?: string;
  sug?: string[];
};
export type CmdNode = {
  /** Kinder */
  c?: Record<string, CmdNode>;
  /** Argumenttyp (fehlt bei festen Wörtern) */
  p?: string;
  o?: ArgOpts;
  /** Befehl darf hier enden */
  x?: 1;
  /** Weiter bei diesem Befehl ("" = Anfang) */
  r?: string;
};
type IdFile = {
  versions: string[];
  ids: Record<string, Record<string, string>>;
  props: string[];
  states: Record<string, number[]>;
};

export type BlockProps = Record<string, string[]>;

export class McData {
  readonly bit: number;
  private index: number;
  private masks = new Map<string, Map<string, number>>();
  private lists = new Map<string, string[]>();
  constructor(
    readonly version: McCommandVersion,
    readonly root: CmdNode,
    private file: IdFile,
  ) {
    this.index = Math.max(0, file.versions.indexOf(version));
    this.bit = 1 << this.index;
  }

  /** Ist die gewählte Version mindestens v? (v muss in der Liste stehen) */
  since(v: McCommandVersion): boolean {
    return this.index <= MC_COMMAND_VERSIONS.indexOf(v);
  }

  private reg(reg: string): Map<string, number> {
    let m = this.masks.get(reg);
    if (!m) {
      m = new Map();
      for (const [mask, ids] of Object.entries(this.file.ids[reg] ?? {})) {
        for (const id of ids.split(" ")) m.set(id, Number(mask));
      }
      this.masks.set(reg, m);
    }
    return m;
  }

  /** Alle IDs der Version (ohne "minecraft:"), sortiert */
  list(reg: string): string[] {
    let l = this.lists.get(reg);
    if (!l) {
      l = [...this.reg(reg)].filter(([, m]) => m & this.bit).map(([id]) => id).sort();
      this.lists.set(reg, l);
    }
    return l;
  }

  has(reg: string, id: string): boolean {
    return ((this.reg(reg).get(id) ?? 0) & this.bit) !== 0;
  }

  /** Versionen, in denen es die ID gibt (neueste zuerst) */
  versionsOf(reg: string, id: string): string[] {
    const m = this.reg(reg).get(id) ?? 0;
    return this.file.versions.filter((_, i) => m & (1 << i));
  }

  /** Zustände eines Blocks, {} = keine, null = Block unbekannt */
  blockProps(id: string): BlockProps | null {
    if (!this.has("block", id)) return null;
    const list = this.file.states[id] ?? [];
    for (let i = 0; i < list.length; i += 2) {
      if (!(list[i + 1] & this.bit)) continue;
      const out: BlockProps = {};
      for (const part of this.file.props[list[i]].split(",")) {
        const eq = part.indexOf("=");
        out[part.slice(0, eq)] = part.slice(eq + 1).split("|");
      }
      return out;
    }
    return {};
  }
}

const LOADERS: Record<McCommandVersion, () => Promise<{ default: unknown }>> = {
  "26.4": () => import("./mc-json/commands-26.4.json"),
  "26.3": () => import("./mc-json/commands-26.3.json"),
  "26.2": () => import("./mc-json/commands-26.2.json"),
  "26.1": () => import("./mc-json/commands-26.1.json"),
  "1.21.11": () => import("./mc-json/commands-1.21.11.json"),
  "1.21.8": () => import("./mc-json/commands-1.21.8.json"),
  "1.21.4": () => import("./mc-json/commands-1.21.4.json"),
  "1.21.1": () => import("./mc-json/commands-1.21.1.json"),
  "1.20.6": () => import("./mc-json/commands-1.20.6.json"),
  "1.20.4": () => import("./mc-json/commands-1.20.4.json"),
  "1.20.1": () => import("./mc-json/commands-1.20.1.json"),
};

const cache = new Map<McCommandVersion, Promise<McData>>();

export function loadMcData(version: McCommandVersion): Promise<McData> {
  let p = cache.get(version);
  if (!p) {
    p = Promise.all([LOADERS[version](), import("./mc-json/ids.json")]).then(
      ([tree, ids]) => new McData(version, tree.default as CmdNode, ids.default as unknown as IdFile),
    );
    // Fehlgeschlagenes Laden (offline) später erneut versuchen
    p.catch(() => cache.delete(version));
    cache.set(version, p);
  }
  return p;
}
