// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Hardware-Tycoon": Ansichten rund um die Firma – Ereignisse, Regionen, Team, Dienste, Patente, Ziele und Museum.
import { useState } from "react";
import { Badge, Button, Group, Menu, NumberInput, SegmentedControl, SimpleGrid, Stack, Text, Tooltip } from "@mantine/core";
import { modals } from "@mantine/modals";
import { useTranslation } from "react-i18next";
import {
  effectMoney, hireCost, niceMoney, regionCost, regionReach, regionShare, labUsed, researchOf, serviceCost, serviceGoal, serviceIncome, TYCOON_CAT_IDS, TYCOON_CHOICES, TYCOON_GOALS, TYCOON_JOINT_RATE, TYCOON_LINES, TYCOON_MAX_STAFF, TYCOON_MIN_STAY, TYCOON_PLAN_RATE,
  TYCOON_REGION_RATE, TYCOON_REGIONS, TYCOON_REVIEW, TYCOON_ROLES, TYCOON_SERVICE_COST, TYCOON_SERVICE_PRICES, TYCOON_SERVICES, TycoonCat, TycoonEffect, TycoonExhibit, TycoonLine, TycoonPatent, TycoonPerson, TycoonProduct, TycoonReview, TycoonService, unitCost, wageOf,
} from "@docmost/editor-ext";
import { useCount, useMoney } from "../use-money";
import { DevicePicture } from "./tycoon-art";
import { useDate } from "./tycoon-catalog";
import { Row } from "./tycoon-designer";
import { CAT_NAMES, FOCUS_NAMES } from "./tycoon-names";
import classes from "./tycoon.module.css";

export interface Act {
  view: any;
  playing: boolean;
  busy: boolean;
  move: (m: object) => void;
}
const stars = (n: number) => "★".repeat(n) + "☆".repeat(3 - n);

// --------------------------------------------------------------- Ereignis

/** Folgen einer Entscheidung in Worten */
function useEffects(me: any, now: number) {
  const { t } = useTranslation();
  const money = useMoney();
  const signed = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);
  return (e: TycoonEffect) => {
    const list = [
      e.cash && t("costs {{money}}", { money: money(-effectMoney(e.cash, me, now)) }), e.brand && t("reputation {{n}}", { n: signed(e.brand) }), e.fans && t("fans {{n}} %", { n: signed(e.fans) }),
      e.fix && t("fixes the faults"), e.leaves && t("the person leaves"), e.dear && t("parts {{n}} % more expensive for a year", { n: e.dear }),
    ].filter(Boolean);
    return list.join(", ") || t("no consequences");
  };
}
/** Offenes Ereignis samt Möglichkeiten, danach kurz, wie es ausging */
export function ChoiceCard({ view, playing, busy, move }: Act) {
  const { t } = useTranslation();
  const me = view.me;
  const now = view.q / 4;
  const text = useEffects(me, now);
  if (me.choice) {
    const c = TYCOON_CHOICES.find((x) => x.id === me.choice.id);
    if (!c) return null;
    return (
      <Stack className={classes.card} gap="xs" style={{ borderColor: "var(--mantine-color-orange-filled)" }}>
        <Text size="sm" fw={600}>{c.icon} {t(c.text, { name: me.choice.name })}</Text>
        <SimpleGrid cols={{ base: 1, sm: c.options.length }} spacing="xs">
          {c.options.map((o, i) => (
            <Stack key={o.text} gap={4} justify="space-between">
              <Button size="xs" variant="light" h="auto" py={6} styles={{ label: { whiteSpace: "normal" } }} disabled={!playing || (!!o.effect.cash && me.cash + effectMoney(o.effect.cash, me, now) < 0)} loading={busy} onClick={() => move({ t: "choice", n: i })}>{t(o.text)}</Button>
              <Text size="xs" c="dimmed">{text(o.effect)}{o.risk && <><br />{t("{{n}} % risk: {{text}}", { n: Math.round(o.risk.chance * 100), text: text(o.risk.effect) })}</>}</Text>
            </Stack>
          ))}
        </SimpleGrid>
        <Text size="xs" c="dimmed">{t("If you do not decide, the last option applies.")}</Text>
      </Stack>
    );
  }
  const o = me.outcome;
  const done = o && TYCOON_CHOICES.find((x) => x.id === o.id);
  if (!done) return null;
  const option = done.options[o.n];
  return (
    <div className={classes.card}>
      <Text size="sm" c="dimmed">{done.icon} {t(done.text, { name: o.name })}</Text>
      <Text size="sm" mt={4}><b>{t(option.text)}:</b> {o.bad ? t("That went wrong: {{text}}.", { text: text(option.risk!.effect) }) : option.risk ? t("That went well.") : t("Done.")}</Text>
    </div>
  );
}

