// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Hardware-Tycoon": alles rund um die Firma selbst – Regionen, Personal, Dienste, Ereignisse, Patente, Meilensteine.
// Alle Felder sind in älteren Spielständen leer; dort gilt dann das bisherige Verhalten.
import { curveAt, focusMatch, niceMoney, TycoonDesign, TycoonOwn, tycoonPrice, tycoonScale, usualTech } from "./tycoon";
import type { Curve, TycoonCat, TycoonLine } from "./tycoon-data";

// ------------------------------------------------------------------ Größe

/** Umsatz der letzten vier Quartale */
export const yearlySales = (own: { revenues?: number[] }) => (own.revenues ?? []).reduce((a, b) => a + b, 0);
/** Große Firmen forschen und entwickeln teurer: mehr Leute, mehr Labore, höhere Ansprüche. 1 = Garagenfirma */
export const sizeFactor = (own: { revenues?: number[] }, t: number) => Math.max(1, Math.pow(yearlySales(own) / (500_000 * tycoonScale(t)), 0.75));
/** Ab Stufe 7 bringt ein Gebäude nur noch die Hälfte */
export const levelEffect = (level: number) => Math.min(level, 6) + 0.5 * Math.max(0, level - 6);

// --------------------------------------------------------------- Regionen

export interface TycoonRegion {
  name: string;
  icon: string;
  share: Curve;
  /** Vorlieben: Nachfrage gegenüber dem Durchschnitt */
  taste: Partial<Record<TycoonCat, number>>;
  /** Schwerpunkt, der hier besonders zählt (0 Leistung, 1 Design, 2 Qualität, 3 Software) */
  likes: number;
}
export const TYCOON_REGIONS: TycoonRegion[] = [
  { name: "Europe", icon: "🌍", share: [[1975, 0.32], [2000, 0.3], [2028, 0.24]], taste: { phone: 1.2, desktop: 1.1, console: 0.8 }, likes: 2 },
  { name: "America", icon: "🌎", share: [[1975, 0.46], [2000, 0.4], [2028, 0.28]], taste: { server: 1.3, software: 1.2, desktop: 1.1 }, likes: 3 },
  { name: "Asia", icon: "🌏", share: [[1975, 0.22], [2000, 0.3], [2028, 0.48]], taste: { console: 1.4, game: 1.2, phone: 1.2, watch: 1.1 }, likes: 1 },
];
/** Anteil einer Region an der weltweiten Nachfrage, 0–1 */
export function regionShare(i: number, cat: TycoonCat, t: number): number {
  const weight = (r: TycoonRegion) => curveAt(r.share, t) * (r.taste[cat] ?? 1);
  return weight(TYCOON_REGIONS[i]) / TYCOON_REGIONS.reduce((a, r) => a + weight(r), 0);
}
/** Anteil der Welt, in dem die Firma verkauft. Ohne Angabe überall. */
export const regionReach = (own: { regions?: number[] }, cat: TycoonCat, t: number) => (own.regions ? own.regions.reduce((a, i) => a + regionShare(i, cat, t), 0) : 1);
/** Trifft der Entwurf den Geschmack der Regionen, in denen er verkauft wird? */
export function regionExtra(own: { regions?: number[] }, d: { cat: TycoonCat; focus: number[] }, t: number): number {
  if (!own.regions?.length) return 0;
  return own.regions.reduce((a, i) => a + regionShare(i, d.cat, t) * 0.05 * Math.max(-2, Math.min(2, d.focus[TYCOON_REGIONS[i].likes] - 2.5)), 0) / regionReach(own, d.cat, t);
}
export const regionCost = (own: { revenues?: number[] }, t: number) => niceMoney(60_000 * tycoonScale(t) * sizeFactor(own, t));
/** Vertrieb: so viel vom Umsatz kostet jede weitere Region */
export const TYCOON_REGION_RATE = 0.01;

// --------------------------------------------------------------- Personal

