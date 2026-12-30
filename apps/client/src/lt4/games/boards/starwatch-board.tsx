// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Brett für "Sternenwacht": wechselt zwischen Aufstieg (eine von drei Aufrüstungen wählen) und Level.
import { CSSProperties, useEffect, useRef } from "react";
import { Badge, Button, Group, Paper, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { STAR_UPGRADES, starBoss, StarHero, starStyleOf } from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { playSound } from "../game-sound";
import { formatClock, SeatChips, useNow } from "../parts";
import { isTyping } from "../use-directions";
import { LiveArena, SoloArena } from "./starwatch-arena";
import { STAR_BOSS_NAMES, STAR_TEXT } from "./starwatch-names";
import classes from "./starwatch.module.css";

const Glyph = ({ id, size }: { id: string; size: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={STAR_TEXT[id][2]} /></svg>
);
const tint = (id: string) => ({ "--c": STAR_TEXT[id][3] }) as CSSProperties;

function LevelUp({ view, seat, myTurn, busy, move, clockOffset, nameOf }: BoardProps) {
  const { t } = useTranslation();
  const { run, coop, gone, until } = view;
  const now = useNow(until !== null, clockOffset);
  const hero: StarHero = run.heroes[view.hero];
  const offer = seat !== null && myTurn ? hero.offer : null;
  const next = run.depth + 1;
  const boss = starBoss(next);
  const choose = (i: number) => {
    if (busy || !offer?.[i]) return;
    playSound("powerup");
    move({ t: "pick", depth: run.depth, i });
  };
  const live = useRef(choose);
  live.current = choose;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (isTyping(e) || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !/^[1-3]$/.test(e.key)) return;
      e.preventDefault();
      live.current(Number(e.key) - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const waiting: number[] = coop ? run.heroes.map((h: StarHero, i: number) => (h.offer && !gone[i] ? i : -1)).filter((i: number) => i >= 0) : [];
  const gear = Object.entries(hero.up);
  return (
    <Stack gap="md" py="xs">
      <Stack gap={2} align="center">
        <Text size="xl" fw={800} ta="center">{run.depth ? t("Level {{n}} cleared – you level up!", { n: run.depth }) : t("Get your ship ready")}</Text>
        <Text size="sm" c="dimmed" ta="center">
          {t("Next: level {{n}}", { n: next })} · {boss ? `${t("Boss")} ${t(STAR_BOSS_NAMES[boss])}` : starStyleOf(run, next) === "line" ? t("Formation") : t("Swarm")}
          {seat !== null && <> · <Text span c="red" inherit>{"♥".repeat(hero.lives)}</Text>{"♡".repeat(hero.max - hero.lives)} · {t("Novas")} {hero.novas}</>}
        </Text>
      </Stack>
      {offer ? (
        <>
          <Text ta="center" fw={600}>{t("Choose an upgrade")}</Text>
          <div className={classes.cards}>
            {offer.map((id, i) => {
              const has = hero.up[id] ?? 0;
              return (
                <button key={id} type="button" className={classes.card} style={tint(id)} disabled={busy} data-upgrade={id} onClick={() => choose(i)}>
                  <span className={classes.face}><Glyph id={id} size={32} /></span>
                  <Text span fw={800}>{t(STAR_TEXT[id][0])}</Text>
                  <Text span size="sm">{t(STAR_TEXT[id][1])}</Text>
                  <span className={classes.pips}>{Array.from({ length: STAR_UPGRADES[id].max }, (_, n) => <i key={n} data-on={n < has ? "true" : n === has ? "new" : undefined} />)}</span>
                </button>
              );
            })}
          </div>
        </>
      ) : coop && waiting.length > 0 && <Text ta="center">{t("Waiting for: {{names}}", { names: waiting.map(nameOf).join(", ") })}</Text>}
      {coop && until !== null && (
        <Group justify="center" gap="xs">
          <Text size="sm" c="dimmed">{t("After that the choice is made at random")}</Text>
          <Badge variant="light">{formatClock(until - now)}</Badge>
        </Group>
      )}
      {seat !== null && gear.length > 0 && (
        <Group gap={6} justify="center">
          {gear.map(([id, n]) => <span key={id} className={classes.gear} style={tint(id)} title={t(STAR_TEXT[id][1])}><Glyph id={id} size={14} />{t(STAR_TEXT[id][0])} {n}</span>)}
        </Group>
      )}
    </Stack>
  );
}

export function StarwatchBoard(p: BoardProps) {
  const { view, game, myTurn, busy, move, nameOf } = p;
  const { t } = useTranslation();
  const { run, live, coop } = view;
  // Nur wer das Level in diesem Fenster begonnen hat, spielt gleich los. Sonst war es schon angefangen.
  const from = useRef<string | null>(null);
  const place = `${run.depth}${run.live}`;
  if (from.current === null) from.current = run.live && !live ? "" : place;
  else if (from.current !== "" && from.current !== place) from.current = place;
  const enter = () => {
    from.current = place;
    move({ t: "again" });
  };
  // Zwischen Aufstieg und Level wieder nach oben, am Handy läge das Spielfeld sonst außer Sicht
  const top = useRef<HTMLDivElement>(null);
  const phase = `${place}${run.over}`;
  const shown = useRef(phase);
  useEffect(() => {
    if (shown.current === phase) return;
    shown.current = phase;
    top.current?.scrollIntoView({ block: "start" });
  }, [phase]);
  const versus = game.seats.length > 1 && !coop;
  return (
    <Stack gap="sm" ref={top} style={{ scrollMarginTop: 64 }}>
      {versus && (
        <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => { const o = view.others[i]; return `${t("Star level {{n}}", { n: o.depth + (o.won ? 0 : 1) })} · ${o.score} ${o.won ? "🏆" : o.over ? "✓" : ""}`; }} />
      )}
      {run.over ? (
        <Paper withBorder p="lg" radius="md">
          <Stack align="center" gap={4}>
            {(run.won || game.status === "running") && <Text size="xl" fw={800} ta="center">{run.won ? t("The station is safe!") : t("The swarm was stronger this time")}</Text>}
            <Text ta="center">{t("{{n}} levels, {{k}} enemies, {{p}} points", { n: run.depth, k: run.kills, p: run.score })}</Text>
            {coop && <Group gap={6} justify="center" mt={4}>{run.heroes.map((h: StarHero, i: number) => <Badge key={i} variant="light">{t("{{name}} shot down {{n}}", { name: nameOf(i), n: h.kills })}</Badge>)}</Group>}
            {game.status === "running" && versus && <Text size="sm" c="dimmed" ta="center">{t("The others are still playing. The result comes when everyone is done.")}</Text>}
          </Stack>
        </Paper>
      ) : live ? (
        <LiveArena key={live.start} {...p} />
      ) : run.live ? (
        !myTurn ? <Text ta="center" c="dimmed">{t("Playing a level right now")}</Text> : from.current === "" ? (
          <Paper withBorder p="lg" radius="md">
            <Stack align="center" gap="xs">
              <Text fw={600} ta="center">{t("You left in the middle of this level.")}</Text>
              <Text size="sm" ta="center">{t("It starts again from the beginning and costs you one life. Your last life stays.")}</Text>
              <Button loading={busy} onClick={enter}>{t("Start the level again")}</Button>
            </Stack>
          </Paper>
        ) : <SoloArena key={place + run.heroes[0].lives} {...p} />
      ) : (
        <LevelUp key={run.depth} {...p} />
      )}
    </Stack>
  );
}
