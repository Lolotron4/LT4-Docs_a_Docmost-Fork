// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Bekannte Schlüssel in NBT, Text und Item-Komponenten, nur für Vorschläge und
 * Hinweise auf umbenannte Schlüssel. Unbekannte Schlüssel sind kein Fehler.
 */
import type { McData } from "./mc-data";

export type Schema = {
  /** Schlüssel eines {…} */
  keys?: Record<string, SchemaRef>;
  /** Schlüssel sind IDs dieser Registry */
  keyReg?: string;
  keyValue?: SchemaRef;
  /** Einträge einer Liste […] */
  item?: SchemaRef;
  /** Werte aus einer Registry bzw. feste Werte */
  reg?: string;
  values?: string[];
  bool?: boolean;
  /** alter Schlüssel -> neuer Schlüssel */
  renamed?: Record<string, string>;
  /** Text-Komponente (vor 1.21.5 als JSON in Anführungszeichen) */
  text?: boolean;
};
export type SchemaRef = Schema | ((d: McData) => Schema);

export const resolveSchema = (s: SchemaRef | undefined, d: McData): Schema | undefined =>
  typeof s === "function" ? s(d) : s;

const any: Schema = {};
const bool: Schema = { bool: true };
const reg = (r: string): Schema => ({ reg: r });
const values = (...v: string[]): Schema => ({ values: v });
const list = (item: SchemaRef): Schema => ({ item });

export const TEXT_COLORS = [
  "black", "dark_blue", "dark_green", "dark_aqua", "dark_red", "dark_purple", "gold", "gray",
  "dark_gray", "blue", "green", "aqua", "red", "light_purple", "yellow", "white",
];
const DYES = [
  "white", "orange", "magenta", "light_blue", "yellow", "lime", "pink", "gray",
  "light_gray", "cyan", "purple", "blue", "brown", "green", "red", "black",
];

export const textSchema = (d: McData): Schema => {
  const modern = d.since("1.21.8");
  const click = values("run_command", "suggest_command", "open_url", "copy_to_clipboard", "change_page", ...(modern ? ["show_dialog"] : []));
  const hover = values("show_text", "show_item", "show_entity");
  const keys: Record<string, SchemaRef> = {
    text: any,
    color: { values: TEXT_COLORS },
    bold: bool,
    italic: bool,
    underlined: bool,
    strikethrough: bool,
    obfuscated: bool,
    translate: any,
    with: list(textSchema),
    selector: any,
    score: { keys: { name: any, objective: any } },
    keybind: any,
    nbt: any,
    entity: any,
    block: any,
    storage: any,
    interpret: bool,
    separator: textSchema,
    insertion: any,
    font: any,
    extra: list(textSchema),
    [modern ? "click_event" : "clickEvent"]: {
      keys: modern
        ? { action: click, command: any, url: any, value: any, page: any, dialog: reg("dialog") }
        : { action: click, value: any },
    },
    [modern ? "hover_event" : "hoverEvent"]: {
      keys: modern
        ? { action: hover, value: textSchema, id: any, count: any, components: { keyReg: "data_component_type" }, name: textSchema, uuid: any }
        : { action: hover, contents: textSchema },
    },
  };
  return {
    keys,
    item: textSchema,
    text: true,
    renamed: modern ? { clickEvent: "click_event", hoverEvent: "hover_event" } : undefined,
  };
};

export const itemStackSchema = (d: McData): Schema =>
  d.since("1.20.6")
    ? { keys: { id: reg("item"), count: any, components: componentsSchema } }
    : { keys: { id: reg("item"), Count: any, tag: itemTagSchema } };

const effectList: Schema = list({
  keys: { id: reg("mob_effect"), amplifier: any, duration: any, ambient: bool, show_particles: bool, show_icon: bool },
});

const SLOT_GROUPS = values("any", "hand", "mainhand", "offhand", "armor", "head", "chest", "legs", "feet", "body");

