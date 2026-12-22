// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** Kurze Beschreibung der Argumente für die Hilfezeile unter dem Befehl */
import type { Hint } from "./mc-parser";

const LABELS: Record<string, string> = {
  bool: "true or false",
  integer: "whole number",
  long: "whole number",
  float: "number",
  double: "number",
  word: "word",
  quoted_string: "text",
  greedy_string: "text",
  message: "text",
  entity: "player name or selector",
  game_profile: "player name or selector",
  score_holder: "player, selector or any name",
  objective: "scoreboard objective",
  team: "team name",
  component: "text or {text:…}",
  style: "text style {…}",
  item_stack: "item",
  item_predicate: "item, #tag or *",
  block_state: "block",
  block_predicate: "block or #tag",
  block_pos: "block position x y z",
  vec3: "position x y z",
  vec2: "position x z",
  column_pos: "position x z",
  rotation: "rotation (left/right, up/down)",
  angle: "angle",
  nbt_compound_tag: "NBT data {…}",
  nbt_tag: "NBT value",
  nbt_path: "NBT path",
  resource: "ID",
  resource_location: "ID",
  resource_or_tag: "ID or #tag",
  resource_selector: "ID",
  dimension: "dimension",
  function: "function or #tag",
  loot_table: "loot table",
  loot_predicate: "condition",
  loot_modifier: "item modifier",
  dialog: "dialog",
  feature: "feature",
  slot_source: "slot",
  item_slot: "slot",
  item_slots: "slot",
  context_int_provider: "number or {…}",
  context_float_provider: "number or {…}",
  gamemode: "game mode",
  entity_anchor: "eyes or feet",
  swizzle: "axes, e.g. xz",
  heightmap: "height map",
  operation: "operator",
  color: "colour",
  team_color: "colour",
  hex_color: "colour as RRGGBB",
  template_mirror: "mirroring",
  template_rotation: "rotation",
  swing_animation: "animation",
  scoreboard_slot: "display slot",
  objective_criteria: "criterion",
  time: "time (t, s or d)",
  int_range: "range, e.g. 1..5",
  float_range: "range, e.g. 1..5",
  uuid: "UUID",
  particle: "particle",
};

export function hintText(t: (k: string, p?: Record<string, unknown>) => string, h: Hint): string {
  const label = LABELS[h.p] ? t(LABELS[h.p]) : h.p;
  const { min, max } = h.o ?? {};
  if (h.p === "time" || (min === undefined && max === undefined)) return label;
  if (max === undefined) return `${label} ≥ ${min}`;
  if (min === undefined) return `${label} ≤ ${max}`;
  return `${label} ${min}–${max}`;
}
