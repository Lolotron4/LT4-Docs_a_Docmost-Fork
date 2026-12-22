// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Prüft Minecraft-Befehle anhand des Befehlsbaums der gewählten Version und
 * liefert Farb-Abschnitte, Fehler/Hinweise und Vorschläge. Ein Durchlauf für
 * alles: Endet der Text mitten in einem Wert, meldet die lesende Stelle, was
 * dort möglich wäre (so entstehen die Vorschläge am Cursor).
 */
import { mcFlattenMap } from "@docmost/editor-ext";
import type { ArgOpts, CmdNode, McData } from "./mc-data";
import {
  blockEntitySchema,
  componentsSchema,
  entitySchema,
  itemTagSchema,
  PARTICLE_OPTIONS,
  resolveSchema,
  TEXT_COLORS,
  textSchema,
  type Schema,
  type SchemaRef,
} from "./nbt-schemas";

export type TokenKind =
  | "command" | "literal" | "selector" | "id" | "number" | "string" | "key" | "bool" | "name" | "op" | "bracket" | "comma" | "text" | "error";
export type Token = {
  s: number;
  e: number;
  k: TokenKind;
  /** Klammertiefe (für Farben und Umbruch) */
  d?: number;
  /** Unterbefehl von /execute: hier darf umgebrochen werden */
  br?: boolean;
};
export type Issue = {
  s: number;
  e: number;
  level: "error" | "warn";
  key: string;
  params?: Record<string, string | number>;
};
export type Suggestion = { value: string; kind: "literal" | "id" | "selector" | "key" | "value" };
export type Hint = { name: string; p: string; o?: ArgOpts };
export type Analysis = { text: string; tokens: Token[]; issues: Issue[]; complete: boolean };
export type Completion = { from: number; items: Suggestion[]; hints: Hint[] };

class Fail extends Error {
  constructor(
    readonly s: number,
    readonly e: number,
    readonly key: string,
    readonly params?: Record<string, string | number>,
  ) {
    super(key);
  }
}

type SugRecord = { from: number; get: () => string[]; kind: Suggestion["kind"] };

/** Registries, die fest im Spiel stehen: Unbekanntes ist dort sicher falsch */
const FIXED = new Set(["item", "block", "entity_type", "mob_effect", "attribute", "particle_type", "data_component_type", "data_component_predicate_type"]);

class Reader {
  pos = 0;
  tokens: Token[] = [];
  issues: Issue[] = [];
  sugs: SugRecord[] = [];
  hints: Hint[] = [];
  /** Zuletzt gelesene Entity-/Block-/Item-ID (für passende NBT-Vorschläge) */
  lastId = "";
  constructor(
    readonly text: string,
    readonly data: McData,
  ) {}

  get end() {
    return this.pos >= this.text.length;
  }
  peek(o = 0) {
    return this.text[this.pos + o] ?? "";
  }
  tok(s: number, k: TokenKind, d?: number) {
    if (this.pos > s) this.tokens.push({ s, e: this.pos, k, ...(d !== undefined ? { d } : {}) });
  }
  warn(s: number, e: number, key: string, params?: Issue["params"]) {
    this.issues.push({ s, e, level: "warn", key, params });
  }
  error(s: number, e: number, key: string, params?: Issue["params"]) {
    this.issues.push({ s, e, level: "error", key, params });
  }
  fail(s: number, key: string, params?: Issue["params"], e = this.wordEnd(s)): never {
    throw new Fail(s, Math.max(e, s), key, params);
  }
  wordEnd(s: number) {
    let e = s;
    while (e < this.text.length && this.text[e] !== " ") e++;
    return e;
  }
  read(re: RegExp): string {
    const s = this.pos;
    while (!this.end && re.test(this.text[this.pos])) this.pos++;
    return this.text.slice(s, this.pos);
  }
  /** Vorschläge anmelden, wenn der Text im gerade gelesenen Wert endet */
  sug(from: number, get: () => string[], kind: Suggestion["kind"] = "value") {
    if (this.end) this.sugs.push({ from, get, kind });
  }
  ws() {
    this.read(/ /);
  }
  mark() {
    return { pos: this.pos, t: this.tokens.length, i: this.issues.length, lastId: this.lastId };
  }
  reset(m: ReturnType<Reader["mark"]>) {
    this.pos = m.pos;
    this.tokens.length = m.t;
    this.issues.length = m.i;
    this.lastId = m.lastId;
  }
}

/* ------------------------------------------------------------- Ähnlichkeit */

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, row[j]);
    }
    if (best > max) return max + 1;
    prev = row;
  }
  return prev[b.length];
}

export function closest(word: string, options: string[]): string | null {
  const w = squash(word);
  if (!w) return null;
  const max = w.length <= 4 ? 1 : w.length <= 8 ? 2 : 3;
  let best: string | null = null;
  let score = max + 1;
  for (const o of options) {
    const d = distance(w, squash(o), Math.min(max, score));
    if (d < score) {
      score = d;
      best = o;
      if (!d) break;
    }
  }
  return best;
}

/** Fehler mit "Meintest du …?", wenn etwas Ähnliches existiert */
function unknown(r: Reader, s: number, word: string, options: string[], key: string, params: Issue["params"] = {}, e?: number): never {
  const near = closest(word, options);
  if (near) r.fail(s, `${key} Did you mean "{{near}}"?`, { ...params, value: word, near }, e);
  r.fail(s, key, { ...params, value: word }, e);
}

/* ------------------------------------------------------------------ Zahlen */

function num(r: Reader, o: ArgOpts = {}, int = false, kind: TokenKind = "number"): number {
  const s = r.pos;
  const w = r.read(/[-+0-9.eE]/);
  if (!w || !/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(w)) {
    r.fail(s, int ? "Expected a whole number" : "Expected a number");
  }
  if (int && !/^-?\d+$/.test(w)) r.fail(s, "Expected a whole number");
  const n = Number(w);
  if (int && (n > 2147483647 || n < -2147483648)) r.fail(s, "This number is too large");
  if (o.min !== undefined && n < o.min) r.fail(s, "The number must be at least {{min}}", { min: o.min });
  if (o.max !== undefined && n > o.max) r.fail(s, "The number must be at most {{max}}", { max: o.max });
  r.tok(s, kind);
  return n;
}

function range(r: Reader, int: boolean) {
  const s = r.pos;
  const w = r.read(/[-+0-9.]/);
  const m = /^(-?\d+(?:\.\d+)?|-?\.\d+)?(\.\.)?(-?\d+(?:\.\d+)?|-?\.\d+)?$/.exec(w);
  if (!w || !m || (!m[1] && !m[3]) || (m[3] && !m[2])) r.fail(s, "Expected a range such as 5, 1..5, ..5 or 1..", {}, r.pos);
  if (int && /\d?\.\d/.test(w.replace("..", " "))) r.fail(s, "Only whole numbers are allowed in this range", {}, r.pos);
  if (m[1] && m[3] && Number(m[1]) > Number(m[3])) r.fail(s, "In a range the smaller number comes first", {}, r.pos);
  r.tok(s, "number");
}