/** Werte der Item-Komponenten (ab 1.20.5) */
export const COMPONENTS: Record<string, SchemaRef> = {
  attribute_modifiers: list({
    keys: {
      type: reg("attribute"),
      id: any,
      amount: any,
      operation: values("add_value", "add_multiplied_base", "add_multiplied_total"),
      slot: SLOT_GROUPS,
    },
  }),
  banner_patterns: list({ keys: { pattern: reg("banner_pattern"), color: { values: DYES } } }),
  base_color: { values: DYES },
  block_entity_data: { keys: { id: any, Command: any, auto: bool, CustomName: textSchema } },
  bundle_contents: list(itemStackSchema),
  charged_projectiles: list(itemStackSchema),
  consumable: {
    keys: { consume_seconds: any, animation: values("none", "eat", "drink", "block", "bow", "spear", "crossbow", "spyglass", "toot_horn", "brush"), sound: reg("sound_event"), has_consume_particles: bool, on_consume_effects: any },
  },
  container: list({ keys: { slot: any, item: itemStackSchema } }),
  custom_name: textSchema,
  damage_resistant: { keys: { types: any } },
  dyed_color: any,
  enchantment_glint_override: bool,
  enchantments: { keyReg: "enchantment" },
  entity_data: { keys: { id: reg("entity_type") } },
  equippable: {
    keys: { slot: values("head", "chest", "legs", "feet", "body", "mainhand", "offhand", "saddle"), equip_sound: reg("sound_event"), asset_id: any, dispensable: bool, swappable: bool, damage_on_hurt: bool, allowed_entities: any },
  },
  fireworks: { keys: { flight_duration: any, explosions: list({ keys: { shape: values("small_ball", "large_ball", "star", "creeper", "burst"), colors: any, fade_colors: any, has_trail: bool, has_twinkle: bool } }) } },
  food: { keys: { nutrition: any, saturation: any, can_always_eat: bool } },
  instrument: reg("instrument"),
  item_model: reg("item"),
  item_name: textSchema,
  jukebox_playable: reg("jukebox_song"),
  lore: list(textSchema),
  potion_contents: { keys: { potion: reg("potion"), custom_color: any, custom_name: any, custom_effects: effectList } },
  profile: { keys: { name: any, id: any, properties: any } },
  rarity: values("common", "uncommon", "rare", "epic"),
  stored_enchantments: { keyReg: "enchantment" },
  tool: { keys: { rules: list({ keys: { blocks: reg("block"), speed: any, correct_for_drops: bool } }), default_mining_speed: any, damage_per_block: any } },
  tooltip_display: { keys: { hide_tooltip: bool, hidden_components: list(reg("data_component_type")) } },
  trim: { keys: { material: reg("trim_material"), pattern: reg("trim_pattern") } },
  use_cooldown: { keys: { seconds: any, cooldown_group: any } },
  use_remainder: itemStackSchema,
  weapon: { keys: { item_damage_per_attack: any, disable_blocking_for_seconds: any } },
  written_book_content: { keys: { title: any, author: any, pages: list(textSchema), generation: any } },
};
export const componentsSchema = (d: McData): Schema => ({
  keys: Object.fromEntries(d.list("data_component_type").map((k) => [k, COMPONENTS[k] ?? any])),
});

/** Item-NBT bis 1.20.4 */
export const itemTagSchema: Schema = {
  keys: {
    display: { keys: { Name: any, Lore: any, color: any } },
    Enchantments: list({ keys: { id: reg("enchantment"), lvl: any } }),
    StoredEnchantments: list({ keys: { id: reg("enchantment"), lvl: any } }),
    Unbreakable: bool,
    Damage: any,
    HideFlags: any,
    CustomModelData: any,
    RepairCost: any,
    AttributeModifiers: list({
      keys: { AttributeName: reg("attribute"), Name: any, Amount: any, Operation: values("0", "1", "2"), Slot: values("mainhand", "offhand", "head", "chest", "legs", "feet"), UUID: any },
    }),
    CanDestroy: list(reg("block")),
    CanPlaceOn: list(reg("block")),
    BlockEntityTag: { keys: { Command: any, auto: bool, Items: any, CustomName: any } },
    BlockStateTag: any,
    EntityTag: { keys: { id: reg("entity_type") } },
    Potion: reg("potion"),
    CustomPotionColor: any,
    SkullOwner: any,
    Trim: { keys: { material: reg("trim_material"), pattern: reg("trim_pattern") } },
  },
};

