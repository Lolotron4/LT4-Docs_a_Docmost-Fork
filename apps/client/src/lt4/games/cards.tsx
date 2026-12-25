// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Spielkarten als selbst gezeichnete SVGs, Kartenhand, Ablagestapel und Kartenflug.
// Die Farbkarten haben bewusst ein eigenes Aussehen (kein schräges Oval usw.), siehe docs/lt4/mini-games.md.
import { ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import { useElementSize } from "@mantine/hooks";
import { useTranslation } from "react-i18next";
import classes from "./cards.module.css";

export interface CardProps {
  onClick?: () => void;
  selected?: boolean;
  dim?: boolean;
  small?: boolean;
  /** als dicker Stapel zeichnen */
  thick?: boolean;
  label?: string;
  className?: string;
}
function CardShell({ onClick, selected, dim, small, thick, label, className, children, style }: CardProps & { children?: ReactNode; style?: React.CSSProperties }) {
  const cls = [classes.card, className, small && classes.small, thick && classes.thick, selected && classes.selected, dim && classes.dim].filter(Boolean).join(" ");
  return onClick ? (
    <button type="button" className={`${cls} ${classes.clickable}`} onClick={onClick} aria-label={label} aria-pressed={selected} style={style}>
      {children}
    </button>
  ) : (
    <div className={cls} role="img" aria-label={label} style={style}>
      {children}
    </div>
  );
}
const Face = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 100 142" aria-hidden>{children}</svg>;
/** Zeichnet den Inhalt oben links und gedreht unten rechts. */
const Twice = ({ children }: { children: ReactNode }) => (
  <>
    {children}
    <g transform="rotate(180 50 71)">{children}</g>
  </>
);

export const CardBack = ({ className, ...p }: CardProps) => (
  <CardShell {...p} className={[classes.back, className].filter(Boolean).join(" ")} label={p.label ?? "?"}>
    <Face>
      <rect x="4" y="4" width="92" height="134" rx="7" fill="none" stroke="#fff" strokeWidth="4" />
      <path d="M50 38 L76 71 L50 104 L24 71Z" fill="#1f2f86" stroke="#fff" strokeWidth="3" />
      <path d="M50 52 L55 66 L65 71 L55 76 L50 90 L45 76 L35 71 L45 66Z" fill="#ffd43b" />
    </Face>
  </CardShell>
);
export const CardSlot = ({ light, children, ...p }: CardProps & { light?: boolean; children?: ReactNode }) => (
  <CardShell {...p} className={light ? `${classes.slot} ${classes.lightSlot}` : classes.slot} label={p.label ?? "–"}>
    <span>{children}</span>
  </CardShell>
);
/** Kleine Karte vor der Kartenzahl einer Person */
export const CardIcon = () => <span className={classes.icon} aria-hidden />;

// ---------------------------------------------------- Französisches Blatt

const SUITS = ["♠", "♥", "♦", "♣"];
const INK = ["#1f2329", "#c92a2a", "#c92a2a", "#1f2329"];
// je 20 × 20, Mitte bei 10/10
const SUIT_PATHS = [
  "M10 0C12 4.5 20 7.5 20 13a4.6 4.6 0 0 1-8.4 2.4C11.8 17.6 12.6 19 14 20H6c1.4-1 2.2-2.4 2.4-4.6A4.6 4.6 0 0 1 0 13C0 7.5 8 4.5 10 0Z",
  "M10 19C7.5 14.5 0 11 0 5.6A5.2 5.2 0 0 1 10 3.8 5.2 5.2 0 0 1 20 5.6C20 11 12.5 14.5 10 19Z",
  "M10 0C12 4 14.5 7 18 10 14.5 13 12 16 10 20 8 16 5.5 13 2 10 5.5 7 8 4 10 0Z",
  "M10 0a4.8 4.8 0 0 1 4 7.5A4.8 4.8 0 1 1 11.6 14.6C11.8 17.2 12.6 19 14 20H6c1.4-1 2.2-2.8 2.4-5.4A4.8 4.8 0 1 1 6 7.5 4.8 4.8 0 0 1 10 0Z",
];
const Suit = ({ s, x, y, size, flip }: { s: number; x: number; y: number; size: number; flip?: boolean }) => (
  <path d={SUIT_PATHS[s]} fill={INK[s]} transform={`translate(${x} ${y}) scale(${size / 20}) rotate(${flip ? 180 : 0}) translate(-10 -10)`} />
);
const L = 34, M = 50, R = 66;
/** Lage der Zeichen je Zahl, untere Hälfte steht auf dem Kopf */
const PIPS: Record<string, [number, number][]> = {
  "2": [[M, 30], [M, 112]],
  "3": [[M, 30], [M, 71], [M, 112]],
  "4": [[L, 30], [R, 30], [L, 112], [R, 112]],
  "5": [[L, 30], [R, 30], [M, 71], [L, 112], [R, 112]],
  "6": [[L, 30], [R, 30], [L, 71], [R, 71], [L, 112], [R, 112]],
  "7": [[L, 30], [R, 30], [M, 50], [L, 71], [R, 71], [L, 112], [R, 112]],
  "8": [[L, 30], [R, 30], [M, 50], [L, 71], [R, 71], [M, 92], [L, 112], [R, 112]],
  "9": [[L, 30], [R, 30], [L, 57], [R, 57], [M, 71], [L, 85], [R, 85], [L, 112], [R, 112]],
  "10": [[L, 30], [R, 30], [M, 43], [L, 57], [R, 57], [L, 85], [R, 85], [M, 99], [L, 112], [R, 112]],
};
/** Obere Hälfte einer Bildkarte; J mit Federhut, Q mit Diadem, K mit Krone und Bart */
function Court({ r, s }: { r: string; s: number }) {
  const red = s === 1 || s === 2;
  const robe = red ? "#c92a2a" : "#364fc7";
  const dark = red ? "#8c1c1c" : "#1f2f86";
  const gold = "#f2b01e";
  const hair = r === "K" ? "#8a5a34" : r === "Q" ? (red ? "#e0a030" : "#5c3a21") : red ? "#a8602a" : "#4a3020";
  return (
    <g>
      {r === "Q" && <path d="M37 42C35 26 65 26 63 42L67 60H33Z" fill={hair} />}
      {r === "J" && <path d="M39 38H61L62 53H38Z" fill={hair} />}
      <path d="M24 71C24 60 33 56 41 54H59C67 56 76 60 76 71Z" fill={robe} />
      <path d="M43 54L50 66 57 54 62 56 53 71H47L38 56Z" fill={gold} />
      <path d="M30 71C30 65 33 61 36 60M70 71C70 65 67 61 64 60" stroke={dark} strokeWidth="2.5" fill="none" />
      <circle cx="50" cy="42" r="10.5" fill="#f8dcc0" stroke={dark} strokeWidth="0.8" />
      {r === "K" && <path d="M39.6 43C40 57 45 60 50 60S60 57 60.4 43C57 49 54 47.5 50 47.5S43 49 39.6 43Z" fill={hair} />}
      <circle cx="46" cy="41" r="1.3" fill="#212529" />
      <circle cx="54" cy="41" r="1.3" fill="#212529" />
      <path d={r === "K" ? "M47.5 51Q50 52.5 52.5 51" : "M46.5 46.5Q50 49 53.5 46.5"} stroke={r === "K" ? "#f8dcc0" : "#b0413e"} strokeWidth="1.4" fill="none" strokeLinecap="round" />
      {r === "K" && <path d="M38 35L35.5 20 43 27 50 17 57 27 64.5 20 62 35Z" fill={gold} stroke={dark} strokeWidth="1" strokeLinejoin="round" />}
      {r === "Q" && <path d="M39 35L38 26 44 30 50 22 56 30 62 26 61 35Q50 30 39 35Z" fill={gold} stroke={dark} strokeWidth="1" strokeLinejoin="round" />}
      {r === "J" && (
        <>
          <path d="M36 36C37 24 63 24 64 36Q50 31 36 36Z" fill={robe} stroke={dark} strokeWidth="1" />
          <path d="M60 31C68 27 71 21 70 16 63 18 58 23 58 29Z" fill={gold} />
        </>
      )}
      {r === "K" && <circle cx="50" cy="28" r="2.2" fill={robe} />}
    </g>
  );
}
const ACE_HIGH = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
const ACE_LOW = ["A", ...ACE_HIGH.slice(0, 12)];
/** Poker beginnt bei der 2, Solitär beim Ass. simple: große Zeichen für kleine Karten. */
export function FrenchCard({ card, aceLow, simple, ...p }: CardProps & { card: number | null; aceLow?: boolean; simple?: boolean }) {
  if (card === null) return <CardBack {...p} />;
  const s = Math.floor(card / 13);
  const r = (aceLow ? ACE_LOW : ACE_HIGH)[card % 13];
  return (
    <CardShell {...p} label={r + SUITS[s]}>
      <Face>
        {simple || p.small ? (
          <>
            <text x="8" y="42" fontSize={r === "10" ? 41 : 46} fill={INK[s]} letterSpacing={r === "10" ? -4 : 0}>{r}</text>
            <Suit s={s} x={78} y={27} size={28} />
            <Suit s={s} x={50} y={94} size={62} />
          </>
        ) : (
          <>
            <Twice>
              <text x="13" y="25" fontSize="25" textAnchor="middle" fill={INK[s]} letterSpacing={r === "10" ? -3 : 0}>{r}</text>
              <Suit s={s} x={13} y={39} size={15} />
            </Twice>
            {r === "A" && <Suit s={s} x={50} y={71} size={50} />}
            {PIPS[r]?.map(([x, y]) => <Suit key={`${x}-${y}`} s={s} x={x} y={y} size={20} flip={y > 71} />)}
            {!PIPS[r] && r !== "A" && (
              <>
                <rect x="24" y="14" width="52" height="114" rx="4" fill="#fff8e1" stroke="#d9a441" strokeWidth="1.5" />
                <Twice><Court r={r} s={s} /></Twice>
                <path d="M24 71H76" stroke="#f2b01e" strokeWidth="2" />
              </>
            )}
          </>
        )}
      </Face>
    </CardShell>
  );
}

// ------------------------------------------------------------ Farbkarten

/** Vier Kartenfarben mit eigenem Zeichen, damit sie auch ohne Farbsehen unterscheidbar sind. */
export const DECK_COLORS = ["#e03131", "#1971c2", "#2b8a3e", "#e8890c"];
export const DECK_SHAPES = ["●", "▲", "■", "◆"];
export const DECK_NAMES = ["Red", "Blue", "Green", "Orange"];
const DECK_LIGHT = ["#f25c54", "#339af0", "#40b35a", "#fbb13c"];
const DECK_DARK = ["#b81f1f", "#125a9e", "#1e6b2e", "#c46a00"];
const SHAPES = [
  "M10 1A9 9 0 1 1 9.9 1Z",
  "M10 1.5L19.5 18H.5Z",
  "M2 2H18V18H2Z",
  "M10 0L19 10 10 20 1 10Z",
];
const Shape = ({ c, x, y, size, ...p }: { c: number; x: number; y: number; size: number } & React.SVGProps<SVGPathElement>) => (
  <path d={SHAPES[c]} strokeLinejoin="round" transform={`translate(${x - size / 2} ${y - size / 2}) scale(${size / 20})`} {...p} />
);
const STAR = "M50 40L58.2 60.7 80.4 62.1 63.3 76.3 68.8 97.9 50 86 31.2 97.9 36.7 76.3 19.6 62.1 41.8 60.7Z";
/** text: Zahl oder eins der Zeichen 🚫 ⇄ +2 ✱ ✱+4 ★ */
export function ColorCard({ color, text, ...p }: CardProps & { color: number | null; text: string }) {
  const { t } = useTranslation();
  const wild = color === null;
  const icon =
    text === "🚫" ? (
      <g fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round"><circle cx="50" cy="71" r="24" /><path d="M34 87L66 55" /></g>
    ) : text === "⇄" ? (
      <g fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round"><path d="M27 58H70M58 45L71 58 58 71" /><path d="M73 86H30M42 73L29 86 42 99" /></g>
    ) : text === "★" ? (
      <path d={STAR} fill="#ffd43b" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" />
    ) : null;
  const four = wild && text.startsWith("✱");
  const main = four ? text.slice(1) : text;
  const corner = text === "🚫" ? "⊘" : text === "★" ? "★" : four ? main || "✱" : text;
  return (
    <CardShell
      {...p}
      className={[wild ? classes.wild : classes.colored, p.className].filter(Boolean).join(" ")}
      label={p.label ?? `${wild ? "" : t(DECK_NAMES[color]) + " "}${text}`}
      style={wild ? undefined : ({ "--deck": `linear-gradient(160deg, ${DECK_LIGHT[color]}, ${DECK_COLORS[color]} 45%, ${DECK_DARK[color]})` } as React.CSSProperties)}
    >
      <Face>
        <rect x="3" y="3" width="94" height="136" rx="8" fill="none" stroke="#fff" strokeWidth="5" />
        {!wild && <Shape c={color} x={50} y={71} size={66} fill="#fff" fillOpacity={0.2} />}
        {four && [0, 1, 2, 3].map((c) => <Shape key={c} c={c} x={c % 2 ? 72 : 28} y={c < 2 ? (main ? 44 : 53) : main ? 98 : 89} size={main ? 26 : 32} fill={DECK_LIGHT[c]} stroke="#fff" strokeWidth="1.2" />)}
        {icon ?? (main && <text x="50" y="71" dy="0.36em" fontSize={main.length > 2 ? 36 : main.length > 1 ? 50 : 62} textAnchor="middle" fill="#fff" letterSpacing={main.length > 1 ? -2 : 0}>{main}</text>)}
        <Twice>
          <text x="10" y="30" fontSize={corner.length > 2 ? 18 : 25} fill="#fff" letterSpacing={corner.length > 1 ? -1.5 : 0}>{corner}</text>
          {!wild && <Shape c={color} x={18} y={42} size={14} fill="#fff" stroke="#0005" strokeWidth="1.5" />}
        </Twice>
      </Face>
    </CardShell>
  );
}

// ------------------------------------------------------------- Kartenflug

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
interface Spot { x: number; y: number; w: number }
/** Mitte eines Elements im Brett; das Verhältnis gleicht das Aufklappen des Fensters aus */
function spotIn(root: HTMLElement) {
  const base = root.getBoundingClientRect();
  const k = base.width / root.offsetWidth || 1;
  return (x: HTMLElement): Spot => {
    const r = x.getBoundingClientRect();
    return { x: (r.x + r.width / 2 - base.x) / k, y: (r.y + r.height / 2 - base.y) / k, w: x.offsetWidth };
  };
}
const spotsIn = (root: HTMLElement) => {
  const spot = spotIn(root);
  return new Map([...root.querySelectorAll<HTMLElement>("[data-card]")].map((c) => [c.dataset.card!, spot(c)]));
};
/**
 * Lässt Karten zu ihrem neuen Platz fliegen. Karten tragen data-card (eindeutig) und data-from:
 * "hand" = Platz der Karte, die gerade aus der eigenen Hand verschwunden ist (Kennung beginnt mit h),
 * sonst der Name eines Elements mit data-anchor. Ohne Herkunft wird die Karte an Ort und Stelle aufgedeckt.
 */
export function useCardFlight() {
  const root = useRef<HTMLDivElement>(null);
  const old = useRef<Map<string, Spot> | null>(null);
  const running = useRef(new Map<Element, Animation>());
  const timer = useRef(0);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const cards = [...el.querySelectorAll<HTMLElement>("[data-card]")];
    const before = old.current;
    const changed = !before || cards.length !== before.size || cards.some((c) => !before.has(c.dataset.card!));
    if (!changed && running.current.size) return;
    running.current.forEach((a) => a.cancel());
    running.current.clear();
    const now = spotsIn(el);
    old.current = now;
    // Später noch einmal messen: Die Hand passt ihre Breite an, ohne dass das Brett neu zeichnet
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => root.current && (old.current = spotsIn(root.current)), 1100);
    if (!before || still()) return;
    const spot = spotIn(el);
    const gone = [...before.keys()].filter((id) => id.startsWith("h") && !now.has(id));
    let k = 0;
    for (const c of cards) {
      const to = now.get(c.dataset.card!)!;
      let from = before.get(c.dataset.card!);
      const fresh = !from;
      if (fresh) {
        const name = c.dataset.from;
        const anchor = name && name !== "hand" ? el.querySelector<HTMLElement>(`[data-anchor="${name}"]`) : null;
        from = name === "hand" ? before.get(gone.shift() ?? "") : anchor ? spot(anchor) : undefined;
      } else if (Math.hypot(from!.x - to.x, from!.y - to.y) < 14) continue;
      const options = { duration: fresh ? 380 : 260, delay: fresh ? Math.min(k++, 14) * 45 : 0, easing: "cubic-bezier(.2,.75,.3,1)", fill: "backwards" as const };
      const a = from
        ? c.animate({ translate: [`${from.x - to.x}px ${from.y - to.y}px`, "0 0"], scale: [String(fresh ? Math.min(1.2, Math.max(0.45, from.w / to.w)) : 1), "1"], zIndex: [60, 60] }, options)
        : c.animate({ scale: ["0.05 1", "1 1"] }, { ...options, duration: 240 });
      running.current.set(c, a);
      a.onfinish = () => running.current.delete(c);
    }
  });
  useEffect(() => {
    const measure = () => root.current && (old.current = spotsIn(root.current));
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("resize", measure);
      window.clearTimeout(timer.current);
    };
  }, []);
  return root;
}
/** Kennungen für Karten, die mehrfach vorkommen können */
export function cardIds(cards: number[], prefix = "h") {
  const seen: Record<number, number> = {};
  return cards.map((c) => `${prefix}${c}#${(seen[c] = (seen[c] ?? 0) + 1)}`);
}