export interface TycoonPerson {
  id: number;
  name: string;
  /** Nummer in TYCOON_ROLES */
  role: number;
  /** 1 gut, 2 sehr gut, 3 Star */
  skill: number;
  /** Quartal des Ruhestands */
  until: number;
  /** eingestellt im Quartal */
  since?: number;
}
export const TYCOON_ROLES = [
  { name: "Chief engineer", icon: "🛠️", about: "New products are more advanced." },
  { name: "Quality expert", icon: "🔍", about: "New products have fewer faults." },
  { name: "Marketing genius", icon: "📣", about: "All products attract more buyers." },
  { name: "Head of research", icon: "🔬", about: "Research becomes cheaper." },
  { name: "Finance expert", icon: "💼", about: "Distribution and administration become cheaper." },
] as const;
export const TYCOON_PEOPLE = [
  "Ada Lovell", "Steffi Jobst", "Will Gatter", "Grete Hopp", "Linus Thorwald", "Nola Bushnagel", "Klaus Zausel", "Margo Hamill", "Shiro Miyata", "Gordy Moorland", "Hedda Lamarck", "Tim Bernauer", "Rosa Peri", "Ken Kutarago", "Lisa Sutter", "Jony Eifel",
  "Mira Meyerhoff", "Elton Muskat", "Satya Nadir", "Wozzy Steinberg", "Carla Fiorino", "Akio Moritz", "Susi Karell", "Marc Zuckerhut", "Vera Radtke", "Dennis Ritter", "Jensen Huangfu", "Bjarne Strauss", "Radia Perle", "Konny Zuse",
] as const;
export const TYCOON_MAX_STAFF = 5;
export const TYCOON_MIN_STAY = 8;
/** Können in einer Rolle; mehr als vier Punkte bringen nichts */
export const staffSkill = (own: { staff?: TycoonPerson[] }, role: number) => Math.min(4, (own.staff ?? []).reduce((a, p) => a + (p.role === role ? p.skill : 0), 0));
/** Gehalt pro Quartal, wächst mit der Firma */
export const wageOf = (p: { skill: number }, own: { revenues?: number[] }, t: number) => niceMoney(Math.pow(p.skill, 1.3) * (1500 * tycoonScale(t) + 0.0004 * yearlySales(own)));
export const hireCost = (p: { skill: number }, own: { revenues?: number[] }, t: number) => niceMoney(3 * wageOf(p, own, t));
/** Abwerben bei einer anderen Firma */
export const poachCost = (p: { skill: number }, own: { revenues?: number[] }, t: number) => niceMoney(12 * wageOf(p, own, t));

// ----------------------------------------------------------------- Dienste

export interface TycoonService {
  /** Nummer in TYCOON_SERVICES */
  i: number;
  users: number;
  /** 0 günstig, 1 normal, 2 teuer */
  price: number;
  since: number;
  earned: number;
}
export const TYCOON_SERVICES: { name: string; icon: string; from: number; about: string; uses: Partial<Record<TycoonCat, number>>; money: number }[] = [
  { name: "Game subscription", icon: "🎮", from: 2005, about: "For consoles and computers. Works better with several games of your own.", uses: { console: 1, desktop: 0.3, laptop: 0.2 }, money: 40 },
  { name: "Cloud storage", icon: "☁️", from: 2006, about: "For computers, laptops, phones and tablets.", uses: { desktop: 0.6, laptop: 1, phone: 0.6, tablet: 0.6 }, money: 14 },
  { name: "App marketplace", icon: "🛍️", from: 2008, about: "For phones, tablets and smartwatches.", uses: { phone: 1, tablet: 1, watch: 0.5 }, money: 12 },
];
export const TYCOON_SERVICE_PRICES = [{ name: "Low price", share: 0.5, money: 0.55 }, { name: "Normal price", share: 0.35, money: 1 }, { name: "High price", share: 0.2, money: 1.6 }] as const;
export const serviceCost = (own: { revenues?: number[] }, t: number) => niceMoney(18_000 * tycoonScale(t) * sizeFactor(own, t));
/** So viele Leute wollen den Dienst auf Dauer */
export function serviceGoal(i: number, price: number, base: Partial<Record<TycoonCat, number>>, games: number): number {
  const s = TYCOON_SERVICES[i];
  const people = (Object.keys(s.uses) as TycoonCat[]).reduce((a, c) => a + (base[c] ?? 0) * s.uses[c]!, 0);
  return Math.round(people * TYCOON_SERVICE_PRICES[price].share * (i === 0 ? 0.3 + 0.7 * Math.min(1, games / 3) : 1));
}
/** Einnahmen pro Quartal; Rechenzentren und Lizenzen kosten davon 40 % */
export const serviceIncome = (x: { i: number; users: number; price: number }) => Math.round(x.users * TYCOON_SERVICES[x.i].money * TYCOON_SERVICE_PRICES[x.price].money);
export const TYCOON_SERVICE_COST = 0.4;

// ------------------------------------------------------------- Testberichte