/** Entities ohne Leben, KI und Ausrüstung */
const NOT_LIVING = new Set(["item", "arrow", "tnt", "falling_block", "experience_orb", "item_frame", "glow_item_frame", "painting", "block_display", "item_display", "text_display", "interaction", "marker", "area_effect_cloud", "lightning_bolt", "firework_rocket", "end_crystal"]);

/** Entity-NBT, passend zum Typ (id ohne "minecraft:") */
export const entitySchema = (id?: string): ((d: McData) => Schema) => (d) => {
  const modern = d.since("1.21.8");
  const keys: Record<string, SchemaRef> = {
    CustomName: textSchema,
    CustomNameVisible: bool,
    Tags: list(any),
    NoGravity: bool,
    Silent: bool,
    Invulnerable: bool,
    Glowing: bool,
    Fire: any,
    Motion: any,
    Rotation: any,
    Pos: any,
    UUID: any,
    Passengers: list((dd) => ({ keys: { id: reg("entity_type"), ...entitySchema()(dd).keys } })),
  };
  const display = id?.endsWith("_display");
  if (!id || !NOT_LIVING.has(id)) {
    Object.assign(keys, {
      Health: any,
      [d.since("1.20.4") ? "active_effects" : "ActiveEffects"]: d.since("1.20.4") ? effectList : any,
      [d.since("1.21.1") ? "attributes" : "Attributes"]: d.since("1.21.1")
        ? list({ keys: { id: reg("attribute"), base: any } })
        : list({ keys: { Name: reg("attribute"), Base: any } }),
      ...(modern
        ? {
            equipment: {
              keys: Object.fromEntries(["mainhand", "offhand", "head", "chest", "legs", "feet", "body", "saddle"].map((s) => [s, itemStackSchema])),
            },
            drop_chances: any,
          }
        : { HandItems: list(itemStackSchema), ArmorItems: list(itemStackSchema), HandDropChances: any, ArmorDropChances: any }),
    } satisfies Record<string, SchemaRef>);
    if (id !== "armor_stand" && id !== "player" && id !== "mannequin") {
      Object.assign(keys, { NoAI: bool, PersistenceRequired: bool, CanPickUpLoot: bool, DeathLootTable: reg("loot_table"), IsBaby: bool, Age: any });
    }
  }
  if (id === "armor_stand") Object.assign(keys, { Invisible: bool, Marker: bool, Small: bool, ShowArms: bool, NoBasePlate: bool, DisabledSlots: any, Pose: { keys: { Head: any, Body: any, LeftArm: any, RightArm: any, LeftLeg: any, RightLeg: any } } });
  if (id === "creeper") Object.assign(keys, { powered: bool, ExplosionRadius: any, Fuse: any, ignited: bool });
  if (id === "tnt") Object.assign(keys, d.since("1.20.4") ? { fuse: any, explosion_power: any } : { Fuse: any });
  if (id === "item") Object.assign(keys, { Item: itemStackSchema, PickupDelay: any, Age: any, Health: any });
  if (id === "falling_block") Object.assign(keys, { BlockState: { keys: { Name: reg("block"), Properties: any } }, Time: any, DropItem: bool });
  if (id === "item_frame" || id === "glow_item_frame") Object.assign(keys, { Item: itemStackSchema, Facing: any, Invisible: bool, Fixed: bool });
  if (id === "slime" || id === "magma_cube") Object.assign(keys, { Size: any });
  if (id === "interaction") Object.assign(keys, { width: any, height: any, response: bool });
  if (id === "villager" || id === "zombie_villager") {
    const trade: SchemaRef = { keys: { buy: itemStackSchema, buyB: itemStackSchema, sell: itemStackSchema, maxUses: any, rewardExp: bool } };
    Object.assign(keys, { VillagerData: { keys: { profession: reg("villager_profession"), type: reg("villager_type"), level: any } }, Offers: { keys: { Recipes: list(trade) } } });
  }
  if (display) {
    Object.assign(keys, {
      transformation: { keys: { translation: any, left_rotation: any, scale: any, right_rotation: any } },
      billboard: values("fixed", "vertical", "horizontal", "center"),
      brightness: { keys: { sky: any, block: any } },
      view_range: any,
      width: any,
      height: any,
      shadow_radius: any,
      shadow_strength: any,
      glow_color_override: any,
      interpolation_duration: any,
      start_interpolation: any,
      teleport_duration: any,
    } satisfies Record<string, SchemaRef>);
    if (id === "text_display") Object.assign(keys, { text: textSchema, alignment: values("center", "left", "right"), background: any, line_width: any, text_opacity: any, shadow: bool, see_through: bool, default_background: bool });
    if (id === "item_display") Object.assign(keys, { item: itemStackSchema, item_display: values("none", "gui", "head", "ground", "fixed", "firstperson_righthand", "firstperson_lefthand", "thirdperson_righthand", "thirdperson_lefthand") });
    if (id === "block_display") Object.assign(keys, { block_state: { keys: { Name: reg("block"), Properties: any } } });
  }
  return { keys };
};

