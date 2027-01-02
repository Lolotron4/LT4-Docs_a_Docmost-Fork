// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Hardware-Tycoon": was gerade im Handel ist, von der Konkurrenz und von den gespielten Firmen.
import { useState } from "react";
import { Badge, Button, Collapse, Group, Select, SimpleGrid, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { partsAt, specOf, teamOf, TYCOON_COMPONENTS, TYCOON_DEVICES, TYCOON_LINES, TYCOON_PLAYERS, TYCOON_RIVALS, TYCOON_SOFTWARE, TycoonCat, tycoonPrice, usualTech } from "@docmost/editor-ext";
import { useCount, useMoney } from "../use-money";
import { DevicePicture } from "./tycoon-art";
import { CAT_NAMES, LINE_ICONS, lineName } from "./tycoon-names";
import classes from "./tycoon.module.css";

const PAGE = 12;

/** Vergleich mit dem Üblichen in Worten; ein halbes Jahr hin oder her fällt niemandem auf */
export function useLead() {
  const { t } = useTranslation();
  const count = useCount();
  return (lead: number) =>
    Math.abs(lead) < 0.5 ? t("up to date") : lead > 0 ? t("{{n}} years ahead", { n: count(Math.round(lead * 10) / 10) }) : t("{{n}} years behind", { n: count(Math.round(-lead * 10) / 10) });
}
export const useDate = () => {
  const { t } = useTranslation();
  return (q: number) => t("Q{{q}} {{year}}", { q: (q % 4) + 1, year: Math.floor(q / 4) });
};
const leadColor = (lead: number) => (lead > 0.5 ? "teal" : lead < -2 ? "red" : "gray");

export interface Offer {
  id: string;
  /** Firma wie in der Rangliste: f0… gespielt, r0… Konkurrenz */
  firm: string;
  by: string;
  own: boolean;
  name: string;
  cat: TycoonCat;
  color: string;
  price: number;
  units: number;
  since: number;
  lead: number;
  colors?: string[];
  on?: number[];
  /** Punkte im Testbericht */
  review?: number;
  /** Komponenten der Konkurrenz: genauer Technikstand */
  tech?: number;
  /** Teile von anderen Firmen */
  uses?: { cat: TycoonCat; name: string; by: string; id?: string }[];
}
/** Leistung einer Komponente in Worten, wie bei den Standardteilen */
export function useSpec() {
  const { t } = useTranslation();
  return (cat: TycoonCat, tech: number) => (teamOf(cat) === "component" ? t(specOf(cat, tech)) : "");
}
export const offersOf = (view: any): Offer[] => [
  ...view.firms.flatMap((f: any, i: number) => (f.bust ? [] : f.products.map((x: any, k: number) => ({ ...x, id: `f${i}-${k}-${x.name}`, firm: `f${i}`, by: f.name, own: i === view.mine })))),
  ...view.rivals.flatMap((r: any) => r.products.map((x: any) => ({ ...x, id: `r${r.i}-${x.cat}-${x.name}`, firm: `r${r.i}`, by: TYCOON_RIVALS[r.i].name, color: TYCOON_RIVALS[r.i].color, own: false }))),
];

const SORTS: Record<string, { name: string; by: (a: Offer, b: Offer) => number }> = {
  sales: { name: "Best sales", by: (a, b) => b.units * b.price - a.units * a.price },
  fresh: { name: "Newest first", by: (a, b) => b.since - a.since },
  tech: { name: "Best technology", by: (a, b) => b.lead - a.lead },
  cheap: { name: "Cheapest first", by: (a, b) => a.price - b.price },
};

export function Catalog({ view, firm, onFirm }: { view: any; firm: string; onFirm: (firm: string) => void }) {
  const { t } = useTranslation();
  const [kind, setKind] = useState("all");
  const [sort, setSort] = useState("sales");
  const [pages, setPages] = useState(1);
  const all = offersOf(view);
  // Wer übernommen wurde oder aufgibt, verschwindet aus der Auswahl
  const maker = firm === "rivals" || all.some((x) => x.firm === firm) ? firm : "all";
  const makers = [...new Map(all.map((x) => [x.firm, x.by]))].sort((a, b) => a[1].localeCompare(b[1]));
  const list = all
    .filter((x) => (maker === "all" || (maker === "rivals" ? !x.own : x.firm === maker)) && (kind === "all" || x.cat === kind || `team-${teamOf(x.cat)}` === kind))
    .sort((a, b) => SORTS[sort].by(a, b) || a.id.localeCompare(b.id));
  const cats = (group: TycoonCat[]) => group.filter((c) => all.some((x) => x.cat === c) || c === kind).map((c) => ({ value: c as string, label: t(CAT_NAMES[c]) }));
  const pickFrom = (set: (v: string) => void) => (v: string | null) => {
    if (v === null) return;
    set(v);
    setPages(1);
  };
  const common = { size: "xs", allowDeselect: false, comboboxProps: { zIndex: 500 } } as const;
  return (
    <Stack gap="sm">
      <SimpleGrid cols={{ base: 2, xs: 3 }} spacing="xs" verticalSpacing="xs">
        <Select
          {...common} label={t("Kind")} value={kind} onChange={pickFrom(setKind)}
          data={[
            { group: t("Everything"), items: [{ value: "all", label: t("All products") }, { value: "team-device", label: t("All devices") }, { value: "team-component", label: t("All components") }, { value: "team-software", label: t("Software and games") }] },
            { group: t("Devices"), items: cats(TYCOON_DEVICES) }, { group: t("Single components"), items: cats(TYCOON_COMPONENTS) }, { group: t("Software and games"), items: cats(TYCOON_SOFTWARE) },
          ].filter((g) => g.items.length)}
        />
        <Select
          {...common} searchable label={t("Manufacturer")} value={maker} onChange={pickFrom(onFirm)}
          data={[{ value: "rivals", label: t("Competitors only") }, { value: "all", label: t("All companies") }, ...makers.map(([value, label]) => ({ value, label }))]}
        />
        <Select {...common} label={t("Sort by")} value={sort} onChange={pickFrom(setSort)} data={Object.entries(SORTS).map(([value, x]) => ({ value, label: t(x.name) }))} />
      </SimpleGrid>
      {list.length === 0 && <Text size="sm" c="dimmed">{t("Nothing of this kind is on sale right now.")}</Text>}
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs" verticalSpacing="xs">
        {list.slice(0, pages * PAGE).map((x) => <OfferCard key={x.id} x={x} view={view} mine={x.own ? undefined : all.filter((o) => o.own && o.cat === x.cat).sort((a, b) => b.since - a.since)[0]} />)}
      </SimpleGrid>
      {list.length > pages * PAGE && <Button variant="default" size="xs" onClick={() => setPages(pages + 1)}>{t("Show more ({{n}})", { n: list.length - pages * PAGE })}</Button>}
    </Stack>
  );
}

/** Lieferfirma einer zugekauften Komponente: Konkurrenz oder gespielte Firma */
export const supplierOf = (view: any, from: number): { name: string; color: string } => (from >= TYCOON_PLAYERS ? view.firms[from - TYCOON_PLAYERS] : TYCOON_RIVALS[from]);

/** Farbpunkte, sobald es mehr als eine Farbe gibt */
export function Colors({ x }: { x: { color: string; colors?: string[] } }) {
  const { t } = useTranslation();
  if (!x.colors?.length) return null;
  return <Group gap={3} mt={2} role="img" aria-label={t("{{n}} colors", { n: x.colors.length + 1 })}>{[x.color, ...x.colors].map((c) => <span key={c} style={{ width: 10, height: 10, borderRadius: 5, background: c, border: "1px solid var(--mantine-color-default-border)" }} />)}</Group>;
}
function OfferCard({ x, view, mine }: { x: Offer; view: any; mine?: Offer }) {
  const { t } = useTranslation();
  const money = useMoney();
  const count = useCount();
  const date = useDate();
  const leadText = useLead();
  const spec = useSpec()(x.cat, x.lead + usualTech(x.cat, view.q / 4));
  const makerOf = (key: string) => (key[0] === "f" ? view.firms[Number(key.slice(1))].name : TYCOON_RIVALS[Number(key.slice(1))].name);
  const [open, setOpen] = useState(false);
  const now = view.q / 4;
  const usual = Math.round((x.price / tycoonPrice(x.cat, now) - 1) * 100);
  return (
    <div className={classes.card}>
      <Group wrap="nowrap" align="flex-start" gap="sm">
        <DevicePicture cat={x.cat} year={x.since / 4} color={x.color} size={56} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <Group justify="space-between" gap={6} wrap="nowrap"><Text size="sm" fw={600} truncate>{x.name}</Text><Text size="sm" fw={600} className={classes.num} style={{ whiteSpace: "nowrap" }}>{money(x.price)}</Text></Group>
          <Text size="xs" c="dimmed">{x.own ? t("Your company") : x.by} · {t(CAT_NAMES[x.cat])}</Text>
          {spec && <Text size="xs">{spec}</Text>}
          <Text size="xs" c="dimmed">{t("since {{date}}", { date: date(x.since) })}{x.review !== undefined && ` · 📝 ${t("{{n}} points", { n: x.review })}`}</Text>
          <Colors x={x} />
        </div>
      </Group>
      <Group justify="space-between" gap={6} mt={6} wrap="nowrap">
        <Badge size="sm" variant="light" color={leadColor(x.lead)} tt="none" style={{ flexShrink: 0 }}>{leadText(x.lead)}</Badge>
        <Text size="xs" className={classes.num}>{t("{{n}} per quarter", { n: count(x.units) })}</Text>
        <Button size="compact-xs" variant="subtle" aria-expanded={open} aria-label={t("Details of {{name}}", { name: x.name })} onClick={() => setOpen(!open)}>{open ? t("Less") : t("Details")}</Button>
      </Group>
      <Collapse expanded={open}>
        <Stack gap={2} mt={6}>
          {/* Entwürfe anderer Personen bleiben geheim */}
          {x.firm[0] === "r" && partsAt(x.cat, x.lead + usualTech(x.cat, now)).map(([l, level]) => (
            <Group key={l} justify="space-between" gap="xs" wrap="nowrap"><Text size="xs" c="dimmed">{LINE_ICONS[l]} {t(lineName(l, x.cat))}</Text><Text size="xs" ta="right">{t(TYCOON_LINES[l][level][1])}</Text></Group>
          ))}
          {x.uses?.map((u) => <Text key={u.cat + u.name} size="xs" fw={u.by === `f${view.mine}` ? 600 : undefined}>🤝 {t("{{part}}: {{name}} by {{firm}}", { part: t(CAT_NAMES[u.cat]), name: u.name, firm: makerOf(u.by) })}</Text>)}
          {!x.own && teamOf(x.cat) === "component" && <Text size="xs" mt={4}>🤝 {t("You can buy it for your own devices: choose it as a part when designing.")}</Text>}
          <Text size="xs" mt={4}>{Math.abs(usual) < 3 ? t("The price is about as usual.") : usual > 0 ? t("{{n}} % more expensive than usual.", { n: usual }) : t("{{n}} % cheaper than usual.", { n: -usual })}</Text>
          {mine && <Text size="xs">{t("Your {{name}}: {{price}}, {{lead}}, {{n}} sold", { name: mine.name, price: money(mine.price), lead: leadText(mine.lead), n: count(mine.units) })}</Text>}
        </Stack>
      </Collapse>
    </div>
  );
}

/** Was die anderen in dieser Art verkaufen, als Orientierung beim Entwerfen */
export function RivalOffers({ view, cat }: { view: any; cat: TycoonCat }) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  const offers = offersOf(view).filter((x) => x.cat === cat);
  const list = offers.filter((x) => !x.own).sort(SORTS.sales.by);
  const mine = offers.filter((x) => x.own).sort((a, b) => b.since - a.since)[0];
  if (!list.length) return null;
  return (
    <Stack gap={6}>
      <Group justify="space-between">
        <Text size="sm" fw={600}>{t("What the competition sells")}</Text>
        {list.length > 2 && <Button size="compact-xs" variant="subtle" aria-expanded={all} onClick={() => setAll(!all)}>{all ? t("Less") : t("Show more ({{n}})", { n: list.length - 2 })}</Button>}
      </Group>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs" verticalSpacing="xs">
        {list.slice(0, all ? undefined : 2).map((x) => <OfferCard key={x.id} x={x} view={view} mine={mine} />)}
      </SimpleGrid>
    </Stack>
  );
}