// -------------------------------------------------------------- Testbericht

export function ReviewText({ review }: { review: TycoonReview }) {
  const { t } = useTranslation();
  return (
    <Text size="xs" component="div">
      📝 {t("Review: {{n}} of 100", { n: review.n })}
      {review.good.length > 0 && <Text span size="xs" c="teal"> · + {review.good.map((i) => t(TYCOON_REVIEW[i].good)).join(", ")}</Text>}
      {review.bad.length > 0 && <Text span size="xs" c="red"> · − {review.bad.map((i) => t(TYCOON_REVIEW[i].bad)).join(", ")}</Text>}
    </Text>
  );
}

// -------------------------------------------------------------- Produktion

/** Nach Bedarf fertigen oder eine feste Menge im Quartal */
export function Production({ x, view, playing, busy, move }: { x: TycoonProduct } & Act) {
  const { t } = useTranslation();
  const money = useMoney();
  const count = useCount();
  const demand = x.units + (x.missed ?? 0);
  const [n, setN] = useState(x.plan ?? niceMoney(Math.max(100, demand)));
  const [fixed, setFixed] = useState(x.plan !== undefined);
  const cost = unitCost(x, view.q / 4, view.me);
  const send = (plan: number | null) => move({ t: "plan", id: x.id, n: plan });
  return (
    <Stack gap={4} mt="xs">
      <Group gap="xs" align="center">
        <Text size="xs" fw={600}>🏭 {t("Production")}</Text>
        <SegmentedControl
          size="xs" disabled={!playing || busy} value={fixed ? "plan" : "need"} data={[{ value: "need", label: t("As needed") }, { value: "plan", label: t("Fixed quantity") }]}
          onChange={(v) => { setFixed(v === "plan"); if (v === "need" && x.plan !== undefined) send(null); }}
        />
        {fixed && (
          <Group gap={6}>
            <NumberInput size="xs" w={130} hideControls min={0} max={1_000_000_000} allowDecimal={false} thousandSeparator=" " aria-label={t("Units per quarter")} value={n} onChange={(v) => setN(Number(v) || 0)} />
            <Button size="xs" variant="default" disabled={!playing || x.plan === n} loading={busy && x.plan !== n} onClick={() => send(n)}>{t("Set quantity")}</Button>
          </Group>
        )}
      </Group>
      {fixed && <Text size="xs" c="dimmed">{t("{{a}} instead of {{b}} per unit. Too few and customers go away empty-handed, too many and the rest costs storage. Last quarter {{n}} people wanted to buy.", { a: money(cost * TYCOON_PLAN_RATE), b: money(cost), n: count(demand) })}</Text>}
      {!!x.stock && <Text size="xs">📦 {t("In stock: {{n}} units", { n: count(x.stock) })}</Text>}
    </Stack>
  );
}

// --------------------------------------------------------------- Regionen

