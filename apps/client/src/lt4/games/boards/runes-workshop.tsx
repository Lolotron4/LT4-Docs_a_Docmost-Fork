// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Runenwerkstatt": zwischen den Räumen. Belohnung wählen, Runen in die Stäbe setzen, Tür aussuchen.
import { CSSProperties, useEffect, useMemo, useState } from "react";
import { Badge, Button, Group, Progress, Stack, Text, Tooltip } from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  canLeave, forge, MAX_WANDS, RELICS, RUNE_BAG, RUNE_SKIP, RUNE_TOP, runeBook, runeDps, RuneGift, RuneHero, runeLevel, runeOf, RuneRun, RUNES, RUNES_HZ, sellPrice, Wand, WANDS,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { playSound } from "../game-sound";
import { SeatDot } from "../parts";
import { useQueue } from "../use-queue";
import { Practice } from "./runes-arena";
import { DOOR_TEXT, KIND_COLORS, KIND_NAMES, RARE_COLORS, RARE_NAMES, RELIC_TEXT, RUNE_PATHS, RUNE_TEXT, WAND_TEXT } from "./runes-names";
import classes from "./runes.module.css";

const Glyph = ({ d, size = 26 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
);
/** Ort einer Rune: Stab (0–2) oder Beutel (-1) und Stelle */
type Spot = [wand: number, at: number];
const kindOf = (r: string) => RUNES[runeOf(r)].kind;
const spotOf = (s: string): Spot => s.split(",").map(Number) as Spot;

export function useRuneName() {
  const { t } = useTranslation();
  return (r: string) => `${t(RUNE_TEXT[runeOf(r)][0])}${runeLevel(r) > 1 ? ` ${"I".repeat(runeLevel(r))}` : ""}`;
}
function RuneButton({ r, spot, on, onPick, onMove }: { r: string; spot: Spot; on: boolean; onPick: (s: Spot) => void; onMove: (from: Spot, to: Spot) => void }) {
  const name = useRuneName();
  const [over, setOver] = useState(false);
  const kind = kindOf(r);
  return (
    <button
      type="button" className={classes.rune} data-kind={kind} data-on={on} data-over={over} data-rune={r} style={{ "--kind": KIND_COLORS[kind] } as CSSProperties} aria-label={name(r)} aria-pressed={on} title={name(r)}
      draggable onDragStart={(e) => { e.dataTransfer.setData("text/plain", spot.join()); e.dataTransfer.effectAllowed = "move"; }}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(false); onMove(spotOf(e.dataTransfer.getData("text/plain")), spot); }}
      onClick={(e) => { e.stopPropagation(); onPick(spot); }}
    >
      <Glyph d={RUNE_PATHS[runeOf(r)]} />
      {runeLevel(r) > 1 && <span className={classes.level}>{runeLevel(r)}</span>}
    </button>
  );
}
function EmptySocket({ spot, ready, onPick, onMove }: { spot: Spot; ready: boolean; onPick: (s: Spot) => void; onMove: (from: Spot, to: Spot) => void }) {
  const { t } = useTranslation();
  const [over, setOver] = useState(false);
  return (
    <button
      type="button" className={classes.empty} data-over={over || ready} aria-label={t("Empty socket")} onClick={(e) => { e.stopPropagation(); onPick(spot); }}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(false); onMove(spotOf(e.dataTransfer.getData("text/plain")), spot); }}
    />
  );
}