function coords(r: Reader, n: number, opts: { local?: boolean; int?: boolean } = {}) {
  const start = r.pos;
  let caret = 0;
  for (let i = 0; i < n; i++) {
    if (i) {
      if (r.end) r.fail(start, "Expected {{n}} coordinates", { n }, r.pos);
      if (r.peek() !== " ") r.fail(r.pos, "Expected a space");
      r.pos++;
    }
    const s = r.pos;
    const rest = n - i;
    if (r.end) {
      r.sug(s, () => [Array(rest).fill("~").join(" "), "~", ...(opts.local && !(i && !caret) ? [Array(rest).fill("^").join(" ")] : [])], "value");
      r.fail(start, "Expected {{n}} coordinates", { n }, r.pos);
    }
    const c = r.peek();
    if (c === "~" || c === "^") {
      if (c === "^") {
        if (!opts.local) r.fail(s, "^ is not allowed here");
        caret++;
      }
      r.pos++;
      if (!r.end && r.peek() !== " ") num(r, {}, false);
      r.tokens = r.tokens.filter((t) => t.s < s);
      r.tok(s, "number");
    } else {
      const m = r.mark();
      const v = num(r, {}, false);
      if (opts.int && !Number.isInteger(v)) {
        r.reset(m);
        r.fail(s, "Block coordinates must be whole numbers");
      }
    }
  }
  if (caret && caret !== n) r.fail(start, "^ cannot be mixed with ~ or normal coordinates", {}, r.pos);
}

/* --------------------------------------------------------------------- IDs */

const withNs = (id: string) => (id.includes(":") ? id : `minecraft:${id}`);
const bare = (id: string) => id.replace(/^minecraft:/, "");

function checkId(r: Reader, reg: string, id: string, s: number) {
  const full = withNs(id);
  if (!full.startsWith("minecraft:")) return; // Mods, Plugins, Datenpakete
  const short = bare(full);
  const d = r.data;
  const known = d.list(reg);
  if (!known.length || d.has(reg, short)) return;
  if (reg === "advancement" && short.startsWith("recipes/")) return;
  const hard = FIXED.has(reg);
  const other = d.versionsOf(reg, short);
  let key: string;
  let params: Record<string, string>;
  const near = closest(short, known);
  if (other.length) {
    params = { value: short, version: d.version, versions: other.length > 3 ? `${other[other.length - 1]} – ${other[0]}` : other.join(", ") };
    key = '"{{value}}" does not exist in Minecraft {{version}} (only in {{versions}}).';
  } else {
    params = { value: short, version: d.version };
    key = hard ? '"{{value}}" does not exist in Minecraft {{version}}.' : '"{{value}}" is not part of Minecraft {{version}}. It only works with a data pack.';
  }
  if (near) {
    key += ' Did you mean "{{near}}"?';
    params.near = near;
  }
  r[hard ? "error" : "warn"](s, r.pos, key, params);
}

/** ID lesen; reg = Registry für Vorschläge und Prüfung, tag = "#…" erlaubt */
function id(r: Reader, reg?: string, opts: { tag?: boolean; extra?: string[] } = {}): string {
  const s = r.pos;
  let tagged = false;
  if (r.peek() === "#") {
    if (!opts.tag) r.fail(s, "Tags (#…) are not allowed here");
    r.pos++;
    tagged = true;
  }
  const from = r.pos;
  const word = r.read(/[0-9A-Za-z_\-./:]/);
  const list = tagged ? (reg ? `tag/${reg}` : undefined) : reg;
  if (list) r.sug(from, () => r.data.list(list), "id");
  if (!tagged && opts.tag && reg && r.pos === from && r.data.list(`tag/${reg}`).length) r.sug(s, () => ["#"], "id");
  if (opts.extra) r.sug(s, () => opts.extra!, "value");
  if (!word) r.fail(s, "Expected an ID such as minecraft:stone");
  if (/[A-Z]/.test(word)) r.fail(s, "IDs are always written in lower case");
  if (word.split(":").length > 2) r.fail(s, "An ID can only contain one colon");
  r.tok(s, "id");
  if (list) checkId(r, list, word, from);
  return tagged ? `#${word}` : word;
}

function oneOf(r: Reader, options: string[], kind: TokenKind = "literal", re = /[^ ]/, key = '"{{value}}" is not possible here.'): string {
  const s = r.pos;
  const w = r.read(re);
  r.sug(s, () => options);
  if (!options.includes(w)) {
    if (!w) r.fail(s, "Something is missing here", {}, r.pos);
    unknown(r, s, w, options, key, {}, r.pos);
  }
  r.tok(s, kind);
  return w;
}

/* --------------------------------------------------------------- Zeichenketten */

const BARE = /[A-Za-z0-9_\-.+]/;

