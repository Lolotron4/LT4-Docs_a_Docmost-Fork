// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Hardware-Tycoon": Entwurf eines Geräts mit Vorschau, dazu gespeicherte Konzepte.
import { useRef, useState } from "react";
import { Alert, Badge, Button, Collapse, Group, NumberInput, Paper, Select, SegmentedControl, SimpleGrid, Slider, Stack, Switch, Text, TextInput, Tooltip } from "@mantine/core";
import { IconBulb, IconDeviceFloppy, IconMinus, IconPlus, IconX } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  bestLevel, busyPlaces, chipFor, emptyDesign, fitsInto, systemsFor, fitDesign, followHype, forecast, isComponent, isPlatform, isSoftware, launchCost, placesOf, rateDesign, reachOf, sellable, suggestPrice, teamOf, titlesOf, TYCOON_CATS, TYCOON_COLORS, TYCOON_COMPONENTS, TYCOON_DEVICES, TYCOON_FOCUS_POINTS,
  TYCOON_GENRES, TYCOON_LINES, TYCOON_SEGMENTS, TYCOON_SOFTWARE, TYCOON_SYSTEMS, TycoonPlatform, wantsOf,
  TycoonCat, tycoonCat, TycoonDesign, TycoonLine, TycoonOwn, partCosts, tycoonParts, playerMakers, reviewOf, unitCost, withSuppliers, usualLevel, usualTech, focusMatch, specOf, TycoonChip,
} from "@docmost/editor-ext";
import { DeleteSave, useGameSaves, useSaveConcept } from "../tycoon-saves";
import { useCount, useMoney } from "../use-money";
import { DevicePicture } from "./tycoon-art";
import { ReviewText } from "./tycoon-company";
import { RivalOffers, supplierOf, useLead } from "./tycoon-catalog";
import { CAT_NAMES, CLOCK_NAMES, FOCUS_HELP, FOCUS_NAMES, LAUNCH_NAMES, LINE_ICONS, LINE_NAMES, lineName, PLATFORM_HELP, PLATFORM_NAMES, SEGMENT_NAMES, SOFT_FOCUS_HELP, SOFT_FOCUS_NAMES, TUNING_LEVELS, TUNING_NAMES } from "./tycoon-names";
import classes from "./tycoon.module.css";

export const CAT_SINCE = (cat: TycoonCat) => TYCOON_CATS[cat].from;

/** Warum sich eine Komponente noch nicht einzeln verkaufen lässt, sonst null */
export function useSaleHint() {
  const { t } = useTranslation();
  return (cat: TycoonCat, now: number, tech: Partial<Record<TycoonLine, number>>) => {
    if (sellable(cat, now, tech)) return null;
    const { sell, from } = tycoonCat(cat);
    if (sell && (tech[sell.line] ?? 0) < sell.level) return t("Separate sale needs this research: {{line}}, {{tech}}", { line: t(LINE_NAMES[sell.line]), tech: t(TYCOON_LINES[sell.line][sell.level][1]) });
    return t("Shops sell these separately from {{year}}", { year: Math.ceil(from) });
  };
}