/** Was ein Stab der Reihe nach tut */
function CastList({ wand, relics }: { wand: Wand; relics: string[] }) {
  const { t } = useTranslation();
  const book = runeBook(wand, relics);
  if (!book.casts.length) return <Text className={classes.step}>{t("Without a projectile (round rune) nothing comes out of this wand.")}</Text>;
  return (
    <div>
      {book.casts.map((cast, i) => (
        <div key={i} className={classes.step}>
          <b>{i + 1}.</b> {cast.shots.map((s) => {
            const x = book.specs[s];
            const load = x.load.map((j) => t(RUNE_TEXT[book.specs[j].r][0])).join(" + ");
            return `${x.count > 1 ? `${x.count}× ` : ""}${t(RUNE_TEXT[x.r][0])} (${Math.round(x.dmg)})${load ? ` → ${load}` : ""}`;
          }).join(" + ")} · {t("{{n}} mana", { n: Math.max(0, cast.mana) })}
        </div>
      ))}
    </div>
  );
}
function giftCard(g: RuneGift, t: (k: string, v?: Record<string, unknown>) => string, runeName: (r: string) => string) {
  switch (g.t) {
    case "rune": {
      const { kind, rare } = RUNES[runeOf(g.r)];
      return { name: runeName(g.r), about: t(RUNE_TEXT[runeOf(g.r)][1]), tag: `${t(KIND_NAMES[kind])} · ${t(RARE_NAMES[rare])}`, rare, color: KIND_COLORS[kind], face: <Glyph d={RUNE_PATHS[runeOf(g.r)]} size={36} /> };
    }
    case "wand": {
      const { rare, regen, slots } = WANDS[g.w.k];
      return { name: `${t(WAND_TEXT[g.w.k][0])}${g.w.g ? " " + "★".repeat(g.w.g) : ""}`, about: t(WAND_TEXT[g.w.k][1]), tag: t("{{n}} sockets · {{m}} mana · +{{r}}/s", { n: g.w.s.length || slots, m: runeBook(g.w, []).mana, r: runeBook(g.w, []).regen || regen }), rare, color: "#d9a066", face: <Glyph d="M5 20L17 8M19 3l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" size={36} />, runes: g.w.s.filter(Boolean) as string[] };
    }
    case "relic":
      return { name: t(RELIC_TEXT[g.r][0]), about: t(RELIC_TEXT[g.r][1]), tag: `${t("Relic")} · ${t(RARE_NAMES[RELICS[g.r].rare])}`, rare: RELICS[g.r].rare, color: "#ffd43b", face: <Glyph d={RELIC_TEXT[g.r][2]} size={36} /> };
    case "heal": return { name: t("Rest"), about: t("Heals {{n}} life", { n: g.n }), tag: "", rare: 0, color: "", face: "❤️" };
    case "max": return { name: t("Grow stronger"), about: t("{{n}} more life for the whole run", { n: g.n }), tag: "", rare: 1, color: "", face: "💪" };
    case "gold": return { name: t("Gold"), about: `+${g.n}`, tag: "", rare: 0, color: "", face: "🪙" };
  }
}

