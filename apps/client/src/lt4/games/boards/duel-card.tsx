// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Karten-Wesen": eine Karte (groß mit Text oder klein für die Hand) und ihre Eigenschaften.
import { CSSProperties, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { duelCard, DuelCard, DuelTrait } from "@docmost/editor-ext";
import { DuelArt, SCHOOL_COLOR } from "./duel-art";
import classes from "./duel.module.css";

/** Zeichen, Name und Erklärung (Übersetzungsschlüssel) */
export const TRAITS: Record<DuelTrait, [icon: string, name: string, about: string]> = {
  guard: ["🛡️", "Guard", "Enemies must attack this creature first."],
  swift: ["💨", "Swift", "Can attack in the same turn it is played."],
  shield: ["🔰", "Shield", "The first damage does nothing."],
  twice: ["⚔️", "Double strike", "Can attack twice per turn."],
  hidden: ["🌫️", "Lurking", "Cannot be attacked or chosen as a target until it attacks."],
  venom: ["☠️", "Venom", "Every creature it damages dies."],
  drain: ["🩸", "Drain", "Its damage heals your leader."],
};
const WORDS: [RegExp, string][] = [
  [/^Entrance:/, "Entrance: happens when you play the creature from your hand."],
  [/^Farewell:/, "Farewell: happens when the creature dies."],
  [/^Dusk:/, "Dusk: happens at the end of each of your turns."],
  [/freeze/i, "Frozen creatures miss their next attack."],
];
/** Erklärungen zu allem, was auf der Karte steht */
export function useCardHelp() {
  const { t } = useTranslation();
  return (c: DuelCard, kw: DuelTrait[] = c.kw): string[] => [
    ...kw.map((k) => `${TRAITS[k][0]} ${t(TRAITS[k][1])}: ${t(TRAITS[k][2])}`),
    ...WORDS.filter(([re]) => c.text && re.test(c.text)).map(([, text]) => t(text)),
  ];
}

export interface CardStats {
  a: number;
  h: number;
  kw: DuelTrait[];
}
const tone = (now: number, base: number) => (now > base ? classes.more : now < base ? classes.less : "");

/** full = mit Text; stats = Werte eines Wesens auf dem Tisch statt der aufgedruckten */
export function CardFace({ id, full, stats, children }: { id: string; full?: boolean; stats?: CardStats; children?: ReactNode }) {
  const { t } = useTranslation();
  const c = duelCard(id);
  if (!c) return null;
  const { a, h, kw } = stats ?? c;
  return (
    <span className={classes.card} data-full={full || undefined} data-unique={c.unique || undefined} style={{ "--school": SCHOOL_COLOR[c.school] } as CSSProperties}>
      <DuelArt id={id} className={classes.art} />
      <span className={classes.cost}>{c.cost}</span>
      <span className={classes.name}>{t(c.name)}</span>
      {full ? (
        <span className={classes.text}>
          {kw.length > 0 && <b>{kw.map((k) => `${TRAITS[k][0]} ${t(TRAITS[k][1])}`).join(", ")}</b>}
          {c.text && <span>{t(c.text)}</span>}
        </span>
      ) : (
        <span className={classes.icons}>{kw.map((k) => TRAITS[k][0]).join("")}{c.text && c.kind === "creature" ? "✦" : ""}</span>
      )}
      {c.kind === "creature" ? (
        <>
          <span className={`${classes.attack} ${tone(a, c.a)}`}>{a}</span>
          <span className={`${classes.health} ${tone(h, c.h)}`}>{h}</span>
        </>
      ) : (
        <span className={classes.kind}>{t("Spell")}</span>
      )}
      {children}
    </span>
  );
}

/** Für Vorleseprogramme und Tooltips */
export function useCardLabel() {
  const { t } = useTranslation();
  return (id: string, stats?: CardStats) => {
    const c = duelCard(id);
    if (!c) return "";
    const { a, h, kw } = stats ?? c;
    return [
      t(c.name), t("costs {{n}}", { n: c.cost }), ...(c.kind === "creature" ? [t("{{a}} attack, {{h}} life", { a, h })] : [t("Spell")]), ...kw.map((k) => t(TRAITS[k][1])), ...(c.text ? [t(c.text)] : []),
    ].join(", ");
  };
}
