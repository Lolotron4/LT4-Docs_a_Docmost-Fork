// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Kaltgang: Fenster für ein Gerät und die Reiter unter dem Bild (Aufträge, Frostcoin, KI, Firma, Bilanz).
import { CSSProperties, PointerEvent, useRef, useState } from "react";
import { ActionIcon, Badge, Button, CloseButton, Group, Progress, SegmentedControl, Select, Stack, Switch, Text } from "@mantine/core";
import { IconArrowDown, IconArrowUp, IconGripVertical, IconMinus, IconPlus, IconPower } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  CA_AI_GEN_MAX, CA_AI_MODEL, CA_AI_SIZES, CA_AI_TYPES, CA_BOXED, CA_CLIENTS, CA_CREW, CA_DAY, CA_DEPOTS, CA_DUAL_LEVEL, CA_FEEDS, CA_GEN_LEVEL, CA_HZ, CA_KINDS, CA_LEVELS, CA_LINES, CA_LOANS, CA_PLACES, CA_STAFF, CA_USES, CA_WHOLE, caBigger, caCoins, CaDev, caDrop, caFit, caFixPrice, caHasSwitch, CaInfo, caInStock,
  caJobLimit, caKeep, caKind, caLayout, caMix, caModule, CaOffer, caOff, caPlugs, caPorts, caRefit, caRoom, CaSave, caScrap, caSockets, caStored, CaTrade, caTrade, caTraining, caTrouble, caUpgrade, caUsed, caWage, CaWorld, caWorth,
} from "@docmost/editor-ext";
import { formatClock } from "../parts";
import { playSound } from "../game-sound";
import { useCount, useMoney } from "../use-money";
import { AI_TYPES, BALANCE, CABLES, CLIENT_KINDS, DEVICES, MODULES, PLACES, SIZES, STAFF, USES } from "./coldaisle-names";
import classes from "./coldaisle.module.css";

const MODULE_TONES = ["#4c8dff", "#46c46b", "#c77dff", "#ff9f43", "#ffd43b", "#22b8cf"];
/** Meldet, was mit ausgebauten Modulen passiert ist */
export type Tell = (r: Pick<CaTrade, "kept" | "sold">) => void;
/** "3 × Prozessor 2, 1 × Rack" */
export const namesOf = (t: (key: string) => string, list: number[]) =>
  [...new Set(list.map(Math.abs))].map((c) => `${list.filter((x) => Math.abs(x) === c).length} × ${c >= CA_BOXED ? t(DEVICES[CA_KINDS[c - CA_BOXED].id][0]) : `${t(MODULES[Math.floor(c / 10) - 1])} ${c % 10}`}`).join(", ");
/** Kopierte Belegung eines Racks und was Kopieren und Einfügen tun */
export interface Clip {
  layout: number[] | null;
  copy: () => void;
  paste: () => void;
}
export type Act = (...commands: [string, ...number[]][]) => void;
interface PanelProps {
  w: CaWorld;
  act: Act;
  can: boolean;
}
export const useCents = () => {
  const money = useMoney();
  return (cents: number) => money(Math.round(cents / 100));
};
const kw = (watt: number, n: (x: number) => string) => `${n(Math.round(watt / 100) / 10)} kW`;
const clock = (steps: number) => formatClock((Math.max(0, steps) / CA_HZ) * 1000);

