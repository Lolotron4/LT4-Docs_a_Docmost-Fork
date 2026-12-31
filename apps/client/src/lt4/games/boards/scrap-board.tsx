// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Schrott & Schulden": zu Hause Rechnungen bezahlen und lernen, dann die nächste Schicht (scrap-shift.tsx).
import { ReactNode, useEffect, useRef, useState } from "react";
import { Alert, Button, Group, Progress, SegmentedControl, Stack, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { useTranslation } from "react-i18next";
import {
  SCRAP_BILLS, SCRAP_FEE, SCRAP_FINDS, SCRAP_HZ, SCRAP_KINDS, SCRAP_LATE, SCRAP_PERKS, SCRAP_SKILLS, SCRAP_TOOLS, ScrapBill, scrapPerkCost, scrapPoints, ScrapRun, scrapSkillCost, scrapSkillNeed, scrapStats, ScrapStep, scrapStep,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { playSound } from "../game-sound";
import { SeatChips } from "../parts";
import { SaveButton } from "../tycoon-saves";
import { useCount, useMoney } from "../use-money";
import { useQueue } from "../use-queue";
import { paintIcon } from "./scrap-art";
import { BILL_TEXTS, BRANCHES, FIND_TEXTS, PERK_TEXTS, SKILL_TEXTS, TOOL_NAMES, TOOL_TEXTS } from "./scrap-names";
import { ScrapShift } from "./scrap-shift";
import classes from "./scrap.module.css";

type Seat = { run: ScrapRun; done: boolean };

function Icon({ size = 40, tool, device }: { size?: number; tool?: number; device?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => paintIcon(ref.current!, { tool, device }), [tool, device]);
  return <canvas ref={ref} width={size * 2} height={size * 2} style={{ width: size, height: size, flexShrink: 0 }} aria-hidden />;
}
const Stat = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className={classes.stat}><Text size="xs" c="dimmed">{name}</Text><Text fw={700}>{children}</Text></div>
);
const Level = ({ n, max }: { n: number; max: number }) => <div className={classes.level} aria-hidden>{Array.from({ length: max }, (_, i) => <span key={i} data-on={i < n || undefined} />)}</div>;

export function ScrapBoard({ view, game, seat, myTurn, busy, move, nameOf }: BoardProps) {
  const { t } = useTranslation();
  const money = useMoney();
  const seats: Seat[] = view.seats;
  const own = seat === null ? null : seats[seat];
  const q = useQueue<ScrapRun, ScrapStep, true>({
    view, run: own?.run ?? null, done: !!own?.done, busy, myTurn,
    send: (from, steps) => move({ t: "go", from, q: steps }),
    apply: (r, step) => (scrapStep(r, view.seed, step) ? true : null),
  });
  const chips = game.seats.length > 1 && (
    <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => { const r = i === seat && q.run ? q.run : seats[i].run; return `${t("Day {{n}}", { n: r.day })} · ${r.loan > 0 ? `−${money(r.loan)}` : t("debt-free")}${seats[i].done ? " ✓" : ""}`; }} />
  );
  const r = q.run;
  if (!r) return <Stack gap="sm" align="center">{chips}<Text size="sm" c="dimmed">{t("Everyone runs their own scrapyard. The numbers show the day and the rest of the loan.")}</Text></Stack>;
  const can = myTurn && r.loan > 0 && !(view.days && r.day > view.days);
  return (
    <Stack gap="sm">
      {chips}
      {r.shift && can ? <ScrapShift key={r.day} run={r} seed={view.seed} play={q.play} /> : <Home r={r} can={can} days={view.days} play={q.play} saveId={game.id} />}
    </Stack>
  );
}