export function Designer({ view, first, playing, busy, move, onSent }: {
  view: any; first: TycoonDesign | null; playing: boolean; busy: boolean; move: (m: object) => void; onSent: () => void;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const count = useCount();
  const leadText = useLead();
  // Zugekauft werden kann alles, was die Konkurrenz gerade an Komponenten verkauft
  // Archivierte Komponenten stehen nicht mehr zur Wahl; ältere Spielstände merken sich das nur im Archiv
  const stored = new Set((view.me.archive ?? []).map((x: { id: string }) => x.id));
  const chips = view.me.chips.map((c: TycoonChip) => (stored.has(c.id) ? { ...c, off: true } : c));
  const me = withSuppliers({ ...view.me, chips } as TycoonOwn & { tech: Partial<Record<TycoonLine, number>>; [key: string]: any }, [...view.rivals, ...playerMakers(view.firms, view.mine)], view.q / 4);
  const now = view.q / 4;
  const [d, setD] = useState<TycoonDesign>(() => (first ? withPrice(fitDesign(first, now, me.tech, me, true)) : emptyDesign("desktop", now, me.tech, me)));
  // Der angefangene Entwurf der anderen Sorte bleibt liegen: erst das Gerät, dann schnell ein Bauteil dafür
  const other = useRef<TycoonDesign | null>(null);
  const [wantSale, setWantSale] = useState(true);
  const saleHint = useSaleHint();
  const [launch, setLaunch] = useState(0);
  // Solange niemand selbst einen Preis eintippt, folgt er dem Entwurf
  const [ownPrice, setOwnPrice] = useState(false);
  const [listed, setListed] = useState(false);
  const concepts = useGameSaves("tycoon").data?.concepts ?? [];
  const saveConcept = useSaveConcept();

  function withPrice(x: TycoonDesign) {
    return { ...x, price: suggestPrice(x, now, me) };
  }
  const change = (x: Partial<TycoonDesign>) => setD((old) => (ownPrice ? { ...old, ...x } : withPrice({ ...old, ...x })));
  const setCat = (cat: TycoonCat) => {
    if (cat === d.cat) return;
    setOwnPrice(false);
    if (isComponent(cat) !== isComponent(d.cat)) {
      const back = other.current;
      other.current = d;
      if (back?.cat === cat) return setD(withPrice(back));
      return setD({ ...emptyDesign(cat, now, me.tech, me), color: d.color });
    }
    setD({ ...emptyDesign(cat, now, me.tech, me), name: d.name, color: d.color });
  };
  const load = (x: TycoonDesign) => {
    setOwnPrice(false);
    if (isComponent(x.cat) !== chip) other.current = d;
    // Ein Konzept beginnt neu, auch wenn es einmal ein Nachfolger war
    setD(withPrice({ ...emptyDesign(x.cat, now, me.tech, me), ...fitDesign(x, now, me.tech, me, false), follow: undefined, prev: undefined }));
    setListed(false);
  };

  const r = rateDesign(d, now, me);
  const cost = unitCost(d, now, me);
  const sums = view.market[d.cat]?.sums ?? [];
  const prev = d.follow && [...me.products, ...(me.archive ?? []), ...(me.open ?? [])].find((x: { id: string }) => x.id === d.prev);
  const f = forecast(d, r, launch, now, me, sums, prev ? followHype(d.follow!, prev, view.q + r.time) : 0);
  const lead = r.tech - usualTech(d.cat, now);
  const left = TYCOON_FOCUS_POINTS - d.focus.reduce((a, b) => a + b, 0);
  // chip: alles außer Geräten; part: Komponente zum Einbauen; soft: Software und Spiele
  const chip = isComponent(d.cat);
  const team = teamOf(d.cat);
  const part = team === "component";
  const soft = team === "software";
  const locked = saleHint(d.cat, now, me.tech);
  const sell = wantSale && !locked;
  const price = r.dev + (sell ? launchCost(launch, r.dev) : 0);
  const slow = tycoonParts(d.cat).filter(([l]) => r.years[l]! < r.tech - 3.5).map(([l]) => t(lineName(l, d.cat)));
  const full = busyPlaces(view.me, team) >= placesOf(team, me.studio);
  const softFrom = Math.min(...TYCOON_SOFTWARE.map(CAT_SINCE));
  const send = () => {
    move({ t: "develop", design: { ...d, name: d.name.trim(), ...(prev ? {} : { follow: undefined, prev: undefined }) }, launch: sell ? launch : 0, sell });
    onSent();
  };
  const top = Math.max(...f.segments, 1);

  return (
    <Stack gap="sm">
      <SegmentedControl
        fullWidth value={chip ? "part" : "device"} onChange={(v) => setCat(v === (chip ? "part" : "device") ? d.cat : (other.current?.cat ?? (v === "part" ? "cpu" : "desktop")))}
        data={[{ value: "device", label: t("Devices") }, { value: "part", label: t("Own components") }]}
      />
      {soft && <Text size="sm" c="dimmed">{t("Software and games are sold on their own. The more of them you offer, the more attractive your own computers, consoles and phones become.")}</Text>}
      {part && <Text size="sm" c="dimmed">{t("Your own components are cheaper than standard parts and can be newer. Choose them as parts in your devices, and sell them separately once your research is far enough.")}</Text>}
      <SimpleGrid cols={chip ? { base: 3, sm: 5 } : { base: 3, sm: 4, md: 7 }} spacing={6}>
        {(chip ? TYCOON_COMPONENTS : TYCOON_DEVICES).map((c) => {
          const later = !chip && CAT_SINCE(c) > now;
          return (
            <button key={c} type="button" className={classes.pick} data-on={d.cat === c} aria-pressed={d.cat === c} disabled={later} style={later ? { opacity: 0.45 } : undefined} onClick={() => setCat(c)}>
              <DevicePicture cat={c} year={chip ? now : Math.max(now, CAT_SINCE(c))} color={d.cat === c ? d.color : "#adb5bd"} size={52} />
              {t(CAT_NAMES[c])}
              {later && <span style={{ fontSize: 11 }}>{t("from {{year}}", { year: Math.ceil(CAT_SINCE(c)) })}</span>}
            </button>
          );
        })}
        {chip && (
          <button type="button" className={classes.pick} data-on={soft} aria-pressed={soft} disabled={softFrom > now} style={softFrom > now ? { opacity: 0.45 } : undefined} onClick={() => !soft && setCat("game")}>
            <DevicePicture cat={d.cat === "software" ? "software" : "game"} year={now} color={soft ? d.color : "#adb5bd"} size={52} />
            {t("Software and games")}
            {softFrom > now && <span style={{ fontSize: 11 }}>{t("from {{year}}", { year: Math.ceil(softFrom) })}</span>}
          </button>
        )}
      </SimpleGrid>
      {soft && (
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
          <SegmentedControl
            value={d.cat} onChange={(v) => setCat(v as TycoonCat)}
            data={[...TYCOON_SOFTWARE].reverse().map((c) => ({ value: c, label: `${t(CAT_NAMES[c])}${CAT_SINCE(c) > now ? ` (${t("from {{year}}", { year: Math.ceil(CAT_SINCE(c)) })})` : ""}`, disabled: CAT_SINCE(c) > now }))}
          />
          <Select
            aria-label={t("Kind")} allowDeselect={false} comboboxProps={{ zIndex: 500 }} disabled={!!prev && d.follow === "version"} value={String(d.genre ?? 0)}
            data={TYCOON_GENRES[d.cat]!.map((g, i) => ({ value: String(i), label: `${g.icon} ${t(g.name)}` }))}
            onChange={(v) => v !== null && change({ genre: Number(v), focus: [...TYCOON_GENRES[d.cat]![Number(v)].wants] })}
          />
        </SimpleGrid>
      )}
      {prev && (
        <Alert p="xs" color="grape" icon={d.follow === "sequel" ? "🎬" : "⏭️"}>
          <Group justify="space-between" wrap="nowrap" gap="xs" align="flex-start">
            <Text size="sm">
              <b>{d.follow === "sequel" ? t("Sequel to {{name}}", { name: prev.name }) : t("Successor to {{name}}", { name: prev.name })}.</b>{" "}
              {d.follow === "sequel" ? t("The better the last part sold, the more people wait for this one. Less than a year apart they get tired of it.")
                : soft ? t("It builds on the old version, so development is cheaper and faster. When it is finished, it replaces the old version.") : t("Buyers of the old model look forward to it.")}
            </Text>
            <Button size="compact-xs" variant="subtle" color="grape" style={{ flexShrink: 0 }} leftSection={<IconX size={12} />} onClick={() => change({ follow: undefined, prev: undefined })}>{t("Start fresh")}</Button>
          </Group>
        </Alert>
      )}

      <Group justify="space-between">
        <Button size="xs" variant="subtle" leftSection={<IconBulb size={16} />} onClick={() => setListed((x) => !x)} aria-expanded={listed}>{t("My concepts ({{n}})", { n: concepts.length })}</Button>
        <Button
          size="xs" variant="subtle" leftSection={<IconDeviceFloppy size={16} />} disabled={!d.name.trim()} loading={saveConcept.isPending}
          // Eigene Chips gibt es nur in diesem Spiel, anderswo tritt der beste Zukauf an ihre Stelle
          onClick={() => saveConcept.mutate({ game: "tycoon", name: d.name.trim(), data: { ...d, follow: undefined, prev: undefined, name: d.name.trim(), parts: Object.fromEntries(Object.entries(d.parts).map(([l, p]) => [l, typeof p === "string" ? 99 : p])) } })}
        >
          {t("Save as concept")}
        </Button>
      </Group>
      <Collapse expanded={listed}>
        <Stack gap={6}>
          {!concepts.length && <Text size="sm" c="dimmed">{t("Save designs here and use them in every game. Parts that do not exist yet are replaced by the best available ones.")}</Text>}
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing={6}>
            {concepts.map((c) => {
              const x = c.data as TycoonDesign;
              const later = !TYCOON_CATS[x.cat] || (teamOf(x.cat) !== "component" && CAT_SINCE(x.cat) > now);
              return (
                <Group key={c.id} className={classes.card} wrap="nowrap" gap="xs" p={6}>
                  <DevicePicture cat={x.cat} year={now} color={x.color} size={44} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Text size="sm" fw={600} truncate>{c.name}</Text>
                    <Text size="xs" c="dimmed">{t(CAT_NAMES[x.cat])}{later ? ` · ${t("from {{year}}", { year: Math.ceil(CAT_SINCE(x.cat)) })}` : ""}</Text>
                  </div>
                  <Button size="compact-xs" variant="light" disabled={later} onClick={() => load(x)}>{t("Use")}</Button>
                  <DeleteSave id={c.id} name={c.name} />
                </Group>
              );
            })}
          </SimpleGrid>
        </Stack>
      </Collapse>

      <Group align="flex-start" wrap="nowrap" gap="md">
        <DevicePicture cat={d.cat} year={now} color={d.color} size={128} />
        <Stack gap="xs" style={{ flex: 1, minWidth: 0 }}>
          <TextInput label={t("Product name")} maxLength={28} value={d.name} onChange={(e) => { const name = e.currentTarget.value; setD((x) => ({ ...x, name })); }} />
          <Group gap={8} role="group" aria-label={t("Color")}>
            <Swatches value={d.color} onChange={(color) => setD((x) => ({ ...x, color }))} />
          </Group>
        </Stack>
      </Group>

      {d.on && (
        <div>
          <Text size="sm" fw={600} mb={4}>{t(soft ? "Runs on" : "Processor families")}</Text>
          <Group gap={6}>
            {TYCOON_SYSTEMS.map((x, i) => {
              if (!x.share[d.cat] || (now >= (x.to ?? Infinity) && !d.on!.includes(i))) return null;
              const on = d.on!.includes(i);
              const soon = now < x.from;
              // Eine neue Fassung läuft überall, wo die alte lief
              const fixed = soft && !!prev && d.follow === "version";
              const pick = () => change({ on: on ? d.on!.filter((o) => o !== i) : [...d.on!.filter((o) => o !== x.not), i].sort((a, b) => a - b) });
              return (
                <button key={i} type="button" className={classes.pick} style={{ minWidth: 96, opacity: soon ? 0.5 : undefined }} data-on={on} aria-pressed={on} disabled={soon || fixed || (on && d.on!.length === 1)} onClick={pick}>
                  <span>{x.icon} {t(x.name)}</span>
                  <span style={{ fontSize: 11, fontWeight: 400 }}>{soon ? t("from {{year}}", { year: x.from }) : t("{{n}} % of customers", { n: Math.round(100 * reachOf({ cat: d.cat, on: [i] }, now)) })}</span>
                </button>
              );
            })}
          </Group>
          <Text size="xs" c="dimmed" mt={4}>{soft ? t("Each additional platform makes development 25 % more expensive. You can also port the program later.") : t("Each additional processor family makes development 25 % more expensive. You can also port the operating system later. Phones, tablets and smartwatches need ARN or RISC-5.")}{d.cat === "software" && ` ${t("Server software does not run on computers.")}`}</Text>
        </div>
      )}

      <RivalOffers key={d.cat} view={view} cat={d.cat} />

      <Group justify="space-between"><Text size="sm" fw={600}>{t("Parts")}</Text><Button size="compact-xs" variant="subtle" onClick={() => change({ parts: fitDesign(d, now, me.tech, me, true).parts })}>{t("Use the newest parts")}</Button></Group>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs" verticalSpacing="xs">
        {tycoonParts(d.cat).map(([l, w]) => (
          <PartSelect key={l} d={d} line={l} weight={w} view={view} me={me} now={now} onChange={(p) => change({ parts: { ...d.parts, [l]: p } })} onOwn={setCat} />
        ))}
      </SimpleGrid>
      {chip && (
        <div>
          <Text size="sm" fw={500}>{t(TUNING_NAMES[d.cat] ?? "Clock speed")}: {t((TUNING_NAMES[d.cat] === "Clock speed" ? CLOCK_NAMES : TUNING_LEVELS)[d.clock - 1])}</Text>
          <Slider min={1} max={5} step={1} value={d.clock} onChange={(clock) => change({ clock })} label={null} aria-label={t(TUNING_NAMES[d.cat] ?? "Clock speed")} marks={[1, 2, 3, 4, 5].map((value) => ({ value }))} />
          <Text size="xs" c="dimmed" mt={6}>{t("More raises the technology level, but also the cost and the number of faults.")}</Text>
        </div>
      )}

      <div>
        <Group justify="space-between"><Text size="sm" fw={600}>{t("Development focus")}</Text><Text size="sm" c={left ? "orange" : "dimmed"}>{t("{{n}} of {{m}} points left", { n: left, m: TYCOON_FOCUS_POINTS })}</Text></Group>
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md" verticalSpacing={4} mt={4}>
          {(soft ? SOFT_FOCUS_NAMES : FOCUS_NAMES).map((name, i) => {
            const set = (n: number) => change({ focus: d.focus.map((x, k) => (k === i ? n : x)) });
            return (
              <Group key={name} justify="space-between" wrap="nowrap">
                <Tooltip label={t((soft ? SOFT_FOCUS_HELP : FOCUS_HELP)[i])} withArrow multiline maw={240} zIndex={450}>
                  <div>
                    <Text size="sm">{t(name)}</Text>
                    <Text size="xs" c="dimmed">{t("Customers want: {{stars}}", { stars: "★".repeat(wantsOf(d)[i]) || "–" })}</Text>
                  </div>
                </Tooltip>
                <Group gap={6} wrap="nowrap">
                  <Button size="compact-sm" px={6} variant="default" disabled={!d.focus[i]} aria-label={t("{{name}}: less", { name: t(name) })} onClick={() => set(d.focus[i] - 1)}><IconMinus size={14} /></Button>
                  <Text className={classes.num} fw={700} w={20} ta="center">{d.focus[i]}</Text>
                  <Button size="compact-sm" px={6} variant="default" disabled={!left} aria-label={t("{{name}}: more", { name: t(name) })} onClick={() => set(d.focus[i] + 1)}><IconPlus size={14} /></Button>
                </Group>
              </Group>
            );
          })}
        </SimpleGrid>
      </div>

      {isPlatform(d.cat) && (
        <div>
          <Text size="sm" fw={600} mb={4}>{t("Software and games from other companies")}</Text>
          <SegmentedControl fullWidth value={String(d.platform ?? 1)} onChange={(v) => change({ platform: Number(v) as TycoonPlatform })} data={PLATFORM_NAMES.map((n, i) => ({ value: String(i), label: t(n) }))} />
          <Text size="xs" c="dimmed" mt={4}>{t(PLATFORM_HELP[d.platform ?? 1])}{d.platform === 0 ? ` ${t("You have {{n}} right now.", { n: titlesOf(me, d.cat) })}` : ""}</Text>
        </div>
      )}
      <Switch
        checked={sell} disabled={!!locked} onChange={(e) => setWantSale(e.currentTarget.checked)} label={part ? t("Also sell it separately") : t("Put it on sale right away")}
        description={locked ?? (sell ? t("It goes on sale as soon as it is finished.") : part ? t("Only for your own devices. You can put it on sale later.") : t("It waits in the archive until you bring it to the market, for example for the Christmas season."))}
      />
      <Paper withBorder p="sm" radius="md">
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg">
          <Stack gap={4}>
            <Row label={t("Technology")}><Badge variant="light" color={lead > 0.5 ? "teal" : lead < -2 ? "red" : "gray"} tt="none">{leadText(lead)}</Badge></Row>
            <Row label={soft ? t("Returns because of bugs") : chip ? t("Faulty units") : t("Faulty devices")}>{count(Math.round(r.defect * 1000) / 10)} %</Row>
            <Row label={t("Development time")}>{r.time === 1 ? t("1 quarter") : t("{{n}} quarters", { n: r.time })}</Row>
            <Row label={t("Production cost per unit")}>{money(cost)}</Row>
            {(sell || !part) && <ReviewText review={reviewOf({ ...d, price: Math.max(1, d.price), tech: r.tech, defect: r.defect }, now)} />}
            {(sell || !part) && <NumberInput
              label={t("Selling price")} min={1} max={1_000_000} allowDecimal={false} hideControls suffix=" €" thousandSeparator=" " value={d.price}
              description={ownPrice ? undefined : t("Suggestion, follows your design")}
              onChange={(v) => { setOwnPrice(true); setD((x) => ({ ...x, price: Number(v) || 0 })); }}
            />}
            {(sell || !part) && ownPrice && <Button size="compact-xs" variant="subtle" onClick={() => { setOwnPrice(false); setD(withPrice(d)); }}>{t("Use suggested price")}</Button>}
          </Stack>
          {!sell && part ? <InDevices d={d} view={view} /> : <Stack gap={6}>
            <Text size="sm" fw={600}>{t("Expected buyers in the first quarter")}</Text>
            {TYCOON_SEGMENTS.map((s, i) => (
              <div key={s.id}>
                <Group justify="space-between" gap={4}>
                  <Text size="xs">{t(SEGMENT_NAMES[s.id])} <Text span size="xs" c="dimmed">({t("focus fits {{n}} %", { n: Math.round(focusMatch(d, i) * 100) })})</Text></Text>
                  <Text size="xs" className={classes.num}>{count(Math.round(f.segments[i]))}</Text>
                </Group>
                <div className={classes.meter} data-mine="true"><div style={{ width: `${(100 * f.segments[i]) / top}%` }} /></div>
              </div>
            ))}
            <Row label={t("Profit per quarter, about")}><b>{money(Math.round(f.units * (d.price - cost * (1 + 1.5 * r.defect)) - f.units * d.price * 0.14))}</b></Row>
            <Text size="xs" c="dimmed">{t("Estimate for today. By the launch the competition may already be further ahead.")}</Text>
          </Stack>}
        </SimpleGrid>
      </Paper>
      {slow.length > 0 && <Alert color="orange" p="xs">{soft ? t("Outdated technology slows the whole program down: {{parts}}", { parts: slow.join(", ") }) : t("Outdated parts slow the whole device down: {{parts}}", { parts: slow.join(", ") })}</Alert>}

      {sell && <SegmentedControl fullWidth value={String(launch)} onChange={(v) => setLaunch(Number(v))} data={LAUNCH_NAMES.map((n, i) => ({ value: String(i), label: `${t(n)}${i ? ` (${money(launchCost(i, r.dev))})` : ""}` }))} />}
      <Group justify="flex-end" gap="sm">
        <Text size="sm" c={price > me.cash ? "red" : "dimmed"}>
          {!playing ? "" : full ? t("The studio is busy. Wait for a project to finish or enlarge the studio.") : price > me.cash ? t("Not enough money") : !d.name.trim() ? t("Please enter a name") : left ? t("Distribute all 10 development points") : ""}
        </Text>
        <Button disabled={!playing || full || price > me.cash || !d.name.trim() || left !== 0 || d.price < 1} loading={busy} onClick={send}>{t("Develop for {{money}}", { money: money(price) })}</Button>
      </Group>
    </Stack>
  );
}

/** Fertige Farben, dazu eine frei gewählte */
export function Swatches({ value, onChange, without = [] }: { value: string; onChange: (color: string) => void; without?: string[] }) {
  const { t } = useTranslation();
  const own = !TYCOON_COLORS.includes(value);
  return (
    <>
      {TYCOON_COLORS.filter((c) => !without.includes(c)).map((c) => <button key={c} type="button" className={classes.swatch} style={{ background: c }} aria-pressed={value === c} aria-label={c} onClick={() => onChange(c)} />)}
      <Tooltip label={t("Choose any color")} withArrow zIndex={450}>
        <input type="color" className={classes.swatch} data-own={own} aria-label={t("Choose any color")} value={value} onChange={(e) => onChange(e.currentTarget.value)} />
      </Tooltip>
    </>
  );
}

export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <Group justify="space-between" gap="xs" wrap="nowrap"><Text size="sm" c="dimmed">{label}</Text><Text size="sm" component="div" className={classes.num}>{children}</Text></Group>;
}

