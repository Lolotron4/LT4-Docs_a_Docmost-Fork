// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Brett für "Hardware-Tycoon": Kopfzeile mit Datum und Geld, Firmengelände, dann Reiter.
import { ReactNode, useEffect, useRef, useState } from "react";
import { ActionIcon, Anchor, Badge, Button, Collapse, Group, Menu, NumberInput, Paper, Progress, SegmentedControl, Select, SimpleGrid, Stack, Table, Tabs, Text, TextInput, Tooltip } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconChevronDown, IconPlayerTrackNext, IconPlayerPause, IconPlayerPlay, IconX } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  TYCOON_PATENT_LEAD, TycoonPatent, TycoonReview,
  adCost, bestLevel, buildCost, busyPlaces, canPatch, dlcPrice, dlcShare, hasSystems, patchedDefect, TYCOON_MAX_DLCS, TYCOON_WORK, TycoonWork, updateGain, versionOf, workCost, canOpenSource, colorCost, emptyDesign, hasColors, hasSpecial, isPlatform, lastPromo, launchCost, openSourceFans, placesOf, popularity, portCost, reachOf, researchRefund, labUsed, quartersLeft, researching, researchOf, TycoonHold, sellable, specialCost, suggestPrice, moreSystems, teamOf, TYCOON_AHEAD, TYCOON_BUILDINGS, TYCOON_CAT_IDS, TYCOON_COLORS, TYCOON_COMPONENTS, TYCOON_DEVICES,
  TYCOON_LINES, TYCOON_MAX_COLORS, TYCOON_PORT_TIME, TYCOON_PROMO_PAUSE, TYCOON_RESEARCH, TYCOON_RIVALS, TYCOON_SOFTWARE, TYCOON_SPECIAL_PAUSE, TYCOON_SYSTEMS, TycoonBuilding, TycoonCat, TycoonChip, TycoonDesign,
  tycoonCat, tycoonPrice, TycoonProduct, unitCost, upkeep, usualDev, usualLevel, usualTech, tycoonParts, TycoonLine,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { ChoiceCard, Goals, HomeRegion, Invites, JointMenu, Museum, Patents, Production, Regions, ReviewText, Services, Team } from "./tycoon-company";
import { useSoundOn } from "../game-sound";
import { SaveButton } from "../tycoon-saves";
import { useCount, useMoney } from "../use-money";
import { Campus, DevicePicture, Series, ValueChart } from "./tycoon-art";
import { Catalog, Colors, supplierOf, useDate, useLead, useSpec } from "./tycoon-catalog";
import { CAT_SINCE, Designer, Row, Swatches, useSaleHint } from "./tycoon-designer";
import { ADS_NAMES, BUILDING_INFO, CAT_NAMES, LAUNCH_NAMES, LINE_ICONS, LINE_NAMES, PLATFORM_HELP, PLATFORM_NAMES } from "./tycoon-names";
import classes from "./tycoon.module.css";

const AUTO_MS = 1300;
const BUILDINGS = Object.keys(TYCOON_BUILDINGS) as TycoonBuilding[];

/** Werte in Meldungen lesbar machen: Geld, Technik, Auftraggeber */
function useNews() {
  const { t } = useTranslation();
  const money = useMoney();
  const words = ["tech", "system", "client", "region", "service", "goal"];
  return (n: { k: string; v?: Record<string, string | number> }) =>
    t(n.k, { ...n.v, ...(n.v?.money !== undefined ? { money: money(Number(n.v.money)) } : {}), ...Object.fromEntries(words.flatMap((w) => (n.v?.[w] ? [[w, t(String(n.v[w]))]] : []))) });
}

