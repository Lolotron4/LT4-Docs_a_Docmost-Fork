// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Kaltgang": Geräte, Module, Standorte und Preise. Spielstände merken sich Listennummern: nur hinten anfügen.

/** Rechenschritte pro Sekunde und pro Spieltag (90 Sekunden) */
export const CA_HZ = 5;
export const CA_DAY = 90 * CA_HZ;

/** Kabelarten: Strom, Netzwerk, Kühlmittel */
export const CA_CABLES = [
  { id: "power", price: 4 },
  { id: "net", price: 2 },
  { id: "coolant", price: 25 },
] as const;
/** So lang darf ein Kabel höchstens sein (Meter, waagerecht und senkrecht gezählt) */
export const CA_REACH = 30;

export interface CaKind {
  id: string;
  group: "rack" | "power" | "net" | "cool" | "fixed";
  price: number;
  /** Eigenverbrauch in Watt */
  watt: number;
  level: number;
  /** Anschlüsse je Kabelart: Eingänge und Ausgänge */
  in: [number, number, number];
  out: [number, number, number];
  /** Watt, die durchgehen dürfen bzw. an Wärme weggeschafft werden */
  cap: number;
  slots?: number;
  /** Akku: Sekunden bei voller Last */
  secs?: number;
  /** Reichweite der kalten Luft: Länge und Breite in Feldern */
  zone?: [number, number];
}
const kind = (id: string, group: CaKind["group"], level: number, price: number, watt: number, cap: number, ins: CaKind["in"], out: CaKind["out"], more: Partial<CaKind> = {}): CaKind => ({ id, group, level, price, watt, cap, in: ins, out, ...more });
export const CA_KINDS: CaKind[] = [
  kind("feed", "fixed", 1, 0, 0, 0, [1, 0, 0], [0, 0, 0]),
  kind("router", "fixed", 1, 0, 0, 0, [0, 0, 0], [0, 0, 0]),
  // Strom- und Netzeingänge eines Racks hängen von seinen Modulen ab (caPlugs, caSockets)
  kind("rack", "rack", 1, 600, 0, 0, [2, 1, 1], [0, 0, 0], { slots: 6 }),
  kind("bigrack", "rack", 5, 4_000, 0, 0, [2, 1, 1], [0, 0, 0], { slots: 10 }),
  kind("cooler", "cool", 1, 800, 300, 3_500, [1, 0, 0], [0, 0, 0], { zone: [6, 3] }),
  kind("bigcooler", "cool", 5, 9_000, 1_500, 30_000, [1, 0, 0], [0, 0, 0], { zone: [10, 5] }),
  kind("chiller", "cool", 7, 45_000, 5_000, 150_000, [1, 0, 0], [0, 0, 8]),
  kind("pdu", "power", 1, 300, 0, 6_000, [1, 0, 0], [6, 0, 0]),
  kind("bigpdu", "power", 4, 3_500, 0, 45_000, [1, 0, 0], [8, 0, 0]),
  kind("busbar", "power", 7, 30_000, 0, 400_000, [1, 0, 0], [14, 0, 0]),
  kind("switch", "net", 1, 250, 40, 0, [1, 1, 0], [0, 8, 0]),
  kind("bigswitch", "net", 5, 4_000, 200, 0, [1, 1, 0], [0, 24, 0]),
  kind("ups", "power", 3, 2_000, 50, 6_000, [1, 0, 0], [3, 0, 0], { secs: 75 }),
  kind("bigups", "power", 7, 40_000, 400, 150_000, [1, 0, 0], [6, 0, 0], { secs: 75 }),
  kind("generator", "power", 4, 9_000, 0, 60_000, [0, 0, 0], [1, 0, 0]),
  kind("biggenerator", "power", 8, 180_000, 0, 2_500_000, [0, 0, 0], [1, 0, 0]),
];
export const CA_FEED = 0;
export const CA_ROUTER = 1;
export const caKindIndex = (id: string) => CA_KINDS.findIndex((k) => k.id === id);