function Home({ r, can, days, play, saveId }: { r: ScrapRun; can: boolean; days: number; play: (s: ScrapStep) => unknown; saveId: string }) {
  const { t } = useTranslation();
  const money = useMoney();
  const count = useCount();
  const [tab, setTab] = useState("skills");
  const act = (...step: ScrapStep) => playSound(play(step) ? "coin" : "error");
  const due = r.bills.filter((b) => b.due <= r.today);
  /** Diese Rechnungen kosten heute Abend die Existenz, wenn das Geld nicht reicht */
  const last = r.bills.filter((b) => b.late === SCRAP_LATE - 1);
  const stats = scrapStats(r);

  const start = () => {
    const payable = due.filter((b) => b.amount <= r.money);
    if (!payable.length) return play(["s"]);
    modals.openConfirmModal({
      title: t("Start without paying?"),
      children: <Text size="sm">{t("Bills due today that you could pay: {{names}}. Tomorrow each of them costs {{p}} % more.", { names: payable.map((b) => t(BILL_TEXTS[SCRAP_BILLS[b.kind].id][1])).join(", "), p: SCRAP_FEE * 100 })}</Text>,
      labels: { confirm: t("Start anyway"), cancel: t("Back") }, zIndex: 450, onConfirm: () => play(["s"]),
    });
  };
  const giveIn = () =>
    modals.openConfirmModal({
      title: t("File for bankruptcy?"),
      children: <Text size="sm">{t("Money, skills, tools and bills are gone and the whole loan is back. Trust points, improvements and finds stay. This takes one day.")}</Text>,
      labels: { confirm: t("Start over"), cancel: t("Cancel") }, confirmProps: { color: "red" }, zIndex: 450, onConfirm: () => play(["b"]),
    });

  return (
    <>
      <div className={classes.stats}>
        <Stat name={t("Day")}>{r.day}{days ? ` / ${days}` : ""}</Stat>
        <Stat name={t("Money")}><span data-money={r.money}>{money(r.money)}</span></Stat>
        <Stat name={t("Rest of the loan")}>{money(Math.max(0, r.loan))}</Stat>
        <Stat name={t("Trust points")}>{count(r.points)}</Stat>
      </div>
      <Report r={r} />
      <div className={classes.layout}>
        <Stack gap={8}>
          <Text size="sm" fw={700}>{t("Bills")} ({r.bills.length})</Text>
          {!r.bills.length && <Text size="sm" c="dimmed">{t("No open bills. Enjoy it, the next one is on its way.")}</Text>}
          {[...r.bills].sort((a, b) => a.due - b.due).map((b) => <Bill key={b.id} b={b} r={r} can={can} pay={() => act("p", b.id)} />)}
          <div className={classes.card}>
            <Group justify="space-between"><Text size="sm" fw={600}>🏦 {t("Loan")}</Text><Text size="sm" fw={700}>{money(Math.max(0, r.loan))}</Text></Group>
            <Progress size="md" color="green" value={(1 - r.loan / r.full) * 100} aria-label={t("Loan paid off")} />
            <Text size="xs" c="dimmed">{t("No due date. Every tenth you pay off brings 3 trust points, all of it wins the game.")}</Text>
            <Group gap={6} grow>
              {[0.1, 0.5, 1].map((part) => {
                const sum = Math.min(r.loan, Math.floor(r.money * part));
                return <Button key={part} size="compact-xs" variant="light" color="green" disabled={!can || sum < 1} onClick={() => act("l", sum)} aria-label={t("Pay off {{n}}", { n: money(sum) })}>{part === 1 ? t("All of it") : `${part * 100} %`}</Button>;
              })}
            </Group>
          </div>
          {last.length > 0 && <Alert color="red" p="xs"><Text size="xs">{t("After this shift the bailiff comes for {{n}}. If your money is not enough, you are bankrupt.", { n: money(last.reduce((sum, b) => sum + Math.round(b.amount * (1 + SCRAP_FEE)), 0)) })}</Text></Alert>}
          {can && <Button size="md" color="orange" onClick={start}>{t("Start the shift")}</Button>}
          {can && (
            <Group justify="space-between">
              <SaveButton
                id={saveId} game="scrap" suggestion={t("Scrapyard day {{n}}", { n: r.day })}
                hint={t("You can continue the saved scrapyard from the friends menu or in any chat: Play a game. It stays even if the chat is deleted. While you play, it is also saved automatically every 5 days.")}
              />
              <Button size="xs" variant="subtle" color="red" onClick={giveIn}>{t("File for bankruptcy")}</Button>
            </Group>
          )}
        </Stack>
        <Stack gap={8}>
          <SegmentedControl
            size="xs" fullWidth value={tab} onChange={(x) => setTab(String(x))}
            data={[{ value: "skills", label: t("Skills") }, { value: "tools", label: t("Tools") }, { value: "trust", label: `${t("Trust")}${SCRAP_PERKS.some((_, i) => (scrapPerkCost(r, i) ?? Infinity) <= r.points) ? " •" : ""}` }, { value: "finds", label: t("Finds") }]}
          />
          {tab === "skills" && <Skills r={r} can={can} buy={(i) => act("k", i)} />}
          {tab === "tools" && (
            <div className={classes.cards}>
              {SCRAP_TOOLS.map((x, i) => {
                const has = r.tools.includes(i);
                return (
                  <div key={x.id} className={classes.card} data-on={r.tool === i || undefined} data-tool={x.id}>
                    <Group gap={8} wrap="nowrap"><Icon tool={i} /><div><Text size="sm" fw={600}>{t(TOOL_NAMES[i])}</Text><Text size="xs" c="dimmed">{t(TOOL_TEXTS[i])}</Text></div></Group>
                    <Text size="xs">{t("Damage")} {count(x.dmg)} · {t("{{n}} hits/s", { n: count(x.rate) })} · {t("Reach")} {x.reach} · 💪 {count(x.energy)}</Text>
                    {r.tool === i ? <Text size="xs" c="green" fw={700}>✓ {t("In your hand")}</Text> : (
                      <Button size="compact-sm" variant={has ? "light" : "filled"} disabled={!can || (!has && r.money < x.price)} onClick={() => act("w", i)}>{has ? t("Take") : money(x.price)}</Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {tab === "trust" && (
            <>
              <Text size="xs" c="dimmed">{t("Trust points come from bills paid on time and from paying off the loan. These improvements stay even if you go bankrupt.")}</Text>
              <div className={classes.cards}>
                {SCRAP_PERKS.map((p, i) => {
                  const cost = scrapPerkCost(r, i);
                  return (
                    <div key={p.id} className={classes.card} data-perk={p.id}>
                      <Text size="sm" fw={600}>{t(PERK_TEXTS[p.id][0])}</Text>
                      <Text size="xs" c="dimmed" style={{ flex: 1 }}>{t(PERK_TEXTS[p.id][1])}</Text>
                      <Level n={r.perks[i]} max={p.max} />
                      {cost === null ? <Text size="xs" c="green">{t("Complete")}</Text> : <Button size="compact-sm" color="violet" disabled={!can || r.points < cost} onClick={() => act("v", i)}>{t("{{n}} trust points", { n: cost })}</Button>}
                    </div>
                  );
                })}
              </div>
            </>
          )}
          {tab === "finds" && (
            <>
              <Text size="xs" c="dimmed">{t("Now and then something rare falls out of a device. Each find brings 4 % more money for good.")} {r.finds.length}/{SCRAP_FINDS.length}</Text>
              <div className={classes.finds}>{FIND_TEXTS.map((x, i) => <div key={x} data-on={r.finds.includes(i) || undefined}>{r.finds.includes(i) ? t(x) : "❔ ???"}</div>)}</div>
              <Text size="xs" c="dimmed">{t("Earned in total")}: {money(r.earned)} · {t("Paid in total")}: {money(r.paid)} · {t("Best shift")}: {money(r.best)} · {t("Devices taken apart")}: {count(r.smashed)} · {t("Bankruptcies")}: {r.broke}</Text>
            </>
          )}
          <Text size="xs" c="dimmed">
            {t("Now")}: {t("Damage")} {count(stats.dmg)} · {t("{{n}} hits/s", { n: count(SCRAP_HZ / stats.gap) })} · {t("Strength")} {Math.round(stats.energy)} · {t("Critical")} {Math.round(stats.crit * 100)} % · {t("Devices")} {stats.count} · {t("Value")} × {count(stats.value)}
          </Text>
        </Stack>
      </div>
    </>
  );
}

function Report({ r }: { r: ScrapRun }) {
  const { t } = useTranslation();
  const money = useMoney();
  const x = r.last;
  if (!x) return r.day === 1 ? <Alert color="orange" p="xs"><Text size="sm">{t("You owe the bank {{n}}, and the first bill is already here. All you have is a wrench and a yard full of old devices.", { n: money(r.full) })}</Text></Alert> : null;
  return (
    <Alert color={x.broke ? "red" : x.late ? "orange" : "green"} p="xs">
      <Text size="sm" fw={600}>{t("Shift over: {{n}}, devices taken apart: {{m}}", { n: money(x.earned), m: x.smashed })}{x.earned > 0 && x.earned === r.best && r.day > 2 ? ` 🏅 ${t("Best shift")}` : ""}</Text>
      {x.finds.length > 0 && <Text size="sm">{t("Found")}: {x.finds.map((i) => t(FIND_TEXTS[i])).join(", ")}</Text>}
      {x.broke ? <Text size="sm">{t("The bailiff was here and your money was not enough. You are bankrupt and start over, but trust points, improvements and finds stay.")}</Text> : (
        <>
          {x.late > x.seized && <Text size="sm">{t("Reminders in the mailbox: {{n}}", { n: x.late - x.seized })}</Text>}
          {x.seized > 0 && <Text size="sm">{t("The bailiff collected bills: {{n}}. There is no bonus for that.", { n: x.seized })}</Text>}
        </>
      )}
    </Alert>
  );
}

function Bill({ b, r, can, pay }: { b: ScrapBill; r: ScrapRun; can: boolean; pay: () => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const [icon, name, bonus] = BILL_TEXTS[SCRAP_BILLS[b.kind].id];
  const left = b.due - r.today;
  const points = scrapPoints(b);
  return (
    <div className={classes.card} data-late={b.late > 0 || undefined} data-today={left === 0 || undefined} data-bill={b.id}>
      <Group justify="space-between" wrap="nowrap">
        <Text size="sm" fw={600}>{icon} {t(name)}</Text>
        <Button size="compact-sm" style={{ flexShrink: 0 }} disabled={!can || r.money < b.amount} onClick={pay} aria-label={t("Pay {{name}}: {{n}}", { name: t(name), n: money(b.amount) })}>{money(b.amount)}</Button>
      </Group>
      <Text size="xs" c={b.late ? "red" : left === 0 ? "orange" : "dimmed"}>
        {b.late ? t("Reminder {{n}} of {{max}}", { n: b.late, max: SCRAP_LATE }) : left === 0 ? t("Due today") : left === 1 ? t("Due tomorrow") : t("Due in {{n}} days", { n: left })}
      </Text>
      {!b.late && <Text size="xs" c="dimmed">{t(bonus)} · +{points} {points === 1 ? t("trust point") : t("trust points")}</Text>}
    </div>
  );
}

function Skills({ r, can, buy }: { r: ScrapRun; can: boolean; buy: (i: number) => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const tier = r.skills[SCRAP_SKILLS.findIndex((s) => s.id === "tier")];
  return (
    <>
      <div className={classes.branches}>
        {BRANCHES.map((b, k) => (
          <div key={b} className={classes.branch}>
            <Text size="xs" fw={700} tt="uppercase" c="dimmed">{t(b)}</Text>
            {SCRAP_SKILLS.map((s, i) => {
              if (s.branch !== k) return null;
              const need = scrapSkillNeed(r, i);
              const cost = scrapSkillCost(r, i);
              const [name, effect] = SKILL_TEXTS[s.id];
              return (
                <div key={s.id} className={classes.card} data-locked={!!need || undefined} data-skill={s.id}>
                  <Text size="sm" fw={600} lh={1.2}>{t(name)}</Text>
                  <Text size="xs" c="dimmed" lh={1.3}>{t(effect)}</Text>
                  <Level n={r.skills[i]} max={s.max} />
                  {need ? <Text size="xs" c="dimmed">🔒 {t(SKILL_TEXTS[SCRAP_SKILLS[need[0]].id][0])} {need[1]}</Text>
                    : cost === null ? <Text size="xs" c="green">{t("Complete")}</Text>
                    : <Button size="compact-xs" disabled={!can || r.money < cost} onClick={() => buy(i)} aria-label={`${t(name)}: ${money(cost)}`}>{money(cost)}</Button>}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <Group gap={6} aria-label={t("Devices in your yard")}>
        <Text size="xs" c="dimmed">{t("Devices in your yard")}:</Text>
        {SCRAP_KINDS.map((k, i) => (k.tier <= tier ? <Icon key={k.id} device={i} size={30} /> : null))}
      </Group>
    </>
  );
}