export interface TycoonReview {
  /** 1–100 */
  n: number;
  /** Nummern aus TYCOON_REVIEW: gelobt und bemängelt */
  good: number[];
  bad: number[];
}
export const TYCOON_REVIEW = [
  { good: "modern technology", bad: "outdated technology" }, { good: "high quality", bad: "too many faults" }, { good: "good value for money", bad: "too expensive" }, { good: "focus on the right things", bad: "misses what customers want" },
] as const;
const percent = (n: number) => Math.max(5, Math.min(100, n));
/** Note der Fachpresse zum Verkaufsstart */
export function reviewOf(p: { cat: TycoonCat; tech: number; defect: number; price: number; focus: number[]; genre?: number }, t: number): TycoonReview {
  const marks = [
    percent(70 + 9 * (p.tech - usualTech(p.cat, t))), percent(100 - 900 * p.defect), percent(78 - 60 * Math.log(p.price / tycoonPrice(p.cat, t))), percent(100 * Math.pow(focusMatch(p, 1), 1.5)),
  ];
  const n = Math.round(marks.reduce((a, m, i) => a + m * [0.35, 0.25, 0.2, 0.2][i], 0));
  const pick = (ok: (m: number) => boolean) => marks.flatMap((m, i) => (ok(m) ? [i] : []));
  return { n, good: pick((m) => m >= 82), bad: pick((m) => m < 58) };
}
/** Gute Noten ziehen anderthalb Jahre lang Kundschaft an */
export const reviewExtra = (p: { review?: TycoonReview }, age: number) => (p.review ? 0.007 * (p.review.n - 72) * Math.max(0, 1 - age / 6) : 0);

// -------------------------------------------------------------- Produktion

/** Feste Mengen sind billiger als Fertigung nach Bedarf */
export const TYCOON_PLAN_RATE = 0.92;
/** Lagerkosten pro Quartal, gemessen am Herstellungswert */
export const TYCOON_STORE_RATE = 0.03;
/** Restposten bringen beim Ausverkauf nur einen Teil der Kosten */
export const TYCOON_CLEAR_RATE = 0.5;

// --------------------------------------------------------------- Ereignisse