/** Was in einer Region besonders gefragt ist */
function useTaste() {
  const { t } = useTranslation();
  return (i: number) => {
    const r = TYCOON_REGIONS[i];
    const loved = (Object.keys(r.taste) as TycoonCat[]).filter((c) => r.taste[c]! > 1).map((c) => t(CAT_NAMES[c]));
    return t("Popular here: {{list}}. Customers value: {{focus}}.", { list: loved.join(", "), focus: t(FOCUS_NAMES[r.likes]) });
  };
}
/** Übliches Mittel über alle Arten, für die Anzeige */
const shareOf = (i: number, now: number) => Math.round((100 * TYCOON_CAT_IDS.reduce((a, c) => a + regionShare(i, c, now), 0)) / TYCOON_CAT_IDS.length);
export function HomeRegion({ value, now, onChange }: { value: number; now: number; onChange: (i: number) => void }) {
  const { t } = useTranslation();
  const taste = useTaste();
  return (
    <div>
      <Text size="sm" fw={500} mb={4}>{t("Where do you start?")}</Text>
      <SimpleGrid cols={{ base: 1, xs: 3 }} spacing="xs">
        {TYCOON_REGIONS.map((r, i) => (
          <button key={r.name} type="button" className={classes.pick} data-on={value === i} aria-pressed={value === i} onClick={() => onChange(i)}>
            <span style={{ fontSize: 22 }}>{r.icon}</span><b>{t(r.name)}</b>
            <span>{t("{{n}} % of the world market", { n: shareOf(i, now) })}</span><span style={{ fontSize: 11, fontWeight: 400 }}>{taste(i)}</span>
          </button>
        ))}
      </SimpleGrid>
      <Text size="xs" c="dimmed" mt={4}>{t("You can expand to the other regions later.")}</Text>
    </div>
  );
}
export function Regions({ view, playing, busy, move }: Act) {
  const { t } = useTranslation();
  const money = useMoney();
  const taste = useTaste();
  const me = view.me;
  const now = view.q / 4;
  const cost = regionCost(me, now);
  const cats = [...new Set(me.products.map((x: TycoonProduct) => x.cat))] as TycoonCat[];
  return (
    <Stack gap="xs">
      <Text size="sm" c="dimmed">{t("You only reach customers in regions where you sell. Each additional region costs {{n}} % of your sales for distribution.", { n: TYCOON_REGION_RATE * 100 })}</Text>
      <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="xs">
        {TYCOON_REGIONS.map((r, i) => {
          // Ältere Spielstände kennen keine Regionen, dort wird überall verkauft
          const on = !me.regions || me.regions.includes(i);
          return (
            <Stack key={r.name} className={classes.card} gap={4} justify="space-between">
              <Group justify="space-between"><Text size="sm" fw={600}>{r.icon} {t(r.name)}</Text>{on && <Badge size="sm" variant="light" color="teal" tt="none">{t("Active")}</Badge>}</Group>
              <Text size="xs">{t("{{n}} % of the world market", { n: shareOf(i, now) })}</Text>
              <Text size="xs" c="dimmed">{taste(i)}</Text>
              {!on && <Button size="xs" disabled={!playing || cost > me.cash} loading={busy} onClick={() => move({ t: "region", i })}>{t("Expand for {{money}}", { money: money(cost) })}</Button>}
            </Stack>
          );
        })}
      </SimpleGrid>
      {me.regions && cats.length > 0 && <Text size="xs">{t("You currently reach: {{list}}", { list: cats.map((c) => `${t(CAT_NAMES[c])} ${Math.round(100 * regionReach(me, c, now))} %`).join(", ") })}</Text>}
    </Stack>
  );
}

// ------------------------------------------------------------------- Team