/** Block-NBT (Truhen, Schilder, Spawner, Befehlsblöcke …) */
export const blockEntitySchema = (id?: string): ((d: McData) => Schema) => (d) => {
  if (!id) return {};
  if (id.endsWith("command_block")) return { keys: { Command: any, auto: bool, powered: bool, TrackOutput: bool, CustomName: textSchema } };
  if (id.endsWith("sign")) {
    const side: SchemaRef = { keys: { messages: list(textSchema), color: { values: DYES }, has_glowing_text: bool } };
    return { keys: { front_text: side, back_text: side, is_waxed: bool } };
  }
  if (id === "spawner") {
    return {
      keys: { SpawnData: { keys: { entity: { keys: { id: reg("entity_type"), ...entitySchema()(d).keys } } } }, Delay: any, MinSpawnDelay: any, MaxSpawnDelay: any, SpawnCount: any, SpawnRange: any, MaxNearbyEntities: any, RequiredPlayerRange: any },
    };
  }
  if (/chest|barrel|shulker_box|hopper|dispenser|dropper|furnace|smoker|brewing_stand/.test(id)) {
    const stack = itemStackSchema(d);
    return { keys: { Items: list({ keys: { Slot: any, ...stack.keys } }), CustomName: textSchema, LootTable: reg("loot_table"), [modernLock(d)]: any } };
  }
  return {};
};
const modernLock = (d: McData) => (d.since("1.21.4") ? "lock" : "Lock");

/** Einstellungen von Partikeln (ab 1.20.5 in {…}) */
export const PARTICLE_OPTIONS: Record<string, Schema> = {
  dust: { keys: { color: any, scale: any } },
  dust_color_transition: { keys: { from_color: any, to_color: any, scale: any } },
  block: { keys: { block_state: reg("block") } },
  block_marker: { keys: { block_state: reg("block") } },
  block_crumble: { keys: { block_state: reg("block") } },
  dust_pillar: { keys: { block_state: reg("block") } },
  falling_dust: { keys: { block_state: reg("block") } },
  item: { keys: { item: reg("item") } },
  entity_effect: { keys: { color: any } },
  tinted_leaves: { keys: { color: any } },
  sculk_charge: { keys: { roll: any } },
  shriek: { keys: { delay: any } },
  vibration: { keys: { destination: any, arrival_in_ticks: any } },
  trail: { keys: { target: any, color: any, duration: any } },
};