export interface TycoonEffect {
  /** Anteil am Jahresumsatz; negativ = kostet */
  cash?: number;
  brand?: number;
  /** Prozent */
  fans?: number;
  /** behebt die Mängel des Produkts */
  fix?: boolean;
  /** die Person geht */
  leaves?: boolean;
  /** Teile werden ein Jahr lang teurer, in Prozent */
  dear?: number;
}
export interface TycoonChoice {
  id: string;
  icon: string;
  text: string;
  from?: number;
  needs?: "faulty" | "staff" | "factory" | "product";
  /** Die letzte Möglichkeit gilt auch, wenn niemand entscheidet */
  options: { text: string; effect: TycoonEffect; risk?: { chance: number; effect: TycoonEffect } }[];
}
export const TYCOON_CHOICES: TycoonChoice[] = [
  { id: "recall", icon: "🔥", needs: "faulty", text: "Several {{name}} have overheated. The press is asking questions.", options: [
    { text: "Recall and repair everything", effect: { cash: -0.03, brand: 2, fans: 2, fix: true } }, { text: "Repair only when customers complain", effect: { cash: -0.01, brand: -2 } }, { text: "Say nothing", effect: {}, risk: { chance: 0.6, effect: { cash: -0.02, brand: -8, fans: -10 } } }] },
  { id: "leak", icon: "🔓", from: 1990, text: "Attackers have stolen customer data from your servers.", options: [
    { text: "Inform everyone and close the gap", effect: { cash: -0.015, brand: -1, fans: 1 } }, { text: "Close the gap quietly", effect: { cash: -0.008 }, risk: { chance: 0.5, effect: { brand: -6, fans: -8 } } }, { text: "Do nothing", effect: { brand: -5, fans: -6 }, risk: { chance: 0.5, effect: { cash: -0.03, brand: -5 } } }] },
  { id: "shortage", icon: "📦", needs: "product", text: "A supplier has burned down, parts are becoming scarce.", options: [
    { text: "Buy large stocks right away", effect: { cash: -0.015 } }, { text: "Wait and see", effect: {}, risk: { chance: 0.6, effect: { dear: 10 } } }, { text: "Accept higher prices", effect: { dear: 5 } }] },
  { id: "strike", icon: "✊", needs: "factory", text: "The workforce in your factory demands higher wages.", options: [
    { text: "Pay more", effect: { cash: -0.012, brand: 1 } }, { text: "Negotiate", effect: { cash: -0.005 }, risk: { chance: 0.4, effect: { cash: -0.015, brand: -2 } } }, { text: "Sit it out", effect: { brand: -3 }, risk: { chance: 0.5, effect: { cash: -0.03 } } }] },
  { id: "video", icon: "📱", from: 2006, needs: "product", text: "A video that tears {{name}} apart is spreading all over the world.", options: [
    { text: "Respond with humor", effect: { cash: -0.002 }, risk: { chance: 0.35, effect: { brand: -4 } } }, { text: "Invite the critic and improve the product", effect: { cash: -0.008, fans: 4, fix: true } }, { text: "Ignore it", effect: { brand: -2, fans: -3 } }] },
  { id: "lawsuit", icon: "⚖️", needs: "product", text: "A company claims that {{name}} violates its patent.", options: [
    { text: "Pay for a license", effect: { cash: -0.01 } }, { text: "Go to court", effect: { cash: -0.004 }, risk: { chance: 0.45, effect: { cash: -0.025, brand: -2 } } }, { text: "Ignore the letter", effect: {}, risk: { chance: 0.65, effect: { cash: -0.03, brand: -3 } } }] },
  { id: "poach", icon: "🧲", needs: "staff", text: "A competitor wants to hire {{name}} away from you.", options: [
    { text: "Offer a bonus", effect: { cash: -0.005 } }, { text: "Appeal to loyalty", effect: {}, risk: { chance: 0.5, effect: { leaves: true } } }, { text: "Let the person go", effect: { leaves: true } }] },
  { id: "schools", icon: "🏫", text: "Schools ask for computers they cannot afford.", options: [
    { text: "Donate generously", effect: { cash: -0.01, brand: 3, fans: 5 } }, { text: "Offer a discount", effect: { cash: -0.003, brand: 1 } }, { text: "Decline", effect: { brand: -1 } }] },
  { id: "flood", icon: "🌊", needs: "factory", text: "A storm has damaged your factory.", options: [
    { text: "Rebuild it better than before", effect: { cash: -0.02, brand: 1 } }, { text: "Repair the essentials", effect: { cash: -0.008, dear: 4 } }, { text: "Carry on somehow", effect: { dear: 10 } }] },
  { id: "press", icon: "🎤", text: "A big magazine wants to look behind the scenes for a week.", options: [
    { text: "Open all doors", effect: { brand: 4 }, risk: { chance: 0.3, effect: { brand: -6 } } }, { text: "Give a prepared tour", effect: { cash: -0.002, brand: 1 } }, { text: "Decline", effect: {} }] },
  { id: "waste", icon: "♻️", from: 1992, needs: "product", text: "Environmental groups criticize the mountains of electronic waste.", options: [
    { text: "Take back old devices for free", effect: { cash: -0.012, brand: 3, fans: 4 } }, { text: "Promise improvement", effect: { brand: 1 }, risk: { chance: 0.5, effect: { brand: -4, fans: -3 } } }, { text: "Reject the criticism", effect: { brand: -3 } }] },
];
/** Was ein Anteil am Jahresumsatz in Geld ausmacht; auch kleine Firmen spüren es */
export const effectMoney = (cash: number, own: { revenues?: number[] }, t: number) => Math.sign(cash) * niceMoney(Math.abs(cash) * Math.max(yearlySales(own), 150_000 * tycoonScale(t)));

// ----------------------------------------------------------------- Patente

export interface TycoonPatent {
  /** Firma */
  f: number;
  line: TycoonLine;
  level: number;
  until: number;
}
/** Wer eine Technik so viele Jahre vor dem Üblichen erforscht, bekommt das Patent */
export const TYCOON_PATENT_LEAD = 0.75;
export const TYCOON_PATENT_TIME = 24;
/** Lizenz auf den Anteil des Bauteils am Umsatz: Konkurrenz pauschal, gespielte Firmen für jedes Gerät mit dieser Technik */
export const TYCOON_PATENT_RATE = { rivals: 0.008, firms: 0.05 };
/** Gemeinsame Forschung: Jede der beiden Firmen zahlt nur diesen Anteil */
export const TYCOON_JOINT_RATE = 0.6;

// ------------------------------------------------- Meilensteine und Museum

