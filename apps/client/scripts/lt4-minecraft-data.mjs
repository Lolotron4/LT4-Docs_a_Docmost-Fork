// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Erzeugt die Befehls- und ID-Listen für den Commandblock-Editor
 * (src/lt4/command-block/mc-json). Quelle sind die Berichte, die der offizielle
 * Minecraft-Server mit "--reports" selbst ausgibt (Befehlsbaum, Registries,
 * Blockzustände), aufbereitet abrufbar unter github.com/misode/mcmeta.
 * Übernommen werden nur Namen und Befehlsaufbau, keine Spielinhalte.
 *
 * Neue Minecraft-Version: unten in VERSIONS ergänzen (neueste zuerst, dazu
 * MC_COMMAND_VERSIONS in editor-ext lib/command-block/command-block-utils.ts), dann
 *   node scripts/lt4-minecraft-data.mjs        (in apps/client)
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

/** Anzeige-Version -> genaue Version der Berichte. Neueste zuerst. */
const VERSIONS = {
  "26.4": "26.4.1",
  "26.3": "26.3",
  "26.2": "26.2",
  "26.1": "26.1.2",
  "1.21.11": "1.21.11",
  "1.21.8": "1.21.8",
  "1.21.4": "1.21.4",
  "1.21.1": "1.21.1",
  "1.20.6": "1.20.6",
  "1.20.4": "1.20.4",
  "1.20.1": "1.20.1",
};

const REGISTRIES = [
  "item", "block", "entity_type", "mob_effect", "attribute", "enchantment", "particle_type", "sound_event",
  "damage_type", "dimension", "worldgen/biome", "worldgen/structure", "worldgen/template_pool",
  "worldgen/feature", "worldgen/configured_feature", "point_of_interest_type", "loot_table", "advancement",
  "data_component_type", "data_component_predicate_type", "post_effect", "dialog", "world_clock", "timeline",
  "custom_stat", "potion", "trim_material", "trim_pattern", "instrument", "jukebox_song", "banner_pattern",
  "painting_variant", "villager_profession", "villager_type",
  "tag/item", "tag/block", "tag/entity_type", "tag/worldgen/biome", "tag/worldgen/structure",
  "tag/point_of_interest_type", "tag/enchantment", "tag/damage_type", "tag/mob_effect",
];
/** Zu viele und im Befehlsblock kaum gebraucht */
const SKIP = { advancement: /^recipes\// };

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/lt4/command-block/mc-json");
const BASE = "https://raw.githubusercontent.com/misode/mcmeta";

async function load(version, kind) {
  const res = await fetch(`${BASE}/${version}-summary/${kind}/data.min.json`);
  if (!res.ok) throw new Error(`${version}/${kind}: HTTP ${res.status}`);
  return res.json();
}

const strip = (s) => String(s).replace(/^(minecraft|brigadier):/, "");

/** Alte ("parser"/"properties") und neue ("argument") Schreibweise vereinheitlichen */
function argOf(node) {
  const raw = node.argument ?? { type: node.parser, ...(node.properties ?? {}) };
  let p = strip(node.argument ? raw.type : node.parser);
  const o = {};
  if (p === "string") p = { word: "word", phrase: "quoted_string", greedy: "greedy_string" }[node.properties?.type];
  if (p === "entity") {
    if (node.argument ? raw.players_only : node.properties?.type === "players") o.players = 1;
    if (node.argument ? raw.single_result : node.properties?.amount === "single") o.single = 1;
  } else if (p === "score_holder") {
    if (node.argument ? !raw.multiple : node.properties?.amount === "single") o.single = 1;
  } else {
    if (raw.min !== undefined) o.min = raw.min;
    if (raw.max !== undefined) o.max = raw.max;
    if (raw.registry) o.reg = strip(raw.registry);
  }
  if (p === "resource_key") p = "resource";
  if (p === "resource_or_tag_key") p = "resource_or_tag";
  return { p, o };
}

function compact(node, name, trail) {
  const out = {};
  if (node.type === "argument") {
    const { p, o } = argOf(node);
    out.p = p;
    const cs = node.custom_suggestion;
    if (p === "resource_location") {
      if (name === "sound") o.reg = "sound_event";
      if (name === "posteffect") o.reg = "post_effect";
    }
    if (cs?.values) o.sug = cs.values;
    if (Object.keys(o).length) out.o = o;
  }
  if (node.executable) out.x = 1;
  if (node.redirect) out.r = node.redirect[0];
  // "execute run" und "return run" führen zurück an den Anfang
  if (node.type === "literal" && name === "run" && !node.children && !node.executable && !node.redirect) out.r = "";
  if (node.children) {
    out.c = {};
    for (const [k, v] of Object.entries(node.children)) out.c[k] = compact(v, k, [...trail, k]);
  }
  return out;
}

const keys = Object.keys(VERSIONS);
const ids = Object.fromEntries(REGISTRIES.map((r) => [r, new Map()]));
const states = new Map(); // Block -> [{ props, mask }]

fs.mkdirSync(OUT, { recursive: true });
for (const [i, key] of keys.entries()) {
  const v = VERSIONS[key];
  const [commands, registries, blocks] = await Promise.all(["commands", "registries", "blocks"].map((k) => load(v, k)));
  const file = path.join(OUT, `commands-${key}.json`);
  fs.writeFileSync(file, JSON.stringify(compact(commands, "", [])) + "\n");
  const bit = 1 << i;
  for (const reg of REGISTRIES) {
    for (const id of registries[reg] ?? []) {
      const short = strip(id);
      if (SKIP[reg]?.test(short)) continue;
      ids[reg].set(short, (ids[reg].get(short) ?? 0) | bit);
    }
  }
  for (const [id, [props]] of Object.entries(blocks)) {
    const text = Object.entries(props).map(([k, vals]) => `${k}=${vals.join("|")}`).join(",");
    if (!text) continue;
    const list = states.get(strip(id)) ?? [];
    const same = list.find((e) => e.text === text);
    if (same) same.mask |= bit;
    else list.push({ text, mask: bit });
    states.set(strip(id), list);
  }
  console.log(key, `${Math.round(fs.statSync(file).size / 1024)} KB`);
}

// IDs nach Versionsmaske gruppieren: { registry: { "maske": "a b c" } }
const packed = {};
for (const reg of REGISTRIES) {
  const groups = {};
  for (const [id, mask] of [...ids[reg]].sort(([a], [b]) => (a < b ? -1 : 1))) (groups[mask] ??= []).push(id);
  packed[reg] = Object.fromEntries(Object.entries(groups).map(([m, l]) => [m, l.join(" ")]));
}
// Blockzustände: gleiche Eigenschaften nur einmal speichern
const propTable = [];
const blockStates = {};
for (const [id, list] of [...states].sort(([a], [b]) => (a < b ? -1 : 1))) {
  blockStates[id] = list.flatMap(({ text, mask }) => {
    let n = propTable.indexOf(text);
    if (n < 0) n = propTable.push(text) - 1;
    return [n, mask];
  });
}
const file = path.join(OUT, "ids.json");
fs.writeFileSync(file, JSON.stringify({ versions: keys, ids: packed, props: propTable, states: blockStates }) + "\n");
console.log("ids", `${Math.round(fs.statSync(file).size / 1024)} KB`);
