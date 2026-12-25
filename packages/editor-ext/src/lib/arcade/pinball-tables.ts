// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Die Flippertische: Wände, Rampen, Löcher und Aufträge. Alle Tische sind eigene Entwürfe.
//
// Alle teilen sich Außenrand und Abschussbahn rechts, das Spielfeld reicht von x 20 bis 352. Eine Kugel ist
// 18 breit, Durchgänge brauchen mindestens 24. Nach Änderungen games.spec.ts im Server
// laufen lassen: Dort spielt eine einfache Automatik jeden Tisch und meldet Fallen und unerreichbare Teile.
export type PinballSeg = [number, number, number, number];
export type PinballPoint = [number, number];
export type PinballGoal = "bumper" | "target" | "lane" | "ramp" | "hole" | "spinner" | "bank";

export interface PinballLayout {
  walls: PinballSeg[];
  /** stoßen die Kugel ab */
  slings: PinballSeg[];
  /** move: wandert um dx hin und her, ganzer Weg in ticks Schritten */
  bumpers: { x: number; y: number; r: number; move?: { dx: number; ticks: number } }[];
  /** drop: getroffene Ziele verschwinden, bis ein Loch getroffen wird */
  banks: { segs: PinballSeg[]; drop?: boolean; bonus: number }[];
  /** Bahnen: x von, x bis, y. Alle zusammen erhöhen den Punktefaktor */
  lanes: [number, number, number][];
  /** Ist die Kugel in Pfadrichtung schnell genug, fährt sie den Pfad entlang, sonst prallt sie ab */
  ramps: { mouth: PinballSeg; path: PinballPoint[]; out: PinballPoint; points: number }[];
  /** Fängt die Kugel, wirft sie bei to mit out wieder aus; spread = größte seitliche Abweichung */
  holes: { x: number; y: number; r: number; to?: PinballPoint; out: PinballPoint; spread?: number; points: number }[];
  spinners: PinballSeg[];
  /** Kraftfelder: pull zieht zur Mitte, swirl dreht */
  wells: { x: number; y: number; r: number; pull: number; swirl: number }[];
  /** Die ersten beiden sind die unteren; side 1 zeigt nach links */
  flippers: { x: number; y: number; side: 0 | 1; len: number }[];
  /** Aufträge der Reihe nach, danach wieder von vorn */
  missions: [PinballGoal, number][];
}

const W = 372;
const flip = (x: number) => W - x;
const mirror = ([a, b, c, d]: PinballSeg): PinballSeg => [flip(a), b, flip(c), d];
const both = (s: PinballSeg[]): PinballSeg[] => [...s, ...s.map(mirror)];
const line = (...p: PinballPoint[]): PinballSeg[] => p.slice(1).map((q, i): PinballSeg => [p[i][0], p[i][1], q[0], q[1]]);
const round = (v: number) => Math.round(v * 1e6) / 1e6;

const ARC = line(
  ...Array.from({ length: 25 }, (_, i): PinballPoint => {
    const a = Math.PI + (Math.PI * i) / 24;
    return [round(200 + 180 * Math.cos(a)), round(190 + 180 * Math.sin(a))];
  }),
);
/** Außenrand und Abschussbahn */
const SHELL: PinballSeg[] = [...ARC, [20, 190, 20, 700], [380, 190, 380, 700], [352, 190, 352, 700]];
/** Führung zu den Flipperfingern und Rückseiten der Schleudern */
const LOWER = both([...line([52, 520], [52, 578], [116, 616]), ...line([84, 490], [84, 552], [124, 580])]);
const SLINGS = both([[84, 490, 124, 580]]);
const FLIPPERS: PinballLayout["flippers"] = [{ x: 122, y: 620, side: 0, len: 52 }, { x: flip(122), y: 620, side: 1, len: 52 }];
const BASE = { slings: SLINGS, banks: [], lanes: [], ramps: [], holes: [], spinners: [], wells: [], flippers: FLIPPERS };