export interface TycoonExhibit {
  id: string;
  name: string;
  cat: TycoonCat;
  color: string;
  since: number;
  sold: number;
  n?: number;
}
export const TYCOON_EXHIBITS = 40;
interface Facts {
  brand: number;
  fans?: number;
  cash: number;
  awards: number;
  regions?: number[];
  services?: TycoonService[];
  staff?: TycoonPerson[];
  open?: unknown[];
  total?: Partial<Record<TycoonCat, number>>;
  museum?: TycoonExhibit[];
}
const total = (f: Facts, cat: TycoonCat) => f.total?.[cat] ?? 0;
/** Reihenfolge fest: Spielstände merken sich die Kennung */
export const TYCOON_GOALS: { id: string; icon: string; name: string; done: (f: Facts, x: { place: number; patents: number; value: number }) => boolean }[] = [
  { id: "first", icon: "🚀", name: "First own product", done: (f) => !!f.museum?.length },
  { id: "pc", icon: "🖥️", name: "One million computers sold", done: (f) => total(f, "desktop") >= 1e6 },
  { id: "console", icon: "🎮", name: "Ten million consoles sold", done: (f) => total(f, "console") >= 1e7 },
  { id: "laptop", icon: "💻", name: "Ten million laptops sold", done: (f) => total(f, "laptop") >= 1e7 },
  { id: "phone", icon: "📱", name: "One million cell phones sold", done: (f) => total(f, "phone") >= 1e6 },
  { id: "phones", icon: "📲", name: "One billion cell phones sold", done: (f) => total(f, "phone") >= 1e9 },
  { id: "game", icon: "🕹️", name: "Ten million games sold", done: (f) => total(f, "game") >= 1e7 },
  { id: "review", icon: "📝", name: "A review with 90 points", done: (f) => !!f.museum?.some((x) => (x.n ?? 0) >= 90) },
  { id: "award", icon: "🏆", name: "Hardware of the year", done: (f) => f.awards > 0 },
  { id: "awards", icon: "🏅", name: "Hardware of the year five times", done: (f) => f.awards >= 5 },
  { id: "world", icon: "🌐", name: "Active in all regions", done: (f) => f.regions?.length === TYCOON_REGIONS.length },
  { id: "patents", icon: "📜", name: "Three patents at the same time", done: (_, x) => x.patents >= 3 },
  { id: "star", icon: "⭐", name: "A star on the team", done: (f) => !!f.staff?.some((p) => p.skill === 3) },
  { id: "gift", icon: "🎁", name: "Three programs given away", done: (f) => (f.open?.length ?? 0) >= 3 },
  { id: "services", icon: "☁️", name: "Three services on offer", done: (f) => (f.services?.length ?? 0) >= TYCOON_SERVICES.length },
  { id: "loved", icon: "❤️", name: "Reputation of 80", done: (f) => f.brand >= 80 },
  { id: "billion", icon: "💰", name: "One billion in the bank", done: (f) => f.cash >= 1e9 },
  { id: "top", icon: "👑", name: "Most valuable company", done: (_, x) => x.place === 1 },
  { id: "giant", icon: "🏙️", name: "Worth one trillion", done: (_, x) => x.value >= 1e12 },
  { id: "museum", icon: "🏛️", name: "25 products in the museum", done: (f) => (f.museum?.length ?? 0) >= 25 },
];

/** Zusätze durch Personal, die Region und die Presse, für Abrechnung und Vorschau */
export const firmExtra = (own: TycoonOwn, d: Pick<TycoonDesign, "cat" | "focus"> & { review?: TycoonReview }, age: number, t: number) => 0.05 * staffSkill(own, 2) + regionExtra(own, d, t) + reviewExtra(d, age);

// --------------------------------------------------------------- Forschung

/** Pausierte Forschung: "wait" läuft von selbst weiter, sobald ein Platz frei ist, "stop" erst auf Wunsch */
export type TycoonHold = "wait" | "stop";
/** Laborplätze je Forschung. Jeder weitere Platz hilft etwas weniger als der erste, weil sich die Teams absprechen müssen. */
export const researchSpeed = (places = 1): number => 1 + 0.7 * (places - 1);
/** Verbleibende Quartale, "left" zählt die Arbeit für einen einzelnen Platz */
export const quartersLeft = (j: { left: number; places?: number }, places = j.places): number => Math.max(1, Math.ceil(j.left / researchSpeed(places) - 1e-6));
export const labUsed = (jobs: { hold?: TycoonHold; places?: number }[]): number => researching(jobs).reduce((n, j) => n + (j.places ?? 1), 0);
/** Nur laufende Forschung belegt Plätze im Labor */
export const researching = <T extends { hold?: TycoonHold }>(jobs: T[]): T[] => jobs.filter((j) => !j.hold);
