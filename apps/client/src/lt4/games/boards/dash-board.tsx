// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Neonläufer": Start mit Aufgaben, Ausbau und Figuren; der Lauf selbst steht in dash-stage.tsx.
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Alert, Badge, Button, Center, Group, Loader, Progress, SegmentedControl, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  dashBuy, DashBuy, dashCost, DashGear, dashLevelOf, dashMulti, DASH_COSTS, DASH_MULTI_MAX, DashSave, dashSeconds, DASH_SHIELD_COST, DASH_SHIELD_MAX, DashSkin, DASH_SKINS, dashTasks, DASH_UPGRADES,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { playSound } from "../game-sound";
import { SeatChips } from "../parts";
import { SaveButton } from "../tycoon-saves";
import { useQueue } from "../use-queue";
import { meters, SKIN_INFO, TASK_TEXT, UPGRADE_INFO } from "./dash-names";
import classes from "./dash.module.css";

const DashStage = lazy(() => import("./dash-stage"));

export interface DashGhost { seat: number; run: number; gear: DashGear; skin: DashSkin; keys: string }
interface Post { t: "run"; n: number; keys: string }

export function DashBoard({ view, game, seat, myTurn, busy, move, nameOf }: BoardProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language ?? "en";
  const num = (n: number) => n.toLocaleString(lang);
  const { run: save, play } = useQueue<DashSave, DashBuy, true>({
    view, run: view.save, done: seat === null || view.seats[seat].done, busy, myTurn,
    send: (from, q) => move({ t: "buy", from, q }),
    apply: (s, b) => (dashBuy(s, b) ? true : null),
  });
  const [tab, setTab] = useState("run");
  const [race, setRace] = useState<{ id: number; save: DashSave; ghosts: DashGhost[] } | null>(null);
  // Der Lauf wartet, bis ihn der Server angenommen hat
  const [post, setPost] = useState<Post | null>(null);
  const [sent, setSent] = useState(false);
  const serverN = view.save?.n ?? 0;
  useEffect(() => {
    if (!post) return;
    if (serverN !== post.n || !myTurn) {
      setPost(null);
      setSent(false);
    } else if (!busy && !sent) {
      setSent(true);
      move(post);
    }
  }, [post, sent, busy, serverN, myTurn]); // eslint-disable-line react-hooks/exhaustive-deps
  const live = useRef({ move });
  live.current = { move };

  const chips = game.seats.length > 1 && (
    <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => `🏆 ${num(view.seats[i].best)} · ${view.runs ? `${view.seats[i].runs}/${view.runs}` : `🏃 ${view.seats[i].runs}`}${view.seats[i].done ? " ✓" : ""}`} />
  );
  if (!save) return <Stack gap="sm" align="center">{chips}<Text size="sm" c="dimmed">{t("Everyone runs on their own on the same track. The numbers show the best run and how many runs there were.")}</Text></Stack>;
  const waiting = !!post || view.save.n !== save.n;
  const start = () => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    setRace({ id: Date.now(), save: structuredClone(save), ghosts: view.ghosts });
  };
  const retry = post && !busy && sent && (
    <Alert color="orange" p="xs">
      <Group justify="space-between">
        <Text size="sm">{t("The run has not been saved yet.")}</Text>
        <Button size="compact-sm" onClick={() => setSent(false)}>{t("Try again")}</Button>
      </Group>
    </Alert>
  );

  // Auch nach dem letzten Lauf bleibt das Ergebnis stehen, bis es jemand schließt
  if (race) {
    return (
      <Stack gap="xs">
        {chips}
        <Suspense fallback={<Center className={classes.stage}><Loader color="cyan" /></Center>}>
          <DashStage
            key={race.id} save={race.save} seed={view.seed} level={view.level} ghosts={race.ghosts} nameOf={nameOf} waiting={waiting} last={!!view.runs && race.save.runs + 1 >= view.runs}
            onEnd={(keys, gone) => {
              const p: Post = { t: "run", n: race.save.n, keys };
              // Beim Schließen des Fensters gibt es dieses Brett gleich nicht mehr
              if (gone) live.current.move(p);
              else {
                setSent(false);
                setPost(p);
              }
            }}
            onAgain={start}
            onClose={(to) => {
              setRace(null);
              setTab(to);
            }}
          />
        </Suspense>
        {retry}
      </Stack>
    );
  }

  const tasks = dashTasks(save.set);
  const multi = dashMulti(save);
  const buy = (b: DashBuy) => playSound(play(b) ? (b[0] === "wear" ? "place" : "powerup") : "error");
  const ready = DASH_UPGRADES.filter((u) => (dashCost(save, u) ?? Infinity) <= save.coins).length;
  return (
    <Stack gap="xs">
      {chips}
      <div className={classes.bar}>
        <Group gap="xs">
          <Badge size="lg" variant="light" color="yellow" c="var(--mantine-color-text)" tt="none" data-coins={save.coins}>🪙 {num(save.coins)}</Badge>
          <Badge size="lg" variant="light" color="grape" tt="none">{t("× {{n}} points", { n: multi })}</Badge>
          {save.runs > 0 && <Badge size="lg" variant="light" color="green" tt="none">🏆 {num(save.best)} · {meters(save.far, lang)}</Badge>}
          {view.runs > 0 && <Badge size="lg" variant="light" color="gray" tt="none">{t("Run {{n}} of {{m}}", { n: Math.min(save.runs + 1, view.runs), m: view.runs })}</Badge>}
        </Group>
        {myTurn && save.runs > 0 && (
          <SaveButton
            id={game.id} game="dash" suggestion={t("Neon Runner, {{n}} points", { n: num(save.best) })}
            hint={t("You can continue the saved game from the friends menu or in any chat: Play a game. It stays even if the chat is deleted. The game is also saved automatically every 10 runs.")}
          />
        )}
      </div>
      {retry}
      <SegmentedControl
        fullWidth value={tab} onChange={(x) => setTab(String(x))}
        data={[{ value: "run", label: t("Go running") }, { value: "shop", label: `${t("Upgrades")}${ready ? ` (${ready})` : ""}` }, { value: "skins", label: t("Choose your runner") }]}
      />
      {tab === "run" && (
        <div className={classes.start}>
          <div className={classes.portrait}><Robot skin={save.skin} /></div>
          <Stack gap="xs" style={{ flex: "1 1 280px" }}>
            <Text size="sm" fw={600}>{multi < DASH_MULTI_MAX ? t("Tasks: complete all three for × {{n}} points", { n: multi + 1 }) : t("Tasks")}</Text>
            {tasks.map((x, i) => (
              <div key={x.id}>
                <Group justify="space-between" gap="xs" wrap="nowrap">
                  <Text size="sm">{save.done[i] >= x.goal ? "✓ " : ""}{t(TASK_TEXT[x.id], { n: num(x.goal) })}</Text>
                  <Text size="xs" c="dimmed">{num(Math.floor(save.done[i]))} / {num(x.goal)}</Text>
                </Group>
                <Progress size="sm" color={save.done[i] >= x.goal ? "green" : "cyan"} value={(save.done[i] / x.goal) * 100} aria-label={t(TASK_TEXT[x.id], { n: num(x.goal) })} />
              </div>
            ))}
            {myTurn && <Button size="lg" mt="xs" loading={waiting} onClick={start} data-start>{t("Start running")}</Button>}
            {view.ghosts.length > 0 && <Text size="xs" c="dimmed">👻 {t("On this track you run against: {{names}}", { names: view.ghosts.map((x: DashGhost) => nameOf(x.seat)).join(", ") })}</Text>}
            <Text size="xs" c="dimmed">{t("Left and right change lanes, up jumps, down slides. On the phone you swipe. Green ramps lead onto the roofs.")}</Text>
          </Stack>
        </div>
      )}
      {tab === "shop" && (
        <div className={classes.cards}>
          <div className={classes.card} data-card="shields">
            <i>🛡️</i>
            <div>
              <Text size="sm" fw={700}>{t("Force fields in stock: {{n}} of {{m}}", { n: save.shields, m: DASH_SHIELD_MAX })}</Text>
              <Text size="xs" c="dimmed">{t("Switch it on during a run with E, a double tap or the button. It saves you from one crash.")}</Text>
              {myTurn && <Button mt={6} size="compact-sm" disabled={save.shields >= DASH_SHIELD_MAX || save.coins < DASH_SHIELD_COST} onClick={() => buy(["shield"])}>{t("Buy for {{n}}", { n: `${num(DASH_SHIELD_COST)} 🪙` })}</Button>}
            </div>
          </div>
          {DASH_UPGRADES.map((u) => {
            const { icon, name, text } = UPGRADE_INFO[u];
            const lv = dashLevelOf(save, u);
            const cost = dashCost(save, u);
            const secs = (l: number) => t("{{n}} seconds", { n: dashSeconds(u, l).toLocaleString(lang) });
            return (
              <div key={u} className={classes.card} data-card={u}>
                <i>{icon}</i>
                <div>
                  <Text size="sm" fw={700}>{t(name)}</Text>
                  <Text size="xs" c="dimmed">{t(text)}</Text>
                  <div className={classes.dots} aria-label={t("level {{n}}", { n: lv })}>{DASH_COSTS.map((_, i) => <span key={i} data-on={i < lv || undefined} />)}</div>
                  <Text size="xs">{secs(lv)}{cost !== null && ` → ${secs(lv + 1)}`}</Text>
                  {cost === null ? <Text size="xs" fw={600} mt={4}>{t("Fully upgraded")}</Text> : myTurn && <Button mt={6} size="compact-sm" disabled={save.coins < cost} onClick={() => buy(["up", u])}>{t("Upgrade for {{n}}", { n: `${num(cost)} 🪙` })}</Button>}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {tab === "skins" && (
        <>
          <div className={classes.skins}>
            {DASH_SKINS.map((s) => {
              const own = save.skins.includes(s.id);
              const on = save.skin === s.id;
              return (
                <div key={s.id} className={classes.skin} data-on={on || undefined} data-skin={s.id}>
                  <Robot skin={s.id} />
                  <Text size="sm" fw={700}>{t(SKIN_INFO[s.id].name)}</Text>
                  {on ? <Text size="xs" c="green" fw={600}>✓ {t("Runner chosen")}</Text>
                    : myTurn && <Button size="compact-sm" variant={own ? "default" : "filled"} disabled={!own && save.coins < s.cost} onClick={() => buy([own ? "wear" : "skin", s.id])}>{own ? t("Choose runner") : `${num(s.cost)} 🪙`}</Button>}
                </div>
              );
            })}
          </div>
          <Text size="xs" c="dimmed" ta="center">{t("Runners only change the look. Everyone is equally fast.")}</Text>
        </>
      )}
    </Stack>
  );
}

/** Die Figur als Bild für Start und Auswahl */
function Robot({ skin }: { skin: DashSkin }) {
  const { main, dark, glow, ears } = SKIN_INFO[skin];
  return (
    <svg viewBox="0 0 100 120" aria-hidden>
      <ellipse cx="50" cy="113" rx="27" ry="5" fill="#0005" />
      <g stroke={dark} strokeWidth="9" strokeLinecap="round" fill="none"><path d="M42 82 L36 94 L43 106" /><path d="M58 82 L70 90 L64 101" /><path d="M31 58 L19 68 L27 77" /><path d="M69 58 L82 52 L80 40" /></g>
      <rect x="35" y="101" width="17" height="9" rx="4" fill={main} /><rect x="58" y="96" width="17" height="9" rx="4" fill={main} />
      <circle cx="27" cy="77" r="6" fill={glow} /><circle cx="80" cy="40" r="6" fill={glow} />
      {ears === "fin" && <path d="M50 2 L58 20 L42 20 Z" fill={glow} />}
      {ears === "cat" && <path d="M27 24 L29 6 L42 16 Z M73 24 L71 6 L58 16 Z" fill={dark} />}
      {ears === "crown" && <path d="M33 18 L31 3 L42 10 L50 0 L58 10 L69 3 L67 18 Z" fill={glow} stroke={dark} />}
      {ears === "bulb" && <><path d="M50 16 V8" stroke={dark} strokeWidth="3" /><circle cx="50" cy="6" r="5" fill={glow} /></>}
      <rect x="31" y="48" width="38" height="39" rx="17" fill={main} />
      <rect x="40" y="60" width="20" height="13" rx="4" fill={dark} /><path d="M45 64 V69 M55 64 V69" stroke={glow} strokeWidth="3" strokeLinecap="round" />
      <rect x="22" y="14" width="56" height="38" rx="18" fill={main} />
      <rect x="28" y="23" width="44" height="20" rx="9" fill={dark} />
      <circle cx="40" cy="33" r="4.5" fill={glow} /><circle cx="60" cy="33" r="4.5" fill={glow} />
      {ears === "phones" && <><path d="M22 30 Q22 8 50 8 Q78 8 78 30" fill="none" stroke={dark} strokeWidth="4" /><rect x="15" y="25" width="10" height="17" rx="5" fill={glow} /><rect x="75" y="25" width="10" height="17" rx="5" fill={glow} /></>}
    </svg>
  );
}