const polar: PinballLayout = {
  ...BASE,
  walls: [...SHELL, [111, 88, 111, 118], [161, 78, 161, 112], [211, 78, 211, 112], [261, 88, 261, 118], ...LOWER],
  bumpers: [{ x: 126, y: 205, r: 22 }, { x: 246, y: 205, r: 22 }, { x: 186, y: 280, r: 24 }],
  banks: [{ segs: both([[26, 330, 26, 358], [26, 366, 26, 394], [26, 402, 26, 430]]), bonus: 5000 }],
  lanes: [[111, 161, 100], [161, 211, 100], [211, 261, 100]],
  missions: [["bumper", 12], ["target", 4], ["lane", 3], ["bumper", 25], ["bank", 1]],
};

/** Weltraum: Umlaufbahn links, schwarzes Loch als Wurmloch nach oben, Rampe einmal um den Tisch */
const space: PinballLayout = {
  ...BASE,
  walls: [
    ...SHELL, ...LOWER,
    ...line([54, 330], [54, 215], [70, 168]),
    [20, 366, 66, 412],
    ...line([318, 300], [318, 225]),
    [136, 78, 136, 108], [186, 74, 186, 104], [236, 78, 236, 108],
  ],
  bumpers: [{ x: 118, y: 218, r: 20 }, { x: 170, y: 165, r: 20 }, { x: 184, y: 240, r: 20 }],
  banks: [{ segs: [[346, 336, 346, 362], [346, 370, 346, 396], [346, 404, 346, 430]], bonus: 5000 }],
  lanes: [[136, 186, 92], [186, 236, 92]],
  ramps: [{ mouth: [94, 394, 128, 378], path: [[111, 386], [94, 330], [86, 250], [108, 135], [190, 72], [276, 90], [326, 170], [334, 330], [318, 440], [304, 486]], out: [0, 140], points: 1500 }],
  holes: [{ x: 256, y: 262, r: 13, to: [200, 50], out: [0, 60], spread: 90, points: 2000 }],
  spinners: [[20, 275, 54, 275]],
  wells: [{ x: 256, y: 262, r: 78, pull: 1100, swirl: 500 }],
  missions: [["bumper", 15], ["ramp", 1], ["spinner", 3], ["hole", 2], ["bank", 1], ["ramp", 3]],
};

/** Dschungeltempel: Steine wegschießen, dann ins Heiligtum. Dritter Flipper rechts oben für die Rampe */
const jungle: PinballLayout = {
  ...BASE,
  walls: [
    ...SHELL, ...LOWER,
    ...line([136, 268], [136, 200], [160, 178], [212, 178], [236, 200], [236, 268]),
    ...line([352, 368], [334, 396]),
    ...line([316, 300], [316, 226]),
  ],
  bumpers: [{ x: 84, y: 178, r: 20 }, { x: 276, y: 150, r: 20 }, { x: 180, y: 112, r: 20 }],
  banks: [
    { segs: [[139, 268, 160, 268], [163, 268, 184, 268], [188, 268, 209, 268], [212, 268, 233, 268]], drop: true, bonus: 3000 },
    { segs: [[26, 440, 26, 466], [26, 474, 26, 500]], bonus: 2000 },
  ],
  lanes: [[20, 52, 545], [52, 84, 525], [288, 320, 525], [320, 352, 545]],
  ramps: [{ mouth: [60, 404, 60, 366], path: [[60, 385], [40, 350], [34, 250], [62, 128], [130, 62], [216, 50], [296, 92], [332, 170], [334, 250]], out: [0, 100], points: 2000 }],
  holes: [{ x: 186, y: 216, r: 16, to: [120, 300], out: [-60, 40], spread: 90, points: 6000 }],
  spinners: [[316, 262, 352, 262]],
  flippers: [...FLIPPERS, { x: 332, y: 402, side: 1, len: 46 }],
  missions: [["target", 4], ["hole", 1], ["spinner", 3], ["ramp", 1], ["bumper", 20], ["hole", 2]],
};