function quoted(r: Reader, snbt = false, kind: TokenKind = "string"): string {
  const s = r.pos;
  const q = r.peek();
  r.pos++;
  let out = "";
  while (!r.end && r.peek() !== q) {
    if (r.peek() === "\\") {
      const n = r.peek(1);
      const modern = r.data.since("1.21.8");
      if (n && n !== "\\" && n !== q && !(snbt && (modern ? /[bfnrstuxUN'"]/.test(n) : false))) {
        r.error(r.pos, r.pos + 2, 'The escape "{{value}}" is not allowed here', { value: `\\${n}` });
      }
      out += n;
      r.pos += 2;
      continue;
    }
    out += r.peek();
    r.pos++;
  }
  if (r.pos > r.text.length) r.pos = r.text.length;
  if (r.end) {
    r.tok(s, kind);
    r.fail(s, "The closing quotation mark is missing", {}, r.pos);
  }
  r.pos++;
  r.tok(s, kind);
  return out;
}

/** "Text" in Anführungszeichen oder ein einfaches Wort */
function stringArg(r: Reader, kind: TokenKind = "string"): string {
  if (r.peek() === '"' || r.peek() === "'") return quoted(r, false, kind);
  const s = r.pos;
  const w = r.read(BARE);
  if (!w) r.fail(s, r.end ? "Something is missing here" : "This needs quotation marks");
  r.tok(s, kind);
  return w;
}

/* -------------------------------------------------------------------- NBT */

function open(r: Reader, ch: string, depth: number) {
  const s = r.pos;
  if (r.peek() !== ch) r.fail(s, 'Expected "{{value}}"', { value: ch }, s + 1);
  r.pos++;
  r.tok(s, "bracket", depth);
}
function close(r: Reader, ch: string, depth: number, from: number) {
  if (r.end) r.fail(from, 'The closing "{{value}}" is missing', { value: ch }, from + 1);
  const s = r.pos;
  if (r.peek() !== ch) r.fail(s, 'Expected "{{value}}"', { value: `, ${ch}` }, s + 1);
  r.pos++;
  r.tok(s, "bracket", depth);
}
function comma(r: Reader, depth: number): boolean {
  if (r.peek() !== ",") return false;
  const s = r.pos;
  r.pos++;
  r.tok(s, "comma", depth);
  return true;
}
function sign(r: Reader, ch: string) {
  const s = r.pos;
  if (r.peek() !== ch) r.fail(s, r.end ? "Something is missing here" : 'Expected "{{value}}"', { value: ch }, s + 1);
  r.pos++;
  r.tok(s, "op");
}

const NUMBER = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?[bBsSlLfFdD]?$/;
const NUMBER_NEW = /^[-+]?(0[xX][0-9a-fA-F_]+|0[bB][01_]+|\d[\d_]*)([uUsS]?[bBsSiIlL])?$|^[-+]?(\d[\d_]*\.?[\d_]*|\.\d[\d_]*)([eE][-+]?\d+)?[fFdD]?$/;

const quoteIds = (ids: string[]) => ids.map((v) => `"${v}"`);

function schemaValues(r: Reader, sc: Schema | undefined): (() => string[]) | null {
  if (!sc) return null;
  if (sc.bool) return () => ["true", "false"];
  if (sc.values) return () => quoteIds(sc.values!);
  if (sc.reg) return () => quoteIds(r.data.list(sc.reg!));
  if (sc.text) return () => ['"', '{"text":"'];
  if (sc.keys || sc.keyReg) return () => ["{"];
  if (sc.item) return () => ["["];
  return null;
}

function value(r: Reader, ref: SchemaRef | undefined, depth: number) {
  const sc = resolveSchema(ref, r.data);
  r.ws();
  const s = r.pos;
  const sugg = schemaValues(r, sc);
  if (r.end) {
    if (sugg) r.sug(s, sugg);
    r.fail(s, "A value is missing here", {}, s);
  }
  const c = r.peek();
  if (c === "{") return compound(r, sc, depth);
  if (c === "[") return listValue(r, sc, depth);
  const literal = !!sc && !sc.keys && !sc.item && !!sugg;
  if (c === '"' || c === "'") {
    let v: string;
    try {
      v = quoted(r, true);
    } catch (e) {
      if (literal || sc?.text) r.sug(s, sugg!);
      throw e;
    }
    checkString(r, sc, v, s);
    return;
  }
  const w = r.read(BARE);
  if (literal) r.sug(s, sugg!);
  if (!w) r.fail(s, "A value is missing here", {}, s + 1);
  if (r.peek() === "(" && r.data.since("1.21.8") && (w === "bool" || w === "uuid")) {
    r.tok(s, "key");
    open(r, "(", depth);
    value(r, undefined, depth + 1);
    r.ws();
    close(r, ")", depth, s);
    return;
  }
  if (w === "true" || w === "false") r.tok(s, "bool");
  else if (r.data.since("1.21.8") ? NUMBER_NEW.test(w) : NUMBER.test(w)) r.tok(s, "number");
  else {
    if (r.data.since("1.21.8") && /^[-+.0-9]/.test(w)) r.fail(s, "Text that starts with a digit needs quotation marks", {}, r.pos);
    r.tok(s, "string");
    checkString(r, sc, w, s);
  }
  if (/[:/#!?]/.test(r.peek())) r.fail(s, "This needs quotation marks", {}, r.wordEnd(s));
}

/** Bekannte Werte prüfen und auf alte Schreibweisen hinweisen */
function checkString(r: Reader, sc: Schema | undefined, v: string, s: number) {
  if (!sc) return;
  if (sc.reg && v && !v.startsWith("#") && /^[a-z0-9_\-./:]+$/.test(v)) checkId(r, sc.reg, v, s);
  if (sc.text && /^\s*[{[]/.test(v) && r.data.since("1.21.8")) {
    r.warn(s, r.pos, "Since 1.21.5 text is written directly, without quotation marks around the {…}. Otherwise the braces are shown as text.");
  }
}

function compound(r: Reader, sc: Schema | undefined, depth: number) {
  const from = r.pos;
  open(r, "{", depth);
  const seen = new Set<string>();
  const keyNames = () =>
    (sc?.keyReg ? r.data.list(sc.keyReg) : Object.keys(sc?.keys ?? {}))
      .filter((k) => !seen.has(k))
      .map((k) => (/^[A-Za-z0-9_\-.+]+$/.test(k) ? k : `"${k}"`));
  for (;;) {
    r.ws();
    if (r.peek() === "}") {
      const last = r.tokens[r.tokens.length - 1];
      if (last?.k === "comma" && !r.data.since("1.21.8")) r.error(last.s, last.e, "There is one comma too many here");
      return close(r, "}", depth, from);
    }
    const s = r.pos;
    let k: string;
    if (r.peek() === '"' || r.peek() === "'") {
      try {
        k = quoted(r, true, "key");
      } catch (e) {
        r.sug(s, () => keyNames().map((n) => (n.startsWith('"') ? n : `"${n}"`)), "key");
        throw e;
      }
    } else {
      k = r.read(BARE);
      r.sug(s, keyNames, "key");
      r.tok(s, "key");
      if (!k) {
        if (r.end) r.fail(from, 'The closing "{{value}}" is missing', { value: "}" }, from + 1);
        r.fail(s, "A name is missing here", {}, s + 1);
      }
      if (/[:]/.test(r.peek()) && /^[a-z0-9_.\-]+:/.test(r.text.slice(r.pos + 1))) {
        // minecraft:sharpness:5 ohne Anführungszeichen
        r.fail(s, 'Names with a colon need quotation marks, e.g. "minecraft:sharpness"', {}, r.pos + 1);
      }
    }
    if (seen.has(k)) r.warn(s, r.pos, '"{{value}}" appears twice', { value: k });
    seen.add(k);
    const to = sc?.renamed?.[k];
    if (to) r.warn(s, r.pos, '"{{value}}" is called "{{near}}" since 1.21.5', { value: k, near: to });
    if (sc?.keyReg) checkId(r, sc.keyReg, k, s);
    r.ws();
    if (r.end) r.fail(s, 'Expected "{{value}}"', { value: ":" }, r.pos);
    sign(r, ":");
    value(r, sc?.keys?.[k] ?? sc?.keys?.[bare(k)] ?? sc?.keyValue, depth + 1);
    r.ws();
    if (!comma(r, depth)) {
      close(r, "}", depth, from);
      return;
    }
  }
}

function listValue(r: Reader, sc: Schema | undefined, depth: number) {
  const from = r.pos;
  open(r, "[", depth);
  if (/[BIL]/.test(r.peek()) && r.peek(1) === ";") {
    const s = r.pos;
    r.pos += 2;
    r.tok(s, "op");
  }
  for (;;) {
    r.ws();
    if (r.peek() === "]") {
      const last = r.tokens[r.tokens.length - 1];
      if (last?.k === "comma" && !r.data.since("1.21.8")) r.error(last.s, last.e, "There is one comma too many here");
      return close(r, "]", depth, from);
    }
    if (r.end) {
      const g = schemaValues(r, resolveSchema(sc?.item, r.data));
      if (g) r.sug(r.pos, g);
      r.fail(from, 'The closing "{{value}}" is missing', { value: "]" }, from + 1);
    }
    value(r, sc?.item, depth + 1);
    r.ws();
    if (!comma(r, depth)) return close(r, "]", depth, from);
  }
}

function nbtPath(r: Reader) {
  const start = r.pos;
  if (r.end || r.peek() === " ") r.fail(start, "Expected an NBT path, e.g. Inventory[0].id");
  let first = true;
  while (!r.end && r.peek() !== " ") {
    const c = r.peek();
    if (c === "[") {
      const from = r.pos;
      open(r, "[", 0);
      if (r.peek() === "{") compound(r, undefined, 1);
      else if (r.peek() !== "]") num(r, {}, true);
      close(r, "]", 0, from);
    } else if (c === "{") compound(r, undefined, 0);
    else {
      if (!first) {
        if (c !== ".") r.fail(r.pos, 'Expected "{{value}}"', { value: "." }, r.pos + 1);
        r.pos++;
      }
      const s = r.pos;
      if (r.peek() === '"' || r.peek() === "'") quoted(r, false, "key");
      else if (!r.read(/[^ "'[\].{}]/)) r.fail(s, "A name is missing here", {}, s + 1);
      else r.tok(s, "key");
    }
    first = false;
  }
}

/* ---------------------------------------------------------------- Selektoren */

const GAMEMODES = ["survival", "creative", "adventure", "spectator"];
const SELECTOR_ARGS = [
  "type", "distance", "limit", "sort", "tag", "name", "scores", "team", "gamemode", "level", "nbt",
  "x", "y", "z", "dx", "dy", "dz", "x_rotation", "y_rotation", "advancements", "predicate",
];
/** dürfen mehrfach vorkommen (die übrigen nur mit "!") */
const REPEATABLE = new Set(["tag", "nbt", "predicate"]);
const NEGATABLE = new Set(["type", "name", "team", "gamemode", "tag", "nbt", "predicate"]);

function selector(r: Reader, o: ArgOpts) {
  const s = r.pos;
  r.pos++;
  const v = r.peek();
  const vars = ["@p", "@a", "@r", "@s", "@e", ...(r.data.since("1.21.1") ? ["@n"] : [])];
  r.pos += v && v !== " " ? 1 : 0;
  r.sug(s, () => vars, "selector");
  if (!vars.includes(`@${v}`)) r.fail(s, '"{{value}}" is not a valid selector (possible: {{list}})', { value: `@${v.trim()}`, list: vars.join(" ") }, r.pos);
  r.tok(s, "selector");
  let limit: number | null = v === "a" || v === "e" ? null : 1;
  let players = v === "p" || v === "a" || v === "r";
  if (r.peek() === "[") {
    const from = r.pos;
    open(r, "[", 0);
    const seen = new Map<string, boolean>();
    for (;;) {
      r.ws();
      if (r.peek() === "]") {
        close(r, "]", 0, from);
        break;
      }
      const ks = r.pos;
      const k = r.read(/[A-Za-z_]/);
      r.sug(ks, () => SELECTOR_ARGS.filter((a) => (!seen.has(a) || REPEATABLE.has(a) || seen.get(a)) && !(a === "type" && players && v !== "s") && !(v === "s" && (a === "sort" || a === "limit"))).map((a) => `${a}=`), "key");
      if (!k && r.end) r.fail(from, 'The closing "{{value}}" is missing', { value: "]" }, from + 1);
      if (!SELECTOR_ARGS.includes(k)) unknown(r, ks, k || r.peek(), SELECTOR_ARGS, 'The selector option "{{value}}" does not exist.', {}, Math.max(r.pos, ks + 1));
      r.tok(ks, "key");
      if (v === "s" && (k === "limit" || k === "sort")) r.fail(ks, '"{{value}}" cannot be used with @s', { value: k }, r.pos);
      if (k === "type" && players) r.fail(ks, '"type" can only be used with @e, @n and @s', {}, r.pos);
      r.ws();
      sign(r, "=");
      r.ws();
      const vs = r.pos;
      const neg = r.peek() === "!";
      if (neg) {
        if (!NEGATABLE.has(k)) r.fail(vs, '"!" is not possible with "{{value}}"', { value: k }, vs + 1);
        r.pos++;
        r.tok(vs, "op");
        r.ws();
      } else if (NEGATABLE.has(k)) r.sug(vs, () => ["!"]);
      if (seen.has(k) && !REPEATABLE.has(k) && !(neg && seen.get(k))) r.fail(ks, '"{{value}}" can only be used once', { value: k }, r.pos);
      seen.set(k, neg);
      const got = selectorValue(r, k);
      if (k === "limit") limit = got as number;
      if (k === "type" && !neg && bare(String(got)) === "player") players = true;
      r.ws();
      if (!comma(r, 0)) {
        close(r, "]", 0, from);
        break;
      }
    }
  }
  if (o.single && limit !== 1) {
    r.error(s, r.pos, "Only one target is allowed here. Add limit=1, e.g. {{example}}", { example: `@${v}[limit=1]` });
  }
  if (o.players && !players && v !== "s") {
    r.error(s, r.pos, "Only players are allowed here. Use @a, @p or type=player");
  }
}

function selectorValue(r: Reader, k: string): string | number | void {
  const s = r.pos;
  switch (k) {
    case "type": {
      const w = id(r, "entity_type", { tag: true });
      return w;
    }
    case "limit":
      return num(r, { min: 1 }, true);
    case "sort":
      return oneOf(r, ["nearest", "furthest", "random", "arbitrary"], "literal", /[A-Za-z_]/);
    case "gamemode":
      return oneOf(r, GAMEMODES, "literal", /[A-Za-z_]/);
    case "distance":
    case "x_rotation":
    case "y_rotation":
      return range(r, false);
    case "level":
      return range(r, true);
    case "nbt":
      return compound(r, entitySchema()(r.data), 1);
    case "predicate":
      return id(r);
    case "scores":
    case "advancements":
      return pairs(r, k);
    case "tag":
    case "team":
      r.read(BARE);
      r.tok(s, "name");
      return;
    case "name":
      if (/[\],]/.test(r.peek())) return;
      return stringArg(r, "name");
    default:
      num(r);
  }
}

/** scores={kills=1..} und advancements={story/root=true} */
function pairs(r: Reader, k: string, depth = 1) {
  const from = r.pos;
  open(r, "{", depth);
  for (;;) {
    r.ws();
    if (r.peek() === "}") return close(r, "}", depth, from);
    const s = r.pos;
    if (k === "scores") {
      if (!r.read(BARE)) r.fail(s, r.end ? 'The closing "{{value}}" is missing' : "A name is missing here", { value: "}" }, s + 1);
      r.tok(s, "name");
    } else id(r, depth === 1 ? "advancement" : undefined);
    r.ws();
    sign(r, "=");
    r.ws();
    if (k === "scores") range(r, true);
    else if (r.peek() === "{" && depth === 1) pairs(r, k, 2);
    else oneOf(r, ["true", "false"], "bool", /[a-z]/);
    r.ws();
    if (!comma(r, depth)) return close(r, "}", depth, from);
  }
}

function entity(r: Reader, o: ArgOpts) {
  const s = r.pos;
  if (r.end) {
    r.sug(s, () => ["@p", "@a", "@r", "@s", ...(o.players ? [] : ["@e"]), ...(!o.players && r.data.since("1.21.1") ? ["@n"] : [])], "selector");
    r.fail(s, "A target is missing here (player name or selector such as @a)", {}, s);
  }
  if (r.peek() === "@") return selector(r, o);
  const w = r.read(/[^ ]/);
  if (!/^[A-Za-z0-9_\-.+*]+$/.test(w)) r.fail(s, "This is not a valid player name or selector", {}, r.pos);
  r.tok(s, "name");
}

/* ------------------------------------------------------------ Items & Blöcke */

/** Häufig gebraucht: stehen in den Vorschlägen oben */
const COMMON_COMPONENTS = [
  "custom_name", "enchantments", "lore", "unbreakable", "attribute_modifiers", "custom_data", "custom_model_data", "item_model",
  "dyed_color", "potion_contents", "damage", "max_damage", "max_stack_size", "enchantment_glint_override", "tooltip_display",
];

function components(r: Reader, predicate: boolean) {
  const from = r.pos;
  const modern = r.data.since("1.20.6");
  if (!modern) r.fail(from, "Item components in […] only exist since 1.20.5. Before that use {…}", {}, r.text.length);
  open(r, "[", 0);
  const seen = new Set<string>();
  const all = componentsSchema(r.data);
  for (;;) {
    r.ws();
    if (r.peek() === "]") return close(r, "]", 0, from);
    const s = r.pos;
    let neg = false;
    if (r.peek() === "!") {
      neg = true;
      r.pos++;
      r.tok(s, "op");
    }
    const ks = r.pos;
    const list = () => [
      ...[...COMMON_COMPONENTS, ...r.data.list("data_component_type")].filter((c) => !seen.has(c) && r.data.has("data_component_type", c)).map((c) => (neg ? c : `${c}=`)),
      ...(predicate ? ["count=", ...r.data.list("data_component_predicate_type").map((c) => `${c}~`)] : []),
    ];
    const word = r.read(/[0-9A-Za-z_\-./:]/);
    r.sug(ks, list, "key");
    if (!word) {
      if (r.end) r.fail(from, 'The closing "{{value}}" is missing', { value: "]" }, from + 1);
      r.fail(ks, "The name of an item component is missing here", {}, ks + 1);
    }
    r.tok(ks, "key");
    const name = bare(word);
    r.ws();
    const op = r.peek();
    if (predicate && (name === "count" || op === "~")) {
      if (op !== "~" && op !== "=") r.fail(ks, 'Expected "{{value}}"', { value: "=" }, r.pos);
      if (name !== "count") checkId(r, "data_component_predicate_type", word, ks);
      sign(r, op);
      value(r, undefined, 1);
    } else {
      checkId(r, "data_component_type", word, ks);
      if (!neg && seen.has(name) && !predicate) r.fail(ks, '"{{value}}" appears twice', { value: name }, r.pos);
      seen.add(name);
      if (op === "=") {
        if (neg && !predicate) r.fail(r.pos, "After ! no value may follow", {}, r.pos + 1);
        sign(r, "=");
        value(r, all.keys?.[name], 1);
      } else if (!neg && !predicate) r.fail(ks, 'Expected "{{value}}"', { value: `${name}=…` }, r.pos);
    }
    r.ws();
    if (predicate && r.peek() === "|") {
      sign(r, "|");
      continue;
    }
    if (!comma(r, 0)) return close(r, "]", 0, from);
  }
}

function item(r: Reader, predicate: boolean) {
  if (predicate && r.peek() === "*" && r.data.since("1.20.6")) {
    const s = r.pos;
    r.pos++;
    r.tok(s, "id");
  } else r.lastId = bare(id(r, "item", { tag: predicate }));
  if (r.peek() === "[") components(r, predicate);
  else if (r.peek() === "{") {
    if (r.data.since("1.20.6")) {
      r.fail(r.pos, "Since 1.20.5 item data is written in square brackets, e.g. diamond_sword[enchantments={sharpness:5}]", {}, r.text.length);
    }
    compound(r, itemTagSchema, 0);
  }
}

function block(r: Reader, predicate: boolean) {
  const name = id(r, "block", { tag: predicate });
  const short = bare(name);
  r.lastId = short;
  if (r.peek() === "[") {
    const from = r.pos;
    const known = name.startsWith("#") || withNs(name).split(":")[0] !== "minecraft" ? null : r.data.blockProps(short);
    open(r, "[", 0);
    const seen = new Set<string>();
    for (;;) {
      r.ws();
      if (r.peek() === "]") {
        close(r, "]", 0, from);
        break;
      }
      const s = r.pos;
      const k = r.read(/[a-z0-9_A-Z]/);
      if (known) r.sug(s, () => Object.keys(known).filter((p) => !seen.has(p)).map((p) => `${p}=`), "key");
      if (!k) r.fail(r.end ? from : s, r.end ? 'The closing "{{value}}" is missing' : "A name is missing here", { value: "]" }, (r.end ? from : s) + 1);
      if (known && !known[k]) {
        if (!Object.keys(known).length) r.fail(s, 'The block "{{value}}" has no block states', { value: short }, r.pos);
        unknown(r, s, k, Object.keys(known), 'The block state "{{value}}" does not exist for this block.', {}, r.pos);
      }
      if (seen.has(k)) r.fail(s, '"{{value}}" appears twice', { value: k }, r.pos);
      seen.add(k);
      r.tok(s, "key");
      r.ws();
      sign(r, "=");
      r.ws();
      if (known) oneOf(r, known[k], "literal", /[a-z0-9_A-Z]/, 'The value "{{value}}" does not exist for this block state.');
      else {
        const vs = r.pos;
        if (!r.read(/[a-z0-9_A-Z]/)) r.fail(vs, "A value is missing here", {}, vs + 1);
        r.tok(vs, "literal");
      }
      r.ws();
      if (!comma(r, 0)) {
        close(r, "]", 0, from);
        break;
      }
    }
  }
  if (r.peek() === "{") compound(r, blockEntitySchema(short)(r.data), 0);
}

function particle(r: Reader) {
  const name = bare(id(r, "particle_type"));
  const opts = PARTICLE_OPTIONS[name];
  if (r.data.since("1.20.6")) {
    if (r.peek() === "{") compound(r, opts, 0);
    else if (opts && !r.end) r.fail(r.pos, 'This particle needs details in braces, e.g. {{example}}', { example: particleExample(name) });
    else if (opts) {
      r.sug(r.pos - name.length, () => [particleExample(name)], "id");
      r.fail(r.pos, 'This particle needs details in braces, e.g. {{example}}', { example: particleExample(name) }, r.pos);
    }
    return;
  }
  if (r.peek() === "{") r.fail(r.pos, "Particle details in braces only exist since 1.20.5", {}, r.text.length);
  const gap = () => {
    if (r.end) r.fail(r.pos, "This particle needs more details", {}, r.pos);
    if (r.peek() !== " ") r.fail(r.pos, "Expected a space");
    r.pos++;
  };
  const nums = (n: number) => {
    for (let i = 0; i < n; i++) {
      gap();
      num(r);
    }
  };
  if (name === "dust") nums(4);
  else if (name === "dust_color_transition") nums(7);
  else if (name === "sculk_charge") nums(1);
  else if (name === "shriek") nums(1);
  else if (name === "vibration") nums(4);
  else if (name === "block" || name === "block_marker" || name === "falling_dust") {
    gap();
    block(r, false);
  } else if (name === "item") {
    gap();
    item(r, false);
  }
}
function particleExample(name: string): string {
  switch (name) {
    case "dust":
      return "dust{color:[1.0,0.0,0.0],scale:1.0}";
    case "dust_color_transition":
      return "dust_color_transition{from_color:[1.0,0.0,0.0],to_color:[0.0,0.0,1.0],scale:1.0}";
    case "item":
      return 'item{item:"diamond"}';
    case "entity_effect":
    case "tinted_leaves":
      return `${name}{color:[1.0,0.0,0.0,1.0]}`;
    case "sculk_charge":
      return "sculk_charge{roll:0.0}";
    case "shriek":
      return "shriek{delay:0}";
    case "vibration":
      return 'vibration{destination:{type:"block",pos:[0,64,0]},arrival_in_ticks:20}';
    case "trail":
      return "trail{target:[0.0,64.0,0.0],color:[1.0,0.0,0.0],duration:20}";
    default:
      return `${name}{block_state:"stone"}`;
  }
}

/* ----------------------------------------------------------------- Sonstiges */

const nums = (n: number) => Array.from({ length: n }, (_, i) => String(i));
function slots(d: McData, multi: boolean): string[] {
  const ranges: [string, number][] = [["container", 54], ["hotbar", 9], ["inventory", 27], ["enderchest", 27], ["villager", 8], ["horse", 15]];
  const out = ["weapon", "weapon.mainhand", "weapon.offhand", "armor.head", "armor.chest", "armor.legs", "armor.feet"];
  if (d.since("1.20.6")) out.push("armor.body", "contents", "player.cursor", ...nums(4).map((i) => `player.crafting.${i}`));
  if (d.since("1.21.8")) out.push("saddle");
  else out.push("horse.saddle");
  out.push("horse.chest");
  if (multi) out.push("weapon.*", "armor.*", ...ranges.map(([n]) => `${n}.*`), "player.crafting.*");
  for (const [n, c] of ranges) out.push(...nums(c).map((i) => `${n}.${i}`));
  return out;
}

const STAT_TYPES: Record<string, string> = {
  mined: "block", crafted: "item", used: "item", broken: "item", picked_up: "item", dropped: "item",
  killed: "entity_type", killed_by: "entity_type", custom: "custom_stat",
};
const CRITERIA = ["dummy", "trigger", "deathCount", "playerKillCount", "totalKillCount", "health", "food", "air", "armor", "xp", "level"];

function criteria(r: Reader) {
  const s = r.pos;
  const w = r.read(/[^ ]/);
  r.sug(s, () => {
    const m = /^minecraft\.(\w+):/.exec(w);
    if (m && STAT_TYPES[m[1]]) return r.data.list(STAT_TYPES[m[1]]).map((x) => `minecraft.${m[1]}:minecraft.${x}`);
    return [...CRITERIA, ...Object.keys(STAT_TYPES).map((x) => `minecraft.${x}:`), ...TEXT_COLORS.flatMap((c) => [`teamkill.${c}`, `killedByTeam.${c}`])];
  });
  if (!w) r.fail(s, "Something is missing here", {}, s);
  const m = /^(?:minecraft\.)?(\w+):(?:minecraft\.)?([\w./]+)$/.exec(w);
  if (m && STAT_TYPES[m[1]]) {
    r.tok(s, "id");
    checkId(r, STAT_TYPES[m[1]], m[2], s);
    return;
  }
  if (/^(teamkill|killedByTeam)\./.test(w) && TEXT_COLORS.includes(w.split(".")[1])) return r.tok(s, "literal");
  if (!CRITERIA.includes(w)) unknown(r, s, w, CRITERIA, 'The criterion "{{value}}" does not exist.');
  r.tok(s, "literal");
}

function inlineOrId(r: Reader, reg?: string) {
  if (r.peek() === "{" || r.peek() === "[") value(r, undefined, 0);
  else id(r, reg);
}

const UUID = /^[0-9a-fA-F]{1,8}(-[0-9a-fA-F]{1,4}){3}-[0-9a-fA-F]{1,12}$/;

type ArgParser = (r: Reader, o: ArgOpts, trail: string[]) => void;

const ARGS: Record<string, ArgParser> = {
  bool: (r) => void oneOf(r, ["true", "false"], "bool"),
  integer: (r, o) => void num(r, o, true),
  long: (r, o) => void num(r, o, false),
  float: (r, o) => void num(r, o),
  double: (r, o) => void num(r, o),
  word: (r) => {
    const s = r.pos;
    if (!r.read(BARE)) r.fail(s, "Something is missing here");
    r.tok(s, "name");
  },
  quoted_string: (r) => void stringArg(r),
  greedy_string: text,
  message: text,
  entity,
  game_profile: (r) => entity(r, { players: 1 }),
  score_holder: (r, o) => {
    if (r.peek() === "@" || r.end) return entity(r, { single: o.single });
    const s = r.pos;
    r.read(/[^ ]/);
    r.tok(s, "name");
  },
  objective: name,
  team: name,
  component: (r) => value(r, textSchema, 0),
  style: (r) => compound(r, textSchema(r.data), 0),
  item_stack: (r) => item(r, false),
  item_predicate: (r) => item(r, true),
  block_state: (r) => block(r, false),
  block_predicate: (r) => block(r, true),
  block_pos: (r) => coords(r, 3, { local: true, int: true }),
  vec3: (r) => coords(r, 3, { local: true }),
  vec2: (r) => coords(r, 2),
  column_pos: (r) => coords(r, 2, { int: true }),
  rotation: (r) => coords(r, 2),
  angle: (r) => coords(r, 1),
  nbt_compound_tag: (r, _o, trail) => {
    const schema = trail[0] === "summon" || trail.includes("entity") ? entitySchema(trail[0] === "summon" ? r.lastId : undefined) : undefined;
    if (r.end) {
      r.sug(r.pos, () => ["{"]);
      r.fail(r.pos, "A value is missing here", {}, r.pos);
    }
    compound(r, resolveSchema(schema, r.data), 0);
  },
  nbt_tag: (r) => value(r, undefined, 0),
  nbt_path: nbtPath,
  resource: (r, o) => {
    const w = id(r, o.reg);
    if (o.reg === "entity_type") r.lastId = bare(w);
  },
  resource_location: (r, o) => void id(r, o.reg),
  resource_or_tag: (r, o) => void id(r, o.reg, { tag: true }),
  resource_selector: (r) => {
    const s = r.pos;
    if (!r.read(/[a-z0-9_\-./:*?]/)) r.fail(s, "Expected an ID such as minecraft:stone");
    r.tok(s, "id");
  },
  dimension: (r) => void id(r, "dimension"),
  function: (r) => void id(r, undefined, { tag: true }),
  loot_table: (r) => inlineOrId(r, "loot_table"),
  loot_predicate: (r) => inlineOrId(r),
  loot_modifier: (r) => inlineOrId(r),
  dialog: (r) => inlineOrId(r, "dialog"),
  feature: (r) => inlineOrId(r, "worldgen/feature"),
  slot_source: (r) => {
    if (r.peek() === "{" || r.peek() === "[") return value(r, undefined, 0);
    const s = r.pos;
    const w = r.read(/[^ ]/);
    r.sug(s, () => slots(r.data, true));
    if (!w) r.fail(s, "Something is missing here", {}, s);
    r.tok(s, "literal");
  },
  context_int_provider: provider,
  context_float_provider: provider,
  gamemode: (r) => void oneOf(r, GAMEMODES),
  entity_anchor: (r) => void oneOf(r, ["eyes", "feet"]),
  swizzle: (r) => {
    const s = r.pos;
    const w = r.read(/[^ ]/);
    r.sug(s, () => ["x", "y", "z", "xy", "xz", "yz", "xyz"]);
    if (!/^[xyz]{1,3}$/.test(w) || new Set(w).size !== w.length) r.fail(s, "Expected axes such as xz or xyz");
    r.tok(s, "literal");
  },
  heightmap: (r) => void oneOf(r, ["world_surface", "ocean_floor", "motion_blocking", "motion_blocking_no_leaves"]),
  operation: (r) => void oneOf(r, ["=", "+=", "-=", "*=", "/=", "%=", "<", ">", "><"], "op"),
  color: (r) => void oneOf(r, [...TEXT_COLORS, "reset"]),
  team_color: (r) => void oneOf(r, [...TEXT_COLORS, "reset"]),
  hex_color: (r) => {
    const s = r.pos;
    if (!/^([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(r.read(/[^ ]/))) r.fail(s, "Expected a colour such as FF8800 (without #)");
    r.tok(s, "number");
  },
  template_mirror: (r) => void oneOf(r, ["none", "front_back", "left_right"]),
  template_rotation: (r) => void oneOf(r, ["none", "clockwise_90", "counterclockwise_90", "180"]),
  swing_animation: (r) => void oneOf(r, ["whack", "stab", "none"]),
  scoreboard_slot: (r) =>
    void oneOf(r, ["sidebar", "list", r.data.since("1.20.4") ? "below_name" : "belowName", ...TEXT_COLORS.map((c) => `sidebar.team.${c}`)]),
  objective_criteria: criteria,
  item_slot: (r) => void oneOf(r, slots(r.data, false), "literal", /[^ ]/, 'The slot "{{value}}" does not exist.'),
  item_slots: (r) => void oneOf(r, slots(r.data, true), "literal", /[^ ]/, 'The slot "{{value}}" does not exist.'),
  time: (r, o) => {
    const s = r.pos;
    const w = r.read(/[^ ]/);
    const m = /^(-?\d*\.?\d+)([dst]?)$/.exec(w);
    r.sug(s, () => (/^-?\d*\.?\d+$/.test(w) ? ["t", "s", "d"].map((u) => w + u) : []));
    if (!m) r.fail(s, "Expected a time such as 20t, 5s or 1d");
    const ticks = Number(m[1]) * (m[2] === "d" ? 24000 : m[2] === "s" ? 20 : 1);
    if (o.min !== undefined && ticks < o.min) r.fail(s, "The time must be at least {{min}} ticks", { min: o.min });
    r.tok(s, "number");
  },
  int_range: (r) => range(r, true),
  float_range: (r) => range(r, false),
  uuid: (r) => {
    const s = r.pos;
    if (!UUID.test(r.read(/[^ ]/))) r.fail(s, "Expected a UUID such as 069a79f4-44e9-4726-a5be-fca90e38aaf5");
    r.tok(s, "name");
  },
  particle,
};

function text(r: Reader) {
  const s = r.pos;
  if (r.end) r.fail(s, "The text is missing here", {}, s);
  r.pos = r.text.length;
  r.tok(s, "text");
}
function name(r: Reader) {
  const s = r.pos;
  if (!r.read(BARE)) r.fail(s, "A name is missing here");
  r.tok(s, "name");
}
function provider(r: Reader) {
  if (/[-0-9.]/.test(r.peek())) num(r);
  else inlineOrId(r);
}

/* ------------------------------------------------------------- Befehlsbaum */

/** Alte Befehle und ihr heutiger Ersatz */
const REPLACED: Record<string, string> = {
  replaceitem: "item replace",
  testfor: "execute if entity",
  testforblock: "execute if block",
  testforblocks: "execute if blocks",
  entitydata: "data merge entity",
  blockdata: "data merge block",
  stats: "execute store",
  toggledownfall: "weather",
  locatebiome: "locate biome",
  achievement: "advancement",
};
/** Brauchen mehr Rechte, als ein Befehlsblock hat (Stufe 2) */
const NOT_IN_BLOCK = new Set([
  "ban", "ban-ip", "banlist", "debug", "deop", "kick", "op", "pardon", "pardon-ip", "setidletimeout", "tick", "transfer",
  "whitelist", "jfr", "perf", "publish", "save-all", "save-off", "save-on", "stop", "unpublish",
]);

const ENDS_HERE = "The command should already end here";

function follow(r: Reader, node: CmdNode): CmdNode {
  if (node.r === undefined) return node;
  return node.r === "" ? r.data.root : (r.data.root.c?.[node.r] ?? node);
}

function walk(r: Reader, from: CmdNode, trail: string[]): void {
  const isRoot = from === r.data.root;
  const kids = Object.entries(from.c ?? {});
  const literals = kids.filter(([, n]) => !n.p);
  const args = kids.filter(([, n]) => n.p);
  const s = r.pos;
  if (r.peek() === " ") r.fail(s, "There is one space too many here", {}, s + 1);
  const word = r.text.slice(s, r.wordEnd(s));
  const names = literals.map(([k]) => k);
  if (s + word.length === r.text.length && names.length) r.sugs.push({ from: s, get: () => names, kind: "literal" });

  const hit = literals.find(([k]) => k === word || (isRoot && word === `minecraft:${k}`));
  if (hit) {
    const [k, node] = hit;
    r.pos = s + word.length;
    r.tok(s, isRoot ? "command" : "literal");
    if (from === r.data.root.c?.execute) r.tokens[r.tokens.length - 1].br = true;
    if (isRoot && NOT_IN_BLOCK.has(k)) {
      r.warn(s, r.pos, "/{{value}} does not work in command blocks (only in the chat or console, with more permissions)", { value: k });
    }
    return next(r, node, isRoot ? [k] : [...trail, k]);
  }

  if (isRoot) {
    if (!word) r.fail(s, "A command is missing here", {}, s);
    if (REPLACED[word]) r.fail(s, "/{{value}} no longer exists. Use /{{near}}", { value: word, near: REPLACED[word] });
    const near = closest(word, names);
    r.pos = s + word.length;
    r.tok(s, "command");
    r.warn(
      s,
      r.pos,
      near
        ? 'Minecraft {{version}} has no command "{{value}}". Did you mean "{{near}}"? Commands from plugins or mods are not checked.'
        : 'Minecraft {{version}} has no command "{{value}}". Commands from plugins or mods are not checked.',
      { value: word, version: r.data.version, near: near ?? "" },
    );
    const rest = r.pos;
    r.pos = r.text.length;
    r.tok(rest, "text");
    return;
  }

  let best: Fail | null = null;
  let bestTokens: Token[] = [];
  let bestIssues: Issue[] = [];
  const m = r.mark();
  for (const [argName, node] of args) {
    try {
      const at = r.hints.length;
      try {
        (ARGS[node.p!] ?? text)(r, node.o ?? {}, trail);
      } finally {
        // Text endet in diesem Argument: beschreiben, was erwartet wird
        if (r.end || s === r.text.length) r.hints.splice(at, 0, { name: argName, p: node.p!, o: node.o });
      }
      if (node.o?.sug) r.sug(s, () => node.o!.sug!);
      if (!r.end && r.peek() !== " ") {
        const p = r.pos;
        r.fail(p, "Unexpected text here");
      }
      return next(r, node, [...trail, argName]);
    } catch (e) {
      if (!(e instanceof Fail)) throw e;
      // Der weiteste Versuch erklärt den Fehler am besten; bei Gleichstand der, der mehr gelesen hat
      if (!best || e.s > best.s || (e.s === best.s && (best.key === ENDS_HERE || (e.key !== ENDS_HERE && e.e > best.e)))) {
        best = e;
        bestTokens = r.tokens.slice(m.t);
        bestIssues = r.issues.slice(m.i);
      }
      r.reset(m);
    }
  }
  if (best) {
    // Kein Argument passt schon am Anfang: evtl. war ein festes Wort gemeint
    if (best.s === s && names.length && word && args.every(([, n]) => n.p !== "greedy_string")) {
      const near = closest(word, names);
      if (near) r.fail(s, '"{{value}}" is not possible here. Did you mean "{{near}}"?', { value: word, near });
    }
    r.tokens.push(...bestTokens);
    r.issues.push(...bestIssues);
    throw best;
  }
  if (!word) r.fail(s, "The command is not finished yet", {}, s);
  if (!names.length) r.fail(s, ENDS_HERE, {}, r.text.length);
  if (names.length <= 8) unknown(r, s, word, names, '"{{value}}" is not possible here (possible: {{list}}).', { list: names.join(", ") });
  unknown(r, s, word, names, '"{{value}}" is not possible here.');
}

function next(r: Reader, node: CmdNode, trail: string[]) {
  if (r.end) {
    if (!node.x) r.fail(r.pos, "The command is not finished yet", {}, r.pos);
    return;
  }
  const target = follow(r, node);
  if (!target.c) r.fail(r.pos + 1, ENDS_HERE, {}, r.text.length);
  r.pos++;
  walk(r, target, node.r ? [node.r] : trail);
}

function run(text: string, data: McData): Reader {
  const r = new Reader(text, data);
  if (r.peek() === "/") {
    r.pos++;
    r.tok(0, "op");
  }
  try {
    walk(r, data.root, []);
  } catch (e) {
    if (!(e instanceof Fail)) throw e;
    r.issues.push({ s: e.s, e: e.e, level: "error", key: e.key, params: e.params });
  }
  return r;
}

/** Befehl prüfen. Positionen beziehen sich auf den (umgebrochenen) Rohtext. */
export function analyzeCommand(raw: string, data: McData): Analysis {
  const { text, map } = mcFlattenMap(raw);
  if (!text) return { text, tokens: [], issues: [], complete: false };
  const r = run(text, data);
  const back = (s: number, e: number) => ({ s: map[s] ?? raw.length, e: e > s ? map[e - 1] + 1 : (map[s] ?? raw.length) });
  const tokens = r.tokens.map((t) => ({ ...t, ...back(t.s, t.e) })).sort((a, b) => a.s - b.s);
  const issues = r.issues.map((i) => ({ ...i, ...back(i.s, Math.min(i.e, text.length)) }));
  return { text, tokens, issues, complete: !issues.some((i) => i.level === "error") };
}

const MAX_ITEMS = 200;

/** Vorschläge an der Cursor-Stelle; from = ab hier wird ersetzt */
export function completeCommand(raw: string, cursor: number, data: McData): Completion {
  const { text, map } = mcFlattenMap(raw.slice(0, cursor), false);
  const r = run(text, data);
  const from = r.sugs.length ? Math.max(...r.sugs.map((x) => x.from)) : text.length;
  const typed = text.slice(from);
  const needle = typed.replace(/^["']/, "").replace(/^minecraft:/, "").toLowerCase();
  const seen = new Set<string>();
  const ranked: { it: Suggestion; score: number }[] = [];
  for (const rec of r.sugs) {
    if (rec.from !== from) continue;
    for (const v of rec.get()) {
      if (seen.has(v)) continue;
      const plain = v.replace(/^["']/, "").toLowerCase();
      let score = -1;
      if (plain.startsWith(needle)) score = 0;
      else if (needle && plain.split(/[_./:]/).some((p) => p.startsWith(needle))) score = 1;
      else if (needle.length > 1 && plain.includes(needle)) score = 2;
      if (score < 0) continue;
      seen.add(v);
      ranked.push({ it: { value: v, kind: rec.kind }, score });
    }
  }
  ranked.sort((a, b) => a.score - b.score);
  let items = ranked.slice(0, MAX_ITEMS).map((x) => x.it);
  // Schon vollständig getippt: nichts mehr anzubieten
  if (items.length === 1 && items[0].value === typed) items = [];
  const hints = r.hints.filter((h, i) => r.hints.findIndex((x) => x.name === h.name && x.p === h.p) === i);
  return { from: from < text.length ? map[from] : cursor, items, hints };
}