// ------------------------------------------------------------------ Gerät
export function DevicePanel({ w, act, can, d, tell, slot, setSlot, clip, onClose, onCopy, onMove }: PanelProps & { d: CaDev; tell: Tell; clip: Clip; slot: number | null; setSlot: (n: number | null) => void; onClose: () => void; onCopy: () => void; onMove: () => void }) {
  const { t } = useTranslation();
  const cents = useCents();
  const count = useCount();
  const { s } = w;
  const x = w.info.get(d.i)!;
  const k = caKind(d);
  const [name, icon, hint] = DEVICES[k.id];
  const trouble = caTrouble(d);
  const price = caFixPrice(d);
  const up = caBigger(s, d);
  const keep = caKeep(s, d);
  const bigger = up && CA_KINDS[up.k];
  const generator = k.id.endsWith("generator");
  const cables = s.cab.filter((c) => c[1] === d.i || c[2] === d.i);
  const looseNet = d.m ? caUsed(s, d.i, 1, false) - caSockets(d) : 0;
  const loose = d.m ? caUsed(s, d.i, 0, false) - caPlugs(d) : 0;
  const cap = k.id === "feed" ? CA_FEEDS[s.feed].cap : k.group === "power" ? k.cap : 0;
  return (
    <div className={classes.device} data-device={k.id} onPointerDown={(e) => e.stopPropagation()}>
      <Group justify="space-between" wrap="nowrap" mb={4}>
        <Text fw={700} size="sm">{icon} {t(name)}</Text>
        <CloseButton size="sm" onClick={onClose} aria-label={t("Close")} />
      </Group>
      {x.why.length > 0 && <Text size="xs" c="red" fw={600} mb={4}>{x.why.map((r) => t(r)).join(" · ")}</Text>}
      {!d.m && <Text size="xs" c="dimmed" mb={6}>{t(hint)}</Text>}
      {can && trouble > 0 && (
        <Button fullWidth size="xs" mb={6} color="orange" data-fix disabled={price > Math.max(0, s.cash)} onClick={() => act(["r", d.i])}>
          {trouble === 2 ? t(k.group === "net" ? "Restart" : d.m ? "Switch on again" : "Reset the fuse") : `${t("Repair")} · ${cents(price)}`}
        </Button>
      )}
      {caHasSwitch(d) && <Switch size="sm" mb={6} data-power label={t(d.m ? (d.p ? "Rack is switched off" : "Rack is switched on") : d.p ? "Switched off" : "Switched on")} checked={!d.p} disabled={!can} onChange={(e) => act(["n", d.i, CA_WHOLE, e.currentTarget.checked ? 1 : 0])} />}
      {can && generator && <Button fullWidth size="xs" mb={6} color={d.o ? "gray" : "green"} onClick={() => act(["r", d.i])}>{t(d.o ? "Switch off" : "Start the generator")}</Button>}
      {cap > 0 && (
        <>
          <Text size="xs">{t("Load")}: <b>{kw(x.load, count)}</b> / {kw(cap, count)}</Text>
          <Progress size="sm" mb={6} value={(x.load / cap) * 100} color={x.load > cap ? "red" : x.load > cap * 0.8 ? "orange" : "green"} aria-label={t("Load")} />
        </>
      )}
      {k.group === "cool" && <Text size="xs" mb={6}>{t("Takes away {{n}} of at most {{m}}", { n: kw(Math.min(x.cool, k.cap), count), m: kw(k.cap, count) })}{x.cool > k.cap && <Text span c="red" size="xs"> · {t("overloaded")}</Text>}</Text>}
      {k.secs && <Text size="xs" mb={6}>{t("Battery")}: {Math.round((d.b! / (k.cap * k.secs * CA_HZ)) * 100)} %</Text>}
      {d.m && <RackPart {...{ w, act, can, d, x, tell, slot, setSlot, clip }} />}
      <Text size="xs" fw={600} mt={6}>{t("Cables")}</Text>
      {CABLES.map(([cable], type) => {
        const ins = caPorts(s, d, type, false);
        const outs = caPorts(s, d, type, true);
        if (!ins && !outs && (type > 1 || !d.m)) return null;
        return <Text key={cable} size="xs" c="dimmed">{t(cable)}: {[(ins > 0 || !!d.m) && t("input {{n}} of {{m}}", { n: caUsed(s, d.i, type, false), m: ins }), outs > 0 && t("outputs {{n}} of {{m}}", { n: caUsed(s, d.i, type, true), m: outs })].filter(Boolean).join(", ")}</Text>;
      })}
      {d.m && loose <= 0 && <Text size="11px" c="dimmed">{t("Each power supply unit has one socket, a dual one has two. More than one cable means a reserve.")}</Text>}
      {loose > 0 && <Text size="xs" c="orange">{t("Loose power cables: {{n}}. They need a socket on another power supply unit.", { n: loose })}</Text>}
      {d.m && !d.g && <Text size="11px" c="dimmed">{t("Every module except power supplies needs a network cable. A rack switch needs only one for several modules.")}</Text>}
      {d.g && <Text size="11px" c="dimmed">{t("This older rack still gets by with one network cable for everything.")}</Text>}
      {looseNet > 0 && <Text size="xs" c="orange">{t("Loose network cables: {{n}}. There are no free sockets for them.", { n: looseNet })}</Text>}
      {can && cables.length > 0 && (
        <Group gap={4} mt={4}>
          {cables.slice(0, 24).map((c, i) => {
            const other = w.byId.get(c[1] === d.i ? c[2] : c[1])!;
            return <Button key={`${c.join()}-${i}`} size="compact-xs" variant="light" color={["yellow", "blue", "teal"][c[0]]} title={t("Unplug")} onClick={() => act(["x", ...c])}>✕ {t(DEVICES[caKind(other).id][0])}</Button>;
          })}
        </Group>
      )}
      {can && up && bigger && (
        <Button fullWidth size="xs" h={42} mt={10} variant="light" data-upgrade={bigger.id} disabled={bigger.level > s.lvl || up.price > Math.max(0, s.cash)} onClick={() => { act(["e", d.i]); playSound("powerup"); }}>
          <Stack gap={0} align="center">
            <Text size="xs" fw={600}>⬆️ {t("Upgrade to: {{name}}", { name: t(DEVICES[bigger.id][0]) })}</Text>
            <Text size="10px">{bigger.level > s.lvl ? `🔒 ${t("from level {{n}}", { n: bigger.level })}` : [`${caInStock(s, CA_BOXED + up.k) ? "📦 " : ""}${cents(up.price)}`, bigger.cap > 0 && kw(bigger.cap, count), bigger.slots && t("{{n}} slots", { n: bigger.slots })].filter(Boolean).join(" · ")}</Text>
          </Stack>
        </Button>
      )}
      {can && (
        <Group gap={6} mt={10}>
          <Button size="compact-xs" variant="default" onClick={onMove}>{t("Move")}</Button>
          <Button size="compact-xs" variant="default" onClick={() => act(["v", d.i, d.x, d.y, (d.d + 1) % 4])}>{t("Turn")}</Button>
          {d.m && <Button size="compact-xs" variant="default" onClick={onCopy}>{t("Copy")}</Button>}
          {k.group !== "fixed" && <Button size="compact-xs" variant="light" color="red" onClick={() => { tell(caDrop(s, d)); act(["d", d.i]); onClose(); }}>{t("Sell")} · {cents(caDrop(s, d).back)}</Button>}
          {k.group !== "fixed" && <Button size="compact-xs" variant="light" data-keep disabled={typeof keep === "string"} onClick={() => { if (typeof keep !== "string") tell(keep); act(["i", d.i]); onClose(); }}>📦 {t("Into storage")} · {t("{{n}} places", { n: caRoom(CA_BOXED + d.k) })}</Button>}
        </Group>
      )}
      {can && k.group !== "fixed" && typeof keep === "string" && <Text size="11px" c="dimmed" mt={4}>📦 {t(keep)}</Text>}
    </div>
  );
}

