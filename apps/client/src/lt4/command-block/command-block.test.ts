// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { createMcEntry, MC_COMMAND_VERSIONS, mcFlatten, normalizeMcEntries, type McCommandVersion } from "@docmost/editor-ext";
import { loadMcData } from "./mc-data";
import { analyzeCommand, completeCommand } from "./mc-parser";
import { areaSelector, axisQuaternion, formatCommand, hexToInt, importCommands, toGive, toMcFunction, toSetblocks } from "./mc-tools";

const check = async (cmd: string, v: McCommandVersion = "26.4") => analyzeCommand(cmd, await loadMcData(v));
const suggest = async (cmd: string, v: McCommandVersion = "26.4") => {
  const at = cmd.indexOf("|");
  const raw = at < 0 ? cmd : cmd.slice(0, at) + cmd.slice(at + 1);
  return completeCommand(raw, at < 0 ? raw.length : at, await loadMcData(v));
};
const names = async (cmd: string, v?: McCommandVersion) => (await suggest(cmd, v)).items.map((i) => i.value);

const VALID: [string, McCommandVersion?][] = [
  ["/say Hallo Welt!"],
  ["give @p diamond_sword[enchantments={sharpness:5,unbreaking:3},custom_name={text:\"Excalibur\",color:\"gold\"}] 1"],
  ["give @a minecraft:stone 64"],
  ['give @p diamond_sword[custom_name=\'{"text":"Alt"}\',unbreakable={}]', "1.21.1"],
  ["give @p diamond_sword{Enchantments:[{id:\"minecraft:sharpness\",lvl:5s}],display:{Name:'{\"text\":\"X\"}'}} 1", "1.20.4"],
  ["execute as @a[distance=..5,scores={kills=1..}] at @s if block ~ ~-1 ~ stone run say hi"],
  ["execute as @e[type=!player,limit=1,sort=nearest] at @s run tp @s ~ ~1 ~"],
  ["execute store result score @s kills run data get entity @s Health"],
  ["execute if score @s a >= @s b run setblock ~ ~ ~ oak_stairs[facing=north,half=top]"],
  ["execute if items entity @s weapon.mainhand diamond_sword run say hi", "1.21.1"],
  ["tp @s 10 64.5 -3 90 0"],
  ["tp @s ^ ^ ^5"],
  ["tp ~ ~10 ~"],
  ["teleport Steve Alex"],
  ["effect give @a speed infinite 1 true"],
  ["effect give @a speed 10 255"],
  ['tellraw @a [{"text":"Hi ","color":"red"},{"selector":"@s"}]'],
  ['tellraw @a {"text":"Klick","clickEvent":{"action":"run_command","value":"/say x"}}', "1.20.4"],
  ['tellraw @a "Hallo"', "1.20.1"],
  ['title @a title {"text":"Los!"}'],
  ["summon zombie ~ ~ ~ {NoAI:1b,CustomName:\"Bob\",Tags:[\"a\",\"b\"],Motion:[0.0,1.0,0.0]}"],
  ["summon minecraft:block_display ~ ~ ~ {block_state:{Name:\"minecraft:stone\"},transformation:{translation:[0f,0f,0f],left_rotation:[0f,0f,0f,1f],scale:[1f,1f,1f],right_rotation:[0f,0f,0f,1f]}}"],
  ["fill ~-5 ~ ~-5 ~5 ~ ~5 air replace #minecraft:logs"],
  ["setblock 0 64 0 chest[facing=west]{Items:[{Slot:0b,id:\"diamond\",count:3}]}"],
  ["particle dust{color:[1.0,0.0,0.0],scale:1.0} ~ ~ ~ 0 0 0 0 10"],
  ["particle dust 1 0 0 1 ~ ~ ~ 0 0 0 0 10", "1.20.4"],
  ["particle flame ~ ~1 ~ 0.2 0.2 0.2 0.01 20 force @a"],
  ["playsound entity.player.levelup master @a ~ ~ ~ 1 1.5"],
  ["playsound meinpaket:musik.boss master @a"],
  ["scoreboard objectives add kills playerKillCount \"Kills\""],
  ["scoreboard objectives add s minecraft.mined:minecraft.stone"],
  ["scoreboard players operation @s a += #const b"],
  ["scoreboard players set * kills 0"],
  ["gamemode creative @a[gamemode=!creative,gamemode=!spectator]"],
  ["gamerule keepInventory true", "1.21.8"],
  ["gamerule keep_inventory true"],
  ["data modify storage meins:daten liste append value {a:1b,b:\"x\"}"],
  ["data get entity @s Inventory[{Slot:0b}].id"],
  ["clear @s *[custom_data~{kristall:1b}] 0"],
  ["schedule function meins:start 5s append"],
  ["function #meins:alle"],
  ["weather clear 1d"],
  ["time set day", "1.21.8"],
  ["bossbar set meins:boss players @a"],
  ["team modify rot color red"],
  ["attribute @s max_health base set 40"],
  ["attribute @s generic.max_health base set 40", "1.20.4"],
  ["loot give @s loot minecraft:chests/simple_dungeon"],
  ["locate structure #minecraft:village"],
  ["return run say x"],
  ["say :( das (ist ok"],
  ["ride @s mount @e[type=pig,limit=1]"],
];