/** Neonstadt: zwei Stockwerke mit je zwei Flippern, Aufzüge an beiden Seiten */
const neon: PinballLayout = {
  ...BASE,
  walls: [
    ...SHELL, ...LOWER,
    ...both([[20, 288, 98, 324]]),
    [100, 74, 100, 104], [143, 66, 143, 98], [186, 64, 186, 96], [229, 66, 229, 98], [272, 74, 272, 104],
  ],
  bumpers: [{ x: 112, y: 192, r: 19 }, { x: 186, y: 158, r: 21 }, { x: 260, y: 192, r: 19 }],
  banks: [{ segs: both([[26, 446, 26, 472], [26, 480, 26, 506]]), bonus: 4000 }],
  lanes: [[100, 143, 86], [143, 186, 82], [186, 229, 82], [229, 272, 86]],
  ramps: [
    { mouth: [20, 396, 66, 414], path: [[46, 406], [36, 370], [34, 300], [42, 220], [66, 160]], out: [120, -60], points: 1000 },
    { mouth: [352, 396, 306, 414], path: [[326, 406], [336, 370], [338, 300], [330, 220], [306, 160]], out: [-120, -60], points: 1000 },
  ],
  spinners: [[150, 400, 222, 400]],
  flippers: [...FLIPPERS, { x: 102, y: 328, side: 0, len: 46 }, { x: 270, y: 328, side: 1, len: 46 }],
  missions: [["spinner", 4], ["ramp", 2], ["bumper", 20], ["lane", 4], ["target", 4], ["ramp", 5]],
};

/** Vulkan: Rampe in den Krater, der die Kugel wieder ausspuckt */
const volcano: PinballLayout = {
  ...BASE,
  walls: [
    ...SHELL, ...LOWER,
    ...both(line([118, 336], [158, 232], [177, 262])),
    ...both([[62, 300, 62, 385], [20, 412, 66, 456]]),
  ],
  bumpers: [{ x: 78, y: 210, r: 19 }, { x: 294, y: 210, r: 19 }, { x: 122, y: 128, r: 19 }, { x: 250, y: 128, r: 19 }],
  banks: [{ segs: [[122, 340, 143, 340], [147, 340, 168, 340], [172, 340, 200, 340], [204, 340, 225, 340], [229, 340, 250, 340]], bonus: 5000 }],
  lanes: [[20, 62, 330], [310, 352, 330]],
  ramps: [{ mouth: [80, 424, 112, 408], path: [[96, 416], [86, 360], [88, 290], [116, 222], [150, 188], [186, 196]], out: [0, 90], points: 1000 }],
  holes: [{ x: 186, y: 252, r: 15, to: [186, 214], out: [0, -640], spread: 190, points: 3000 }],
  spinners: [[20, 360, 62, 360], [310, 360, 352, 360]],
  missions: [["target", 5], ["hole", 1], ["bumper", 25], ["spinner", 4], ["ramp", 2], ["hole", 4]],
};

/** Tiefsee: schwimmende Bumper, ein Strudel und zwei verbundene Muscheln */
const ocean: PinballLayout = {
  ...BASE,
  walls: [...SHELL, ...LOWER, ...line([92, 116], [120, 92]), ...line([280, 116], [252, 92]), [186, 80, 186, 108]],
  bumpers: [
    { x: 90, y: 172, r: 18, move: { dx: 80, ticks: 960 } },
    { x: 290, y: 236, r: 18, move: { dx: -100, ticks: 1200 } },
    { x: 92, y: 300, r: 16, move: { dx: 90, ticks: 840 } },
  ],
  banks: [{ segs: [[26, 384, 26, 410], [26, 418, 26, 444], [346, 384, 346, 410], [346, 418, 346, 444]], bonus: 5000 }],
  lanes: [[120, 186, 100], [186, 252, 100]],
  ramps: [{ mouth: [254, 384, 290, 400], path: [[272, 392], [294, 330], [312, 220], [286, 118], [200, 66], [108, 92], [52, 180], [42, 330], [54, 440], [68, 486]], out: [0, 140], points: 1500 }],
  holes: [
    { x: 40, y: 262, r: 13, to: [330, 300], out: [-240, -160], points: 1500 },
    { x: 332, y: 330, r: 13, to: [44, 236], out: [220, -200], points: 1500 },
  ],
  spinners: [],
  wells: [{ x: 186, y: 410, r: 66, pull: -150, swirl: 1500 }],
  missions: [["bumper", 12], ["hole", 2], ["lane", 2], ["ramp", 1], ["target", 6], ["hole", 5]],
};

export const PINBALL_TABLES = { space, jungle, neon, volcano, ocean, polar };
export type PinballTableId = keyof typeof PINBALL_TABLES;
export const pinballLayout = (id?: string): PinballLayout => PINBALL_TABLES[id as PinballTableId] ?? polar;