export function Team({ view, playing, busy, move }: Act) {
  const { t } = useTranslation();
  const money = useMoney();
  const date = useDate();
  const me = view.me;
  const now = view.q / 4;
  const staff: TycoonPerson[] = me.staff ?? [];
  const full = staff.length >= TYCOON_MAX_STAFF;
  const others = view.firms.flatMap((f: any, i: number) => (i === view.mine || f.bust ? [] : f.staff.map((p: TycoonPerson & { cost: number }) => ({ ...p, firm: f.name, from: i }))));
  const fire = (p: TycoonPerson) =>
    modals.openConfirmModal({ title: t("Part ways with {{name}}?", { name: p.name }), children: <Text size="sm">{t("The place on the team becomes free. The person does not come back.")}</Text>, labels: { confirm: t("Part ways"), cancel: t("Cancel") }, confirmProps: { color: "red" }, zIndex: 450, onConfirm: () => move({ t: "dismiss", id: p.id }) });
  const card = (p: TycoonPerson, foot: React.ReactNode, note?: string) => (
    <Stack key={p.id} className={classes.card} gap={4} justify="space-between">
      <div>
        <Group justify="space-between" gap={4} wrap="nowrap"><Text size="sm" fw={600} truncate>{TYCOON_ROLES[p.role].icon} {p.name}</Text><Text size="sm" c="orange" role="img" aria-label={t("{{n}} of 3 stars", { n: p.skill })}>{stars(p.skill)}</Text></Group>
        <Text size="xs">{t(TYCOON_ROLES[p.role].name)}{note ? ` · ${note}` : ""}</Text>
        <Text size="xs" c="dimmed">{t(TYCOON_ROLES[p.role].about)}</Text>
      </div>
      <Group justify="space-between" gap={6}><Text size="xs" c="dimmed">{t("{{money}} per quarter", { money: money(wageOf(p, me, now)) })}</Text>{foot}</Group>
    </Stack>
  );
  const grid = { cols: { base: 1, sm: 2 }, spacing: "xs" } as const;
  return (
    <Stack gap="xs">
      <Text size="sm" fw={600}>{t("Your team ({{n}} of {{m}})", { n: staff.length, m: TYCOON_MAX_STAFF })}</Text>
      {!staff.length && <Text size="sm" c="dimmed">{t("Nobody yet. Well-known minds strengthen the whole company, but they want a good salary.")}</Text>}
      <SimpleGrid {...grid}>{staff.map((p) => card(p, <Button size="compact-xs" variant="subtle" color="red" disabled={!playing} onClick={() => fire(p)}>{t("Part ways")}</Button>, t("until {{date}}", { date: date(p.until) })))}</SimpleGrid>
      <Text size="sm" fw={600} mt="xs">{t("Applications this year")}</Text>
      {!me.hires?.length && <Text size="sm" c="dimmed">{t("No applications right now. New ones arrive at the beginning of every year.")}</Text>}
      <SimpleGrid {...grid}>{(me.hires ?? []).map((p: TycoonPerson) => { const cost = hireCost(p, me, now); return card(p, <Button size="compact-xs" disabled={!playing || full || cost > me.cash} loading={busy} onClick={() => move({ t: "hire", id: p.id })}>{t("Hire for {{money}}", { money: money(cost) })}</Button>); })}</SimpleGrid>
      {others.length > 0 && (
        <>
          <Text size="sm" fw={600} mt="xs">{t("Working for others")}</Text>
          <SimpleGrid {...grid}>
            {others.map((p: TycoonPerson & { cost: number; firm: string; from: number }) => {
              const loyal = view.q - (p.since ?? 0) < TYCOON_MIN_STAY;
              return card(p, loyal ? <Text size="xs" c="dimmed">{t("has only just started")}</Text> : <Button size="compact-xs" variant="light" disabled={!playing || full || p.cost > me.cash} loading={busy} onClick={() => move({ t: "hire", id: p.id, from: p.from })}>{t("Poach for {{money}}", { money: money(p.cost) })}</Button>, p.firm);
            })}
          </SimpleGrid>
        </>
      )}
    </Stack>
  );
}

// ----------------------------------------------------------------- Dienste