const INVALID: [string, RegExp, McCommandVersion?][] = [
  ["give @p diamnd_sword", /Did you mean/],
  ["give @p", /not finished/],
  ["item replace entity @s weapon with stone 200", /at most 99/],
  ["gamemode 1", /not possible/],
  ["gamemode creativ", /Did you mean/],
  ["tp @s ~ ~", /coordinates/],
  ["tp @s ^ ~ ^", /mixed/],
  ["setblock ~ ~ ~ oak_stairs[facing=up]", /does not exist for this block state/],
  ["setblock ~ ~ ~ stone[facing=up]", /no block states/],
  ["setblock ~ ~ ~ dirt{a:1", /closing/],
  ["give @p diamond_sword{Unbreakable:1b}", /square brackets/],
  ["give @p diamond_sword[unbreakable={}]", /only exist since 1\.20\.5/, "1.20.4"],
  ["data get entity @e", /Only one target/],
  ["effect give @a[type=player] speed", /type/],
  ["kill @e[limt=1]", /Did you mean/],
  ["kill @e[limit=1", /closing/],
  ["kill @e[distance=5..1]", /smaller/],
  ["give @e stone", /Only players/],
  ["say", /not finished/],
  ["give  @p stone", /space too many/],
  ["replaceitem entity @s weapon stone", /no longer exists/],
  ["give @p mace", /only in/, "1.20.4"],
  ["summon Zombie", /lower case/],
  ["execute as @a run", /not finished/],
  ["execute as @a run give @p stone abc", /whole number/],
  ["kill @n", /not a valid selector/, "1.20.6"],
  ["weather sunny", /possible: /],
  ["gamemode creative @a extra", /already end/],
];

describe("Befehle prüfen", () => {
  it.each(VALID)("gültig: %s (%s)", async (cmd, v) => {
    expect((await check(cmd, v)).issues).toEqual([]);
  });
  it.each(INVALID)("ungültig: %s", async (cmd, re, v) => {
    const a = await check(cmd, v);
    const errors = a.issues.filter((i) => i.level === "error");
    expect(errors.map((i) => i.key.replace("{{max}}", String(i.params?.max))).join("\n")).toMatch(re);
    expect(a.complete).toBe(false);
  });
  it("warnt nur bei Datenpaket-IDs, Plugin-Befehlen und Admin-Befehlen", async () => {
    for (const cmd of ["enchant @s sharpnes 1", "spawn", "op Steve"]) {
      const a = await check(cmd);
      expect(a.issues.map((i) => i.level)).toEqual(["warn"]);
    }
  });
  it("weist auf Schreibweisen vor 1.21.5 hin", async () => {
    expect((await check('tellraw @a {text:"x",clickEvent:{action:"run_command"}}')).issues[0].params?.near).toBe("click_event");
    expect((await check("give @p stone[custom_name='{\"text\":\"x\"}']")).issues[0].key).toMatch(/without quotation marks/);
  });
  it("Fehlerstellen passen auch bei umgebrochenem Text", async () => {
    const raw = "execute\n  as @a\n  run give @s diamnd";
    const i = (await check(raw)).issues[0];
    expect(raw.slice(i.s, i.e)).toBe("diamnd");
  });
  it("lädt alle Versionen", async () => {
    for (const v of MC_COMMAND_VERSIONS) {
      expect((await check("execute as @a at @s run give @s diamond 1", v)).issues).toEqual([]);
    }
  });
  it("stürzt bei keinem Teilstück ab", async () => {
    for (const [cmd, v] of VALID) for (let i = 0; i <= cmd.length; i++) {
      await check(cmd.slice(0, i), v);
      await suggest(cmd.slice(0, i), v);
    }
  });
});

describe("Vorschläge", () => {
  it.each([
    ["gi", "give"],
    ["/gi", "give"],
    ["give ", "@p"],
    ["give @", "@a"],
    ["give @p diam", "diamond_sword"],
    ["give @p minecraft:diam", "diamond_sword"],
    ["give @p diamond_sword[ench", "enchantments="],
    ["give @p diamond_sword[enchantments={sha", "sharpness"],
    ["kill @e[", "type="],
    ["kill @e[type=", "zombie"],
    ["kill @e[type=!zom", "zombie"],
    ["kill @e[type=#", "skeletons"],
    ["kill @e[type=cow,sort=", "nearest"],
    ["execute ", "as"],
    ["execute as @a ", "at"],
    ["execute as @a run ti", "title"],
    ["setblock ~ ~ ~ oak_stairs[", "facing="],
    ["setblock ~ ~ ~ oak_stairs[facing=", "north"],
    ["setblock ", "~ ~ ~"],
    ["setblock ~ ", "~ ~"],
    ["effect give @a ", "speed"],
    ['tellraw @a {text:"x",co', "color"],
    ['tellraw @a {text:"x",color:', '"gold"'],
    ['tellraw @a {text:"x",color:"go', '"gold"'],
    ["summon creeper ~ ~ ~ {po", "powered"],
    ["playsound entity.player.lev", "entity.player.levelup"],
    ["gamerule keep", "keep_inventory"],
    ["scoreboard objectives add x minecraft.mined:minecraft.sto", "minecraft.mined:minecraft.stone"],
    ["give @p sta| 3", "stick"],
  ])("%s → %s", async (cmd, want) => {
    if (want === "stick") expect(await names(cmd)).not.toContain("stick");
    else expect(await names(cmd)).toContain(want);
  });
  it("ersetzt ab der richtigen Stelle", async () => {
    expect((await suggest("give @p diam")).from).toBe(8);
    expect((await suggest("execute\n  as @a\n  r")).from).toBe(18);
    expect((await suggest("kill @e[type=!zom")).from).toBe(14);
  });
  it("beschreibt das nächste Argument", async () => {
    expect((await suggest("give @p stone ")).hints).toEqual([{ name: "count", p: "integer", o: { min: 1 } }]);
  });
  it("bietet nur an, was es in der Version gibt", async () => {
    expect(await names("give @p mac", "1.20.4")).not.toContain("mace");
    expect(await names("give @p mac")).toContain("mace");
  });
});