export function RuneWorkshop({ view, game, seat, myTurn, busy, move, nameOf }: BoardProps) {
  const { t } = useTranslation();
  const runeName = useRuneName();
  const at: number = view.hero;
  const server = useMemo(() => ({ n: view.run.heroes[at].n as number, run: view.run as RuneRun }), [view.run, at]);
  const { run: local, play } = useQueue<{ n: number; run: RuneRun }, object, true>({
    view, run: server, done: game.status !== "running", busy, myTurn, send: (from, steps) => move({ t: "hands", from, steps }),
    apply: (r, step) => {
      if (!forge(r.run, at, step)) return null;
      r.n = r.run.heroes[at].n;
      return true;
    },
  });
  const hero: RuneHero = (local ?? server).run.heroes[at];
  const run: RuneRun = view.run;
  const synced = hero.n === view.run.heroes[at].n;
  const [picked, setPicked] = useState<Spot | null>(null);
  const [held, setHeld] = useState(0);
  const [door, setDoor] = useState<number | null>(null);
  const wand = hero.wands[Math.min(held, hero.wands.length - 1)];
  const dps = useMemo(() => hero.wands.map((w) => runeDps(w, hero.relics)), [JSON.stringify([hero.wands, hero.relics])]); // eslint-disable-line react-hooks/exhaustive-deps

  // Erst weitergehen, wenn der Server alle Handgriffe kennt
  useEffect(() => {
    if (door === null || !synced || busy) return;
    move({ t: "door", i: door });
    setDoor(null);
  }, [door, synced, busy]); // eslint-disable-line react-hooks/exhaustive-deps

  const runeAt = ([w, i]: Spot): string | null => (w < 0 ? (hero.bag[i] ?? null) : (hero.wands[w]?.s[i] ?? null));
  const swap = (from: Spot, to: Spot) => {
    setPicked(null);
    const a = runeAt(from);
    if (!a || from.join() === to.join()) return;
    const wands = hero.wands.map((w) => [...w.s]);
    const bag: (string | null)[] = [...hero.bag];
    const b = to[0] < 0 && to[1] >= bag.length ? null : runeAt(to);
    const put = ([w, i]: Spot, r: string | null) => {
      if (w >= 0) wands[w][i] = r;
      else if (i >= bag.length) bag.push(r);
      else bag[i] = r;
    };
    put(from, b);
    put(to, a);
    if (play({ t: "lay", wands, bag: bag.filter(Boolean) })) playSound("place", 1.2);
  };
  const pick = (s: Spot) => {
    if (picked) swap(picked, s);
    else if (runeAt(s)) setPicked(s);
  };
  const chosen = picked ? runeAt(picked) : null;
  const twin = !!chosen && picked![0] < 0 && runeLevel(chosen) < RUNE_TOP && hero.bag.filter((r) => r === chosen).length > 1;
  const offer = hero.offer;
  const act = (step: object, sound: Parameters<typeof playSound>[0]) => {
    setPicked(null);
    if (play(step)) playSound(sound);
    else playSound("error");
  };
  const vote: (number | null)[] = view.vote;
  const mine = seat === null ? null : vote[seat];
  const first = !hero.wands.length;
  const full = (g: RuneGift) => (g.t === "wand" && hero.wands.length >= MAX_WANDS) || (g.t === "rune" && hero.bag.length >= RUNE_BAG);

  return (
    <Stack gap="md">
      <Group gap="md" justify="center">
        <Group gap={6} wrap="nowrap">
          <Text size="sm" fw={700}>❤️ {Math.ceil(hero.hp)} / {hero.max}</Text>
          <Progress value={(100 * hero.hp) / hero.max} color="red" w={90} aria-label={t("Life")} />
        </Group>
        <Text size="sm" fw={700}>🪙 {hero.gold}</Text>
        <Text size="sm">{run.rooms ? t("{{n}} of {{m}} rooms done", { n: run.depth, m: run.rooms }) : t("{{n}} rooms done", { n: run.depth })}</Text>
        {hero.relics.map((r) => (
          <Tooltip key={r} label={`${t(RELIC_TEXT[r][0])}: ${t(RELIC_TEXT[r][1])}`} withArrow zIndex={450} events={{ hover: true, focus: true, touch: true }}>
            <span className={classes.relic} tabIndex={0} role="img" aria-label={t(RELIC_TEXT[r][0])}><Glyph d={RELIC_TEXT[r][2]} size={22} /></span>
          </Tooltip>
        ))}
      </Group>

      {offer && myTurn && (
        <Stack gap="xs">
          <Text ta="center" fw={700}>{first ? t("What do you want to start with?") : offer.t === "shop" ? t("The trader has laid out goods") : t("Choose your reward")}</Text>
          <div className={classes.cards}>
            {offer.gifts.map((g, i) => {
              const x = giftCard(g, t, runeName);
              const price = offer.cost?.[i];
              const sold = offer.t === "shop" && price === null;
              return (
                <button
                  key={i} type="button" className={classes.card} data-gift={g.t} style={{ "--rare": RARE_COLORS[x.rare] } as CSSProperties} disabled={sold || full(g) || (typeof price === "number" && price > hero.gold)}
                  onClick={() => act({ t: offer.t === "shop" ? "buy" : "pick", i }, offer.t === "shop" ? "coin" : "claim")}
                >
                  <span className={classes.face} style={x.color ? { color: x.color } : undefined}>{x.face}</span>
                  <Text size="sm" fw={700}>{x.name}</Text>
                  <Text size="xs">{x.about}</Text>
                  {"runes" in x && x.runes!.length > 0 && <Text size="xs" c="dimmed">{x.runes!.map(runeName).join(", ")}</Text>}
                  {x.tag && <Text size="xs" c="dimmed">{x.tag}</Text>}
                  {offer.t === "shop" && <Badge color={sold ? "gray" : "yellow"} variant="light">{sold ? t("Sold") : `🪙 ${price}`}</Badge>}
                </button>
              );
            })}
          </div>
          {offer.gifts.some((g) => full(g)) && <Text size="xs" c="dimmed" ta="center">{t("No room: you can carry three wands and {{n}} runes in the bag. Put a wand down or sell a rune first.", { n: RUNE_BAG })}</Text>}
          {offer.t === "pick" && !first && <Button variant="subtle" size="xs" mx="auto" onClick={() => act({ t: "pick", i: -1 }, "coin")}>{t("Take {{n}} gold instead", { n: RUNE_SKIP })}</Button>}
        </Stack>
      )}

      {!first && wand && (
        <div className={classes.bench} onClick={() => setPicked(null)}>
          <Stack gap="sm">
            {hero.wands.map((w, k) => {
              const b = runeBook(w, hero.relics);
              return (
                <div key={k} className={classes.wand} data-held={k === held} onClick={(e) => { e.stopPropagation(); setHeld(k); }}>
                  <Group justify="space-between" gap="xs" mb={6}>
                    <Text size="sm" fw={700}>{k + 1}. {t(WAND_TEXT[w.k][0])}{w.g ? " " + "★".repeat(w.g) : ""}</Text>
                    <Text size="xs" c="gray.4">{t("{{n}} mana · +{{r}}/s · about {{d}} damage/s", { n: b.mana, r: b.regen, d: dps[k] })}</Text>
                  </Group>
                  <div className={classes.sockets}>
                    {w.s.map((r, i) => r
                      ? <RuneButton key={i} r={r} spot={[k, i]} on={picked?.join() === `${k},${i}`} onPick={pick} onMove={swap} />
                      : <EmptySocket key={i} spot={[k, i]} ready={!!picked} onPick={pick} onMove={swap} />)}
                  </div>
                  {k === held && (
                    <Group justify="space-between" align="flex-end" mt={6} gap="xs">
                      <CastList wand={w} relics={hero.relics} />
                      {hero.wands.length > 1 && myTurn && <Button size="compact-xs" variant="default" onClick={(e) => { e.stopPropagation(); setHeld(0); act({ t: "drop", i: k }, "coin"); }}>{t("Put down for 12 gold")}</Button>}
                    </Group>
                  )}
                </div>
              );
            })}
            <div>
              <Text size="xs" fw={700} mb={4}>{t("Bag")} ({hero.bag.length}/{RUNE_BAG})</Text>
              <div
                className={classes.bag} data-bag onClick={(e) => { e.stopPropagation(); if (picked && picked[0] >= 0) swap(picked, [-1, hero.bag.length]); else setPicked(null); }}
                onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const s = spotOf(e.dataTransfer.getData("text/plain")); if (s[0] >= 0) swap(s, [-1, hero.bag.length]); }}
              >
                {hero.bag.map((r, i) => <RuneButton key={i} r={r} spot={[-1, i]} on={picked?.join() === `-1,${i}`} onPick={pick} onMove={swap} />)}
              </div>
            </div>
            <div className={classes.info} onClick={(e) => e.stopPropagation()} aria-live="polite">
              {chosen ? (
                <Group justify="space-between" gap="xs">
                  <div>
                    <Text size="sm" fw={700} style={{ color: KIND_COLORS[kindOf(chosen)] }}>{runeName(chosen)} <Text span size="xs" c="gray.5">{t(KIND_NAMES[kindOf(chosen)])} · {t("{{n}} mana", { n: RUNES[runeOf(chosen)].mana })}</Text></Text>
                    <Text size="xs">{t(RUNE_TEXT[runeOf(chosen)][1])}</Text>
                    <Text size="xs" c="gray.5">{t("Now tap a socket, another rune or the bag.")}</Text>
                  </div>
                  {picked![0] < 0 && myTurn && (
                    <Group gap="xs">
                      {twin && <Button size="xs" color="yellow" onClick={() => act({ t: "merge", r: chosen }, "powerup")}>{t("Fuse two into level {{n}}", { n: runeLevel(chosen) + 1 })}</Button>}
                      <Button size="xs" variant="default" onClick={() => act({ t: "sell", r: chosen }, "coin")}>{t("Sell for {{n}} gold", { n: sellPrice(chosen) })}</Button>
                    </Group>
                  )}
                </Group>
              ) : (
                <Text size="xs">{t("A wand is read from left to right. Boosters (square) act on the next projectile (round). Connectors (leaf shape) join several projectiles. Drag runes, or tap a rune and then its new place. Two equal runes in the bag can be fused.")}</Text>
              )}
            </div>
            <Practice wands={hero.wands} relics={hero.relics} held={Math.min(held, hero.wands.length - 1)} />
          </Stack>
        </div>
      )}

      {offer?.t !== "pick" && !first && (
        <Stack gap="xs">
          <Text ta="center" fw={700}>{t("Which door?")}</Text>
          <div className={classes.cards}>
            {run.doors.map((d, i) => (
              <button
                key={i} type="button" className={classes.card} data-door={d} data-on={mine === i} disabled={!myTurn || !canLeave(hero) || door !== null}
                onClick={() => { playSound("claim", 0.8); setPicked(null); setDoor(i); }}
              >
                <span className={classes.face}>{DOOR_TEXT[d][2]}</span>
                <Text size="sm" fw={700}>{t(DOOR_TEXT[d][0])}</Text>
                <Text size="xs">{t(DOOR_TEXT[d][1])}</Text>
                {view.coop && <Group gap={3}>{vote.map((v, s) => v === i && !view.gone[s] && <SeatDot key={s} seat={s} />)}</Group>}
              </button>
            ))}
          </div>
          {!canLeave(hero) && <Text size="xs" c="red" ta="center">{t("Put at least one projectile (round rune) into a wand first.")}</Text>}
        </Stack>
      )}
      {view.coop && (
        <Text size="xs" c="dimmed" ta="center">
          {t("It goes on when everyone has chosen a door. The one with the most votes wins.")}{" "}
          {t("Still in the workshop")}: {vote.map((v, s) => (v === null && !view.gone[s] ? nameOf(s) : null)).filter(Boolean).join(", ")}
          {mine !== null && <> · <Button size="compact-xs" variant="subtle" onClick={() => move({ t: "door", i: null })}>{t("Wait, not ready yet")}</Button></>}
        </Text>
      )}
    </Stack>
  );
}