export function Services({ view, playing, busy, move }: Act) {
  const { t } = useTranslation();
  const money = useMoney();
  const count = useCount();
  const me = view.me;
  const now = view.q / 4;
  const games = me.products.filter((x: TycoonProduct) => x.cat === "game").length;
  const cost = serviceCost(me, now);
  return (
    <Stack gap="xs">
      <Text size="sm" c="dimmed">{t("Services bring in money every quarter. Users come from the people who own your devices.")}</Text>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
        {TYCOON_SERVICES.map((s, i) => {
          const x: TycoonService | undefined = me.services?.find((y: TycoonService) => y.i === i);
          const goal = serviceGoal(i, x?.price ?? 1, me.base, games);
          const net = (users: number, price: number) => money(serviceIncome({ i, users, price }) * (1 - TYCOON_SERVICE_COST));
          return (
            <Stack key={s.name} className={classes.card} gap={4} justify="space-between">
              <Text size="sm" fw={600}>{s.icon} {t(s.name)}</Text>
              <Text size="xs" c="dimmed">{t(s.about)}</Text>
              {now < s.from ? <Text size="xs">{t("from {{year}}", { year: s.from })}</Text> : x ? (
                <>
                  <Row label={t("Users")}>{count(x.users)}</Row>
                  <Row label={t("Profit per quarter")}>{net(x.users, x.price)}</Row>
                  <Row label={t("Earned")}>{money(x.earned)}</Row>
                  <SegmentedControl size="xs" fullWidth disabled={!playing || busy} aria-label={t("Price")} value={String(x.price)} onChange={(v) => move({ t: "service", i, price: Number(v) })} data={TYCOON_SERVICE_PRICES.map((p, n) => ({ value: String(n), label: t(p.name) }))} />
                  <Group justify="space-between" gap={6}>
                    <Text size="xs" c="dimmed">{t("In the long run about {{n}} users", { n: count(goal) })}</Text>
                    <Button
                      size="compact-xs" variant="subtle" color="red" disabled={!playing}
                      onClick={() => modals.openConfirmModal({ title: t("Shut down {{name}}?", { name: t(s.name) }), children: <Text size="sm">{t("All users are lost.")}</Text>, labels: { confirm: t("Shut down"), cancel: t("Cancel") }, confirmProps: { color: "red" }, zIndex: 450, onConfirm: () => move({ t: "service", i, stop: true }) })}
                    >{t("Shut down")}</Button>
                  </Group>
                </>
              ) : (
                <>
                  <Text size="xs">{t("In the long run about {{n}} users and {{money}} profit per quarter", { n: count(goal), money: net(goal, 1) })}</Text>
                  <Button size="xs" disabled={!playing || cost > me.cash} loading={busy} onClick={() => move({ t: "service", i, price: 1 })}>{t("Start for {{money}}", { money: money(cost) })}</Button>
                </>
              )}
            </Stack>
          );
        })}
      </SimpleGrid>
    </Stack>
  );
}

// ------------------------------------------------- Patente, gemeinsame Forschung

export function Patents({ view }: { view: any }) {
  const { t } = useTranslation();
  const money = useMoney();
  const date = useDate();
  const list: TycoonPatent[] = [...view.patents].sort((a: TycoonPatent, b: TycoonPatent) => Number(b.f === view.mine) - Number(a.f === view.mine) || b.until - a.until);
  const fees = view.me.report?.patents ?? 0;
  return (
    <div className={classes.card}>
      <Text size="sm" fw={600}>📜 {t("Patents")}</Text>
      {fees !== 0 && <Row label={fees > 0 ? t("License income last round") : t("License fees last round")}>{money(Math.abs(fees))}</Row>}
      {list.map((p) => <Row key={`${p.line}-${p.level}`} label={`${t(TYCOON_LINES[p.line][p.level][1])}${view.firms.length > 1 ? ` · ${view.firms[p.f].name}` : ""}`}>{t("until {{date}}", { date: date(p.until) })}</Row>)}
      <Text size="xs" c="dimmed" mt={4}>{t("Whoever finishes a technology well before its time gets the patent. For six years, everyone who builds it in pays license fees.")}</Text>
    </div>
  );
}
/** Einladungen anderer Firmen zur gemeinsamen Forschung */
export function Invites({ view, playing, busy, move }: Act) {
  const { t } = useTranslation();
  const money = useMoney();
  const me = view.me;
  return (me.invites ?? []).map((x: { from: number; line: TycoonLine; level: number }) => {
    const r = researchOf(x.line, x.level, view.q / 4, me.lab, me);
    const cost = niceMoney((r?.cost ?? 0) * TYCOON_JOINT_RATE);
    const answer = (yes: boolean) => move({ t: "join", from: x.from, line: x.line, yes });
    return (
      <Group key={`${x.from}-${x.line}`} className={classes.card} justify="space-between">
        <Text size="sm" style={{ flex: "1 1 220px" }}>🤝 {t("{{firm}} would like to research this together with you: {{tech}}. Your share: {{money}}.", { firm: view.firms[x.from].name, tech: t(TYCOON_LINES[x.line][x.level][1]), money: money(cost) })}</Text>
        <Group gap={6}><Button size="xs" variant="default" disabled={!playing} onClick={() => answer(false)}>{t("Decline")}</Button><Button size="xs" disabled={!playing || !r || cost > me.cash || labUsed(me.jobs) >= me.lab} loading={busy} onClick={() => answer(true)}>{t("Take part")}</Button></Group>
      </Group>
    );
  });
}
/** Andere gespielte Firmen auf demselben Stand zur gemeinsamen Forschung einladen */
export function JointMenu({ line, have, cost, view, playing, move }: { line: TycoonLine; have: number; cost: number } & Omit<Act, "busy">) {
  const { t } = useTranslation();
  const money = useMoney();
  const list = view.firms.map((f: any, i: number) => ({ ...f, i })).filter((f: any) => f.i !== view.mine && !f.bust && !f.auto && f.knows?.[line] === have);
  if (!list.length) return null;
  const asked = list.filter((f: any) => f.asked?.includes(line));
  if (asked.length) return <Text size="xs" c="dimmed">🤝 {t("Invited: {{names}}", { names: asked.map((f: any) => f.name).join(", ") })}</Text>;
  return (
    <Menu zIndex={500} withinPortal>
      <Menu.Target><Button size="compact-xs" variant="subtle" disabled={!playing}>🤝 {t("Research together")}</Button></Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>{t("You pay {{money}}, the other company its own share. Both get the technology.", { money: money(niceMoney(cost * TYCOON_JOINT_RATE)) })}</Menu.Label>
        {list.map((f: any) => <Menu.Item key={f.i} onClick={() => move({ t: "invite", with: f.i, line })}>{f.name}</Menu.Item>)}
      </Menu.Dropdown>
    </Menu>
  );
}