describe("Umbrechen und Export", () => {
  it("umgebrochene Befehle bleiben gleich und gültig", async () => {
    for (const [cmd, v] of VALID) {
      const data = await loadMcData(v ?? "26.4");
      const f = formatCommand(cmd, data);
      expect(mcFlatten(f).replace(/, /g, ",")).toBe(cmd.replace(/, /g, ","));
      expect(analyzeCommand(f, data).issues).toEqual([]);
      expect(formatCommand(f, data)).toBe(f);
    }
  });
  it("bricht execute und lange Klammern um", async () => {
    const f = formatCommand(VALID[5][0], await loadMcData("26.4"));
    expect(f.split("\n")).toEqual(["execute", "  as @a[distance=..5,scores={kills=1..}]", "  at @s", "  if block ~ ~-1 ~ stone", "  run say hi"]);
  });
  it("Text in Anführungszeichen bleibt unverändert", () => {
    expect(mcFlatten('say "a  b"')).toBe('say "a  b"');
    expect(mcFlatten("say a\n  b")).toBe("say a b");
    expect(mcFlatten('x {\n  a: 1,\n  b: "c, d"\n}')).toBe('x {a: 1,b: "c, d"}');
  });
  it("setblock- und give-Befehle sind selbst gültig", async () => {
    const entries = [
      createMcEntry({ kind: "repeat", auto: true, command: 'tellraw @a {"text":"a \\"b\\" \\\\ c"}' }),
      createMcEntry({ kind: "chain", conditional: true, command: "/say it's ok" }),
    ];
    for (const v of ["26.4", "1.20.6", "1.20.4"] as const) {
      const data = await loadMcData(v);
      for (const c of [...toSetblocks(entries, "west"), ...entries.map((e) => toGive(e, data))]) {
        expect(analyzeCommand(c, data).issues).toEqual([]);
      }
    }
    expect(toSetblocks(entries, "west")[1]).toBe(`setblock ~-2 ~ ~ chain_command_block[facing=west,conditional=true]{Command:"say it's ok",auto:1b} replace`);
  });
  it("mcfunction hin und zurück", () => {
    const list = importCommands("# Start\n/say a\n\nsay b \\\n  c\n");
    expect(list.map((e) => [e.kind, e.command, e.note])).toEqual([["impulse", "/say a", "Start"], ["chain", "say b c", ""]]);
    expect(toMcFunction("T", list)).toBe("# T\n\n# Start\nsay a\nsay b c\n");
  });
  it("Rechenhilfen", () => {
    expect(areaSelector([5, 60, 5], [1, 64, 9])).toBe("x=1,y=60,z=5,dx=4,dy=4,dz=4");
    expect(hexToInt("#FF8800")).toBe(16746496);
    expect(axisQuaternion("y", 90)).toBe("[0f,0.7071f,0f,0.7071f]");
  });
  it("fremde Daten werden bereinigt", () => {
    expect(normalizeMcEntries([null, { id: "a" }, { id: "a", kind: "x", auto: "ja" }]).map((e) => [e.id, e.kind, e.auto])).toEqual([["a", "impulse", false], ["a_", "impulse", false]]);
  });
});

describe("Übersetzung", () => {
  it("alle Meldungen der Prüfung gibt es auf Deutsch", async () => {
    const de = (await import("../../../public/locales/de-DE/translation.json")).default as Record<string, string>;
    const missing = new Set<string>();
    for (const [cmd, , v] of INVALID) for (let i = 1; i <= cmd.length; i++) {
      for (const x of (await check(cmd.slice(0, i), v)).issues) if (!de[x.key]) missing.add(x.key);
    }
    for (const [cmd, v] of VALID) for (let i = 1; i <= cmd.length; i++) {
      for (const x of (await check(cmd.slice(0, i), v)).issues) if (!de[x.key]) missing.add(x.key);
    }
    expect([...missing]).toEqual([]);
  });
});