/** Module: Kennung = Art × 10 + Generation (1–5). units = Recheneinheiten, bei Netzteilen Watt */
export const CA_MODULES = [
  { id: "cpu", units: [10, 24, 60, 150, 400], watt: [150, 250, 420, 700, 1_200], price: [400, 900, 2_100, 4_800, 12_000] },
  { id: "gpu", units: [10, 28, 80, 220, 600], watt: [300, 550, 1_000, 1_800, 3_200], price: [900, 2_300, 5_800, 14_000, 34_000] },
  { id: "ram", units: [30, 75, 190, 500, 1_350], watt: [40, 60, 90, 140, 220], price: [250, 600, 1_400, 3_400, 8_500] },
  { id: "psu", units: [800, 1_600, 3_200, 7_000, 14_000], watt: [0, 0, 0, 0, 0], price: [200, 450, 1_000, 2_300, 5_500] },
  // Doppelnetzteil: gleiche Leistung, aber zwei Stromanschlüsse
  { id: "psu2", units: [800, 1_600, 3_200, 7_000, 14_000], watt: [0, 0, 0, 0, 0], price: [350, 800, 1_800, 4_100, 9_800] },
  // Rack-Switch: units = Module, die er im Rack ans Netz bringt
  { id: "lan", units: [4, 6, 8, 9, 9], watt: [20, 30, 50, 80, 130], price: [150, 350, 800, 1_800, 4_500] },
] as const;
export const CA_GEN_LEVEL = [1, 3, 5, 7, 9];
export const CA_GPU_LEVEL = 2;
export const CA_DUAL_LEVEL = 3;
export const caModule = (code: number) => {
  const m = CA_MODULES[Math.floor(code / 10) - 1];
  const g = (code % 10) - 1;
  return { id: m.id, gen: g + 1, units: m.units[g], watt: m.watt[g], price: m.price[g], level: Math.max(m.id === "gpu" ? CA_GPU_LEVEL : m.id === "psu2" ? CA_DUAL_LEVEL : 1, CA_GEN_LEVEL[g]) };
};
export const caModuleOk = (code: unknown) => Number.isInteger(code) && (code as number) > 10 && (code as number) < 66 && (code as number) % 10 >= 1 && (code as number) % 10 <= 5;
/** Geräte im Lager: Kennung = CA_BOXED + Nummer in CA_KINDS; so viele Lagerplätze belegen sie (ein Modul: 1) */
export const CA_BOXED = 100;
const ROOM: Record<string, number> = {
  rack: 4, bigrack: 8, cooler: 3, bigcooler: 6, chiller: 10, pdu: 2, bigpdu: 4, busbar: 8, switch: 2, bigswitch: 3, ups: 3, bigups: 8, generator: 6, biggenerator: 12,
};
export const caRoom = (code: number) => (code < CA_BOXED ? 1 : ROOM[CA_KINDS[code - CA_BOXED].id]);
export const caStockOk = (code: unknown) => caModuleOk(code) || (Number.isInteger(code) && !!ROOM[CA_KINDS[(code as number) - CA_BOXED]?.id]);

/** Wofür ein Rack rechnet */
export const CA_USES = [{ id: "host", level: 1 }, { id: "mine", level: 2 }, { id: "ai", level: 4 }] as const;