/** Karten in der Hand: aufgefächert, bei vielen Karten enger und zuletzt in mehreren Reihen. */
export function Hand({ ids, children }: { ids: string[]; children: (i: number) => ReactNode }) {
  const { ref, width } = useElementSize();
  const n = ids.length;
  const w = width || 600;
  const cw = w >= 600 ? 78 : 58;
  const least = Math.max(27, cw * 0.42);
  const room = w - cw - 26; // Rand für die gedrehten äußeren Karten
  const fit = Math.max(1, Math.floor(room / least) + 1);
  const rows = Math.max(1, Math.ceil(n / fit));
  const per = Math.ceil(n / rows);
  const step = Math.min(cw + 6, per > 1 ? room / (per - 1) : cw);
  const turn = rows > 1 ? 0 : Math.min(2.2, 16 / n);
  const drop = (d: number) => (d * d * turn * step) / 115;
  return (
    <div ref={ref} className={classes.hand} style={{ "--cw": `${cw}px`, minHeight: cw * 1.42 + 14, paddingBottom: drop((per - 1) / 2) + 4 } as React.CSSProperties}>
      {Array.from({ length: rows }, (_, r) => {
        const part = ids.slice(r * per, (r + 1) * per);
        return (
          <div key={r} className={classes.handRow}>
            {part.map((id, k) => {
              const d = k - (part.length - 1) / 2;
              return (
                <div key={id} data-card={id} data-from="deck" style={{ marginLeft: k ? step - cw : 0, transform: turn ? `translateY(${drop(d)}px) rotate(${d * turn}deg)` : undefined }}>
                  {children(r * per + k)}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

/** Offener Ablagestapel: merkt sich die letzten Karten, damit darunter etwas liegt. count sinkt, wenn jemand ablegt. */
export function Pile({ card, count, from, children }: { card: number | null; count: number; from?: string; children: (card: number, top: boolean) => ReactNode }) {
  const past = useRef<{ id: number; card: number }[]>([]);
  const last = useRef({ card: null as number | null, count });
  const next = useRef(1);
  if (last.current.card !== card || last.current.count > count) {
    const p = past.current;
    if (card === null) past.current = [];
    else if (p.length > 1 && p[p.length - 2].card === card && last.current.count < count) past.current = p.slice(0, -1);
    else past.current = [...p, { id: next.current++, card }].slice(-4);
  }
  last.current = { card, count };
  return (
    <div className={classes.pile} data-anchor="pile">
      {past.current.map((x, i) => (
        <div key={x.id} data-card={`p${x.id}`} data-from={from} style={{ transform: `rotate(${((x.id * 37) % 13) - 6}deg)` }} aria-hidden={i < past.current.length - 1 || undefined}>
          {children(x.card, i === past.current.length - 1)}
        </div>
      ))}
    </div>
  );
}

/** Spielchips als kleiner Stapel, mehr Chips bei höheren Beträgen */
const CHIPS: [number, string][] = [[1000, "#343a40"], [500, "#7048e8"], [100, "#1971c2"], [50, "#2b8a3e"], [10, "#e03131"], [1, "#868e96"]];
export function Chips({ n, size = 20 }: { n: number; size?: number }) {
  const out: string[] = [];
  let rest = n;
  for (const [v, c] of CHIPS) while (rest >= v && out.length < 6) {
    out.push(c);
    rest -= v;
  }
  const h = 14 + out.length * 4;
  return (
    <svg width={size} height={(size * h) / 24} viewBox={`0 0 24 ${h}`} aria-hidden style={{ flexShrink: 0 }}>
      {out.map((c, i) => {
        const y = h - 8 - i * 4;
        return (
          <g key={i}>
            <path d={`M1 ${y - 2}V${y + 1}A11 5.5 0 0 0 23 ${y + 1}V${y - 2}Z`} fill={c} stroke="#0006" strokeWidth="0.7" />
            <path d={`M6 ${y + 3}V${y + 5.4}M12 ${y + 4.2}V${y + 6.6}M18 ${y + 3}V${y + 5.4}`} stroke="#fff" strokeWidth="2.4" />
            <ellipse cx="12" cy={y - 2} rx="11" ry="5.5" fill={c} stroke="#fff" strokeWidth="1.4" strokeDasharray="4 3.2" />
            <ellipse cx="12" cy={y - 2} rx="6.4" ry="3" fill="#fff" fillOpacity="0.28" />
          </g>
        );
      })}
    </svg>
  );
}
export { classes as cardClasses };