/** Wo eine Komponente gebraucht wird, solange sie nur für eigene Geräte da ist */
function InDevices({ d, view }: { d: TycoonDesign; view: any }) {
  const { t } = useTranslation();
  const now = view.q / 4;
  const uses = TYCOON_DEVICES.filter((c) => CAT_SINCE(c) <= now + 2)
    .map((c) => ({ c, w: tycoonParts(c).filter(([l]) => chipFor(l, c) === d.cat && fitsInto(d, c)).reduce((a, x) => a + x[1], 0) }))
    .filter((x) => x.w > 0);
  return (
    <Stack gap={6}>
      <Text size="sm" fw={600}>{t("Fits into")}</Text>
      {uses.map(({ c, w }) => <Row key={c} label={t(CAT_NAMES[c])}>{t("{{n}} % of the device", { n: Math.round(w * 100) })}</Row>)}
      <Text size="xs" c="dimmed">{t("An own component costs 40 % less than a standard part of the same level. Its faults carry over to the device.")}</Text>
    </Stack>
  );
}

/** Eigene Komponenten, die so viele Jahre zurückliegen, stehen nur noch im Regal */
const TOO_OLD = 8;
function PartSelect({ d, line, weight, view, me, now, onChange, onOwn }: {
  d: TycoonDesign; line: TycoonLine; weight: number; view: any; me: TycoonOwn & { tech: Partial<Record<TycoonLine, number>> }; now: number; onChange: (p: number | string) => void; onOwn: (cat: TycoonCat) => void;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const leadText = useLead();
  const { cat } = d;
  const value = d.parts[line]!;
  const best = bestLevel(line, now, me.tech);
  const usual = usualLevel(line, now);
  const levels = Array.from({ length: best + 1 }, (_, i) => best - i).slice(0, 6);
  if (typeof value === "number" && !levels.includes(value)) levels.push(value);
  const kind = chipFor(line, cat);
  const chips = me.chips.filter((c) => c.cat === kind && fitsInto(c, cat) && (c.id === d.parts[line] || (!c.off && (c.from !== undefined || c.tech > usualTech(kind!, now) - TOO_OLD)))).sort((a, b) => b.tech - a.tech);
  const unfit = me.chips.filter((c) => c.cat === kind && c.from === undefined && !c.off && !fitsInto(c, cat));
  const cost = (p: number | string) => partCosts({ ...d, parts: { ...d.parts, [line]: p } }, now, me).find(([l]) => l === line)![1];
  const option = (p: number | string, label: string) => ({ value: String(p), label: `${label} · ${money(cost(p))}` });
  const spec = (c: TycoonChip) => t(specOf(c.cat, c.tech, line));
  const lead = (tech: number) => leadText(tech - usualTech(kind!, now));
  const data = [
    { group: t("Own components"), items: chips.filter((c) => c.from === undefined).map((c) => option(c.id, `⭐ ${c.name}: ${spec(c)}, ${lead(c.tech)}`)) },
    { group: t("From competitors"), items: chips.filter((c) => c.from !== undefined).map((c) => option(c.id, `🤝 ${c.name}: ${spec(c)}, ${lead(c.tech)}`)) },
    { group: t("Standard parts"), items: levels.map((i) => option(i, `${t(TYCOON_LINES[line][i][1])}${i > usual ? ` – ${t("ahead of its time")}` : i < usual - 1 ? ` – ${t("outdated")}` : ""}`)) },
  ].filter((g) => g.items.length);
  const chosen = chips.find((c) => c.id === value);
  const supplier = chosen?.from;
  return (
    <div>
      <Select
        label={`${LINE_ICONS[line]} ${t(lineName(line, cat))}`} description={t(isSoftware(cat) ? "{{n}} % of the program" : isComponent(cat) ? "{{n}} % of the component" : "{{n}} % of the device", { n: Math.round(weight * 100) })} allowDeselect={false} comboboxProps={{ zIndex: 500 }} maxDropdownHeight={300}
        data={data.length > 1 ? data : data[0].items} value={String(value)} onChange={(v) => v !== null && onChange(/^\d+$/.test(v) ? Number(v) : v)}
      />
      {chosen && <Text size="xs" mt={2}>{t("Performance: {{spec}}, {{lead}}", { spec: spec(chosen), lead: lead(chosen.tech) })}</Text>}
      {supplier !== undefined && <Text size="xs" c="orange" mt={2}>{t("{{name}} earns {{money}} on every unit you sell.", { name: supplierOf(view, supplier).name, money: money(cost(value)) })}</Text>}
      {unfit.length > 0 && <Text size="xs" c="dimmed" mt={2}>{t("Does not run on this device yet: {{list}}. Port it to: {{systems}}", { list: unfit.map((c) => c.name).join(", "), systems: systemsFor("os", now).filter((i) => TYCOON_SYSTEMS[i].cats.includes(cat)).map((i) => t(TYCOON_SYSTEMS[i].name)).join(", ") })}</Text>}
      {kind && <Button size="compact-xs" variant="subtle" mt={2} onClick={() => onOwn(kind)}>{t("Design your own: {{name}}", { name: t(CAT_NAMES[kind]) })}</Button>}
    </div>
  );
}
