// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Karten-Wesen": das Duell. Antippen oder ziehen: Karte -> Tisch oder Ziel, Wesen -> Ziel. Welche Ziele gelten, sagen
// dieselben Regeln wie auf dem Server (@docmost/editor-ext, duel.ts).
import { CSSProperties, ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, Group, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  duelAttack, DUEL_BOARD, duelCanHit, duelCard, duelCardError, DuelFx, DuelHandCard, duelHitTargets, DUEL_LEADERS, duelPowerError, DuelSide, DuelTarget, duelTargets, DuelUnit,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { playSound } from "../game-sound";
import { formatClock, useNow } from "../parts";
import { DuelArt, SCHOOL_COLOR } from "./duel-art";
import { CardFace, CardStats, TRAITS, useCardHelp, useCardLabel } from "./duel-card";
import { ChooseScreen, LeaderTile } from "./duel-deck";
import classes from "./duel.module.css";

type SideView = Omit<DuelSide, "deck"> & { cards: number; deck: number };
type Source = { k: "card" | "unit"; u: number } | { k: "power"; u: 0 };
interface Box { x: number; y: number; w: number; h: number }

const same = (a: DuelTarget, b: DuelTarget) => a.s === b.s && a.u === b.u;
const FX_MS = 1500;
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function DuelBoard(p: BoardProps) {
  if (p.view.phase === "choose") return <ChooseScreen {...p} />;
  if (p.view.phase === "swap") return <SwapScreen {...p} />;
  return <Battle {...p} />;
}

function SwapScreen({ view, seat, myTurn, busy, move, nameOf }: BoardProps) {
  const { t } = useTranslation();
  const label = useCardLabel();
  const help = useCardHelp();
  const [out, setOut] = useState<number[]>([]);
  const me = seat ?? 0;
  const hand: DuelHandCard[] = view.sides[me].hand;
  return (
    <Stack gap="md" data-swap>
      <div className={classes.versus}>
        {[me, 1 - me].map((s) => <Stack key={s} gap={4}><Text size="sm" fw={600} ta="center">{nameOf(s)}</Text><LeaderTile lead={view.sides[s].lead} disabled /></Stack>)}
      </div>
      <Text ta="center">{t("{{name}} begins.", { name: nameOf(view.first) })} {myTurn ? t("Tap the cards you want to swap for others.") : ""}</Text>
      <div className={classes.offer}>
        {hand.map((c) => (
          <button key={c.u} type="button" className={classes.pick} data-out={out.includes(c.u) || undefined} disabled={!myTurn} aria-pressed={out.includes(c.u)} title={help(duelCard(c.id)!).join("\n")} aria-label={label(c.id)} onClick={() => setOut(out.includes(c.u) ? out.filter((x) => x !== c.u) : [...out, c.u])}>
            <CardFace id={c.id} full />
            {out.includes(c.u) && <span className={classes.away}>{t("Swap")}</span>}
          </button>
        ))}
      </div>
      {myTurn
        ? <Button mx="auto" loading={busy} onClick={() => move({ t: "swap", u: out })} data-autofocus>{out.length ? t("Swap cards ({{n}})", { n: out.length }) : t("Keep all cards")}</Button>
        : <Text ta="center" c="dimmed">{t("The other side is still choosing.")}</Text>}
    </Stack>
  );
}

function Battle({ view, seat, myTurn, busy, move, nameOf, clockOffset }: BoardProps) {
  const { t } = useTranslation();
  const label = useCardLabel();
  const help = useCardHelp();
  const me = seat ?? 0;
  const foe = 1 - me;
  const sides: SideView[] = view.sides;
  const mine = sides[me];
  const rules = view as unknown as { sides: DuelSide[] };
  const can = myTurn && !busy && !view.over;
  const box = useRef<HTMLDivElement>(null);

  // ------------------------------------------------- Auswählen und Ziehen
  const [picked, setPicked] = useState<Source | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ from: { x: number; y: number }; x: number; y: number } | null>(null);
  const [look, setLook] = useState<{ id: string; stats?: CardStats; key: string } | null>(null);
  const cardOf = (x: Source | null) => (x?.k === "card" ? mine.hand.find((c) => c.u === x.u) : undefined);
  const sel = can && picked && (picked.k === "power" || (picked.k === "card" ? !!cardOf(picked) : mine.board.some((x) => x.u === picked.u))) ? picked : null;
  const power = DUEL_LEADERS[mine.lead].power;

  /** Ziele für das Ausgewählte, null = braucht keins */
  const targetsOf = (x: Source): DuelTarget[] | null => {
    if (x.k === "unit") return duelHitTargets(rules, me);
    const pick = x.k === "power" ? power.pick : duelCard(cardOf(x)!.id)!.pick;
    const list = pick ? duelTargets(rules, me, pick) : [];
    return list.length ? list : null;
  };
  const errorOf = (x: Source): string | null => {
    if (!can) return myTurn ? null : "It is not your turn";
    if (x.k === "card") return duelCardError(rules, me, cardOf(x)!.id);
    if (x.k === "power") return duelPowerError(rules, me);
    const unit = mine.board.find((y) => y.u === x.u)!;
    if (duelCanHit(mine as unknown as DuelSide, unit)) return null;
    return unit.stun ? "Frozen creatures miss their next attack." : unit.fresh && !unit.kw.includes("swift") ? "This creature can attack from your next turn on" : "This creature cannot attack right now";
  };
  const targets = sel ? targetsOf(sel) : [];
  const isTarget = (x: DuelTarget) => !!targets?.some((y) => same(x, y));

  const run = (x: Source, to?: DuelTarget, at?: number) => {
    setPicked(null);
    setHint(null);
    setLook(null);
    if (x.k === "power") move({ t: "power", to });
    else move(x.k === "card" ? { t: "play", u: x.u, to, at } : { t: "hit", u: x.u, to });
  };
  const choose = (x: Source): boolean => {
    const error = errorOf(x);
    setHint(error);
    setPicked(error || !can ? null : x);
    return !error && can;
  };
  const onSource = (x: Source) => {
    if (sel && sel.k === x.k && sel.u === x.u) {
      // Zweites Antippen: Karte ohne Ziel ausspielen, sonst Auswahl aufheben
      if (sel.k === "card" && !targets) run(sel);
      else setPicked(null);
      return;
    }
    if (!choose(x)) return;
    if (x.k === "power" && !targetsOf(x)) run(x);
  };
  const onTarget = (to: DuelTarget) => {
    if (sel && isTarget(to)) return run(sel, to);
    // Ohne Maus gibt es kein Zeigen: Antippen zeigt das Wesen groß
    const unit = touch.current && !sel ? sides[to.s].board.find((x) => x.u === to.u) : undefined;
    const show = () => unit && setLook({ id: unit.id, stats: { a: duelAttack(sides[to.s] as unknown as DuelSide, unit), h: unit.h, kw: unit.kw }, key: `${to.s}:${unit.u}` });
    if (to.s === me && to.u) {
      if (!can || errorOf({ k: "unit", u: to.u })) show();
      return onSource({ k: "unit", u: to.u });
    }
    if (unit) return show();
    if (sel?.k === "unit" && to.s === foe) setHint("You must attack a creature with Guard first");
    else setPicked(null);
  };

  const touch = useRef(false);
  const press = useRef<{ x: number; y: number; src: Source; on: boolean } | null>(null);
  /** Nach dem Ziehen kommt noch ein Klick, der nicht zählen soll */
  const dragged = useRef(false);
  const live = useRef({ choose, run, targetsOf, me });
  live.current = { choose, run, targetsOf, me };
  useEffect(() => {
    const spot = (e: PointerEvent) => {
      const r = box.current!.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const stop = () => {
      press.current = null;
      setDrag(null);
    };
    const onMove = (e: PointerEvent) => {
      const p = press.current;
      if (!p) return;
      if (!p.on) {
        if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < 9) return;
        if (!live.current.choose(p.src)) return stop();
        p.on = true;
        setLook(null);
      }
      const el = box.current!.querySelector(`[data-src="${p.src.k}:${p.src.u}"]`)?.getBoundingClientRect();
      const r = box.current!.getBoundingClientRect();
      setDrag({ from: el ? { x: el.left + el.width / 2 - r.left, y: el.top + el.height / 2 - r.top } : spot(e), ...spot(e) });
    };
    const onUp = (e: PointerEvent) => {
      const p = press.current;
      if (!p?.on) return stop();
      stop();
      dragged.current = true;
      window.setTimeout(() => (dragged.current = false), 0);
      const { targetsOf: list, run: go, me: s } = live.current;
      const under = document.elementsFromPoint(e.clientX, e.clientY);
      const goal = list(p.src);
      if (!goal) {
        const table = under.some((x) => x.closest("[data-table]"));
        if (!table) return setPicked(null);
        const at = [...box.current!.querySelectorAll(`[data-unit^="${s}:"]`)].filter((x) => {
          const r = x.getBoundingClientRect();
          return !x.getAttribute("data-unit")!.endsWith(":0") && r.left + r.width / 2 < e.clientX;
        }).length;
        return go(p.src, undefined, at);
      }
      const id = under.map((x) => x.closest("[data-unit]")?.getAttribute("data-unit")).find(Boolean);
      const [ts, tu] = (id ?? "").split(":").map(Number);
      const to = goal.find((x) => id && x.s === ts && x.u === tu);
      if (to) go(p.src, to);
      else setPicked(null);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", stop);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", stop);
    };
  }, []);
  const source = (src: Source) => ({
    "data-src": `${src.k}:${src.u}`,
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button) return;
      // Sonst bekäme nur das gedrückte Element die Bewegungen des Fingers
      (e.target as Element).releasePointerCapture?.(e.pointerId);
      press.current = { x: e.clientX, y: e.clientY, src, on: false };
    },
  });
  const click = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!dragged.current) fn();
  };
  const watch = (key: string, id: string, stats?: CardStats) => ({
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === "mouse" && !press.current?.on && setLook({ id, stats, key }),
    onPointerLeave: (e: React.PointerEvent) => e.pointerType === "mouse" && setLook(null),
    onFocus: (e: React.FocusEvent) => e.currentTarget.matches(":focus-visible") && setLook({ id, stats, key }),
    onBlur: () => setLook(null),
  });

  // ------------------------------------------------- Zeigen, was geschah
  const places = useRef(new Map<string, Box>());
  const before = useRef({ step: view.step as number, sides });
  const [floats, setFloats] = useState<{ key: string; x: number; y: number; text: string; kind: string; wait: number }[]>([]);
  const [ghosts, setGhosts] = useState<{ key: string; at: Box; unit: DuelUnit; dx: number; dy: number }[]>([]);
  const [shown, setShown] = useState<{ id: string; key: number } | null>(null);
  const measure = () => {
    const r = box.current!.getBoundingClientRect();
    return new Map([...box.current!.querySelectorAll("[data-unit]")].map((el) => {
      const b = el.getBoundingClientRect();
      return [el.getAttribute("data-unit")!, { x: b.left - r.left, y: b.top - r.top, w: b.width, h: b.height }];
    }));
  };
  useLayoutEffect(() => {
    const old = before.current;
    before.current = { step: view.step, sides };
    const fx: DuelFx[] = view.fx;
    // Rückgängig führt zu einer kleineren Nummer: nichts zeigen
    if (view.step <= old.step || !fx.length) return;
    const was = places.current;
    const now = measure();
    const at = (s: number, u: number) => was.get(`${s}:${u}`) ?? now.get(`${s}:${u}`);
    const hit = fx.find((x) => x.k === "hit");
    const from = hit && at(hit.s, hit.u);
    const goal = hit && at(hit.to.s, hit.to.u);
    const way = from && goal && !calm() ? { dx: (goal.x + goal.w / 2 - from.x - from.w / 2) * 0.8, dy: (goal.y + goal.h / 2 - from.y - from.h / 2) * 0.8 } : { dx: 0, dy: 0 };
    if (hit && (way.dx || way.dy)) {
      box.current!.querySelector<HTMLElement>(`[data-unit="${hit.s}:${hit.u}"]`)?.animate(
        [{ transform: "none", zIndex: 5 }, { transform: `translate(${way.dx}px, ${way.dy}px) scale(1.06)`, zIndex: 5, offset: 0.45 }, { transform: "none", zIndex: 5 }],
        { duration: 480, easing: "ease-in-out" },
      );
    }
    const seen = new Map<string, number>();
    const add: typeof floats = [];
    for (const [i, x] of fx.entries()) {
      if (!["dmg", "heal", "block", "stun", "back"].includes(x.k) || !("u" in x)) continue;
      const b = at(x.s, x.u);
      if (!b) continue;
      const n = seen.get(`${x.s}:${x.u}`) ?? 0;
      seen.set(`${x.s}:${x.u}`, n + 1);
      add.push({
        key: `${view.step}-${i}`, x: b.x + b.w / 2, y: b.y + b.h / 2 - n * 26, kind: x.k, wait: hit ? 200 : 0,
        text: x.k === "dmg" ? `−${x.n}` : x.k === "heal" ? `+${x.n}` : x.k === "block" ? "🔰" : x.k === "stun" ? "❄️" : "↩",
      });
    }
    const gone = fx.flatMap((x) => {
      const unit = x.k === "die" ? old.sides[x.s].board.find((y) => y.u === x.u) : undefined;
      const b = unit && was.get(`${(x as { s: number }).s}:${unit.u}`);
      if (!unit || !b) return [];
      const own = hit && x.k === "die" && hit.s === x.s && hit.u === x.u;
      return [{ key: `${view.step}-${unit.u}`, at: b, unit, dx: own ? way.dx : 0, dy: own ? way.dy : 0 }];
    });
    setFloats(add);
    setGhosts(gone);
    const play = fx.find((x) => x.k === "play");
    setShown(play && (play.s !== me || seat === null) ? { id: play.id, key: view.step } : null);
    const sound = () => {
      if (fx.some((x) => x.k === "dmg" && !x.u && x.n > 0)) playSound("hurt");
      else if (fx.some((x) => x.k === "die")) playSound("pop");
      else if (fx.some((x) => x.k === "dmg")) playSound("take");
      else if (fx.some((x) => x.k === "heal")) playSound("good");
      else if (fx.some((x) => x.k === "stun")) playSound("scan");
    };
    if (play) playSound("card");
    else if (fx.some((x) => x.k === "power")) playSound("zap");
    else if (!hit) playSound("card", 0.9, 0.6);
    const s = window.setTimeout(sound, hit ? 200 : 120);
    const e = window.setTimeout(() => {
      setFloats([]);
      setGhosts([]);
      setShown(null);
    }, FX_MS);
    return () => {
      window.clearTimeout(s);
      window.clearTimeout(e);
    };
  }, [view.step]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    places.current = measure();
  });

  // ------------------------------------------------- Anzeige
  const now = useNow(!!view.until, clockOffset);
  const idle = can && !mine.hand.some((c) => !duelCardError(rules, me, c.id)) && !mine.board.some((x) => duelCanHit(mine as unknown as DuelSide, x)) && !!duelPowerError(rules, me);
  const chosen = cardOf(sel);
  const chosenCard = chosen && duelCard(chosen.id)!;
  const selUnit = sel?.k === "unit" ? duelCard(mine.board.find((x) => x.u === sel.u)!.id) : undefined;
  const line = hint ? t(hint)
    : chosenCard ? `${t(chosenCard.name)}: ${chosenCard.text ? `${t(chosenCard.text)} ` : ""}${targets ? t("Choose a target") : t("Tap the table to play the card")}`
    : sel ? `${selUnit?.text ? `${t(selUnit.name)}: ${t(selUnit.text)} ` : ""}${t("Choose a target")}`
    : idle ? t("Nothing left to do, end your turn.") : "";

  const unitView = (s: number, x: DuelUnit): ReactNode => {
    const stats: CardStats = { a: duelAttack(sides[s] as unknown as DuelSide, x), h: x.h, kw: x.kw };
    const base = duelCard(x.id)!;
    const ready = s === me && can && duelCanHit(sides[s] as unknown as DuelSide, x);
    const key = `${s}:${x.u}`;
    return (
      <button
        key={x.u} type="button" className={classes.unit} data-unit={key} data-card-id={x.id} data-ready={ready || undefined} data-target={isTarget({ s, u: x.u }) || undefined}
        data-selected={(sel?.k === "unit" && sel.u === x.u && s === me) || undefined} data-guard={x.kw.includes("guard") || undefined} data-shield={x.kw.includes("shield") || undefined}
        data-hidden={x.kw.includes("hidden") || undefined} data-stun={x.stun || undefined} aria-label={`${label(x.id, stats)}${x.stun ? `, ${t("Frozen")}` : ""}`}
        style={{ "--school": SCHOOL_COLOR[base.school] } as CSSProperties}
        onClick={click(() => onTarget({ s, u: x.u }))} {...(s === me ? source({ k: "unit", u: x.u }) : {})} {...watch(key, x.id, stats)}
      >
        <DuelArt id={x.id} className={classes.art} />
        <span className={classes.icons}>{x.kw.map((k) => TRAITS[k][0]).join("")}{base.dusk ? "🌙" : ""}{base.bye ? "🕯️" : ""}{x.stun ? "❄️" : ""}</span>
        <span className={`${classes.attack} ${stats.a > base.a ? classes.more : stats.a < base.a ? classes.less : ""}`}>{stats.a}</span>
        <span className={`${classes.health} ${x.h < x.max ? classes.less : x.max > base.h ? classes.more : ""}`}>{x.h}</span>
      </button>
    );
  };
  const row = (s: number) => (
    <div className={classes.row} data-table data-drop={(s === me && sel?.k === "card" && !targets) || undefined} data-side={s === me ? "mine" : "foe"} onClick={click(() => (sel?.k === "card" && !targets ? run(sel) : setPicked(null)))}>
      {sides[s].board.map((x) => unitView(s, x))}
      {!sides[s].board.length && <Text size="xs" c="dimmed">{s === me ? t("Your creatures stand here (up to {{n}})", { n: DUEL_BOARD }) : ""}</Text>}
    </div>
  );
  const leader = (s: number) => {
    const side = sides[s];
    const info = DUEL_LEADERS[side.lead];
    const usable = s === me && can && !duelPowerError(rules, me);
    return (
      <div className={classes.leader} style={{ "--school": SCHOOL_COLOR[side.lead] } as CSSProperties} data-turn={(view.turn === s && !view.over) || undefined}>
        <button type="button" className={classes.portrait} data-unit={`${s}:0`} data-target={isTarget({ s, u: 0 }) || undefined} onClick={click(() => onTarget({ s, u: 0 }))} aria-label={`${t(info.name)}, ${t("{{n}} life", { n: side.hp })}`}>
          <DuelArt id={side.lead} className={classes.art} />
          <span className={`${classes.health} ${side.hp < side.max ? classes.less : ""}`} data-life={s === me ? "mine" : "foe"}>{Math.max(0, side.hp)}</span>
        </button>
        <div className={classes.about}>
          <Text size="sm" fw={600} truncate>{nameOf(s)}</Text>
          <Text size="xs" c="dimmed" truncate visibleFrom="xs">{t(info.name)}</Text>
        </div>
        <button type="button" className={classes.power} data-power={s === me ? "mine" : "foe"} data-ready={usable || undefined} data-selected={(s === me && sel?.k === "power") || undefined} data-used={side.used || undefined} disabled={s !== me} title={`${t(info.power.name)} (${info.power.cost}⚡): ${t(info.power.text)}`} onClick={click(() => onSource({ k: "power", u: 0 }))} {...(s === me ? source({ k: "power", u: 0 }) : {})}>
          <b>{t(info.power.name)}</b>
          <span>{info.power.cost}⚡ {t(info.power.text)}</span>
        </button>
        <div className={classes.numbers}>
          <span className={classes.energy} title={t("Energy")} aria-label={t("Energy {{n}} of {{max}}", { n: side.energy, max: side.cap })} data-energy={s === me ? "mine" : "foe"}>
            <b>⚡ {side.energy}/{side.cap}</b>
            <i>{Array.from({ length: 10 }, (_, i) => <span key={i} data-on={i < side.energy || undefined} data-cap={i < side.cap || undefined} />)}</i>
          </span>
          <Text size="xs" title={t("Cards in hand and in the deck")}>✋ {side.cards} · 📚 {side.deck}</Text>
        </div>
      </div>
    );
  };

  return (
    <div className={classes.frame}>
      <div ref={box} className={classes.table} data-duel onPointerDownCapture={(e) => { touch.current = e.pointerType !== "mouse"; if (touch.current) setLook(null); }} onClick={click(() => setPicked(null))}>
        {leader(foe)}
        {row(foe)}
        <div className={classes.middle} data-table>
          <Text size="sm" aria-live="polite" className={classes.line} c={hint ? "red" : undefined}>{line}</Text>
          <Group gap={8} wrap="nowrap">
            {view.until && <Text size="sm" fw={700} c={view.until - now < 15_000 ? "red" : undefined}>⏱ {formatClock(view.until - now)}</Text>}
            {seat !== null && <Button size="xs" disabled={!myTurn || view.over} loading={busy && myTurn} variant={idle ? "filled" : "light"} color={idle ? "green" : "orange"} onClick={click(() => { setPicked(null); setHint(null); move({ t: "end" }); })} data-end>{t("End turn")}</Button>}
          </Group>
        </div>
        {row(me)}
        {leader(me)}
        <div className={classes.hand} data-hand>
          {seat === null
            ? <Text size="xs" c="dimmed">{t("You are watching. Hands stay hidden.")}</Text>
            : mine.hand.map((c) => {
              const error = duelCardError(rules, me, c.id);
              const key = `h:${c.u}`;
              return (
                <button key={c.u} type="button" className={classes.handCard} data-hand-card={c.id} data-look={key} data-ready={(can && !error) || undefined} data-selected={(sel?.k === "card" && sel.u === c.u) || undefined} data-dragged={(!!drag && sel?.k === "card" && sel.u === c.u) || undefined} aria-label={label(c.id)} onClick={click(() => onSource({ k: "card", u: c.u }))} {...source({ k: "card", u: c.u })} {...watch(key, c.id)}>
                  <CardFace id={c.id} />
                </button>
              );
            })}
        </div>

        {drag && sel && (targets ? (
          <svg className={classes.arrow}>
            <path d={`M${drag.from.x} ${drag.from.y}Q${(drag.from.x + drag.x) / 2} ${Math.min(drag.from.y, drag.y) - 30} ${drag.x} ${drag.y}`} />
            <circle cx={drag.x} cy={drag.y} r="9" />
          </svg>
        ) : chosen && <div className={classes.carried} style={{ left: drag.x, top: drag.y }}><CardFace id={chosen.id} /></div>)}
        {ghosts.map((g) => (
          <div key={g.key} className={classes.ghost} style={{ left: g.at.x, top: g.at.y, width: g.at.w, height: g.at.h, "--dx": `${g.dx}px`, "--dy": `${g.dy}px` } as CSSProperties}><DuelArt id={g.unit.id} className={classes.art} /></div>
        ))}
        {floats.map((f) => <span key={f.key} className={classes.float} data-kind={f.kind} style={{ left: f.x, top: f.y, animationDelay: `${f.wait}ms` }}>{f.text}</span>)}
        {shown && <div key={shown.key} className={classes.shown}><CardFace id={shown.id} full /></div>}
        {look && !drag && !(sel?.k === "unit" && look.key === `${me}:${sel.u}`) && <Preview box={box} look={look} lines={help(duelCard(look.id)!, look.stats?.kw)} />}
      </div>
    </div>
  );
}

/** Große Karte neben dem Wesen oder über der Handkarte, auf die gerade gezeigt wird */
function Preview({ box, look, lines }: { box: React.RefObject<HTMLDivElement | null>; look: { id: string; stats?: CardStats; key: string }; lines: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const root = box.current!;
    const el = root.querySelector(`[data-look="${look.key}"], [data-unit="${look.key}"]`);
    if (!el || !ref.current) return setAt(null);
    const r = root.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: h } = ref.current;
    const hand = look.key.startsWith("h:");
    const left = hand ? b.left - r.left + b.width / 2 - w / 2 : b.right - r.left + w + 10 > r.width ? b.left - r.left - w - 10 : b.right - r.left + 10;
    const top = hand ? b.top - r.top - h - 10 : b.top - r.top + b.height / 2 - h / 2;
    setAt({ left: Math.max(0, Math.min(r.width - w, left)), top: Math.max(0, Math.min(r.height - h, top)) });
  }, [box, look]);
  return (
    <div ref={ref} className={classes.preview} style={at ?? { visibility: "hidden" }}>
      <CardFace id={look.id} full stats={look.stats} />
      {lines.length > 0 && <div>{lines.map((x) => <span key={x}>{x}</span>)}</div>}
    </div>
  );
}