function RackPart({ w, act, can, d, x, tell, slot, setSlot, clip }: PanelProps & { d: CaDev; x: CaInfo; tell: Tell; clip: Clip; slot: number | null; setSlot: (n: number | null) => void }) {
  const { t } = useTranslation();
  const cents = useCents();
  const count = useCount();
  const { s } = w;
  const gens = CA_GEN_LEVEL.filter((l) => l <= s.lvl).length;
  const [gen, setGen] = useState(gens);
  const m = d.m!;
  const live = m.map((c, i) => (caOff(d, i) ? 0 : c));
  const sum = (type: number) => live.reduce((n, c) => n + (Math.floor(c / 10) === type ? caModule(c).units : 0), 0);
  const need = sum(1) + sum(2);
  const watt = live.reduce((n, c) => n + (c > 0 ? caModule(c).watt : 0), 0);
  const mix = (type: 1 | 2) => caFit(m, caMix(m.length, type, gen, !d.g));
  const trade = (type: 1 | 2) => caRefit(s, m, mix(type));
  const fill = (type: 1 | 2) => {
    const plan = mix(type);
    tell(trade(type));
    act(["p", d.i, ...plan]);
    setSlot(null);
  };
  /** Was übrig bleibt, wenn der Verkauf mehr bringt, steht mit Plus davor */
  const due = (price: number) => (price < 0 ? `+${cents(-price)}` : cents(price));
  const pasted = clip.layout && caLayout(m, clip.layout);
  const pastePrice = pasted ? caRefit(s, m, pasted).price : 0;
  const cutOff = clip.layout?.slice(m.length).filter(Boolean).length ?? 0;
  const old = slot !== null ? m[slot] : 0;
  const drop = caTrade(s, [[old, 0]]);
  const have = (code: number) => caInStock(s, code);
  // Verschieben: mit der Maus an der ganzen Zeile, mit dem Finger am Griff (sonst scrollt das Fenster)
  const [drag, setDrag] = useState<{ from: number; to: number; y: number } | null>(null);
  const start = useRef<{ from: number; y: number; moved: boolean } | null>(null);
  const swap = (from: number, to: number) => {
    if (from === to || to < 0 || to >= m.length) return;
    act(["w", d.i, from, to]);
    if (slot !== null) setSlot(slot === from ? to : slot === to ? from : slot);
    playSound("place");
  };
  const grabSlot = (e: PointerEvent<HTMLButtonElement>, from: number) => {
    start.current = null;
    if (!can || !m[from] || e.button || (e.pointerType !== "mouse" && !(e.target as Element).closest("[data-grip]"))) return;
    start.current = { from, y: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const dragSlot = (e: PointerEvent<HTMLButtonElement>) => {
    const at = start.current;
    if (!at || !e.currentTarget.hasPointerCapture(e.pointerId) || (!at.moved && Math.abs(e.clientY - at.y) < 5)) return;
    at.moved = true;
    // Die gezogene Zeile ist verschoben, darum zählen Lage und Höhe der Liste
    const box = e.currentTarget.parentElement!.getBoundingClientRect();
    const to = Math.max(0, Math.min(m.length - 1, Math.floor(((e.clientY - box.top - 6) / (box.height - 12)) * m.length)));
    setDrag({ from: at.from, to, y: e.clientY - at.y });
  };
  const dropSlot = () => {
    if (drag) swap(drag.from, drag.to);
    setDrag(null);
  };
  return (
    <Stack gap={6}>
      <SegmentedControl
        fullWidth size="xs" value={String(d.s)} disabled={!can} onChange={(v) => act(["s", d.i, Number(v)])}
        data={USES.map(([name, icon], i) => ({ value: String(i), label: `${icon} ${t(name)}`, disabled: CA_USES[i].level > s.lvl }))}
      />
      <Group gap={10}>
        <Text size="xs" c={d.T! > 3500 ? "red" : undefined}>🌡️ <b>{count(Math.round(d.T! / 10) / 10)} °C</b></Text>
        <Text size="xs">⚡ {kw(watt, count)} / {kw(sum(4) + sum(5), count)}</Text>
        <Text size="xs" c={need > sum(3) ? "orange" : undefined}>{t("Memory")} {count(sum(3))} / {count(need)}</Text>
        {!d.g && x.mods > 0 && <Text size="xs" c={x.lan < x.mods ? "orange" : undefined}>📡 {x.lan} / {x.mods}</Text>}
        <Text size="xs">🧮 {count(d.s === 0 ? x.cpu + x.gpu : x.gpu)}</Text>
      </Group>
      <div className={classes.slots}>
        {m.map((c, i) => {
          const type = Math.floor(Math.abs(c) / 10) - 1;
          const mod = c ? caModule(Math.abs(c)) : null;
          // Netz bekommen die Module von oben nach unten
          const off = caOff(d, i);
          const cut = !!live[i] && type < 3 && live.slice(0, i + 1).filter((v) => v && Math.abs(v) < 40).length > x.lan;
          return (
            <button
              key={i} type="button" data-slot={i} data-drag={drag?.from === i || undefined} data-target={(drag && drag.to === i && drag.from !== i) || undefined}
              onPointerDown={(e) => grabSlot(e, i)} onPointerMove={dragSlot} onPointerUp={dropSlot} onPointerCancel={() => setDrag(null)}
              onKeyDown={(e) => {
                const step = e.altKey && m[i] ? { ArrowUp: -1, ArrowDown: 1 }[e.key] : undefined;
                if (!step) return;
                e.preventDefault();
                e.stopPropagation();
                swap(i, i + step);
                (e.currentTarget.parentElement!.children[i + step] as HTMLElement | undefined)?.focus();
              }}
              data-empty={!c || undefined} data-bad={c < 0 || undefined} data-off={off || undefined} aria-pressed={slot === i} disabled={!can} style={{ "--tone": MODULE_TONES[type], transform: drag?.from === i ? `translateY(${drag.y}px)` : undefined } as CSSProperties}
              onClick={() => {
                // Loslassen nach dem Ziehen ist kein Antippen
                if (!start.current?.moved) setSlot(slot === i ? null : i);
                start.current = null;
              }}
            >
              {mod ? <>{can && <i data-grip><IconGripVertical size={14} /></i>}<b>{t(MODULES[type])} {mod.gen}</b><span>{cut && c > 0 && <em title={t("No network")}>📡✕ </em>}{c < 0 ? t("defective") : off ? t("switched off") : type === 5 ? t("{{n}} network sockets", { n: mod.units }) : type >= 3 ? kw(mod.units, count) : count(mod.units)}</span></> : <span>{t("Empty slot")}</span>}
            </button>
          );
        })}
      </div>
      {can && slot !== null && (
        <>
          <GenPick gens={gens} gen={gen} setGen={setGen} />
          <div className={classes.choices}>
            {MODULES.map((name, i) => {
              const code = (i + 1) * 10 + gen;
              const mod = caModule(code);
              return (
                <Button key={name} size="xs" variant="default" h={42} px={6} data-module={code} disabled={mod.level > s.lvl || old === code || caTrade(s, [[old, code]]).price > Math.max(0, s.cash)} onClick={() => {
                  if (old) tell(caTrade(s, [[old, code]]));
                  act(["m", d.i, slot, code]);
                  const free = m.findIndex((c, j) => j > slot && !c);
                  setSlot(free >= 0 ? free : null);
                }}>
                  <Stack gap={0} align="flex-start"><Text size="xs" fw={600}><span className={classes.dot} style={{ background: MODULE_TONES[i], display: "inline-block", marginRight: 4 }} />{t(name)}</Text><Text size="10px" c="dimmed">{i === 5 ? `${t("{{n}} network sockets", { n: mod.units })}` : i >= 3 ? `${kw(mod.units, count)} · 🔌 ${i - 2}` : `${count(mod.units)} · ${count(mod.watt)} W`} · {have(code) ? `📦 ${have(code)}` : cents(mod.price * 100)}</Text></Stack>
                </Button>
              );
            })}
          </div>
          {old !== 0 && (
            <Group gap={6} wrap="nowrap">
              <ActionIcon variant="default" size="sm" disabled={slot === 0} onClick={() => swap(slot, slot - 1)} aria-label={t("Move up")} title={t("Move up")}><IconArrowUp size={14} /></ActionIcon>
              <ActionIcon variant="default" size="sm" disabled={slot === m.length - 1} onClick={() => swap(slot, slot + 1)} aria-label={t("Move down")} title={t("Move down")}><IconArrowDown size={14} /></ActionIcon>
              <Button data-toggle size="compact-xs" variant="light" color={caOff(d, slot) ? "green" : "gray"} leftSection={<IconPower size={12} />} onClick={() => act(["n", d.i, slot, caOff(d, slot) ? 1 : 0])}>{t(caOff(d, slot) ? "Switch on" : "Switch off")}</Button>
              <Button style={{ flex: 1 }} size="compact-xs" variant="light" color="red" onClick={() => { tell(drop); act(["m", d.i, slot, 0]); }}>{drop.kept.length ? t("Into storage") : `${t("Sell")} · ${cents(drop.back)}`}</Button>
            </Group>
          )}
          {old !== 0 && <Text size="11px" c="dimmed">{drop.kept.length ? t("The old module goes into storage.") : t("The old module is sold for {{price}}.", { price: cents(drop.back) })}{!s.depot && ` ${t("With a storage room (Company tab) you keep it.")}`}</Text>}
        </>
      )}
      {can && slot === null && (
        <>
          <GenPick gens={gens} gen={gen} setGen={setGen} />
          <Group gap={5} grow>
            {([1, 2] as const).map((type) => (
              <Button key={type} size="compact-sm" variant="light" data-fill={type} disabled={caModule(type * 10 + gen).level > s.lvl || trade(type).price > Math.max(0, s.cash) || mix(type).every((c, i) => c === m[i])} onClick={() => fill(type)}>
                <Text size="11px">{t(type === 1 ? "Fill with processors" : "Fill with graphics")}<br />{due(trade(type).price)}</Text>
              </Button>
            ))}
          </Group>
          <Group gap={5} grow>
            <Button size="compact-sm" variant="default" data-copy-layout disabled={!m.some(Boolean)} onClick={clip.copy} title={t("Ctrl + C")}><Text size="11px">📋 {t("Copy layout")}</Text></Button>
            <Button size="compact-sm" variant="default" data-paste-layout disabled={!pasted || pastePrice > Math.max(0, s.cash) || pasted.every((c, i) => c === m[i])} onClick={clip.paste} title={t("Ctrl + V")}><Text size="11px">{t("Paste layout")}{pasted && <><br />{due(pastePrice)}</>}</Text></Button>
          </Group>
          {clip.layout && <Text size="11px" c="dimmed">{t("Copied: {{names}}", { names: namesOf(t, clip.layout.filter(Boolean)) })}{cutOff > 0 && <Text span size="11px" c="orange"> · {t("{{n}} of them do not fit into this rack.", { n: cutOff })}</Text>}</Text>}
          <Text size="11px" c="dimmed">{t(USES[d.s!][2])} {t("Tap a slot to choose a single module.")} {m.some(Boolean) && t("Drag a module to move it, a taken slot swaps.")}</Text>
        </>
      )}
      <Group gap={6} wrap="nowrap">
        <Text size="xs">{t("Dust")}</Text>
        <Progress style={{ flex: 1 }} size="sm" color="yellow.8" value={d.u! / 10} aria-label={t("Dust")} />
        {can && <Button size="compact-xs" variant="default" disabled={d.u! < 30} onClick={() => act(["k", d.i])}>🧹 {t("Clean")}</Button>}
      </Group>
    </Stack>
  );
}
const GenPick = ({ gens, gen, setGen }: { gens: number; gen: number; setGen: (n: number) => void }) => {
  const { t } = useTranslation();
  return gens > 1 ? <SegmentedControl size="xs" fullWidth aria-label={t("Generation")} value={String(gen)} onChange={(v) => setGen(Number(v))} data={Array.from({ length: gens }, (_, i) => ({ value: String(i + 1), label: `Gen ${i + 1}` }))} /> : null;
};

// --------------------------------------------------------------- Aufträge
export function JobsPanel({ w, act, can }: PanelProps) {
  const { t } = useTranslation();
  const count = useCount();
  const { s, sum } = w;
  const planned = s.jobs.reduce((n, j) => [n[0] + j.cpu, n[1] + j.gpu], [0, 0]);
  const free = [sum.cpu - planned[0], sum.gpu - planned[1]];
  const full = s.jobs.length >= caJobLimit(s);
  const need = (o: CaOffer) => [`${count(o.cpu)} ${t("Processor")}`, o.gpu > 0 && `${count(o.gpu)} ${t("Graphics")}`].filter(Boolean).join(" + ");
  return (
    <Stack gap="xs">
      <Text size="sm">{t("Computing units rented out")}: <b>{count(planned[0])} / {count(sum.cpu)}</b> {t("Processor")}{s.lvl >= 2 && <>, <b>{count(planned[1])} / {count(sum.gpu)}</b> {t("Graphics")}</>} · {t("Contracts")}: {s.jobs.length} / {caJobLimit(s)}{sum.band < 1 && <Text span c="red" size="sm"> · {t("The internet line is too slow!")}</Text>}</Text>
      <Text size="xs" fw={700} tt="uppercase" c="dimmed">{t("Requests")}</Text>
      <div className={classes.cards}>
        {s.offers.map((o) => {
          const fits = o.cpu <= free[0] && o.gpu <= free[1];
          return (
            <div key={o.i} className={classes.card} data-offer={o.i}>
              <JobHead o={o} />
              <Text size="xs">{need(o)}</Text>
              <Text size="xs" c="dimmed">{t("{{n}} days", { n: o.time / CA_DAY })} · {t("at most {{n}} % outage", { n: o.sla / 10 })} · ⭐ {o.rep}</Text>
              <Button mt={4} fullWidth size="compact-sm" variant={fits ? "filled" : "default"} disabled={!can || full} data-accept onClick={() => act(["a", o.i])}>{t(fits ? "Accept" : "Accept (not enough capacity yet)")}</Button>
            </div>
          );
        })}
        {!s.offers.length && <Text size="sm" c="dimmed">{t("New requests come in regularly.")}</Text>}
      </div>
      {s.jobs.length > 0 && <Text size="xs" fw={700} tt="uppercase" c="dimmed">{t("Running contracts")}</Text>}
      <div className={classes.cards}>
        {s.jobs.map((j) => {
          const out = (j.down / (j.sla * j.time)) * 100_000;
          return (
            <div key={j.i} className={classes.card} data-bad={!j.ok || undefined}>
              <JobHead o={j} />
              <Text size="xs">{need(j)} · {t("{{time}} left", { time: clock(j.left) })}</Text>
              <Text size="xs" c={!j.ok ? "red" : "dimmed"}>{!j.ok ? j.grace > 0 ? t("Starts as soon as there is enough capacity, at the latest in {{time}}", { time: clock(j.grace) }) : t("Outage! Not enough capacity") : t("Running")}</Text>
              <Group gap={6} wrap="nowrap" mt={2}>
                <Progress style={{ flex: 1 }} size="sm" value={out} color={out > 100 ? "red" : out > 60 ? "orange" : "teal"} aria-label={t("Outage so far")} />
                {can && <Button size="compact-xs" variant="subtle" color="gray" onClick={() => act(["q", j.i])}>{t("Cancel contract")}</Button>}
              </Group>
            </div>
          );
        })}
      </div>
    </Stack>
  );
}
function JobHead({ o }: { o: CaOffer }) {
  const { t } = useTranslation();
  const cents = useCents();
  return (
    <Group justify="space-between" gap={6} wrap="nowrap">
      <div style={{ minWidth: 0 }}><Text size="sm" fw={600} truncate>{CA_CLIENTS[o.c].names[o.n]}</Text><Text size="11px" c="dimmed">{t(CLIENT_KINDS[o.c])}</Text></div>
      <Text size="sm" fw={700} c="green" style={{ whiteSpace: "nowrap" }}>{cents(o.pay)}<Text span size="xs" c="dimmed"> / {t("day")}</Text></Text>
    </Group>
  );
}

// -------------------------------------------------------------- Frostcoin
export function CoinPanel({ w, act, can }: PanelProps) {
  const { t } = useTranslation();
  const cents = useCents();
  const count = useCount();
  const { coin, lvl } = w.s;
  if (lvl < CA_USES[1].level) return <Locked level={CA_USES[1].level} />;
  const top = Math.max(150, ...coin.past);
  const points = coin.past.map((p, i) => `${(i / Math.max(1, coin.past.length - 1)) * 300},${70 - (p / top) * 64}`).join(" ");
  return (
    <Stack gap="xs">
      <Text size="sm">{t("Mining with {{n}} graphics units. Set a rack to Frostcoin to add more.", { n: count(w.sum.mine) })}</Text>
      <svg className={classes.chart} viewBox="0 0 300 74" preserveAspectRatio="none" role="img" aria-label={t("Exchange rate")}>
        <line x1="0" x2="300" y1={70 - (100 / top) * 64} y2={70 - (100 / top) * 64} stroke="currentColor" opacity="0.25" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
        <polyline points={points} fill="none" stroke="#ff9f43" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <Group>
        <Text size="sm">{t("Exchange rate")}: <Text span fw={700} c={coin.price >= 100 ? "green" : "red"}>{coin.price} %</Text></Text>
        <Text size="sm">{t("Holdings")}: <b>{cents(caCoins(w.s))}</b></Text>
        <Button size="xs" disabled={!can || !coin.held} onClick={() => act(["y"])}>{t("Sell everything")}</Button>
        <Switch size="sm" label={t("Always sell at once")} checked={coin.auto} disabled={!can} onChange={(e) => act(["z", e.currentTarget.checked ? 1 : 0])} />
      </Group>
      <Text size="xs" c="dimmed">{t("The rate goes up and down. 100 % is the usual value (dashed line).")}</Text>
    </Stack>
  );
}
const Locked = ({ level }: { level: number }) => {
  const { t } = useTranslation();
  return <Text size="sm" c="dimmed">🔒 {t("Unlocked from reputation level {{n}}.", { n: level })}</Text>;
};

// --------------------------------------------------------------------- KI
export function AiPanel({ w, act, can }: PanelProps) {
  const { t } = useTranslation();
  const count = useCount();
  const { s, sum } = w;
  const { ai } = s;
  const [type, setType] = useState("0");
  const [size, setSize] = useState("0");
  if (s.lvl < CA_USES[2].level) return <Locked level={CA_USES[2].level} />;
  const plan = caTraining(s, Number(type), Number(size));
  const model = caTraining(s, CA_AI_MODEL, 0);
  const rest = Math.max(0, sum.ai - sum.aiServe);
  const time = (need: number) => (rest > 0 ? clock(need / rest) : "–");
  const p = ai.project;
  return (
    <Stack gap="xs">
      <Text size="sm">{t("AI racks")}: <b>{count(sum.ai)}</b> {t("graphics units")} · {t("{{n}} answer users, {{m}} train", { n: count(sum.aiServe), m: count(rest) })} · {t("Model generation")} <b>{ai.gen}</b></Text>
      {p ? (
        <div className={classes.card}>
          <Text size="sm" fw={600}>{p.type === CA_AI_MODEL ? `🧬 ${t("Next model generation")}` : `${AI_TYPES[p.type][1]} ${t(AI_TYPES[p.type][0])} (${t(SIZES[p.size])})`}</Text>
          <Progress my={4} value={(p.done / p.need) * 100} animated={rest > 0} aria-label={t("Training")} />
          <Text size="xs" c="dimmed">{t("Training")}: {Math.floor((p.done / p.need) * 100)} % · {rest > 0 ? t("{{time}} left", { time: time(p.need - p.done) }) : t("No free graphics units in AI racks")}</Text>
        </div>
      ) : (
        <div className={classes.card}>
          <Group gap={8} align="flex-end">
            <Select size="xs" label={t("Product")} allowDeselect={false} value={type} onChange={(v) => v && setType(v)} comboboxProps={{ zIndex: 460 }} data={CA_AI_TYPES.map((_, i) => ({ value: String(i), label: `${AI_TYPES[i][1]} ${t(AI_TYPES[i][0])} · ${t("demand")} ${ai.trend[i]} %` }))} w={250} />
            <SegmentedControl size="xs" value={size} onChange={(v) => setSize(String(v))} data={SIZES.map((n, i) => ({ value: String(i), label: t(n), disabled: CA_AI_SIZES[i].level > s.lvl }))} />
            <Button size="xs" disabled={!can || plan.level > s.lvl} data-train onClick={() => act(["t", Number(type), Number(size)])}>{t("Start training")}</Button>
          </Group>
          <Text size="xs" c="dimmed" mt={4}>{t("Takes about {{time}}. When popular, it needs {{n}} graphics units to answer everyone.", { time: time(plan.need), n: count(plan.units) })}</Text>
          {ai.gen < CA_AI_GEN_MAX && <Button mt={6} size="compact-xs" variant="light" disabled={!can} onClick={() => act(["t", CA_AI_MODEL, 0])}>🧬 {t("Develop model generation {{n}}", { n: ai.gen + 1 })} · {time(model.need)}</Button>}
        </div>
      )}
      <div className={classes.cards}>
        {ai.products.map((x) => (
          <div key={x.i} className={classes.card}>
            <Text size="sm" fw={600}>{AI_TYPES[x.type][1]} {t(AI_TYPES[x.type][0])} <Text span size="xs" c="dimmed">{t(SIZES[x.size])}, Gen {x.gen}</Text></Text>
            <Text size="xs">{t("Quality")} {x.q} % · {t("needs {{n}} units", { n: count(Math.round((x.units * x.users) / 1000)) })}</Text>
            <Progress mt={4} size="sm" color="violet" value={x.users / 10} aria-label={t("Popularity")} />
          </div>
        ))}
      </div>
      <Text size="xs" c="dimmed">{t("Products age and lose users over time. Two products of the same kind take users away from each other.")}</Text>
    </Stack>
  );
}

// ------------------------------------------------------------------ Firma
/** Was die nächste Stufe bringt */
function unlocks(level: number): string[] {
  const gen = CA_GEN_LEVEL.indexOf(level);
  return [
    ...CA_KINDS.filter((k) => k.level === level && k.group !== "fixed").map((k) => DEVICES[k.id][0]),
    ...(gen > 0 ? [`Gen ${gen + 1}`] : []), ...(level === 2 ? ["Graphics"] : []), ...(level === CA_DUAL_LEVEL ? ["Dual power supply"] : []), ...CA_USES.flatMap((u, i) => (u.level === level ? [USES[i][0]] : [])), ...CA_STAFF.flatMap((x, i) => (x.level === level ? [STAFF[i][0]] : [])),
    ...CA_PLACES.flatMap((x, i) => (x.level === level ? [PLACES[i]] : [])), ...(CA_CREW.level === level ? ["Cable crew"] : []), ...(level > 1 && CA_DEPOTS.some((x) => x.level === level) ? ["Larger storage room"] : []),
  ];
}
export function CompanyPanel({ w, act, can, onBuild }: PanelProps & { onBuild: (kindIndex: number) => void }) {
  const { t } = useTranslation();
  const cents = useCents();
  const count = useCount();
  const { s } = w;
  const next = CA_LEVELS[s.lvl];
  const depot = s.depot ?? 0;
  const ups: [string, string, string][] = [
    ["Mains connection", "⚡", CA_FEEDS[s.feed + 1] ? `${kw(CA_FEEDS[s.feed].cap, count)} → ${kw(CA_FEEDS[s.feed + 1].cap, count)}` : kw(CA_FEEDS[s.feed].cap, count)],
    ["Internet line", "🌐", CA_LINES[s.line + 1] ? `${count(CA_LINES[s.line].cap)} → ${count(CA_LINES[s.line + 1].cap)} ${t("units")}` : `${count(CA_LINES[s.line].cap)} ${t("units")}`],
    ["Cable crew", "👷", t("Connects new devices automatically")],
    ["Expand the building", "🏗️", CA_PLACES[s.place + 1] ? `${t(PLACES[s.place + 1])}: ${CA_PLACES[s.place + 1].w} × ${CA_PLACES[s.place + 1].h}` : t(PLACES[s.place])],
    ["Storage room", "📦", `${CA_DEPOTS[depot + 1] ? `${CA_DEPOTS[depot].cap} → ${CA_DEPOTS[depot + 1].cap}` : CA_DEPOTS[depot].cap} ${t("places for modules and devices")}`],
  ];
  const limit = CA_LOANS[s.place] * 100;
  const part = Math.round(limit / 400) * 100;
  return (
    <Stack gap="xs">
      <div className={classes.card}>
        <Text size="sm" fw={600}>⭐ {t("Reputation level {{n}}", { n: s.lvl })}{next !== undefined && <Text span size="xs" c="dimmed"> · {s.rep} / {next}</Text>}</Text>
        {next !== undefined && (
          <>
            <Progress my={4} size="sm" color="yellow" value={((s.rep - CA_LEVELS[s.lvl - 1]) / (next - CA_LEVELS[s.lvl - 1])) * 100} aria-label={t("Reputation")} />
            <Text size="xs" c="dimmed">{t("Next level unlocks: {{names}}", { names: unlocks(s.lvl + 1).map((x) => t(x)).join(", ") || "–" })}</Text>
          </>
        )}
        <Text size="xs" c="dimmed">{t("You gain reputation through fulfilled contracts and finished AI training.")}</Text>
      </div>
      <div className={classes.cards}>
        {ups.map(([name, icon, text], i) => {
          const up = caUpgrade(s, i);
          const why = up && up.level > s.lvl ? t("from level {{n}}", { n: up.level }) : up && up.place > s.place ? t("only in: {{place}}", { place: t(PLACES[up.place]) }) : null;
          return (
            <div key={name} className={classes.card}>
              <Text size="sm" fw={600}>{icon} {t(name)}</Text>
              <Text size="xs" c="dimmed">{text}</Text>
              <Button mt={4} fullWidth size="compact-sm" variant="light" data-upgrade={i} disabled={!can || !up || !!why || s.cash < up.price * 100} onClick={() => act(["u", i])}>{!up ? t(i === 2 ? "Hired" : "Maximum") : why ? `🔒 ${why}` : cents(up.price * 100)}</Button>
            </div>
          );
        })}
      </div>
      {depot > 0 && (
        <div className={classes.card} data-stock={caStored(s)}>
          <Text size="sm" fw={600}>📦 {t("Storage room")} {caStored(s)} / {CA_DEPOTS[depot].cap}</Text>
          <Text size="xs" c="dimmed">{t(s.stock?.length ? "When you build and fill racks, things from here are used first." : "Still empty. Removed modules come here as long as there is room, devices when you put them into storage.")}</Text>
          {s.stock?.map(([code, n]) => (
            <Group key={code} gap={6} mt={4} wrap="nowrap">
              {code >= CA_BOXED ? (
                <>
                  <Text size="xs" style={{ flex: 1 }}>{DEVICES[CA_KINDS[code - CA_BOXED].id][1]} <b>{n} ×</b> {t(DEVICES[CA_KINDS[code - CA_BOXED].id][0])} <Text span size="xs" c="dimmed">({t("{{n}} places", { n: n * caRoom(code) })})</Text></Text>
                  <Button size="compact-xs" variant="light" data-setup={code} disabled={!can} onClick={() => onBuild(code - CA_BOXED)}>{t("Put up")}</Button>
                </>
              ) : <Text size="xs" style={{ flex: 1 }}><span className={classes.dot} style={{ background: MODULE_TONES[Math.floor(code / 10) - 1], display: "inline-block", marginRight: 6 }} /><b>{n} ×</b> {t(MODULES[Math.floor(code / 10) - 1])} {code % 10}</Text>}
              <Button size="compact-xs" variant="default" disabled={!can} onClick={() => act(["g", code, 1])}>{t("Sell")} · {cents(caScrap(code))}</Button>
              {n > 1 && <Button size="compact-xs" variant="default" disabled={!can} onClick={() => act(["g", code, n])}>{t("All")} · {cents(caScrap(code) * n)}</Button>}
            </Group>
          ))}
        </div>
      )}
      <Text size="xs" fw={700} tt="uppercase" c="dimmed">{t("Staff")}</Text>
      <div className={classes.cards}>
        {STAFF.map(([name, icon, text], i) => {
          const n = s.staff.filter((p) => p.r === i).length;
          const open = CA_STAFF[i].level <= s.lvl;
          return (
            <div key={name} className={classes.card}>
              <Group justify="space-between" wrap="nowrap">
                <Text size="sm" fw={600}>{icon} {t(name)}</Text>
                {open ? (
                  <Group gap={4} wrap="nowrap">
                    <ActionIcon size="sm" variant="default" disabled={!can || !n} aria-label={t("Dismiss")} onClick={() => act(["h", i, 0])}><IconMinus size={12} /></ActionIcon>
                    <Text size="sm" fw={700}>{n}</Text>
                    <ActionIcon size="sm" variant="default" disabled={!can || n >= CA_STAFF[i].max} aria-label={t("Hire")} data-hire={i} onClick={() => act(["h", i, 1])}><IconPlus size={12} /></ActionIcon>
                  </Group>
                ) : <Badge size="xs" variant="light" color="gray">🔒 {t("from level {{n}}", { n: CA_STAFF[i].level })}</Badge>}
              </Group>
              <Text size="xs" c="dimmed">{t(text)} {cents(caWage(s, i) * 100)} / {t("day")}</Text>
            </div>
          );
        })}
      </div>
      <Group gap={8}>
        <Text size="sm">🏦 {t("Loan")}: <b>{cents(s.loan)}</b> / {cents(limit)} · {t("1.5 % interest per day")}</Text>
        <Button size="compact-xs" variant="default" disabled={!can || s.loan >= limit} onClick={() => act(["l", part / 100, 1])}>+ {cents(part)}</Button>
        <Button size="compact-xs" variant="default" disabled={!can || !s.loan || s.cash <= 0} onClick={() => act(["l", part / 100, 0])}>{t("Pay back")}</Button>
      </Group>
    </Stack>
  );
}

// ----------------------------------------------------------------- Bilanz
export function BalancePanel({ w }: { w: CaWorld }) {
  const { t } = useTranslation();
  const cents = useCents();
  const { s } = w;
  const days = [...s.days.slice(-3), s.today];
  const all = s.days.map((d) => d.reduce((a, b) => a + b, 0));
  const top = Math.max(1, ...all.map(Math.abs));
  const day = Math.floor(s.t / CA_DAY) + 1;
  return (
    <Stack gap="xs">
      <Text size="sm">{t("Company value")}: <b>{cents(caWorth(s))}</b> · {t("Earned in total")}: <b>{cents(s.earned)}</b> · {t("Contracts fulfilled")}: <b>{s.won}</b> · {t("failed")}: <b>{s.lost}</b></Text>
      {all.length > 1 && (
        <svg className={classes.chart} viewBox={`0 0 ${all.length * 20} 74`} preserveAspectRatio="none" role="img" aria-label={t("Profit of the last days")}>
          {all.map((n, i) => <rect key={i} x={i * 20 + 2} width={16} y={n >= 0 ? 37 - (n / top) * 34 : 37} height={Math.max(1, (Math.abs(n) / top) * 34)} fill={n >= 0 ? "#2f9e44" : "#e03131"} />)}
        </svg>
      )}
      <div style={{ overflowX: "auto" }}>
        <table className={classes.table}>
          <thead><tr><th>{t("Per day")}</th>{days.map((_, i) => <th key={i}>{i === days.length - 1 ? t("Today") : t("Day {{n}}", { n: day - days.length + 1 + i })}</th>)}</tr></thead>
          <tbody>
            {BALANCE.map((name, k) => <tr key={name}><td>{t(name)}</td>{days.map((d, i) => <td key={i}>{cents(d[k])}</td>)}</tr>)}
            <tr><td><b>{t("Profit")}</b></td>{days.map((d, i) => <td key={i}><b>{cents(d.reduce((a, b) => a + b, 0))}</b></td>)}</tr>
          </tbody>
        </table>
      </div>
      <Text size="xs" c="dimmed">{t("Purchases are not included.")}</Text>
    </Stack>
  );
}
export const incomePerDay = (s: CaSave) => {
  const d = s.days.at(-1);
  return d ? d.reduce((a, b) => a + b, 0) : null;
};
