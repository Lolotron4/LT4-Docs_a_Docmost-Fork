// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Datenputz": Werkstatt mit Sektoren, Knoten und Modulen; ein Einsatz läuft in sweep-stage.tsx.
import { useEffect, useRef, useState } from "react";
import { Alert, Badge, Button, Group, SegmentedControl, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  sweepBossSector, sweepBuy, SweepBuy, sweepCombos, SWEEP_COMBOS, sweepDrive, SWEEP_DRIVES, SWEEP_HZ, sweepLevel, SWEEP_MAX_TICKS, SweepMod, SWEEP_MOD_COST, sweepModCost, SWEEP_MODS, SweepNode, sweepNodeCost, SWEEP_NODES,
  sweepOpen, SweepSave, SWEEP_SECTORS, sweepSlots, sweepStats, SWEEP_TRIALS,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { formatBig } from "../big-number";
import { playSound } from "../game-sound";
import { SeatChips } from "../parts";
import { SaveButton } from "../tycoon-saves";
import { useQueue } from "../use-queue";
import { COMBO_INFO, DRIVE_NAMES, GROUP_COLOR, MOD_INFO, NODE_INFO, sectorLabel, TRIAL_INFO } from "./sweep-names";
import { SweepStage } from "./sweep-stage";
import classes from "./sweep.module.css";

const clock = (ticks: number) => {
  const s = Math.ceil(ticks / SWEEP_HZ);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
interface Mission { sector: number; trial: number; save: SweepSave; id: number }
interface Post { t: "run"; n: number; sector: number; trial: number; keys: string }

export function SweepBoard({ view, game, seat, myTurn, busy, move, nameOf }: BoardProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language ?? "en";
  const big = (n: number) => formatBig(n, lang);
  const { run: save, play } = useQueue<SweepSave, SweepBuy, true>({
    view, run: view.save, done: seat === null || view.seats[seat].done, busy, myTurn,
    send: (from, q) => move({ t: "buy", from, q }),
    apply: (s, b) => (sweepBuy(s, b) ? true : null),
  });
  const [tab, setTab] = useState("sectors");
  const [mission, setMission] = useState<Mission | null>(null);
  const [picked, setPicked] = useState<{ sector: number; trial: number } | null>(null);
  // Der Einsatz wartet, bis ihn der Server angenommen hat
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
    <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => `💾 ${view.seats[i].best} · ⏱ ${clock(view.seats[i].ticks)}${view.seats[i].done ? " ✓" : ""}`} />
  );
  if (!save) {
    return <Stack gap="sm" align="center">{chips}<Text size="sm" c="dimmed">{t("Everyone cleans their own drives. The numbers show the clean sectors and the time spent on missions.")}</Text></Stack>;
  }
  const goal: number = view.goal;
  const rest = view.limit ? Math.max(0, view.limit - save.ticks) : null;
  const sector = Math.min(picked?.sector ?? save.best, save.best);
  const trial = sector < save.best ? (picked?.trial ?? 0) : 0;
  const waiting = !!post || view.save.n !== save.n;
  const start = (k: number, tr: number) => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    setPicked({ sector: k, trial: tr });
    setMission({ sector: k, trial: tr, save: structuredClone(save), id: Date.now() });
  };
  const affordable = SWEEP_NODES.filter((n) => sweepOpen(save, n.id) && (sweepNodeCost(save, n.id) ?? Infinity) <= save.bits).length;
  const newMods = SWEEP_MODS.filter((m) => (sweepModCost(save, m) ?? Infinity) <= save.cores).length;
  const buy = (b: SweepBuy) => playSound(play(b) ? (b[0] === "slots" ? "place" : "powerup") : "error");

  if (mission && myTurn) {
    return (
      <Stack gap="xs">
        {chips}
        <SweepStage
          key={mission.id} save={mission.save} seed={view.seed} level={view.level} sector={mission.sector} trial={mission.trial} limit={view.limit ? view.limit - mission.save.ticks : SWEEP_MAX_TICKS}
          waiting={waiting}
          onEnd={(keys, gone) => {
            const p: Post = { t: "run", n: mission.save.n, sector: mission.sector, trial: mission.trial, keys };
            // Beim Schließen des Fensters gibt es dieses Brett gleich nicht mehr
            if (gone) live.current.move(p);
            else {
              setSent(false);
              setPost(p);
            }
          }}
          onAgain={() => start(mission.sector, mission.trial)}
          onNext={mission.trial === 0 ? () => start(Math.min(mission.sector + 1, save.best), 0) : undefined}
          onClose={(to) => {
            setMission(null);
            setPicked(null);
            setTab(to);
          }}
        />
        {post && !busy && sent && <Retry onRetry={() => setSent(false)} />}
      </Stack>
    );
  }

  const drives = sweepDrive(save.best) + 1;
  return (
    <Stack gap="xs">
      {chips}
      <div className={classes.bar}>
        <Group gap="xs">
          <Badge size="lg" variant="light" color="yellow" c="var(--mantine-color-text)" tt="none" data-bits={save.bits}>🔸 {big(save.bits)} {t("data")}</Badge>
          <Badge size="lg" variant="light" color="grape" tt="none" data-cores={save.cores}>💠 {t("{{n}} cores", { n: save.cores })}</Badge>
          <Badge size="lg" variant="light" color="green" tt="none">{goal ? t("{{n}} of {{m}} sectors clean", { n: save.best, m: goal }) : t("{{n}} sectors clean", { n: save.best })}</Badge>
          {rest !== null && <Badge size="lg" variant="light" color="gray" tt="none">⏱ {clock(rest)}</Badge>}
        </Group>
        {myTurn && save.runs > 0 && (
          <SaveButton
            id={game.id} game="sweep" suggestion={t("Data Sweep, sector {{n}}", { n: sectorLabel(save.best) })}
            hint={t("You can continue the saved game from the friends menu or in any chat: Play a game. It stays even if the chat is deleted. The game is also saved automatically every 10 missions.")}
          />
        )}
      </div>
      {post && !busy && sent && <Retry onRetry={() => setSent(false)} />}
      <SegmentedControl
        fullWidth value={tab} onChange={(x) => setTab(String(x))}
        data={[{ value: "sectors", label: t("Sectors") }, { value: "nodes", label: `${t("Nodes")}${affordable ? ` (${affordable})` : ""}` }, { value: "mods", label: `${t("Modules")}${newMods ? ` (${newMods})` : ""}` }]}
      />
      {tab === "sectors" && (
        <>
          <div className={classes.drives}>
            {Array.from({ length: Math.min(drives, 6) }, (_, i) => i + Math.max(0, drives - 6)).map((d) => (
              <div key={d} className={classes.drive}>
                <span>{d + 1}. {d < SWEEP_DRIVES ? t(DRIVE_NAMES[d]) : t("Cloud storage")}</span>
                {Array.from({ length: SWEEP_SECTORS }, (_, i) => d * SWEEP_SECTORS + i).map((k) => {
                  const passed = Array.from({ length: SWEEP_TRIALS }, (_, i) => ((save.trials[k] ?? 0) >> i) & 1);
                  return (
                    <button
                      key={k} type="button" className={classes.sector} disabled={k > save.best || !myTurn} aria-pressed={k === sector} data-clean={k < save.best || undefined} data-sector={sectorLabel(k)}
                      onClick={() => setPicked({ sector: k, trial: 0 })} aria-label={`${t("Sector {{n}}", { n: sectorLabel(k) })}${sweepBossSector(k) ? `, ${t("Boss")}` : ""}${k < save.best ? `, ${t("clean")}` : ""}`}
                    >
                      {sweepBossSector(k) ? "👾 " : ""}{sectorLabel(k)}
                      {k < save.best && <small aria-hidden>{passed.map((x) => (x ? "★" : "☆")).join("")}</small>}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          {sector < save.best && (
            <div>
              <Text size="sm" fw={600} mb={4}>{t("Trial in this sector")}</Text>
              <Group gap={6}>
                <Button size="compact-sm" variant={trial === 0 ? "filled" : "default"} onClick={() => setPicked({ sector, trial: 0 })}>{t("Without a trial")}</Button>
                {TRIAL_INFO.map((x, i) => (
                  <Button key={x.name} size="compact-sm" variant={trial === i + 1 ? "filled" : "default"} data-trial={i + 1} onClick={() => setPicked({ sector, trial: i + 1 })}>{((save.trials[sector] ?? 0) >> i) & 1 ? "★ " : "☆ "}{t(x.name)}</Button>
                ))}
              </Group>
              <Text size="xs" c="dimmed" mt={4}>{trial ? `${t(TRIAL_INFO[trial - 1].text)}. ${t("Passed: half as much data again, the first time also a core.")}` : t("Clean sectors can be played again for more data. Each passed trial brings a core for modules.")}</Text>
            </div>
          )}
          {myTurn && (
            <Group justify="center">
              <Button size="md" loading={waiting} onClick={() => start(sector, trial)} data-start>
                {trial ? t("Start trial in sector {{n}}", { n: sectorLabel(sector) }) : t("Clean sector {{n}}", { n: sectorLabel(sector) })}
              </Button>
            </Group>
          )}
          <Text size="xs" c="dimmed" ta="center">{t("Drive the write head with the mouse, your finger or W A S D. It shoots by itself at the nearest virus. Every virus you delete repairs clusters. The sector is clean when nothing red is left.")}</Text>
        </>
      )}
      {tab === "nodes" && <Nodes save={save} can={myTurn} buy={buy} lang={lang} />}
      {tab === "mods" && <Modules save={save} can={myTurn} buy={buy} />}
    </Stack>
  );
}

function Retry({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <Alert color="orange" p="xs">
      <Group justify="space-between">
        <Text size="sm">{t("The mission has not been saved yet.")}</Text>
        <Button size="compact-sm" onClick={onRetry}>{t("Try again")}</Button>
      </Group>
    </Alert>
  );
}

const GRID = { w: 7, h: 4.7 };
const at = (id: string) => {
  const n = SWEEP_NODES.find((x) => x.id === id)!;
  return { x: n.x + 0.5, y: n.y * 0.94 + 0.45 };
};
function Nodes({ save, can, buy, lang }: { save: SweepSave; can: boolean; buy: (b: SweepBuy) => void; lang: string }) {
  const { t } = useTranslation();
  const [id, setId] = useState<SweepNode>("power");
  const fmt = (n: number, digits = 0) => (n < 1000 ? n.toLocaleString(lang, { maximumFractionDigits: digits }) : formatBig(n, lang));
  const info = NODE_INFO[id];
  const lv = sweepLevel(save, id);
  const def = SWEEP_NODES.find((n) => n.id === id)!;
  const cost = sweepNodeCost(save, id);
  const open = sweepOpen(save, id);
  const next = { ...save, nodes: { ...save.nodes, [id]: lv + 1 } };
  return (
    <>
      <div className={classes.tree}>
        <div className={classes.map}>
          <svg viewBox={`0 0 ${GRID.w} ${GRID.h}`} aria-hidden>
            {SWEEP_NODES.flatMap((n) => (n.from as readonly SweepNode[]).map((f) => {
              const [a, b] = [at(f), at(n.id)];
              return <line key={`${f}-${n.id}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} data-on={sweepLevel(save, f) > 0 || undefined} />;
            }))}
          </svg>
          {SWEEP_NODES.map((n) => {
            const { name, icon: Icon, group } = NODE_INFO[n.id];
            const level = sweepLevel(save, n.id);
            const price = sweepNodeCost(save, n.id);
            const free = sweepOpen(save, n.id);
            const p = at(n.id);
            return (
              <button
                key={n.id} type="button" className={classes.node} style={{ left: `${(p.x / GRID.w) * 100}%`, top: `${(p.y / GRID.h) * 100}%`, "--node": GROUP_COLOR[group] } as React.CSSProperties} data-node={n.id}
                data-owned={level > 0 || undefined} data-locked={!free || undefined} data-can={(can && free && price !== null && price <= save.bits) || undefined} aria-pressed={id === n.id}
                // Der zweite Klick auf denselben Knoten baut ihn aus
                onClick={() => (id === n.id && can && free && price !== null && price <= save.bits ? buy(["node", n.id]) : setId(n.id))}
              >
                <Icon aria-hidden /><span>{t(name)}</span><b>{level}{n.max < 100 ? `/${n.max}` : ""}</b>
              </button>
            );
          })}
        </div>
      </div>
      <div className={classes.detail}>
        <div>
          <Text size="sm" fw={700}>{t(info.name)} · {t("level {{n}}", { n: lv })}</Text>
          <Text size="xs">{t(info.text)}</Text>
          {info.show && <Text size="sm" c="dimmed">{info.show(sweepStats(save), fmt)}{cost !== null && ` → ${info.show(sweepStats(next), fmt)}`}</Text>}
        </div>
        {cost === null ? <Text size="sm" fw={600}>{t("Fully upgraded")}</Text>
          : !open ? <Text size="sm" c="dimmed">{t("First needs: {{names}}", { names: def.from.map((f) => t(NODE_INFO[f as SweepNode].name)).join(` ${t("or")} `) })}</Text>
          : can && <Button disabled={save.bits < cost} onClick={() => buy(["node", id])} data-buy>{t("Upgrade for {{n}}", { n: `${formatBig(cost, lang)} 🔸` })}</Button>}
      </div>
    </>
  );
}

function Modules({ save, can, buy }: { save: SweepSave; can: boolean; buy: (b: SweepBuy) => void }) {
  const { t } = useTranslation();
  const places = sweepSlots(save);
  const active = sweepCombos(save.slots);
  const toggle = (m: SweepMod) => {
    if (save.slots.includes(m)) return buy(["slots", save.slots.filter((x) => x !== m)]);
    // Alle Plätze voll: das zuerst eingesetzte macht Platz
    buy(["slots", [...save.slots.slice(save.slots.length < places ? 0 : 1), m]]);
  };
  return (
    <>
      <Text size="sm">{t("{{n}} of {{m}} module slots in use. You get cores for clean sectors, bosses and passed trials.", { n: save.slots.length, m: places })}</Text>
      <div className={classes.mods}>
        {SWEEP_MODS.map((m) => {
          const { name, text, icon: Icon } = MOD_INFO[m];
          const level = save.mods[m] ?? 0;
          const cost = sweepModCost(save, m);
          const on = save.slots.includes(m);
          return (
            <div key={m} className={classes.mod} data-on={on || undefined} data-new={!level || undefined} data-mod={m}>
              <Group gap={8} wrap="nowrap" align="flex-start">
                <Icon size={26} aria-hidden style={{ flexShrink: 0 }} />
                <div>
                  <Text size="sm" fw={700} lh={1.2}>{t(name)}{level > 0 && ` · ${t("level {{n}}", { n: level })}`}</Text>
                  <Text size="xs" c="dimmed">{t(text)}</Text>
                </div>
              </Group>
              {can && (
                <Group gap={6} mt="auto">
                  {level > 0 && <Button size="compact-xs" variant={on ? "default" : "filled"} onClick={() => toggle(m)}>{on ? t("Take out") : t("Put in")}</Button>}
                  {cost !== null ? <Button size="compact-xs" variant="light" color="grape" disabled={save.cores < cost} onClick={() => buy(["mod", m])}>{level ? t("Improve") : t("Unlock")} · {cost} 💠</Button> : <Text size="xs">{t("Fully upgraded")} ({SWEEP_MOD_COST.length})</Text>}
                </Group>
              )}
            </div>
          );
        })}
      </div>
      <Text size="sm" fw={600}>{t("Combat styles: two matching modules together")}</Text>
      <Group gap={6}>
        {SWEEP_COMBOS.map((c) => (
          <div key={c.id} className={classes.combo} data-on={active.includes(c.id) || undefined} data-combo={c.id}>
            <b>{active.includes(c.id) ? "✓ " : ""}{t(COMBO_INFO[c.id].name)}</b> ({c.mods.map((m) => t(MOD_INFO[m].name)).join(" + ")}): {t(COMBO_INFO[c.id].text)}
          </div>
        ))}
      </Group>
    </>
  );
}