// ------------------------------------------------- Meilensteine und Museum

export function Goals({ view }: { view: any }) {
  const { t } = useTranslation();
  const date = useDate();
  const done = new Map<string, number>(view.me.goals ?? []);
  return (
    <Stack gap="xs">
      <Text size="sm" fw={600}>{t("Milestones ({{n}} of {{m}})", { n: done.size, m: TYCOON_GOALS.length })}</Text>
      <SimpleGrid cols={{ base: 1, xs: 2, sm: 3 }} spacing="xs">
        {[...TYCOON_GOALS].sort((a, b) => Number(done.has(b.id)) - Number(done.has(a.id))).map((g) => {
          const q = done.get(g.id);
          return (
            <Group key={g.id} className={classes.card} gap="xs" wrap="nowrap" p={8} style={q === undefined ? { borderStyle: "dashed" } : undefined}>
              <Text size="xl" style={q === undefined ? { filter: "grayscale(1)", opacity: 0.5 } : undefined}>{g.icon}</Text>
              <div><Text size="sm" fw={q === undefined ? 400 : 600}>{t(g.name)}</Text><Text size="xs" c="dimmed">{q === undefined ? t("Not reached yet") : t("reached in {{date}}", { date: date(q) })}</Text></div>
            </Group>
          );
        })}
      </SimpleGrid>
      <Text size="xs" c="dimmed">{t("Every milestone brings a little reputation and new fans.")}</Text>
    </Stack>
  );
}
export function Museum({ view }: { view: any }) {
  const { t } = useTranslation();
  const count = useCount();
  const list: TycoonExhibit[] = [...(view.me.museum ?? [])].reverse();
  return (
    <Stack gap="xs">
      <Text size="sm" fw={600}>🏛️ {t("Museum")}</Text>
      {!list.length && <Text size="sm" c="dimmed">{t("Every product you bring out gets a place here.")}</Text>}
      <SimpleGrid cols={{ base: 2, xs: 3, sm: 4 }} spacing="xs">
        {list.map((x) => (
          <Stack key={x.id} className={classes.card} gap={2} align="center" ta="center" p={8}>
            <DevicePicture cat={x.cat} year={x.since / 4} color={x.color} size={76} />
            <Text size="sm" fw={600} lineClamp={2} style={{ overflowWrap: "anywhere" }}>{x.name}</Text>
            <Text size="xs" c="dimmed">{Math.floor(x.since / 4)} · {t("{{n}} units", { n: count(x.sold) })}</Text>
            {x.n !== undefined && <Tooltip label={t("Review: {{n}} of 100", { n: x.n })} withArrow zIndex={450}><Badge size="sm" variant="light" color={x.n >= 82 ? "teal" : x.n < 58 ? "red" : "gray"} tabIndex={0}>{x.n}</Badge></Tooltip>}
          </Stack>
        ))}
      </SimpleGrid>
    </Stack>
  );
}