/** Standorte: Der Raum wächst nach rechts und nach vorn, alles bleibt stehen */
export const CA_PLACES = [
  { id: "garage", w: 8, h: 6, price: 0, level: 1 },
  { id: "workshop", w: 12, h: 9, price: 12_000, level: 3 },
  { id: "hall", w: 18, h: 13, price: 150_000, level: 6 },
  { id: "center", w: 26, h: 18, price: 4_000_000, level: 9 },
];
/** Hausanschluss in Watt und Internetleitung in Recheneinheiten, place = nötiger Standort */
export const CA_FEEDS = [
  { cap: 5_000, price: 0, place: 0 }, { cap: 18_000, price: 1_500, place: 0 }, { cap: 70_000, price: 9_000, place: 1 },
  { cap: 280_000, price: 70_000, place: 2 }, { cap: 1_000_000, price: 450_000, place: 2 }, { cap: 4_000_000, price: 6_000_000, place: 3 },
];
export const CA_LINES = [
  { cap: 120, price: 0, place: 0 }, { cap: 700, price: 1_000, place: 0 }, { cap: 4_000, price: 7_000, place: 1 },
  { cap: 25_000, price: 50_000, place: 2 }, { cap: 120_000, price: 300_000, place: 2 }, { cap: 700_000, price: 3_000_000, place: 3 },
];
export const CA_FEED_PORTS = (level: number) => 4 + 3 * level;
export const CA_ROUTER_PORTS = (level: number) => 3 + 2 * level;
/** Kabeltrupp: schließt neue Geräte von selbst an */
export const CA_CREW = { price: 6_000, level: 4 };

/** Lager: Plätze für ausgebaute Module; ohne Lager werden sie verkauft */
export const CA_DEPOTS = [{ cap: 0, price: 0, level: 1 }, { cap: 12, price: 500, level: 1 }, { cap: 40, price: 3_000, level: 3 }, { cap: 150, price: 25_000, level: 5 }, { cap: 600, price: 250_000, level: 7 }];

/** Personal: Lohn pro Tag, wächst mit dem Standort */
export const CA_STAFF = [
  { id: "technician", level: 2, wage: 120, max: 4 },
  { id: "admin", level: 3, wage: 130, max: 3 },
  { id: "cleaner", level: 2, wage: 60, max: 2 },
  { id: "sales", level: 5, wage: 250, max: 1 },
];
export const CA_WAGE_PLACE = [1, 2, 6, 25];
export const CA_LOANS = [4_000, 25_000, 250_000, 2_500_000];

/** Ruf, ab dem die Stufe erreicht ist */
export const CA_LEVELS = [0, 15, 45, 110, 230, 430, 750, 1_200, 1_750, 2_700];
/** Größe der Anfragen je Stufe, falls das eigene Rechenzentrum kleiner ist */
export const CA_DEMAND = [12, 20, 35, 60, 110, 200, 400, 900, 2_000, 5_000];

/** Erfundene Kundschaft, je Zeile eine Art von Auftrag; gpu = braucht Grafikeinheiten */
export const CA_CLIENTS = [
  { gpu: false, names: ["Bäckerei Krümel", "Autohaus Beule", "Pizzeria Quattro", "Friseur Scherenschnitt", "Sportverein Abseits"] },
  { gpu: false, names: ["Kaufrausch24", "Sockenkiste", "Teeversand Zieh", "Schraubenwelt", "Ramschpalast"] },
  { gpu: false, names: ["Blockland-Server", "Drachengilde", "Pixelritter", "Turmbau Online", "Quizkeller"] },
  { gpu: false, names: ["Stadtwerke Strombach", "Klinik Pulsnitz", "Sparbank Taler", "Versicherung Obacht", "Bahnhof Verspätung"] },
  { gpu: true, names: ["Trickfilm Zappel", "Render-Remise", "Kino Flimmer", "Studio Pixelsuppe", "Architekt Schief"] },
  { gpu: true, names: ["Wetterdienst Huch", "Labor Reagenz", "Sternwarte Guck", "Institut Formel", "Motorenwerk Brumm"] },
];

/** KI-Produkte: Größe in Grafikeinheiten bei vollem Andrang */
export const CA_AI_TYPES = ["chat", "image", "translate", "voice", "code", "video"] as const;
export const CA_AI_SIZES = [{ units: 30, level: 4 }, { units: 130, level: 6 }, { units: 600, level: 8 }];
export const CA_AI_GEN_MAX = 8;
/** Nummer des Trainings, das statt eines Produkts die nächste Modellgeneration bringt */
export const CA_AI_MODEL = CA_AI_TYPES.length;