export function TycoonBoard(p: BoardProps) {
  const { view, game, seat, myTurn, busy, move, nameOf } = p;
  const { t } = useTranslation();
  const money = useMoney();
  const count = useCount();
  const date = useDate();
  const [tab, setTab] = useState<string | null>("home");
  const [draft, setDraft] = useState<{ n: number; design: TycoonDesign | null }>({ n: 0, design: null });
  const [run, setRun] = useState(false);
  const me = view.me;
  const over = game.status !== "running";
  const playing = myTurn && !over;
  useSoundOn(view.q, () => (me?.report ? (me.report.profit >= 0 ? "coin" : "error") : "tick"));
  useSoundOn(me?.jobs.length, (now, old) => now !== undefined && old !== undefined && now > old && "scan");
  useSoundOn(me?.dev.length, (now, old) => now !== undefined && old !== undefined && now > old && "powerup");

  // Zeit laufen lassen, bis etwas passiert
  const stop = !me || over || me.bust || me.notes.length > 0 || !!me.choice || !!me.invites?.length;
  const seen = useRef(view.q);
  useEffect(() => {
    if (!run) return;
    if (stop && view.q !== seen.current) return setRun(false);
    if (over) return setRun(false);
    if (!playing || busy) return;
    const id = window.setTimeout(() => move({ t: "ready" }), AUTO_MS);
    return () => window.clearTimeout(id);
  }, [run, playing, busy, view.q, stop, over]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = () => {
    seen.current = view.q;
    setRun(!run);
  };

  if (me && !me.named && !over) return <Founding {...p} />;
  const waiting = game.active.filter((i) => i !== seat);
  const end = date(view.end - 1);
  const succeed = (design: TycoonDesign) => {
    setDraft((x) => ({ n: x.n + 1, design }));
    setTab("design");
  };
  const actions = { ...p, playing };
  return (
    <Stack gap="sm">
      <div className={classes.bar}>
        <div className={classes.fact}><span>{t("Until {{date}}", { date: end })}</span><b>{date(Math.min(view.q, view.end - 1))}</b></div>
        {me && <Fact label={t("Money")} value={money(me.cash)} bad={me.cash < 0} />}
        {me && <Fact label={t("Company value")} value={money(me.value)} />}
        {me && <Fact label={t("Reputation")} value={`${Math.round(me.brand)} / 100`} />}
        {me && <Fact label={t("Fans")} value={count(me.fans)} />}
        {me && <Fact label={t("Place")} value={`${view.ranking.findIndex((x: { key: string }) => x.key === `f${view.mine}`) + 1} / ${view.ranking.length}`} />}
        <Group gap={6} ml="auto">
          {seat !== null && !over && !game.seats[seat].left && <SaveButton id={game.id} game="tycoon" suggestion={`${me?.name ?? ""} ${Math.floor(view.q / 4)}`.trim()} />}
          {me && !over && (
            <>
              <Tooltip label={run ? t("Stop time") : t("Let time run until something happens")} withArrow zIndex={450}>
                <ActionIcon size={30} variant="default" onClick={toggle} aria-label={run ? t("Stop time") : t("Let time run until something happens")}>{run ? <IconPlayerPause size={16} /> : <IconPlayerTrackNext size={16} />}</ActionIcon>
              </Tooltip>
              <Button size="xs" leftSection={<IconPlayerPlay size={16} />} disabled={!playing} loading={busy && playing} onClick={() => move({ t: "ready" })}>
                {view.step === 1 ? t("Next quarter") : view.step === 4 ? t("Next year") : t("Next half-year")}
              </Button>
            </>
          )}
        </Group>
      </div>
      {!over && !myTurn && seat !== null && !me?.bust && waiting.length > 0 && <Text size="sm" c="dimmed" ta="center">{t("You are done for this round. Still planning: {{names}}", { names: waiting.map(nameOf).join(", ") })}</Text>}
      {me?.bust && !over && <Text size="sm" ta="center">{t("Your company is bankrupt. You can keep watching the others.")}</Text>}
      {me && <Campus site={me} name={me.name} color={me.color} q={view.q} busy={{ lab: labUsed(me.jobs) > 0, studio: me.dev.length > 0 }} onOpen={() => setTab("firm")} />}

      <Tabs value={tab} onChange={setTab} keepMounted={false}>
        <Tabs.List mb="sm">
          <Tabs.Tab value="home">📰 {t("Overview")}</Tabs.Tab>
          {me && <Tabs.Tab value="design">✏️ {t("Design")}</Tabs.Tab>}
          {me && <Tabs.Tab value="products" rightSection={me.products.length ? <Badge size="xs" variant="light">{me.products.length}</Badge> : undefined}>📦 {t("Products")}</Tabs.Tab>}
          {me && <Tabs.Tab value="research" rightSection={playing && labUsed(me.jobs) < me.lab ? <Badge size="xs" color="orange" variant="light">{t("{{n}} free", { n: me.lab - labUsed(me.jobs) })}</Badge> : undefined}>🔬 {t("Research")}</Tabs.Tab>}
          {me && <Tabs.Tab value="firm">🏢 {t("Company")}</Tabs.Tab>}
          <Tabs.Tab value="market">📊 {t("Market")}</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="home"><Home {...actions} onDesign={() => setTab("design")} /></Tabs.Panel>
        {me && <Tabs.Panel value="design"><Designer key={draft.n} view={view} first={draft.design} playing={playing} busy={busy} move={move} onSent={() => setTab("products")} /></Tabs.Panel>}
        {me && <Tabs.Panel value="products"><Products {...actions} onDesign={() => setTab("design")} onSucceed={succeed} /></Tabs.Panel>}
        {me && <Tabs.Panel value="research"><Research {...actions} /></Tabs.Panel>}
        {me && <Tabs.Panel value="firm"><Company {...actions} /></Tabs.Panel>}
        <Tabs.Panel value="market"><Markets {...actions} /></Tabs.Panel>
      </Tabs>
    </Stack>
  );
}
type P = BoardProps & { playing: boolean };

function Fact({ label, value, bad }: { label: string; value: string; bad?: boolean }) {
  return <div className={classes.fact}><span>{label}</span><b style={bad ? { color: "var(--mantine-color-red-text)" } : undefined}>{value}</b></div>;
}

/** Erster Schritt: Name, Farbe und Heimat der Firma */
function Founding({ view, busy, move, myTurn }: BoardProps) {
  const { t } = useTranslation();
  const [name, setName] = useState<string>(view.me.name);
  const [color, setColor] = useState<string>(view.me.color);
  const [region, setRegion] = useState<number>(view.me.regions?.[0] ?? 0);
  const year = Math.floor(view.q / 4);
  return (
    <Stack maw={620} mx="auto" gap="md" py="sm">
      <Campus site={view.me} name={name || "…"} color={color} q={view.q + 1} busy={{ lab: false, studio: false }} onOpen={() => {}} />
      <Text size="sm">
        {view.coop
          ? t("It is {{year}}. Together you found a hardware company in a garage. What should it be called?", { year })
          : t("It is {{year}}. You found your own hardware company in a garage. What should it be called?", { year })}
      </Text>
      <TextInput label={t("Company name")} maxLength={24} value={name} onChange={(e) => setName(e.currentTarget.value)} data-autofocus />
      <Group gap={8} role="group" aria-label={t("Company color")}>
        {TYCOON_COLORS.filter((c) => !["#adb5bd", "#f1f3f5"].includes(c)).map((c) => <button key={c} type="button" className={classes.swatch} style={{ background: c }} aria-pressed={color === c} aria-label={c} onClick={() => setColor(c)} />)}
      </Group>
      {view.me.regions?.length === 1 && view.q === view.start && <HomeRegion value={region} now={view.q / 4} onChange={setRegion} />}
      <Button disabled={!name.trim() || !myTurn} loading={busy} onClick={() => move({ t: "name", name: name.trim(), color, ...(view.me.regions?.length === 1 && view.q === view.start ? { region } : {}) })}>{t("Found the company")}</Button>
    </Stack>
  );
}

// --------------------------------------------------------------- Übersicht

function Home({ view, playing, busy, move, onDesign }: P & { onDesign: () => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const count = useCount();
  const date = useDate();
  const text = useNews();
  const me = view.me;
  const r = me?.report;
  return (
    <Stack gap="md">
      {me && !me.bust && <ChoiceCard view={view} playing={playing} busy={busy} move={move} />}
      {me && !me.bust && <Invites view={view} playing={playing} busy={busy} move={move} />}
      {me && !me.products.length && !me.dev.length && !me.bust && (
        <Paper withBorder p="sm" radius="md">
          <Group justify="space-between"><Text size="sm">{t("You have nothing to sell yet. Design your first device!")}</Text><Button size="xs" onClick={onDesign}>{t("Design a device")}</Button></Group>
        </Paper>
      )}
      <SimpleGrid cols={{ base: 1, sm: me ? 2 : 1 }}>
        {me && (
          <Stack gap="xs">
            <Text fw={600} size="sm">{t("Last round")}</Text>
            {r ? (
              <div className={classes.card}>
                <Row label={t("Sales ({{n}} units)", { n: count(r.units) })}>{money(r.revenue)}</Row>
                {r.eco > 0 && <Row label={t("Licenses, games and apps")}>{money(r.eco)}</Row>}
                {!!r.services && <Row label={t("Services")}>{money(r.services)}</Row>}
                {!!r.patents && <Row label={t("Patents")}>{money(r.patents)}</Row>}
                <Row label={t("Production")}>{money(-r.making)}</Row>
                <Row label={t("Buildings, wages, distribution")}>{money(-r.running)}</Row>
                {r.ads > 0 && <Row label={t("Advertising")}>{money(-r.ads)}</Row>}
                {r.interest > 0 && <Row label={t("Interest")}>{money(-r.interest)}</Row>}
                <Row label={t("Profit")}><b style={{ color: r.profit < 0 ? "var(--mantine-color-red-text)" : "var(--mantine-color-teal-text)" }}>{money(r.profit)}</b></Row>
                <Text size="xs" c="dimmed" mt={4}>{t("Research, development and construction are paid right away and are not included here.")}</Text>
              </div>
            ) : <Text size="sm" c="dimmed">{t("The first figures come after the first round.")}</Text>}
            {me.notes.map((n: { k: string; m: number; v?: Record<string, string> }, i: number) => <Text key={i} size="sm">{n.m > 0 ? "✅" : n.m < 0 ? "⚠️" : "✉️"} {text(n)}</Text>)}
            <Projects view={view} />
          </Stack>
        )}
        <Stack gap="xs">
          <Text fw={600} size="sm">{t("News")}</Text>
          {!view.news.length && <Text size="sm" c="dimmed">{t("Nothing has happened yet.")}</Text>}
          <Stack gap={4} mah={260} style={{ overflowY: "auto" }}>
            {[...view.news].reverse().slice(0, 25).map((n: { q: number; k: string; v?: Record<string, string> }, i: number) => <Text key={view.news.length - i} size="sm"><Text span size="xs" c="dimmed">{date(n.q)}</Text> {text(n)}</Text>)}
          </Stack>
        </Stack>
      </SimpleGrid>
      {me?.offers.length > 0 && (
        <Stack gap="xs">
          <Text fw={600} size="sm">{t("Orders")}</Text>
          {me.offers.map((o: { id: number; cat: TycoonCat; client: string; units: number; price: number; tech: number; until: number }) => {
            const fits = me.products.filter((x: TycoonProduct) => x.cat === o.cat && x.tech >= o.tech);
            const cost = Math.min(...fits.map((x: TycoonProduct) => unitCost(x, view.q / 4, me)));
            return (
              <Group key={o.id} className={classes.card} justify="space-between">
                <div>
                  <Text size="sm" fw={600}>{t(o.client)}: {count(o.units)} × {t(CAT_NAMES[o.cat])}</Text>
                  <Text size="xs" c="dimmed">{t("{{money}} each, until {{date}}", { money: money(o.price), date: date(o.until) })}</Text>
                  <Text size="xs">{fits.length ? t("Profit: {{money}}", { money: money(Math.round(o.units * (o.price - cost))) }) : t("You need a device with the technology of {{year}} or newer.", { year: Math.floor(o.tech) })}</Text>
                </div>
                <Button size="xs" disabled={!playing || !fits.length} loading={busy} onClick={() => move({ t: "deliver", id: o.id })}>{t("Deliver")}</Button>
              </Group>
            );
          })}
        </Stack>
      )}
      <Ranking view={view} />
    </Stack>
  );
}

/** Laufende Portierungen samt Namen des Programms */
const portsOf = (me: any): { key: string; id: string; to: number; left: number; total: number; name: string; x: TycoonProduct }[] =>
  (me.ports ?? []).flatMap((p: { id: string; to: number; left: number; total: number }) => {
    const x = [...me.products, ...(me.archive ?? []), ...me.chips].find((y: { id: string }) => y.id === p.id);
    return x ? [{ ...p, key: `${p.id}-${p.to}`, name: x.name, x }] : [];
  });
/** Laufende Patches, Updates und Erweiterungen */
const WORK_NAMES = { patch: "Patch", update: "Program update", dlc: "Expansion (DLC)" } as const;
const worksOf = (me: any): (TycoonWork & { x: any })[] =>
  (me.works ?? []).flatMap((w: TycoonWork) => {
    const x = [...me.products, ...(me.archive ?? []), ...me.chips].find((y: { id: string }) => y.id === w.id);
    return x ? [{ ...w, x }] : [];
  });
function Projects({ view }: { view: any }) {
  const { t } = useTranslation();
  const me = view.me;
  const items = [
    ...me.dev.map((d: any) => ({ key: d.id, icon: "✏️", name: d.name, ...d })),
    ...portsOf(me).map((x) => ({ ...x, icon: "🔁", name: `${x.name} → ${t(TYCOON_SYSTEMS[x.to].name)}` })),
    ...worksOf(me).map((w) => ({ ...w, key: `${w.id}-${w.kind}`, icon: "🛠️", name: `${w.x.name}: ${w.name ?? t(WORK_NAMES[w.kind])}` })),
    ...me.jobs.map((j: any) => ({ key: j.line, icon: "🔬", name: t(TYCOON_LINES[j.line as TycoonLine][j.level][1]), left: j.left, total: j.total, hold: j.hold, quarters: quartersLeft(j) })),
  ];
  if (!items.length) return null;
  return (
    <Stack gap={6} mt={4}>
      {items.map((x) => (
        <div key={x.key}>
          <Group justify="space-between" gap="xs"><Text size="xs">{x.icon} {x.name}</Text><Text size="xs" c="dimmed">{x.hold ? `${t("Paused")} · ` : ""}{t("{{n}} quarters left", { n: x.quarters ?? x.left })}</Text></Group>
          <Progress size="sm" color={x.hold ? "gray" : undefined} value={(100 * (x.total - x.left)) / x.total} aria-label={x.name} />
        </div>
      ))}
    </Stack>
  );
}

const firmInfo = (view: any, key: string): { name: string; color: string; years: number[]; own: boolean; person: boolean; bust?: boolean } => {
  const i = Number(key.slice(1));
  if (key[0] === "f") return { ...view.firms[i], own: i === view.mine, person: true };
  const r = view.rivals.find((x: { i: number }) => x.i === i);
  return { name: TYCOON_RIVALS[i].name, color: TYCOON_RIVALS[i].color, years: r?.years ?? [], own: false, person: false };
};
function Ranking({ view }: { view: any }) {
  const { t } = useTranslation();
  const money = useMoney();
  const last = Math.floor(view.q / 4) - 1;
  // Eigene und andere gespielte Firmen immer, dazu die stärksten Konkurrenten
  const keys: string[] = view.ranking.map((x: { key: string }) => x.key).filter((k: string) => firmInfo(view, k).years.length > 1 && !firmInfo(view, k).bust);
  const people = keys.filter((k) => k[0] === "f");
  const shown = [...people, ...keys.filter((k) => k[0] === "r").slice(0, Math.max(2, 5 - people.length))];
  const series: Series[] = shown.map((k) => { const f = firmInfo(view, k); return { key: k, name: f.name.length > 17 ? `${f.name.slice(0, 16)}…` : f.name, values: f.years, mine: f.own }; });
  return (
    <Stack gap="xs">
      <Text fw={600} size="sm">{t("Company value over the years")}</Text>
      {series.length ? <ValueChart series={series} end={last} money={money} /> : <Text size="sm" c="dimmed">{t("The chart starts after two years.")}</Text>}
    </Stack>
  );
}

// ---------------------------------------------------------------- Produkte

type Match = (x: { cat: TycoonCat }) => boolean;
interface Filter {
  team: string;
  kind: string;
  sort: string;
}
const PRODUCT_SORTS: Record<string, { name: string; by: (a: TycoonProduct, b: TycoonProduct) => number }> = {
  fresh: { name: "Newest first", by: (a, b) => b.since - a.since },
  sales: { name: "Best sales", by: (a, b) => b.units * b.price - a.units * a.price },
  earned: { name: "Most earned", by: (a, b) => b.earned - a.earned },
  old: { name: "Oldest first", by: (a, b) => a.since - b.since },
};
const TEAMS = { device: "Devices", component: "Single components", software: "Software and games" } as const;
/** Gruppe, Art und Reihenfolge der eigenen Produkte; angeboten wird nur, was es in der Firma gibt */
function ProductFilter({ cats, filter, onChange }: { cats: TycoonCat[]; filter: Filter; onChange: (f: Filter) => void }) {
  const { t } = useTranslation();
  const teams = (Object.keys(TEAMS) as (keyof typeof TEAMS)[]).filter((x) => cats.some((c) => teamOf(c) === x));
  const kinds = [...new Set(cats)].filter((c) => filter.team === "all" || teamOf(c) === filter.team);
  const common = { size: "xs", w: 170, allowDeselect: false, comboboxProps: { zIndex: 500 } } as const;
  const button = (id: string, label: string) => (
    <Button key={id} size="compact-sm" radius="xl" variant={filter.team === id ? "filled" : "default"} aria-pressed={filter.team === id} onClick={() => onChange({ ...filter, team: id, kind: "all" })}>{label}</Button>
  );
  return (
    <Group justify="space-between" align="flex-end" gap="xs">
      <Group gap={6} role="group" aria-label={t("Group")}>
        {button("all", t("Everything"))}
        {teams.length > 1 && teams.map((x) => button(x, t(TEAMS[x])))}
      </Group>
      <Group gap="xs">
        <Select {...common} aria-label={t("Kind")} value={filter.kind} onChange={(v) => v && onChange({ ...filter, kind: v })} data={[{ value: "all", label: t("All kinds") }, ...kinds.map((c) => ({ value: c as string, label: t(CAT_NAMES[c]) }))]} />
        <Select {...common} aria-label={t("Sort by")} value={filter.sort} onChange={(v) => v && onChange({ ...filter, sort: v })} data={Object.entries(PRODUCT_SORTS).map(([value, x]) => ({ value, label: t(x.name) }))} />
      </Group>
    </Group>
  );
}
function Products({ view, playing, busy, move, onDesign, onSucceed }: P & { onDesign: () => void; onSucceed: (d: TycoonDesign) => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const count = useCount();
  const date = useDate();
  const leadText = useLead();
  const spec = useSpec();
  const me = view.me;
  const now = view.q / 4;
  const busyIn = (team: "device" | "component" | "software") => busyPlaces(me, team);
  const [editing, setEditing] = useState<string | null>(null);
  // Aufgeklappte Produkte; bei höchstens zwei sind anfangs alle offen
  const [opened, setOpened] = useState<string[] | null>(null);
  const [filter, setFilter] = useState<Filter>({ team: "all", kind: "all", sort: "fresh" });
  const cats: TycoonCat[] = [me.products, me.dev, me.archive ?? [], me.open ?? [], me.chips].flatMap((l: { cat: TycoonCat }[]) => l.map((x) => x.cat));
  // Was es nicht mehr gibt, filtert auch nicht mehr
  const team = cats.some((c) => teamOf(c) === filter.team) ? filter.team : "all";
  const kind = cats.some((c) => c === filter.kind && (team === "all" || teamOf(c) === team)) ? filter.kind : "all";
  const match: Match = (x) => (team === "all" || teamOf(x.cat) === team) && (kind === "all" || x.cat === kind);
  const products = [...me.products].reverse().filter(match).sort(PRODUCT_SORTS[filter.sort].by) as TycoonProduct[];
  const all = products.every((x) => (opened ? opened.includes(x.id) : products.length <= 2));
  const stopDev = (d: { id: string; name: string }) =>
    modals.openConfirmModal({ title: t("Stop developing {{name}}?", { name: d.name }), children: <Text size="sm">{t("The money already spent is lost.")}</Text>, labels: { confirm: t("Stop development"), cancel: t("Cancel") }, confirmProps: { color: "red" }, zIndex: 450, onConfirm: () => move({ t: "stop", id: d.id }) });
  const endProduct = (d: { id: string; name: string }) =>
    modals.openConfirmModal({ title: t("Archive {{name}}?", { name: d.name }), children: <Text size="sm">{t("It is no longer sold. You can bring it back later.")}</Text>, labels: { confirm: t("Archive"), cancel: t("Cancel") }, zIndex: 450, onConfirm: () => move({ t: "end", id: d.id }) });
  return (
    <Stack gap="sm">
      <Group justify="space-between"><Text size="sm" c="dimmed">{t("In development: {{a}} of {{b}} devices, {{c}} of {{d}} components, {{e}} of {{f}} programs", { a: busyIn("device"), b: placesOf("device", me.studio), c: busyIn("component"), d: placesOf("component", me.studio), e: busyIn("software"), f: placesOf("software", me.studio) })}</Text><Button size="xs" onClick={onDesign}>{t("Design a device")}</Button></Group>
      {cats.length > 1 && <ProductFilter cats={cats} filter={{ ...filter, team, kind }} onChange={setFilter} />}
      {me.dev.filter(match).map((d: any) => (
        <Group key={d.id} className={classes.card} wrap="nowrap">
          <DevicePicture cat={d.cat} year={now} color={d.color} size={60} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <Text size="sm" fw={600} truncate>{d.name}</Text>
            <Text size="xs" c="dimmed">{t(CAT_NAMES[d.cat as TycoonCat])} · {t("{{n}} quarters left", { n: d.left })}</Text>
            <Progress size="sm" mt={4} value={(100 * (d.total - d.left)) / d.total} aria-label={d.name} />
          </div>
          <ActionIcon variant="subtle" color="red" disabled={!playing} aria-label={t("Stop developing {{name}}?", { name: d.name })} onClick={() => stopDev(d)}><IconX size={16} /></ActionIcon>
        </Group>
      ))}
      {portsOf(me).filter((p) => match(p.x)).map((p) => (
        <Group key={p.key} className={classes.card} wrap="nowrap">
          <DevicePicture cat={p.x.cat} year={now} color={p.x.color ?? me.color} size={60} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <Text size="sm" fw={600} truncate>{p.name}</Text>
            <Text size="xs" c="dimmed">🔁 {t("Port to: {{name}}", { name: t(TYCOON_SYSTEMS[p.to].name) })} · {t("{{n}} quarters left", { n: p.left })}</Text>
            <Progress size="sm" mt={4} value={(100 * (p.total - p.left)) / p.total} aria-label={p.name} />
          </div>
          <ActionIcon
            variant="subtle" color="red" disabled={!playing} aria-label={t("Stop the port of {{name}}?", { name: p.name })}
            onClick={() => modals.openConfirmModal({ title: t("Stop the port of {{name}}?", { name: p.name }), children: <Text size="sm">{t("The money already spent is lost.")}</Text>, labels: { confirm: t("Stop development"), cancel: t("Cancel") }, confirmProps: { color: "red" }, zIndex: 450, onConfirm: () => move({ t: "stop", id: p.id, to: p.to }) })}
          ><IconX size={16} /></ActionIcon>
        </Group>
      ))}
      {worksOf(me).filter((w) => match(w)).map((w) => (
        <Group key={w.id} className={classes.card} wrap="nowrap">
          <DevicePicture cat={w.cat} year={now} color={w.x.color ?? me.color} size={60} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <Text size="sm" fw={600} truncate>{w.x.name}</Text>
            <Text size="xs" c="dimmed">🛠️ {t(WORK_NAMES[w.kind])}{w.name ? `: ${w.name}` : ""} · {t("{{n}} quarters left", { n: w.left })}</Text>
            <Progress size="sm" mt={4} value={(100 * (w.total - w.left)) / w.total} aria-label={w.x.name} />
          </div>
          <ActionIcon
            variant="subtle" color="red" disabled={!playing} aria-label={t("Stop working on {{name}}?", { name: w.x.name })}
            onClick={() => modals.openConfirmModal({ title: t("Stop working on {{name}}?", { name: w.x.name }), children: <Text size="sm">{t("The money already spent is lost.")}</Text>, labels: { confirm: t("Stop development"), cancel: t("Cancel") }, confirmProps: { color: "red" }, zIndex: 450, onConfirm: () => move({ t: "stop", id: w.id, upgrade: true }) })}
          ><IconX size={16} /></ActionIcon>
        </Group>
      ))}
      {products.length > 2 && (
        <Group justify="flex-end"><Button size="compact-xs" variant="subtle" onClick={() => setOpened(all ? [] : products.map((x) => x.id))}>{all ? t("Collapse all") : t("Expand all")}</Button></Group>
      )}
      {products.map((x) => {
        const cost = unitCost(x, now, me);
        const open = opened ? opened.includes(x.id) : products.length <= 2;
        const toggle = () => setOpened(products.filter((y) => (y.id === x.id ? !open : opened ? opened.includes(y.id) : products.length <= 2)).map((y) => y.id));
        if (!open) return <ProductRow key={x.id} x={x} view={view} onOpen={toggle} />;
        return (
          <div key={x.id} className={classes.card}>
            <Group wrap="nowrap" align="flex-start">
              <DevicePicture cat={x.cat} year={x.since / 4} color={x.color} size={76} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <Group justify="space-between" wrap="nowrap" gap="xs">
                  <Text size="sm" fw={600} truncate>{x.name}</Text>
                  <Button size="compact-xs" variant="subtle" aria-expanded aria-label={t("Collapse {{name}}", { name: x.name })} onClick={toggle}>{t("Less")}</Button>
                </Group>
                <Text size="xs" c="dimmed">{t(CAT_NAMES[x.cat])}<Version x={x} /> · {t("since {{date}}", { date: date(x.since) })} · {leadText(x.tech - usualTech(x.cat, now))}</Text>
                {teamOf(x.cat) === "component" && <Text size="xs">{spec(x.cat, x.tech)}</Text>}
                {x.review && <ReviewText review={x.review as TycoonReview} />}
                <Hints x={x} view={view} />
                <Colors x={x} />
                <SoldTo x={x} view={view} />
                <RunsOn x={x} now={now} />
                <Dlcs x={x} />
                <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="xs" mt={4}>
                  <Small label={t("Last quarter")} value={t("{{n}} units", { n: count(x.units) })} />
                  <Small label={t("Total")} value={t("{{n}} units", { n: count(x.sold) })} />
                  <Small label={t("Earned")} value={money(x.earned)} />
                  <Small label={t("Cost per unit")} value={money(cost)} />
                </SimpleGrid>
              </div>
            </Group>
            {teamOf(x.cat) !== "software" && <Production x={x} view={view} playing={playing} busy={busy} move={move} />}
            <Group gap="xs" mt="xs" justify="flex-end">
              <PriceField key={x.price} value={x.price} hint={suggestPrice(x, now, me)} low={cost} disabled={!playing} busy={busy} onSave={(price) => move({ t: "price", id: x.id, price })} />
              <Follow x={x} onSucceed={onSucceed} />
            </Group>
            <Group gap={4} mt={4} justify="flex-end">
              <EditionButton x={x} open={editing === x.id} onToggle={() => setEditing(editing === x.id ? null : x.id)} />
              <UpgradeMenu x={x} view={view} playing={playing} move={move} onDlc={() => setEditing(editing === `${x.id}-dlc` ? null : `${x.id}-dlc`)} />
              <PortMenu x={x} view={view} playing={playing} move={move} />
              <Promote x={x} view={view} playing={playing} busy={busy} move={move} />
              <PlatformMenu x={x} playing={playing} move={move} />
              <OpenSource x={x} view={view} playing={playing} move={move} />
              <Button size="compact-sm" variant="subtle" disabled={!playing} onClick={() => endProduct(x)}>📥 {t("Archive")}</Button>
            </Group>
            <Collapse expanded={editing === x.id}>{editing === x.id && <Editions x={x} view={view} playing={playing} busy={busy} move={move} />}</Collapse>
            {x.cat === "game" && <Collapse expanded={editing === `${x.id}-dlc`}>{editing === `${x.id}-dlc` && <DlcForm x={x} view={view} playing={playing} busy={busy} move={move} onDone={() => setEditing(null)} />}</Collapse>}
          </div>
        );
      })}
      {!me.products.length && !me.dev.length && <Text size="sm" c="dimmed">{t("You have nothing to sell yet. Design your first device!")}</Text>}
      {me.archive?.some(match) && <Archive match={match} view={view} playing={playing} busy={busy} move={move} onSucceed={onSucceed} />}
      {me.open?.some(match) && <OpenList match={match} view={view} onSucceed={onSucceed} />}
      {me.chips.some((c: TycoonChip) => c.from !== undefined && match(c)) && <Bought match={match} view={view} />}
      {me.chips.some((c: TycoonChip) => c.from === undefined && match(c)) && <Shelf match={match} view={view} playing={playing} busy={busy} move={move} onSucceed={onSucceed} />}
    </Stack>
  );
}
/** Was bei einem Produkt gerade auffällt */
function hintsOf(x: TycoonProduct, me: any, now: number): { text: string; color: string }[] {
  const working = me.works?.some((w: TycoonWork) => w.id === x.id);
  return [
    ...(x.missed ? [{ text: "Sold out", color: "orange" }] : []),
    ...((x.stock ?? 0) > 2 * x.units ? [{ text: "Full warehouse", color: "orange" }] : []),
    ...(x.price < unitCost(x, now, me) ? [{ text: "Sold at a loss", color: "red" }] : []),
    ...(x.defect > 0.05 ? [{ text: "Many faults", color: "red" }] : []),
    ...(x.tech - usualTech(x.cat, now) < -2 ? [{ text: "Outdated", color: "red" }] : []),
    ...(hasSystems(x.cat) && !working && (canPatch(x.defect) || updateGain(x, now, me.tech, me) > 0) ? [{ text: "Update possible", color: "blue" }] : []),
  ];
}
function Hints({ x, view }: { x: TycoonProduct; view: any }) {
  const { t } = useTranslation();
  const list = hintsOf(x, view.me, view.q / 4);
  return list.length ? <Group gap={4} mt={2}>{list.map((h) => <Badge key={h.text} size="sm" variant="light" color={h.color} tt="none">{t(h.text)}</Badge>)}</Group> : null;
}
/** Eine Zeile in der kompakten Liste */
function ProductRow({ x, view, onOpen }: { x: TycoonProduct; view: any; onOpen: () => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const count = useCount();
  return (
    <button type="button" className={classes.line} aria-expanded={false} onClick={onOpen}>
      <DevicePicture cat={x.cat} year={x.since / 4} color={x.color} size={44} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <Text size="sm" fw={600} truncate>{x.name}</Text>
        <Text size="xs" c="dimmed">{t(CAT_NAMES[x.cat])} · {Math.floor(x.since / 4)}{x.review ? ` · 📝 ${x.review.n}` : ""}</Text>
        <Hints x={x} view={view} />
      </div>
      <div style={{ textAlign: "right", flexShrink: 0 }}>
        <Text size="sm" className={classes.num}>{money(x.units * x.price)}</Text>
        <Text size="xs" c="dimmed" className={classes.num}>{count(x.units)} × {money(x.price)}</Text>
      </div>
      <IconChevronDown size={16} aria-hidden style={{ flexShrink: 0 }} />
    </button>
  );
}
type Act = Pick<P, "view" | "playing" | "busy" | "move">;
type Succeed = { onSucceed: (d: TycoonDesign) => void };
/** Nachfolger, bei Spielen auch eine Fortsetzung mit neuer Geschichte */
function Follow({ x, onSucceed, size = "xs" }: { x: TycoonDesign & { id: string }; size?: string } & Succeed) {
  const { t } = useTranslation();
  const go = (follow: TycoonDesign["follow"], name: string) => onSucceed({ ...x, name, follow, prev: x.id });
  const game = x.cat === "game";
  return (
    <>
      {game && <Button size={size} variant="light" onClick={() => go("sequel", nextName(x.name))}>{t("Develop sequel")}</Button>}
      <Button size={size} variant={game ? "subtle" : "light"} onClick={() => go("version", game ? `${x.name} Plus`.slice(0, 28) : nextName(x.name))}>{game ? t("New edition") : t("Develop successor")}</Button>
    </>
  );
}
/** Werbekampagne für ein Produkt, das schon im Handel ist */
function Promote({ x, view, playing, busy, move }: { x: TycoonProduct } & Act) {
  const { t } = useTranslation();
  const money = useMoney();
  const date = useDate();
  const last = lastPromo(x);
  const next = last === null ? 0 : last + TYCOON_PROMO_PAUSE;
  if (next > view.q) return <Text size="xs" c="dimmed" mr="auto">📣 {t("Campaign is running, the next one is possible in {{date}}", { date: date(next) })}</Text>;
  return (
    <Menu zIndex={500} withinPortal>
      <Menu.Target><Button size="compact-sm" variant="subtle" disabled={!playing} loading={busy}>📣 {t("Advertise")}</Button></Menu.Target>
      <Menu.Dropdown>
        {[1, 2].map((n) => {
          const cost = launchCost(n, usualDev(x.cat, view.q / 4, view.me));
          return <Menu.Item key={n} disabled={cost > view.me.cash} onClick={() => move({ t: "promo", id: x.id, n })}>{n === 1 ? t("Campaign") : t("Big campaign")} ({money(cost)})</Menu.Item>;
        })}
      </Menu.Dropdown>
    </Menu>
  );
}
type Runs = { cat: TycoonCat; on?: number[] };
/** Welche Geräte der Konkurrenz diese Komponente enthalten */
function SoldTo({ x, view }: { x: TycoonProduct; view: any }) {
  const { t } = useTranslation();
  const count = useCount();
  const list = view.rivals.flatMap((r: any) => r.products.filter((p: any) => p.uses?.some((u: any) => u.by === `f${view.mine}` && u.id === x.id)).map((p: any) => `${p.name} (${TYCOON_RIVALS[r.i].name})`));
  if (!list.length) return null;
  return <Text size="xs">🤝 {t("Competitors build it into: {{list}}", { list: list.join(", ") })}{x.supplied ? ` · ${t("{{n}} per quarter", { n: count(x.supplied) })}` : ""}</Text>;
}
function RunsOn({ x, now }: { x: Runs; now: number }) {
  const { t } = useTranslation();
  if (!x.on) return null;
  return <Text size="xs" c="dimmed">{t("Runs on: {{list}}", { list: x.on.map((i) => `${TYCOON_SYSTEMS[i].icon} ${t(TYCOON_SYSTEMS[i].name)}`).join(", ") })} ({t("{{n}} % of customers", { n: Math.round(100 * reachOf(x, now)) })})</Text>;
}
/** Fertiges Programm auf ein weiteres System bringen */
function PortMenu({ x, view, playing, move, size = "compact-sm" }: { x: Runs & { id: string }; size?: string } & Pick<Act, "view" | "playing" | "move">) {
  const { t } = useTranslation();
  const money = useMoney();
  const me = view.me;
  const now = view.q / 4;
  const left = x.on ? moreSystems(x.cat, [...x.on, ...(me.ports ?? []).filter((p: { id: string }) => p.id === x.id).map((p: { to: number }) => p.to)], now) : [];
  if (!left.length) return null;
  const cost = portCost(x.cat, now, me);
  const full = busyPlaces(me, teamOf(x.cat)) >= placesOf(teamOf(x.cat), me.studio);
  return (
    <Menu zIndex={500} withinPortal>
      <Menu.Target><Button size={size} variant="subtle" disabled={!playing}>🔁 {t("Port the program")}</Button></Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>{full ? t("The studio is busy. Wait for a project to finish or enlarge the studio.") : t("{{money}}, {{n}} quarters", { money: money(cost), n: TYCOON_PORT_TIME })}</Menu.Label>
        {left.map((i) => (
          <Menu.Item key={i} disabled={full || cost > me.cash} onClick={() => move({ t: "port", id: x.id, to: i })}>
            {TYCOON_SYSTEMS[i].icon} {t(TYCOON_SYSTEMS[i].name)} (+{t("{{n}} % of customers", { n: Math.round(100 * reachOf({ cat: x.cat, on: [i] }, now)) })})
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  );
}
/** Versionsnummer, sobald es ein Update oder einen Patch gab */
function Version({ x }: { x: { ver?: [number, number] } }) {
  const { t } = useTranslation();
  return x.ver ? <> · {t("Version {{version}}", { version: versionOf(x.ver) })}</> : null;
}
function Dlcs({ x }: { x: TycoonProduct }) {
  const { t } = useTranslation();
  const money = useMoney();
  const count = useCount();
  return <>{x.dlcs?.map((d) => <Text key={d.name + d.q} size="xs">🧩 {d.name}: {d.price ? t("{{n}} sold, {{money}} earned", { n: count(d.sold), money: money(d.earned) }) : t("free, {{n}} players", { n: count(d.sold) })}</Text>)}</>;
}
type Ready = Runs & { id: string; tech: number; defect?: number; ver?: [number, number]; dlcs?: unknown[] };
/** Patch, Update und bei Spielen eine Erweiterung. Komponenten aus dem Regal bringen ihren Entwurf getrennt mit. */
function UpgradeMenu({ x, design, view, playing, move, onDlc, size = "compact-sm" }: { x: Ready; design?: any; size?: string; onDlc?: () => void } & Pick<Act, "view" | "playing" | "move">) {
  const { t } = useTranslation();
  const money = useMoney();
  const me = view.me;
  const now = view.q / 4;
  if (!hasSystems(x.cat) || me.works?.some((w: TycoonWork) => w.id === x.id)) return null;
  const full = busyPlaces(me, teamOf(x.cat)) >= placesOf(teamOf(x.cat), me.studio);
  const defect = x.defect ?? 0;
  const gain = updateGain({ price: 0, name: "", ...design, ...x }, now, me.tech, me);
  const percent = (n: number) => (100 * n).toLocaleString(undefined, { maximumFractionDigits: 1 });
  const [updates, patches] = x.ver ?? [0, 0];
  const item = (kind: TycoonWork["kind"], title: string, text: string, ok: boolean, go: () => void) => (
    <Menu.Item key={kind} disabled={full || !ok || workCost(kind, x.cat, now, view.me) > me.cash} onClick={go}>
      <Text size="sm" fw={600}>{title}</Text>
      <Text size="xs" c="dimmed">{text}</Text>
      <Text size="xs">{t("{{money}}, {{n}} quarters", { money: money(workCost(kind, x.cat, now, view.me)), n: TYCOON_WORK[kind].time })}</Text>
    </Menu.Item>
  );
  return (
    <Menu zIndex={500} withinPortal width={300}>
      <Menu.Target><Button size={size} variant="subtle" disabled={!playing}>🛠️ {onDlc && x.cat === "game" ? t("Updates and DLCs") : t("Patches and updates")}</Button></Menu.Target>
      <Menu.Dropdown>
        {full && <Menu.Label>{t("The studio is busy. Wait for a project to finish or enlarge the studio.")}</Menu.Label>}
        {item("patch", t("Patch {{version}}", { version: versionOf([updates, patches + 1]) }), canPatch(defect) ? t("Fixes faults: {{a}} % instead of {{b}} %", { a: percent(patchedDefect(defect)), b: percent(defect) }) : t("There are hardly any faults left."), canPatch(defect), () => move({ t: "upgrade", id: x.id, kind: "patch" }))}
        {item("update", t("Update {{version}}", { version: versionOf([updates + 1, 0]) }), gain ? t("Technology {{n}} years newer", { n: gain.toLocaleString(undefined, { maximumFractionDigits: 1 }) }) : t("Already up to date. Research brings new updates."), gain > 0, () => move({ t: "upgrade", id: x.id, kind: "update" }))}
        {onDlc && x.cat === "game" && item("dlc", t("Expansion (DLC)"), (x.dlcs?.length ?? 0) < TYCOON_MAX_DLCS ? t("New content for everyone who owns the game") : t("This game has enough expansions."), (x.dlcs?.length ?? 0) < TYCOON_MAX_DLCS, onDlc)}
      </Menu.Dropdown>
    </Menu>
  );
}
function DlcForm({ x, view, playing, busy, move, onDone }: { x: TycoonProduct; onDone: () => void } & Act) {
  const { t } = useTranslation();
  const money = useMoney();
  const count = useCount();
  const now = view.q / 4;
  const n = x.dlcs?.length ?? 0;
  const [name, setName] = useState(() => t("{{name}}: Expansion {{n}}", { name: x.name.slice(0, 18), n: n + 1 }).slice(0, 36));
  const [price, setPrice] = useState(() => dlcPrice(now));
  const cost = workCost("dlc", x.cat, now, view.me);
  return (
    <Stack gap={6} mt="xs" pt="xs" style={{ borderTop: "1px solid var(--mantine-color-default-border)" }}>
      <Text size="sm" fw={600}>{t("Expansion {{n}} of {{m}}", { n: n + 1, m: TYCOON_MAX_DLCS })}</Text>
      <Group gap="xs" align="flex-end">
        <TextInput size="xs" style={{ flex: "2 1 180px" }} label={t("Name")} maxLength={36} value={name} onChange={(e) => setName(e.currentTarget.value)} />
        <NumberInput size="xs" style={{ flex: "1 1 90px" }} label={t("Selling price")} hideControls min={0} max={1_000_000} allowDecimal={false} suffix=" €" thousandSeparator=" " value={price} onChange={(v) => setPrice(Number(v) || 0)} />
        <Button size="xs" disabled={!playing || !name.trim() || cost > view.me.cash} loading={busy} onClick={() => { move({ t: "upgrade", id: x.id, kind: "dlc", name: name.trim(), price }); onDone(); }}>{t("Develop for {{money}}", { money: money(cost) })}</Button>
      </Group>
      <Text size="xs" c="dimmed">
        {price ? t("About {{n}} of today's {{m}} players would buy it. Usual price: {{money}}.", { n: count(Math.round(x.sold * dlcShare(x.tech, price, n, now))), m: count(x.sold), money: money(dlcPrice(now)) }) : t("Free expansions bring in no money, but new fans.")}
      </Text>
    </Stack>
  );
}
function EditionButton({ x, open, onToggle }: { x: TycoonProduct; open: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  return hasSpecial(x.cat) ? <Button size="compact-sm" variant={open ? "light" : "subtle"} aria-expanded={open} onClick={onToggle}>🎨 {t("Editions")}</Button> : null;
}
/** Weitere Farben und Sondereditionen */
function Editions({ x, view, playing, busy, move }: { x: TycoonProduct } & Act) {
  const { t } = useTranslation();
  const money = useMoney();
  const date = useDate();
  const now = view.q / 4;
  const year = x.since / 4;
  const taken = [x.color, ...(x.colors ?? [])];
  const [color, setColor] = useState(() => TYCOON_COLORS.find((c) => !taken.includes(c)) ?? "#123456");
  const [gold, setGold] = useState("#d4af37");
  const [name, setName] = useState(() => t("{{name}} Gold", { name: x.name }).slice(0, 28));
  const costs = { color: colorCost(x.cat, now, view.me), special: specialCost(x.cat, now, view.me) };
  const next = x.special ? x.special.q + TYCOON_SPECIAL_PAUSE : 0;
  const running = next > view.q;
  return (
    <SimpleGrid cols={{ base: 1, sm: hasColors(x.cat) ? 2 : 1 }} spacing="md" mt="xs" pt="xs" style={{ borderTop: "1px solid var(--mantine-color-default-border)" }}>
      {hasColors(x.cat) && (
        <Stack gap={6}>
          <Text size="sm" fw={600}>{t("Colors ({{n}} of {{m}})", { n: taken.length, m: TYCOON_MAX_COLORS + 1 })}</Text>
          <Group gap={4}>{taken.map((c) => <DevicePicture key={c} cat={x.cat} year={year} color={c} size={48} />)}</Group>
          {taken.length <= TYCOON_MAX_COLORS && (
            <>
              <Group gap={6} role="group" aria-label={t("New color")}><Swatches value={color} onChange={setColor} without={taken} /></Group>
              <Group gap="xs" wrap="nowrap">
                <DevicePicture cat={x.cat} year={year} color={color} size={64} />
                <Button size="xs" disabled={!playing || costs.color > view.me.cash || taken.includes(color)} loading={busy} onClick={() => { move({ t: "edition", id: x.id, color }); setColor(TYCOON_COLORS.find((c) => !taken.includes(c) && c !== color) ?? "#123456"); }}>{t("Add color for {{money}}", { money: money(costs.color) })}</Button>
              </Group>
            </>
          )}
          <Text size="xs" c="dimmed">{t("Every additional color attracts a few more buyers for good.")}</Text>
        </Stack>
      )}
      <Stack gap={6}>
        <Text size="sm" fw={600}>{t("Special edition")}</Text>
        {running ? (
          <Group gap="xs" wrap="nowrap"><DevicePicture cat={x.cat} year={year} color={x.special!.color} size={64} /><Text size="sm">{t("{{name}} is on sale. The next one is possible in {{date}}.", { name: x.special!.name, date: date(next) })}</Text></Group>
        ) : (
          <>
            <TextInput size="xs" label={t("Name")} maxLength={28} value={name} onChange={(e) => setName(e.currentTarget.value)} />
            <Group gap={6} role="group" aria-label={t("Color")}><Swatches value={gold} onChange={setGold} /></Group>
            <Group gap="xs" wrap="nowrap">
              <DevicePicture cat={x.cat} year={year} color={gold} size={64} />
              <Button size="xs" disabled={!playing || !name.trim() || costs.special > view.me.cash} loading={busy} onClick={() => move({ t: "edition", id: x.id, special: true, name: name.trim(), color: gold })}>{t("Bring out for {{money}}", { money: money(costs.special) })}</Button>
            </Group>
          </>
        )}
        <Text size="xs" c="dimmed">{t("Limited: attracts many buyers at first, the effect fades within a year. Collectors become fans.")}</Text>
      </Stack>
    </SimpleGrid>
  );
}
/** Wer Software für dieses Gerät anbieten darf. Einmal offen, bleibt es dabei. */
function PlatformMenu({ x, playing, move }: { x: TycoonProduct } & Pick<P, "playing" | "move">) {
  const { t } = useTranslation();
  if (!isPlatform(x.cat)) return null;
  const now = x.platform ?? 1;
  if (now === 2) return <Tooltip label={t("An open platform stays open. Only a successor can be closed again.")} withArrow multiline maw={260} zIndex={450}><Badge variant="light" color="teal" tt="none" tabIndex={0}>🔓 {t("Open platform")}</Badge></Tooltip>;
  const choose = (n: number) =>
    n < 2 ? move({ t: "platform", id: x.id, n })
      : modals.openConfirmModal({ title: t("Open {{name}} for everyone?", { name: x.name }), children: <Text size="sm">{t(PLATFORM_HELP[2])}</Text>, labels: { confirm: t("Open the platform"), cancel: t("Cancel") }, zIndex: 450, onConfirm: () => move({ t: "platform", id: x.id, n }) });
  return (
    <Menu zIndex={500} withinPortal width={300}>
      <Menu.Target><Button size="compact-sm" variant="subtle" disabled={!playing}>{now ? "🔑" : "🔒"} {t("Platform: {{name}}", { name: t(PLATFORM_NAMES[now]) })}</Button></Menu.Target>
      <Menu.Dropdown>
        {PLATFORM_NAMES.map((n, i) => <Menu.Item key={n} disabled={i === now} onClick={() => choose(i)}><Text size="sm" fw={600}>{t(n)}</Text><Text size="xs" c="dimmed">{t(PLATFORM_HELP[i])}</Text></Menu.Item>)}
      </Menu.Dropdown>
    </Menu>
  );
}
function OpenSource({ x, view, playing, move, size = "compact-sm" }: { x: TycoonProduct; size?: string } & Pick<Act, "view" | "playing" | "move">) {
  const { t } = useTranslation();
  const count = useCount();
  if (!canOpenSource(x.cat)) return null;
  const ask = () =>
    modals.openConfirmModal({
      title: t("Make {{name}} open source?", { name: x.name }),
      children: <Text size="sm">{t("Everyone gets it for free, including the source code. It no longer brings in any money, but you gain about {{n}} fans. This cannot be undone.", { n: count(openSourceFans(view.me, x, view.q)) })}</Text>,
      labels: { confirm: t("Make it open source"), cancel: t("Cancel") }, zIndex: 450, onConfirm: () => move({ t: "source", id: x.id }),
    });
  return <Button size={size} variant="subtle" disabled={!playing} onClick={ask}>🎁 {t("Open source")}</Button>;
}

/** Fertige Produkte, die gerade nicht im Handel sind */
function Archive({ match, view, playing, busy, move, onSucceed }: { match: Match } & Act & Succeed) {
  const { t } = useTranslation();
  return (
    <Stack gap="xs">
      <Text size="sm" fw={600}>📥 {t("Archived products")}</Text>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs" style={{ alignItems: "start" }}>
        {[...view.me.archive].filter(match).reverse().map((x: TycoonProduct) => <Archived key={x.id} x={x} view={view} playing={playing} busy={busy} move={move} onSucceed={onSucceed} />)}
      </SimpleGrid>
    </Stack>
  );
}
function Archived({ x, view, playing, busy, move, onSucceed }: { x: TycoonProduct } & Act & Succeed) {
  const { t } = useTranslation();
  const money = useMoney();
  const count = useCount();
  const leadText = useLead();
  const me = view.me;
  const now = view.q / 4;
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState(() => Math.min(x.price, suggestPrice(x, now, me)));
  const [launch, setLaunch] = useState(0);
  const cost = launchCost(launch, usualDev(x.cat, now, view.me));
  return (
    <Stack className={classes.card} gap={6}>
      <Group wrap="nowrap" align="flex-start" gap="xs">
        <DevicePicture cat={x.cat} year={x.since / 4} color={x.color} size={52} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <Text size="sm" fw={600} truncate>{x.name}</Text>
          <Text size="xs" c="dimmed">{t(CAT_NAMES[x.cat])} · {leadText(x.tech - usualTech(x.cat, now))}</Text>
          <Text size="xs" c="dimmed">{x.out ? t("{{n}} sold, {{money}} earned", { n: count(x.sold), money: money(x.earned) }) : t("Finished, not on sale yet")}</Text>
        </div>
      </Group>
      <Group gap={6} justify="flex-end">
        <UpgradeMenu x={x} view={view} playing={playing} move={move} size="compact-xs" />
        <PortMenu x={x} view={view} playing={playing} move={move} size="compact-xs" />
        <OpenSource x={x} view={view} playing={playing} move={move} size="compact-xs" />
        <Follow x={x} onSucceed={onSucceed} size="compact-xs" />
        <Button size="compact-xs" variant={x.out ? "default" : "filled"} disabled={!playing} aria-expanded={open} onClick={() => setOpen(!open)}>{x.out ? t("Sell again") : t("Bring to market")}</Button>
      </Group>
      <Collapse expanded={open}>
        <Group gap="xs" align="flex-end" wrap="wrap">
          <NumberInput size="xs" style={{ flex: "1 1 90px" }} label={t("Selling price")} hideControls min={1} max={1_000_000} allowDecimal={false} suffix=" €" thousandSeparator=" " value={price} onChange={(v) => setPrice(Number(v) || 0)} />
          <Select
            size="xs" style={{ flex: "2 1 160px" }} label={t("Advertising")} allowDeselect={false} comboboxProps={{ zIndex: 500 }} value={String(launch)} onChange={(v) => v !== null && setLaunch(Number(v))}
            data={LAUNCH_NAMES.map((n, i) => ({ value: String(i), label: `${t(n)}${i ? ` (${money(launchCost(i, usualDev(x.cat, now, view.me)))})` : ""}` }))}
          />
          <Button size="xs" disabled={!playing || price < 1 || cost > me.cash} loading={busy} onClick={() => move({ t: "market", id: x.id, price, launch })}>{t("Start selling")}</Button>
        </Group>
      </Collapse>
    </Stack>
  );
}
/** Verschenkte Programme, sie bringen weiter Fans */
function OpenList({ match, view, onSucceed }: { match: Match; view: any } & Succeed) {
  const { t } = useTranslation();
  const date = useDate();
  return (
    <Stack gap="xs">
      <Text size="sm" fw={600}>🎁 {t("Open source")}</Text>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
        {[...view.me.open].filter(match).reverse().map((x: { id: string; cat: TycoonCat; name: string; genre?: number; since: number; q: number }) => (
          <Group key={x.id} className={classes.card} gap="xs" justify="flex-end">
            <DevicePicture cat={x.cat} year={x.since / 4} color={view.me.color} size={44} />
            <div style={{ flex: 1, minWidth: 110 }}>
              <Text size="sm" fw={600} truncate>{x.name}</Text>
              <Text size="xs" c="dimmed">{t(CAT_NAMES[x.cat])} · {t("free since {{date}}", { date: date(x.q) })}</Text>
            </div>
            <Follow x={{ ...emptyDesign(x.cat, view.q / 4, view.me.tech, view.me), ...x }} onSucceed={onSucceed} size="compact-xs" />
          </Group>
        ))}
      </SimpleGrid>
    </Stack>
  );
}
const devicesWith = (me: any, id: string): string[] => [...me.products, ...me.dev].filter((p: TycoonDesign) => Object.values(p.parts).includes(id)).map((p: TycoonDesign) => p.name);
/** Bei der Konkurrenz gekaufte Komponenten und was die Lieferfirmen daran verdienen */
function Bought({ match, view }: { match: Match; view: any }) {
  const { t } = useTranslation();
  const money = useMoney();
  const spec = useSpec();
  const leadText = useLead();
  const now = view.q / 4;
  return (
    <Stack gap="xs">
      <Text size="sm" fw={600}>{t("Bought components")}</Text>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
        {view.me.chips.filter((c: TycoonChip) => c.from !== undefined && match(c)).map((c: TycoonChip & { from: number; paid?: number }) => (
          <Group key={c.id} className={classes.card} wrap="nowrap" align="flex-start" gap="xs">
            <DevicePicture cat={c.cat} year={now} color={supplierOf(view, c.from).color} size={52} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <Text size="sm" fw={600} truncate>{c.name}</Text>
              <Text size="xs" c="dimmed">{supplierOf(view, c.from).name} · {t(CAT_NAMES[c.cat])} · {leadText(c.tech - usualTech(c.cat, now))}</Text>
              <Text size="xs">{spec(c.cat, c.tech)}</Text>
              <Text size="xs" c="dimmed" lineClamp={2}>{t("Built into: {{list}}", { list: devicesWith(view.me, c.id).join(", ") || "–" })}</Text>
              <Text size="xs">{t("The supplier has earned {{money}} so far.", { money: money(c.paid ?? 0) })}</Text>
            </div>
          </Group>
        ))}
      </SimpleGrid>
    </Stack>
  );
}
/** Fertige eigene Komponenten: in welchen Geräten sie stecken und ob sie einzeln verkauft werden */
function Shelf({ match, view, playing, busy, move, onSucceed }: { match: Match } & Pick<P, "view" | "playing" | "busy" | "move"> & { onSucceed: (d: TycoonDesign) => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const spec = useSpec();
  const leadText = useLead();
  const saleHint = useSaleHint();
  const me = view.me;
  const now = view.q / 4;
  const usedBy = (id: string) => devicesWith(me, id);
  const [all, setAll] = useState(false);
  const archived = (c: TycoonChip) => !!c.off || !!me.archive?.some((p: { id: string }) => p.id === c.id);
  const own = me.chips.filter((c: TycoonChip) => c.from === undefined && match(c));
  const hidden = own.filter(archived).length;
  return (
    <Stack gap="xs">
      <Group justify="space-between">
        <Text size="sm" fw={600}>{t("Own components")}</Text>
        {hidden > 0 && <Button size="compact-xs" variant="subtle" aria-expanded={all} onClick={() => setAll(!all)}>{all ? t("Hide archived") : t("Show archived ({{n}})", { n: hidden })}</Button>}
      </Group>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
        {own.filter((c: TycoonChip) => all || !archived(c)).reverse().map((c: any) => {
          const cat = c.cat as TycoonCat;
          const design: TycoonDesign | null = c.design ? { ...c.design, cat, name: c.name, price: 0 } : null;
          const used = usedBy(c.id);
          const selling = me.products.some((p: TycoonProduct) => p.id === c.id);
          const stored = [...(me.archive ?? []), ...(me.open ?? [])].some((p: { id: string }) => p.id === c.id);
          const hint = saleHint(cat, now, me.tech);
          const price = design ? suggestPrice(design, now, me) : 0;
          return (
            <Stack key={c.id} className={classes.card} gap={6} justify="space-between">
              <Group wrap="nowrap" align="flex-start" gap="xs">
                <DevicePicture cat={cat} year={(c.since ?? view.q) / 4} color={c.design?.color ?? "#adb5bd"} size={52} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Text size="sm" fw={600} truncate>{c.name}</Text>
                  <Text size="xs" c="dimmed">{t(CAT_NAMES[cat])} · {leadText(c.tech - usualTech(cat, now))}</Text>
                  <Text size="xs">{spec(cat, c.tech)}</Text>
                  {!selling && <RunsOn x={c} now={now} />}
                  <Text size="xs" c="dimmed" lineClamp={2}>{used.length ? t("Built into: {{list}}", { list: used.join(", ") }) : t("Not in any device yet")}</Text>
                </div>
              </Group>
              <Group gap={6} justify="flex-end">
                {selling ? <Badge size="sm" variant="light" color="teal" tt="none" mr="auto">{t("On sale separately")}</Badge> : hint && <Text size="xs" c="dimmed" style={{ flex: "1 1 100%" }}>{hint}</Text>}
                {!selling && !stored && <UpgradeMenu x={c} design={design} view={view} playing={playing} move={move} size="compact-xs" />}
                {!selling && !stored && <Button size="compact-xs" variant="subtle" disabled={!playing} onClick={() => move({ t: "shelve", id: c.id, off: !c.off })}>{c.off ? t("Bring back") : `📥 ${t("Archive")}`}</Button>}
                {!selling && !stored && <PortMenu x={c} view={view} playing={playing} move={move} size="compact-xs" />}
                {design && <Button size="compact-xs" variant="light" onClick={() => onSucceed({ ...design, name: nextName(c.name), ...(selling || stored ? { follow: "version", prev: c.id } : {}) })}>{t("Develop successor")}</Button>}
                {design && !selling && !stored && sellable(cat, now, me.tech) && <Button size="compact-xs" disabled={!playing} loading={busy} onClick={() => move({ t: "market", id: c.id, price })}>{t("Sell separately for {{money}}", { money: money(price) })}</Button>}
              </Group>
            </Stack>
          );
        })}
      </SimpleGrid>
    </Stack>
  );
}
/** "Modell 2" -> "Modell 3", "Modell" -> "Modell 2" */
export const nextName = (name: string) => (/\d+$/.test(name) ? name.replace(/\d+$/, (n) => String(Number(n) + 1)) : `${name} 2`).slice(0, 28);
const Small = ({ label, value }: { label: string; value: string }) => <div><Text size="xs" c="dimmed">{label}</Text><Text size="sm" className={classes.num}>{value}</Text></div>;

function PriceField({ value, hint, low, disabled, busy, onSave }: { value: number; hint: number; low: number; disabled: boolean; busy: boolean; onSave: (n: number) => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const [price, setPrice] = useState(value);
  return (
    <Group gap={6}>
      <Tooltip label={price < low ? t("Below the production cost you lose money on every unit.") : t("Suggestion: {{money}}", { money: money(hint) })} withArrow zIndex={450}>
        <NumberInput size="xs" w={120} hideControls min={1} max={1_000_000} allowDecimal={false} suffix=" €" thousandSeparator=" " value={price} disabled={disabled} error={price < low} aria-label={t("Selling price")} onChange={(v) => setPrice(Number(v) || 0)} onKeyDown={(e) => e.key === "Enter" && price >= 1 && price !== value && onSave(price)} />
      </Tooltip>
      <Button size="xs" variant="default" disabled={disabled || price === value || price < 1} loading={busy && price !== value} onClick={() => onSave(price)}>{t("Set price")}</Button>
    </Group>
  );
}

// --------------------------------------------------------------- Forschung

/** Startet Forschung. Ist das Labor voll, fragt der Knopf, welche andere dafür pausiert. */
function LabButton({ me, disabled, busy, onStart, children }: { me: any; disabled: boolean; busy: boolean; onStart: (instead?: string) => void; children: ReactNode }) {
  const { t } = useTranslation();
  const running = researching<{ line: TycoonLine; level: number; left: number; hold?: TycoonHold; places?: number }>(me.jobs);
  if (labUsed(me.jobs) < me.lab) return <Button size="xs" style={{ flexShrink: 0 }} disabled={disabled} loading={busy} onClick={() => onStart()}>{children}</Button>;
  return (
    <Menu zIndex={500} position="bottom-end" withinPortal>
      <Menu.Target><Button size="xs" variant="light" style={{ flexShrink: 0 }} disabled={disabled} loading={busy} rightSection={<IconChevronDown size={14} />}>{children}</Button></Menu.Target>
      <Menu.Dropdown maw={320}>
        <Menu.Label>{t("The laboratory is full. Which research makes room or pauses for this?")}</Menu.Label>
        {running.map((j) => <Menu.Item key={j.line} leftSection={LINE_ICONS[j.line]} onClick={() => onStart(j.line)}>{t(TYCOON_LINES[j.line][j.level][1])} · {(j.places ?? 1) > 1 ? t("gives up one of {{n}} places", { n: j.places }) : t("{{n}} quarters left", { n: quartersLeft(j) })}</Menu.Item>)}
      </Menu.Dropdown>
    </Menu>
  );
}
/** Laborplätze einer Forschung: Mehr Plätze, schneller fertig */
function Places({ job, free, disabled, onSet }: { job: { left: number; places?: number }; free: number; disabled: boolean; onSet: (n: number) => void }) {
  const { t } = useTranslation();
  const n = job.places ?? 1;
  const now = quartersLeft(job);
  const more = quartersLeft(job, n + 1);
  return (
    <Group gap={6} mt={4} wrap="nowrap">
      <Text size="xs">{t("Laboratory places")}</Text>
      <ActionIcon size="sm" variant="default" aria-label={t("One place less")} disabled={disabled || n <= 1} onClick={() => onSet(n - 1)}>−</ActionIcon>
      <Text size="sm" fw={600}>{n}</Text>
      <ActionIcon size="sm" variant="default" aria-label={t("One place more")} disabled={disabled || free < 1} onClick={() => onSet(n + 1)}>+</ActionIcon>
      <Text size="xs" c="dimmed" style={{ minWidth: 0 }}>{free < 1 ? t("no place free") : more < now ? t("one more: {{n}} quarters", { n: more }) : t("one more would not help")}</Text>
    </Group>
  );
}
function Research({ view, playing, busy, move }: P) {
  const { t } = useTranslation();
  const money = useMoney();
  const me = view.me;
  const now = view.q / 4;
  // Nur was sich jetzt erforschen lässt: Die nächste Stufe ist zeitlich nah genug, und es gibt etwas, das sie bald braucht
  const usedIn = (l: TycoonLine) => TYCOON_CAT_IDS.filter((c) => (teamOf(c) === "component" || CAT_SINCE(c) <= now + TYCOON_AHEAD) && tycoonParts(c).some((x) => x[0] === l)).map((c) => t(CAT_NAMES[c]));
  // Angefangenes steht oben
  const busyWith = (l: TycoonLine) => me.jobs.some((j: { line: string }) => j.line === l);
  const lines = TYCOON_RESEARCH.filter((l) => busyWith(l) || (usedIn(l).length > 0 && researchOf(l, bestLevel(l, now, me.tech) + 1, now, me.lab, me)))
    .sort((a, b) => Number(busyWith(b)) - Number(busyWith(a)));
  const abandon = (job: { line: TycoonLine; level: number; left: number; total: number; joint?: number; cost?: number }) =>
    modals.openConfirmModal({
      title: t("Cancel research on {{tech}}?", { tech: t(TYCOON_LINES[job.line][job.level][1]) }),
      children: <Text size="sm">{t("You get back {{money}}, half of what the open part cost. All progress is lost.", { money: money(researchRefund(job, now, me.lab, me)) })}</Text>,
      labels: { confirm: t("Cancel research"), cancel: t("Keep researching") },
      confirmProps: { color: "red" },
      zIndex: 450,
      onConfirm: () => move({ t: "abandon", line: job.line }),
    });
  const hidden = TYCOON_RESEARCH.filter((l) => !lines.includes(l) && TYCOON_LINES[l][bestLevel(l, now, me.tech) + 1]).length;
  return (
    <Stack gap="xs">
      <Text size="sm" c="dimmed">{t("{{n}} of {{m}} research places in use. Without your own research you get a technology three years later as a standard part.", { n: labUsed(me.jobs), m: me.lab })} {t("Pause research to make room, or give it several places to finish sooner.")}</Text>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
        {lines.map((l) => {
          const have = bestLevel(l, now, me.tech);
          const next = TYCOON_LINES[l][have + 1];
          const job = me.jobs.find((j: { line: string }) => j.line === l);
          const r = next ? researchOf(l, have + 1, now, me.lab, me) : null;
          const owner: TycoonPatent | undefined = view.patents.find((x: TycoonPatent) => x.line === l && x.level === have + 1);
          const used = usedIn(l);
          const gap = usualLevel(l, now) - have;
          const opens = TYCOON_COMPONENTS.filter((c) => tycoonCat(c).sell?.line === l && (me.tech[l] ?? 0) < tycoonCat(c).sell!.level);
          return (
            <div key={l} className={classes.card}>
              <Group justify="space-between" gap={4} wrap="nowrap">
                <Text size="sm" fw={600}>{LINE_ICONS[l]} {t(LINE_NAMES[l])}</Text>
                <Badge size="sm" variant="light" tt="none" color={gap > 0 ? "red" : gap < 0 ? "teal" : "gray"} style={{ flexShrink: 0 }}>{gap > 0 ? t("behind") : gap < 0 ? t("ahead") : t("up to date")}</Badge>
              </Group>
              <Text size="xs" c="dimmed" lineClamp={1} title={used.join(", ")}>{t("For: {{list}}", { list: used.join(", ") })}</Text>
              <Text size="sm" mt={4}>{t("Now: {{tech}}", { tech: t(TYCOON_LINES[l][have][1]) })}</Text>
              {opens.map((c) => <Text key={c} size="xs">🔓 {t("Separate sale from {{tech}}: {{name}}", { tech: t(TYCOON_LINES[l][tycoonCat(c).sell!.level][1]), name: t(CAT_NAMES[c]) })}</Text>)}
              {job ? (
                <>
                  <Text size="sm">{t("In progress: {{tech}}", { tech: t(TYCOON_LINES[l][job.level][1]) })}</Text>
                  <Progress size="sm" mt={6} color={job.hold ? "gray" : undefined} value={(100 * (job.total - job.left)) / job.total} aria-label={t(TYCOON_LINES[l][job.level][1])} />
                  <Group justify="space-between" mt={4} gap="xs" wrap="nowrap">
                    <div style={{ minWidth: 0 }}>
                      <Text size="xs" c="dimmed">{t("{{n}} quarters left", { n: quartersLeft(job) })}</Text>
                      {job.hold && <Text size="xs" c="orange">⏸ {job.hold === "wait" ? t("Paused, continues once a place is free") : t("Paused")}</Text>}
                    </div>
                    <Group gap={4} wrap="nowrap" style={{ flexShrink: 0 }}>
                    <Tooltip label={t("Cancel research")} withArrow zIndex={450}><ActionIcon size={30} variant="subtle" color="red" aria-label={t("Cancel research")} disabled={!playing || busy} onClick={() => abandon(job)}><IconX size={16} /></ActionIcon></Tooltip>
                    {job.hold
                      ? <LabButton me={me} disabled={!playing} busy={busy} onStart={(instead) => move({ t: "resume", line: l, instead })}>{t("Resume")}</LabButton>
                      : <Button size="xs" variant="default" disabled={!playing} loading={busy} onClick={() => move({ t: "pause", line: l })}>{t("Pause")}</Button>}
                    </Group>
                  </Group>
                  {!job.hold && me.lab > 1 && <Places job={job} free={me.lab - labUsed(me.jobs)} disabled={!playing || busy} onSet={(n) => move({ t: "places", line: l, n })} />}
                </>
              ) : r && (
                <Group justify="space-between" mt={2} gap="xs" wrap="nowrap" align="flex-end">
                  <div style={{ minWidth: 0 }}>
                    <Text size="sm">{t("Next: {{tech}}", { tech: t(next[1]) })}</Text>
                    <Text size="xs" c="dimmed">{t("usual from {{year}}, {{n}} quarters", { year: Math.ceil(next[0]), n: r.time })}</Text>
                    {owner ? owner.f !== view.mine && <Text size="xs" c="orange">📜 {t("Patent of {{name}}", { name: view.firms[owner.f].name })}</Text> : next[0] - now - r.time / 4 >= TYCOON_PATENT_LEAD && <Text size="xs" c="teal">📜 {t("You can get the patent")}</Text>}
                  </div>
                  <Stack gap={2} align="flex-end" style={{ flexShrink: 0 }}>
                  <LabButton me={me} disabled={!playing || r.cost > me.cash} busy={busy} onStart={(instead) => move({ t: "research", line: l, instead })}>{money(r.cost)}</LabButton>
                  <JointMenu line={l} have={have} cost={r.cost} view={view} playing={playing} move={move} />
                  </Stack>
                </Group>
              )}
            </div>
          );
        })}
      </SimpleGrid>
      {hidden > 0 && <Text size="xs" c="dimmed">{t("Fields whose next technology is still more than {{n}} years away: {{m}}. They appear here in time.", { n: TYCOON_AHEAD, m: hidden })}</Text>}
    </Stack>
  );
}

// ------------------------------------------------------------------- Firma

const FIRM_PARTS = { money: "Buildings and money", regions: "Regions", team: "Team", services: "Services", goals: "Milestones and museum" } as const;
function Company(p: P) {
  const { t } = useTranslation();
  const [part, setPart] = useState<keyof typeof FIRM_PARTS>("money");
  return (
    <Stack gap="md">
      <Group gap={6} role="group" aria-label={t("Company")}>
        {(Object.keys(FIRM_PARTS) as (keyof typeof FIRM_PARTS)[]).map((x) => <Button key={x} size="compact-sm" radius="xl" variant={part === x ? "filled" : "default"} aria-pressed={part === x} onClick={() => setPart(x)}>{t(FIRM_PARTS[x])}</Button>)}
      </Group>
      {part === "money" && <Buildings {...p} />}
      {part === "regions" && <Regions {...p} />}
      {part === "team" && <Team {...p} />}
      {part === "services" && <Services {...p} />}
      {part === "goals" && <><Goals view={p.view} /><Museum view={p.view} /></>}
    </Stack>
  );
}
function Buildings({ view, playing, busy, move }: P) {
  const { t } = useTranslation();
  const money = useMoney();
  const me = view.me;
  const now = view.q / 4;
  const revenue = me.revenues[me.revenues.length - 1] ?? 0;
  const [loan, setLoan] = useState<number>(0);
  const sell = (b: TycoonBuilding) =>
    modals.openConfirmModal({
      title: t("Make {{name}} smaller?", { name: t(BUILDING_INFO[b].name) }), children: <Text size="sm">{t("You get {{money}} back.", { money: money(buildCost(b, me[b] - 1, now) * 0.3) })}</Text>,
      labels: { confirm: t("Make smaller"), cancel: t("Cancel") }, confirmProps: { color: "red" }, zIndex: 450, onConfirm: () => move({ t: "build", b, up: false }),
    });
  return (
    <Stack gap="md">
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
        {BUILDINGS.map((b) => {
          const { min, max } = TYCOON_BUILDINGS[b];
          const cost = buildCost(b, me[b], now);
          return (
            <Stack key={b} className={classes.card} gap={4} justify="space-between">
              <Group justify="space-between"><Text size="sm" fw={600}>{BUILDING_INFO[b].icon} {t(BUILDING_INFO[b].name)}</Text><Badge variant="light" tt="none">{t("Level {{n}} of {{m}}", { n: me[b], m: max })}</Badge></Group>
              <Text size="xs" c="dimmed">{t(BUILDING_INFO[b].about)}</Text>
              <Group justify="space-between" gap="xs">
                <Text size="xs">{me[b] < max ? t("Running costs per quarter: {{a}}, then {{b}}", { a: money(upkeep(b, me[b], now)), b: money(upkeep(b, me[b] + 1, now)) }) : t("Running costs per quarter: {{a}}", { a: money(upkeep(b, me[b], now)) })}</Text>
                <Group gap={6} ml="auto">
                  {me[b] > min && <Button size="compact-xs" variant="subtle" color="red" disabled={!playing} onClick={() => sell(b)}>{t("Make smaller")}</Button>}
                  {me[b] < max && <Button size="xs" disabled={!playing || cost > me.cash} loading={busy} onClick={() => move({ t: "build", b, up: true })}>{me[b] ? t("Enlarge for {{money}}", { money: money(cost) }) : t("Build for {{money}}", { money: money(cost) })}</Button>}
                </Group>
              </Group>
            </Stack>
          );
        })}
      </SimpleGrid>
      {BUILDINGS.some((b) => me[b] >= 6) && <Text size="xs" c="dimmed">{t("From level 7 on, every level brings only half as much.")}</Text>}
      <Fans view={view} />
      <Patents view={view} />
      <div>
        <Text size="sm" fw={600}>📣 {t("Ongoing advertising")}</Text>
        <Text size="xs" c="dimmed" mb={6}>{t("Attracts buyers and raises your reputation. Costs per quarter, part of it depends on your sales.")}</Text>
        <SegmentedControl fullWidth disabled={!playing} value={String(me.ads)} onChange={(v) => move({ t: "ads", n: Number(v) })} data={ADS_NAMES.map((n, i) => ({ value: String(i), label: i ? `${t(n)} (${money(adCost(i, now, revenue))})` : t(n) }))} orientation="horizontal" size="xs" />
      </div>
      <div className={classes.card}>
        <Text size="sm" fw={600}>🏦 {t("Bank")}</Text>
        <Row label={t("Debt")}>{money(me.debt)}</Row>
        <Row label={t("Credit limit")}>{money(me.credit)}</Row>
        <Row label={t("Fixed costs per quarter")}>{money(me.fixed)}</Row>
        <Text size="xs" c="dimmed">{t("2 % interest per quarter. If your money runs out, the bank lends automatically up to the limit. After three quarters without money the company is bankrupt.")}</Text>
        <Group gap="xs" mt="xs">
          <NumberInput size="xs" w={150} min={0} hideControls allowDecimal={false} suffix=" €" thousandSeparator=" " value={loan} aria-label={t("Amount")} onChange={(v) => setLoan(Number(v) || 0)} />
          <Button size="xs" variant="default" onClick={() => setLoan(Math.max(0, Math.floor(me.credit - me.debt)))}>{t("Maximum")}</Button>
          <Button size="xs" disabled={!playing || loan < 1 || loan > me.credit - me.debt} loading={busy} onClick={() => move({ t: "loan", n: Math.floor(loan) })}>{t("Borrow")}</Button>
          <Button size="xs" variant="default" disabled={!playing || me.debt < 1 || me.cash < 1} loading={busy} onClick={() => move({ t: "loan", n: -Math.floor(Math.min(loan || me.debt, me.debt, me.cash)) })}>{loan ? t("Pay back") : t("Pay back everything")}</Button>
        </Group>
      </div>
    </Stack>
  );
}

/** Beliebtheit: wie viele Menschen der Firma treu sind und woher sie kommen */
function Fans({ view }: { view: any }) {
  const { t } = useTranslation();
  const count = useCount();
  const me = view.me;
  const popular = Math.round(popularity(me, view.q / 4) * 100);
  const mine = me.products.filter((x: TycoonProduct) => isPlatform(x.cat));
  const others = [...view.firms.filter((f: any, i: number) => i !== view.mine && !f.bust), ...view.rivals];
  const place = others.filter((x: { fans: number }) => x.fans > me.fans).length + 1;
  return (
    <div className={classes.card}>
      <Group justify="space-between"><Text size="sm" fw={600}>❤️ {t("Fans")}</Text><Text size="sm" fw={700} className={classes.num}>{count(me.fans)}</Text></Group>
      <div className={classes.meter} data-mine="true" style={{ margin: "6px 0" }} role="img" aria-label={t("Popularity: {{n}} %", { n: popular })}><div style={{ width: `${popular}%` }} /></div>
      <Row label={t("Popularity")}>{popular} %</Row>
      <Row label={t("Place by fans")}>{place} / {others.length + 1}</Row>
      <Row label={t("Open platforms on sale")}>{mine.filter((x: TycoonProduct) => x.platform === 2).length} / {mine.length}</Row>
      <Row label={t("Programs given away")}>{me.open?.length ?? 0}</Row>
      <Text size="xs" c="dimmed" mt={4}>{t("Fans buy your new products sooner. You win them with a good reputation, customer service, open platforms and open source programs. Recalls and faulty devices drive them away.")}</Text>
    </div>
  );
}

// ------------------------------------------------------------------- Markt

function Markets({ view, playing, busy, move }: P) {
  const { t } = useTranslation();
  const money = useMoney();
  const count = useCount();
  const now = view.q / 4;
  const cats = TYCOON_CAT_IDS.filter((c) => view.market[c]);
  const [cat, setCat] = useState<TycoonCat>(cats[0]);
  const m = view.market[cat];
  const [part, setPart] = useState("products");
  const [firm, setFirm] = useState("rivals");
  const buy = (r: any) =>
    modals.openConfirmModal({
      title: t("Take over {{name}}?", { name: TYCOON_RIVALS[r.i].name }),
      children: <Text size="sm">{t("This costs {{money}}. The company disappears from the market, and you get part of its reputation, its experience and its technology.", { money: money(r.cost) })}</Text>,
      labels: { confirm: t("Take over"), cancel: t("Cancel") }, zIndex: 450, onConfirm: () => move({ t: "buy", i: r.i }),
    });
  return (
    <Stack gap="md">
      <SegmentedControl fullWidth value={part} onChange={(v) => setPart(v)} data={[{ value: "products", label: t("On sale") }, { value: "shares", label: t("Market shares") }, { value: "firms", label: t("Companies") }]} />
      {part === "products" && <Catalog view={view} firm={firm} onFirm={setFirm} />}
      {part === "shares" && (
        <>
          {[TYCOON_DEVICES, TYCOON_COMPONENTS, TYCOON_SOFTWARE].filter((group) => group.some((c) => cats.includes(c))).map((group, i) => (
            <div key={i}>
              <Text size="xs" c="dimmed" mb={4}>{t(["Devices", "Single components", "Software and games"][i])}</Text>
              <Group gap={6}>
                {group.filter((c) => cats.includes(c)).map((c) => <button key={c} type="button" className={classes.pick} data-on={cat === c} aria-pressed={cat === c} onClick={() => setCat(c)}><DevicePicture cat={c} year={now} color="#adb5bd" size={44} />{t(CAT_NAMES[c])}</button>)}
              </Group>
            </div>
          ))}
          <SimpleGrid cols={{ base: 1, sm: 2 }}>
            <Stack gap={6}>
              <Text size="sm" fw={600}>{t("Market shares")}</Text>
              {m.shares.length ? m.shares.slice(0, 8).map(([k, v]: [string, number]) => {
                const f = firmInfo(view, k);
                return (
                  <div key={k}>
                    <Group justify="space-between"><Text size="xs" fw={f.own ? 700 : 400}>{f.name}</Text><Text size="xs" className={classes.num}>{count(Math.round(v * 1000) / 10)} %</Text></Group>
                    <div className={classes.meter} data-mine={f.own}><div style={{ width: `${v * 100}%` }} /></div>
                  </div>
                );
              }) : <Text size="sm" c="dimmed">{t("The first figures come after the first round.")}</Text>}
            </Stack>
            <Stack gap={4}>
              <Text size="sm" fw={600}>{t("Last quarter")}</Text>
              <Row label={t("Units sold")}>{count(m.units)}</Row>
              <Row label={t("Sales")}>{money(m.revenue)}</Row>
              <Row label={t("Usual price")}>{money(tycoonPrice(cat, now))}</Row>
              <Text size="xs" c="dimmed">{t("Only the larger manufacturers. Many buyers choose small companies or wait.")}</Text>
            </Stack>
          </SimpleGrid>
        </>
      )}
      {part === "firms" && (
        <Table.ScrollContainer minWidth={480}>
          <Table fz="xs" verticalSpacing={4}>
            <Table.Thead><Table.Tr><Table.Th>#</Table.Th><Table.Th>{t("Company")}</Table.Th><Table.Th ta="right">{t("Company value")}</Table.Th><Table.Th ta="right">{t("Sales per year")}</Table.Th><Table.Th ta="right">{t("Reputation")}</Table.Th><Table.Th ta="right">{t("Fans")}</Table.Th><Table.Th /></Table.Tr></Table.Thead>
            <Table.Tbody>
              {view.ranking.map(({ key, value }: { key: string; value: number }, i: number) => {
                const f = firmInfo(view, key);
                const r = key[0] === "r" ? view.rivals.find((x: any) => `r${x.i}` === key) : view.firms[Number(key.slice(1))];
                return (
                  <Table.Tr key={key} fw={f.own ? 700 : undefined}>
                    <Table.Td>{i + 1}</Table.Td>
                    <Table.Td>
                      {f.person ? "👤 " : ""}
                      <Anchor component="button" type="button" ta="left" fz="xs" fw="inherit" title={t("Show the products of {{name}}", { name: f.name })} onClick={() => { setFirm(key); setPart("products"); }}>{f.name}</Anchor>
                      {f.bust ? ` (${t("bankrupt")})` : ""}
                    </Table.Td>
                    <Table.Td ta="right">{money(value)}</Table.Td><Table.Td ta="right">{money(r.revenue)}</Table.Td><Table.Td ta="right">{r.brand}</Table.Td><Table.Td ta="right">{count(r.fans)}</Table.Td>
                    <Table.Td ta="right">{key[0] === "r" && view.me && <Button size="compact-xs" variant="subtle" disabled={!playing || r.cost > view.me.cash} loading={busy} onClick={() => buy(r)}>{t("Take over for {{money}}", { money: money(r.cost) })}</Button>}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
    </Stack>
  );
}
