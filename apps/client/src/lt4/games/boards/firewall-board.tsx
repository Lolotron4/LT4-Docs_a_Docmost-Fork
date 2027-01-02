// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Hacker-Abwehr": Netzplan, Aufträge, Warnungen und die Regelliste. Nach "Tag starten" läuft der Tag auf dem Plan ab.
import { CSSProperties, ReactNode, useEffect, useRef, useState } from "react";
import { Button, Group, Text } from "@mantine/core";
import { useReducedMotion } from "@mantine/hooks";
import { IconArrowDown, IconArrowUp, IconCloud, IconDatabase, IconDeviceLaptop, IconFolders, IconKey, IconMail, IconPlus, IconShieldLock, IconTrash, IconWifi, IconWorldWww } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  FW_ADDRESS, FW_ASSETS, FW_HOSTS, FW_SERVICES, FW_UPGRADE_GROUPS, FW_UPGRADES, FW_ZONES, FwAsset, fwCleanRule, FwEnd, FwEntry, fwAttack, fwIpText, fwLevel, FwLevels, FwNeed, fwNeedState, fwParseNet, fwRaidPrice, fwRaids, FwRule, fwSlots, fwTarget, FwUpgradeId, fwUpgradePrice,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { playSound, SoundName } from "../game-sound";
import { SeatChips } from "../parts";
import { FW_ATTACK_TEXTS, FW_NEED_TEXTS, FW_PLACES, FW_SERVICE_NAMES, FW_UPGRADE_GROUP_TEXTS, FW_UPGRADE_TEXTS } from "./firewall-texts";
import classes from "./firewall.module.css";

type Hp = Record<FwAsset, number>;
interface View {
  level: string;
  mode: "same" | "raid";
  days: number;
  day: number;
  big: boolean;
  needs: FwNeed[];
  ended: FwNeed[];
  warn: { id: string; net: string | null }[];
  hidden: number;
  nets: { ips: number[]; net: string | null }[];
  seats: { trust: number; score: number; out: boolean; ready: boolean; hp: Hp; down: FwAsset[] }[];
  me: {
    rules: FwRule[];
    up: FwLevels;
    money: number;
    raid: string | null;
    last: FwEntry[];
    sum: { day: number; money: number; trust: number; score: number; clean: boolean; hp: Hp; down: FwAsset[]; extra?: { service: number; insure: number; cert: number } } | null;
  } | null;
}
/** Regel beim Bearbeiten; n = Treffer am letzten Tag, bis sie geändert wird */
interface Draft extends FwRule {
  id: number;
  n?: number;
}

function useTexts() {
  const { i18n } = useTranslation();
  const lang = i18n.language?.startsWith("de") ? "de" : "en";
  const long = (list: Record<string, { name: { de: string; en: string }; text: { de: string; en: string } }>) => (id: string) => ({ name: list[id]?.name[lang] ?? id, text: list[id]?.text[lang] ?? "" });
  return {
    place: (sel: string) => FW_PLACES[sel]?.[lang] ?? sel, need: long(FW_NEED_TEXTS), attack: long(FW_ATTACK_TEXTS), upgrade: long(FW_UPGRADE_TEXTS), group: (id: string) => FW_UPGRADE_GROUP_TEXTS[id]?.[lang] ?? id,
    service: (p: string) => `${FW_SERVICE_NAMES[p]} ${FW_SERVICES[p].port}`,
  };
}

// ---------------------------------------------------------------- Netzplan

const SPOTS: Record<string, [number, number]> = {
  inet: [85, 165], web: [485, 48], mail: [590, 48], vpn: [695, 48], db: [535, 158], files: [650, 158], lan: [510, 268], guest: [675, 268],
};
const WALL: [number, number] = [295, 165];
const ICONS: Record<string, typeof IconCloud> = { inet: IconCloud, web: IconWorldWww, mail: IconMail, vpn: IconKey, db: IconDatabase, files: IconFolders, lan: IconDeviceLaptop, guest: IconWifi };
const STEP_MS = 480;
const OUTCOME: Record<FwEntry["o"], { icon: string; sound: SoundName }> = {
  ok: { icon: "✅", sound: "tick" }, lost: { icon: "⛔", sound: "error" }, down: { icon: "💤", sound: "error" }, stop: { icon: "🛡️", sound: "ping" }, tech: { icon: "⚙️", sound: "zap" }, hit: { icon: "💥", sound: "hurt" },
};

function NetMap({ hp, down, flying, step }: { hp: Hp | null; down: FwAsset[]; flying: { e: FwEntry; key: number }[]; step: number }) {
  const { t } = useTranslation();
  const { place } = useTexts();
  return (
    <svg className={classes.map} viewBox="0 0 760 330" role="img" aria-label={t("Network map")}>
      {Object.entries(SPOTS).map(([id, [x, y]]) => <path key={id} className={classes.wire} d={`M${WALL[0]} ${WALL[1]}L${x} ${y}`} />)}
      <rect className={classes.zone} x={432} y={6} width={318} height={98} rx={10} />
      <rect className={classes.zone} x={475} y={112} width={235} height={104} rx={10} />
      <text x={446} y={24} fontSize={14} style={{ textAnchor: "start" }} opacity={0.7}>DMZ</text>
      <text x={487} y={130} fontSize={14} style={{ textAnchor: "start" }} opacity={0.7}>{t("Internal")}</text>
      <rect x={WALL[0] - 36} y={WALL[1] - 58} width={72} height={116} rx={12} fill="#2b1d4d" stroke="#b79cff" strokeWidth={3} />
      <IconShieldLock x={WALL[0] - 24} y={WALL[1] - 34} width={48} height={48} stroke={1.6} color="#d9ccff" />
      <text x={WALL[0]} y={WALL[1] + 42} fontSize={16}>Firewall</text>
      {Object.entries(SPOTS).map(([id, [x, y]]) => {
        const Icon = ICONS[id];
        const life = hp?.[id as FwAsset];
        const off = down.includes(id as FwAsset);
        return (
          <g key={id} data-place={id}>
            <rect x={x - 21} y={y - 22} width={42} height={38} rx={9} fill={off ? "#3a3f55" : "#20295a"} stroke={off ? "#8a90ad" : life !== undefined && life < 40 ? "#ff7a90" : "#7f92e6"} strokeWidth={2} />
            <Icon x={x - 14} y={y - 17} width={28} height={28} stroke={1.7} color={off ? "#8a90ad" : "#eef1ff"} />
            <text x={x} y={y + 33} fontSize={16}>{place(id)}{off ? " 💤" : ""}</text>
            {life !== undefined && (
              <>
                <rect x={x - 32} y={y + 39} width={64} height={5} rx={2.5} fill="#39437a" />
                <rect x={x - 32} y={y + 39} width={(64 * life) / 100} height={5} rx={2.5} fill={life < 40 ? "#ff7a90" : life < 75 ? "#ffc66b" : "#57e3c4"} />
              </>
            )}
          </g>
        );
      })}
      {flying.map(({ e, key }) => {
        const [x0, y0] = SPOTS[e.s.z];
        const [x2, y2] = SPOTS[e.d.z];
        const through = e.o === "ok" || e.o === "hit" || e.o === "down";
        const [mx, my] = through ? [x2, y2 - 26] : [WALL[0], WALL[1] - 66];
        return (
          <g key={key}>
            <g
              className={classes.packet} data-stopped={!through || undefined}
              style={{ "--x0": `${x0}px`, "--y0": `${y0}px`, "--x1": `${WALL[0]}px`, "--y1": `${WALL[1]}px`, "--x2": `${x2}px`, "--y2": `${y2}px`, animationDuration: `${step * 2.2}ms` } as CSSProperties}
            >
              {e.atk ? <path d="M0 -10L10 0L0 10L-10 0Z" fill="#ff5c7a" stroke="#fff" strokeWidth={1.5} /> : <circle r={7} fill="#5cc8ff" stroke="#fff" strokeWidth={1.5} />}
            </g>
            {e.o !== "ok" && (
              <text className={classes.mark} data-late={through || undefined} x={mx} y={my}>{OUTCOME[e.o].icon}{e.dmg ? ` −${e.dmg}` : ""}</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

// ---------------------------------------------------------------- Protokoll

function LogRow({ e, i, children }: { e: FwEntry; i: number; children?: ReactNode }) {
  const { t } = useTranslation();
  const { place, need, attack, service, upgrade } = useTexts();
  const rule = e.r < 0 ? t("no rule matches") : t("rule {{n}}", { n: e.r + 1 });
  const result = {
    ok: t("allowed"), lost: t("wanted, but blocked"), down: t("device is down"), stop: t("blocked"),
    tech: e.by ? t("stopped by: {{name}}", { name: upgrade(e.by).name }) : "", hit: t("got through, −{{n}} condition", { n: e.dmg }),
  }[e.o];
  const end = (x: FwEnd) => <><span className={classes.mono}>{fwIpText(x.ip)}</span> <span className={classes.small}>({place(x.z)})</span></>;
  return (
    <div className={classes.row} data-o={e.o} data-entry={i}>
      <span aria-hidden>{OUTCOME[e.o].icon}</span>
      <span>
        {end(e.s)} → {end(e.d)} · <b>{service(e.p)}</b><br />
        <b className={e.atk ? classes.bad : undefined}>{e.atk ? attack(e.atk).name : need(e.need!).name}</b>{e.raid !== undefined ? ` (${t("Sabotage")})` : ""}: {result} ({rule})
      </span>
      {children}
    </div>
  );
}

/** Spielt den letzten Tag ab, sobald er neu ist; beim Öffnen des Fensters nicht */
function useReplay(view: View, over: boolean) {
  const still = useReducedMotion();
  const last = view.me?.last ?? [];
  const id = view.me?.sum?.day ?? 0;
  const [state, setState] = useState({ id, n: last.length, open: over && last.length > 0 });
  const [fast, setFast] = useState(false);
  const fresh = state.id !== id;
  const n = fresh ? 0 : state.n;
  const step = fast ? STEP_MS / 3 : STEP_MS;
  useEffect(() => {
    if (state.id !== id) {
      setState({ id, n: still ? last.length : 0, open: last.length > 0 });
      return;
    }
    if (n >= last.length) return;
    const timer = window.setTimeout(() => {
      playSound(OUTCOME[last[n].o].sound);
      setState((s) => ({ ...s, n: n + 1 }));
    }, step);
    return () => window.clearTimeout(timer);
  }, [id, n, state.id, still, step]); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    open: fresh ? last.length > 0 : state.open, shown: n, done: !fresh && n >= last.length, step, fast, setFast,
    skip: () => setState((s) => ({ ...s, n: last.length })), close: () => setState((s) => ({ ...s, open: false })), show: () => setState((s) => ({ ...s, open: true })),
  };
}

// ---------------------------------------------------------------- Regeln

const ADDRESS = "ip";
function EndSelect({ value, onChange, label, nets }: { value: string; onChange: (v: string) => void; label: string; nets: { name: string; net: string }[] }) {
  const { t } = useTranslation();
  const { place } = useTexts();
  const named = value in FW_PLACES;
  const address = (id: string) => (FW_ADDRESS[id] ? `${place(id)} · ${FW_ADDRESS[id]}` : place(id));
  return (
    <div>
      <select aria-label={label} value={named ? value : nets.some((n) => n.net === value) ? value : ADDRESS} onChange={(e) => onChange(e.currentTarget.value === ADDRESS ? "" : e.currentTarget.value)}>
        {["any", ...FW_ZONES].map((id) => <option key={id} value={id}>{address(id)}</option>)}
        <optgroup label={t("Single servers")}>{FW_HOSTS.map((id) => <option key={id} value={id}>{address(id)}</option>)}</optgroup>
        {nets.length > 0 && <optgroup label={t("Known addresses")}>{nets.map((n) => <option key={n.net} value={n.net}>{n.name} · {n.net}</option>)}</optgroup>}
        <option value={ADDRESS}>{t("Enter an address …")}</option>
      </select>
      {!named && !nets.some((n) => n.net === value) && (
        <input value={value} autoFocus={!value} maxLength={18} spellCheck={false} placeholder="203.0.113.0/24" aria-label={t("Address with mask")} aria-invalid={!fwParseNet(value)} onChange={(e) => onChange(e.currentTarget.value)} />
      )}
    </div>
  );
}

function RuleList({ rules, setRules, slots, nets }: { rules: Draft[]; setRules: (r: Draft[]) => void; slots: number; nets: { name: string; net: string }[] }) {
  const { t } = useTranslation();
  const { service } = useTexts();
  const change = (i: number, x: Partial<FwRule>) => setRules(rules.map((r, k) => (k === i ? { ...r, ...x, n: undefined } : r)));
  const swap = (i: number, j: number) => {
    const next = [...rules];
    [next[i], next[j]] = [next[j], next[i]];
    playSound("slide");
    setRules(next);
  };
  return (
    <div className={classes.box} data-rules>
      <Group justify="space-between" gap={6}>
        <Text size="sm" fw={700}>{t("Firewall rules")}</Text>
        <span className={rules.length >= slots ? `${classes.small} ${classes.warn}` : classes.small}>{t("{{n}} of {{max}} places used", { n: rules.length, max: slots })}</span>
      </Group>
      <span className={classes.small}>{t("Checked from top to bottom, the first matching rule counts. Replies are always let through.")}</span>
      {rules.map((r, i) => (
        <div key={r.id} className={classes.rule} data-rule={i}>
          <span title={r.n === undefined ? undefined : t("{{n}} hits on the last day", { n: r.n })}>{i + 1}</span>
          <select aria-label={t("Action")} value={r.a} data-allow={r.a === 1 || undefined} data-deny={r.a === 0 || undefined} onChange={(e) => change(i, { a: Number(e.currentTarget.value) as 0 | 1 })}>
            <option value={1}>{t("Allow")}</option>
            <option value={0}>{t("Block")}</option>
          </select>
          <EndSelect label={t("Source")} value={r.s} nets={nets} onChange={(s) => change(i, { s })} />
          <span className={classes.arrow} aria-hidden>→</span>
          <div className={classes.second}><EndSelect label={t("Destination")} value={r.d} nets={nets} onChange={(d) => change(i, { d })} /></div>
          <select aria-label={t("Service")} value={r.p} onChange={(e) => change(i, { p: e.currentTarget.value })}>
            <option value="any">{t("Any service")}</option>
            {Object.keys(FW_SERVICES).map((p) => <option key={p} value={p}>{service(p)}</option>)}
          </select>
          <div className={classes.tools}>
            <button type="button" className={classes.tool} disabled={!i} aria-label={t("Move up")} onClick={() => swap(i, i - 1)}><IconArrowUp size={15} /></button>
            <button type="button" className={classes.tool} disabled={i === rules.length - 1} aria-label={t("Move down")} onClick={() => swap(i, i + 1)}><IconArrowDown size={15} /></button>
            <button type="button" className={classes.tool} aria-label={t("Delete rule")} onClick={() => { playSound("take"); setRules(rules.filter((_, k) => k !== i)); }}><IconTrash size={15} /></button>
          </div>
        </div>
      ))}
      <div className={classes.rule}>
        <span>🔒</span>
        <span style={{ gridColumn: "2 / -1", textAlign: "left" }}>{t("Everything else is blocked.")}</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Brett

let nextId = 1;
const drafts = (rules: FwRule[], last: FwEntry[] = []): Draft[] => rules.map((r, i) => ({ ...r, id: nextId++, ...(last.length ? { n: last.filter((e) => e.r === i).length } : {}) }));

export function FirewallBoard({ view, game, seat, myTurn, busy, move, nameOf }: BoardProps & { view: View }) {
  const { t } = useTranslation();
  const { place, need, attack, upgrade, group, service } = useTexts();
  const over = game.status !== "running";
  const { me } = view;
  const mine = seat === null ? null : view.seats[seat];
  const replay = useReplay(view, over);
  const [rules, setRules] = useState(() => drafts(me?.rules ?? [], me?.last));
  const [raid, setRaid] = useState<string | null>(null);
  const room = useRef<HTMLDivElement>(null);
  const clean = rules.map(fwCleanRule);
  const valid = clean.every(Boolean);
  const text = JSON.stringify(clean);
  const sent = useRef(text);
  const day = useRef(view.day);
  useEffect(() => {
    if (day.current === view.day) return;
    day.current = view.day;
    const next = drafts(me?.rules ?? [], me?.last);
    sent.current = JSON.stringify(next.map(fwCleanRule));
    setRules(next);
    setRaid(null);
  }, [view.day, me]);
  // Entwurf merken, damit beim Schließen des Fensters nichts verloren geht
  const save = useRef(() => {});
  save.current = () => {
    if (!myTurn || busy || !valid || sent.current === text || rules.length > fwSlots(me!.up)) return;
    sent.current = text;
    move({ t: "draft", d: view.day, rules: clean });
  };
  useEffect(() => {
    if (sent.current === text) return;
    const timer = window.setTimeout(() => save.current(), 1200);
    return () => window.clearTimeout(timer);
  }, [text, busy]);
  const running = replay.open && !replay.done;
  useEffect(() => {
    if (replay.open) room.current?.scrollIntoView({ block: "start" });
  }, [replay.open]);

  const last = me?.last ?? [];
  const seen = last.slice(0, replay.shown);
  // Bis der Tag abgespielt ist, zeigt der Plan den Zustand Zug um Zug
  const hp = running && me?.sum ? (Object.fromEntries(FW_ASSETS.map((h) => [h, Math.max(0, me.sum!.hp[h] - seen.filter((e) => e.o === "hit" && fwTarget(e.atk!, e.d.z) === h).reduce((a, e) => a + e.dmg!, 0))])) as Hp) : mine?.hp ?? null;
  const down = running && me?.sum ? me.sum.down : mine?.down ?? [];
  const before = running ? me?.sum : null;
  const slots = me ? fwSlots(me.up) : 0;
  const canEdit = myTurn && !!me && !replay.open;
  const states = view.needs.map((n) => fwNeedState(clean.filter((r): r is FwRule => !!r), n));
  const blocked = states.filter((s) => s !== "ok").length;
  const add = (r: FwRule, top = false) => {
    if (rules.length >= slots) return;
    playSound("place");
    const x = { ...r, id: nextId++ };
    setRules(top ? [x, ...rules] : [...rules, x]);
  };
  const full = rules.length >= slots;
  const known = [
    ...view.needs.flatMap((n) => [n.s, n.d].filter((x) => !(x in FW_PLACES)).map((net) => ({ name: need(n.id).name, net }))),
    ...view.nets.flatMap((n) => (n.net ? [{ name: t("Attackers"), net: n.net }] : [])),
  ];
  const raids = view.mode === "raid" && view.seats.length > 1 ? fwRaids(view.day, view.days) : [];
  const raidCost = raid ? fwRaidPrice(raids.find((a) => a.id === raid)!) : 0;
  const others = view.seats.map((_, i) => i).filter((i) => i !== seat && !view.seats[i].out);
  const goal = seat === null ? undefined : others.find((i) => i > seat) ?? others[0];
  const sourceButton = (e: FwEntry) => e.atk && e.s.z === "inet" && canEdit && !full && !rules.some((r) => r.s === `${fwIpText(e.s.ip)}/32`) && (
    <button type="button" className={classes.link} onClick={() => add({ a: 0, s: `${fwIpText(e.s.ip)}/32`, d: "any", p: "any" }, true)}>{t("Block source")}</button>
  );
  const start = () => {
    playSound("go");
    sent.current = text;
    move({ t: "go", d: view.day, rules: clean, raid });
  };
  const upgradeButton = (id: FwUpgradeId) => {
    const price = fwUpgradePrice(me!.up, id);
    const { name, text: about } = upgrade(id);
    const level = fwLevel(me!.up, id);
    const stop = FW_UPGRADES[id].stop?.[Math.min(level, FW_UPGRADES[id].stop!.length - 1)];
    const helps = price !== null && view.warn.some((w) => fwAttack(w.id)?.by === id);
    return (
      <button key={id} type="button" className={classes.offer} data-upgrade={id} disabled={busy || price === null || price > me!.money - raidCost} onClick={() => { playSound("coin"); move({ t: "buy", d: view.day, id }); }}>
        <Text size="sm" fw={700} component="span" display="block">{FW_UPGRADES[id].icon} {name} {level}/{FW_UPGRADES[id].cost.length}{price === null ? " ✓" : <> · <span style={{ whiteSpace: "nowrap" }}>💰 {price}</span></>}</Text>
        {helps && <span className={`${classes.small} ${classes.warn}`}>🚨 {t("Helps against an attack today")}</span>}
        <span className={classes.small}>{about}{stop ? ` (${price === null ? t("{{n}} % chance", { n: stop }) : t("then {{n}} % chance", { n: stop })})` : ""}</span>
      </button>
    );
  };

  return (
    <div className={classes.room} ref={room} data-firewall data-phase={replay.open ? (replay.done ? "summary" : "replay") : "plan"}>
      <div className={classes.stack}>
        <div className={classes.top}>
          <div className={classes.box}>
            <div className={classes.small}>{t("Day")}</div>
            <div className={classes.big}>{replay.open ? me!.sum!.day : view.day}<span className={classes.small}> / {view.days}</span>{!replay.open && !over && view.big ? " ⚠️" : ""}</div>
          </div>
          {mine && me && (
            <>
              <div className={classes.box}>
                <div className={classes.small}>{t("Trust")}</div>
                <div className={classes.big}>{mine.trust - (before?.trust ?? 0)}</div>
                <div className={classes.bar} data-low={mine.trust - (before?.trust ?? 0) < 35 || undefined}><i style={{ width: `${mine.trust - (before?.trust ?? 0)}%` }} /></div>
              </div>
              <div className={classes.box}><div className={classes.small}>{t("Budget")}</div><div className={classes.big} data-money>{me.money - (before?.money ?? 0) - (replay.open ? 0 : raidCost)}<span className={classes.small}> {t("thousand €")}</span></div></div>
              <div className={classes.box}><div className={classes.small}>{t("Points")}</div><div className={classes.big}>{mine.score - (before?.score ?? 0)}</div></div>
            </>
          )}
        </div>
        {view.seats.length > 1 && !running && (
          <div className={classes.seats}><SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => view.seats[i].out ? `🚪 ${view.seats[i].score}` : `${view.seats[i].score} · ❤️ ${view.seats[i].trust}${view.seats[i].ready && !over ? " ✓" : ""}`} /></div>
        )}

        <div className={classes.cols}>
          <div className={`${classes.stack} ${replay.open ? "" : classes.brief}`}>
            <NetMap hp={hp} down={down} step={replay.step} flying={running ? seen.map((e, key) => ({ e, key })).slice(-3) : []} />
            {!replay.open && !over && mine && !mine.out && (
              <>
                <div className={classes.stack}>
                <div className={classes.box} data-warnings>
                  <Text size="sm" fw={700}>{view.big ? `⚠️ ${t("Major attack today")}` : t("Warnings for today")}</Text>
                  <div className={classes.list}>
                    {view.warn.map((w, i) => (
                      <div key={i} className={classes.item}>
                        <span aria-hidden>🚨</span>
                        <span><b>{attack(w.id).name}</b> <span className={classes.small}>{attack(w.id).text}{w.net ? <b> {t("From: {{net}}", { net: w.net })}</b> : null}</span></span>
                      </div>
                    ))}
                    {view.hidden > 0 && <div className={classes.item}><span aria-hidden>❔</span><span className={classes.small}>{t("Attacks nobody has reported yet: {{n}}", { n: view.hidden })}</span></div>}
                  </div>
                </div>
            {view.nets.length > 0 && (
              <div className={classes.box} data-nets>
                <Text size="sm" fw={700}>{t("Conspicuous addresses")}</Text>
                <span className={classes.small}>{t("Attackers come back from the same network. Find a mask that covers these addresses but none you need.")}</span>
                <div className={classes.list}>
                  {view.nets.map((n, i) => (
                    <div key={i} className={classes.item}>
                      <span aria-hidden>🕸️</span>
                      <span className={classes.mono}>{n.net && <><b>{n.net}</b><br /></>}{n.ips.map(fwIpText).join(", ")}</span>
                      {n.net && canEdit && !full && !rules.some((r) => r.s === n.net) && <button type="button" className={classes.link} onClick={() => add({ a: 0, s: n.net!, d: "any", p: "any" }, true)}>{t("Block")}</button>}
                    </div>
                  ))}
                </div>
              </div>
            )}
                </div>
                <div className={`${classes.box} ${classes.whole}`}>
                  <Text size="sm" fw={700}>{t("These connections have to work")}</Text>
                  <div className={classes.list}>
                    {view.needs.map((n, i) => (
                      <div key={n.id} className={classes.item} data-need={n.id} data-state={states[i]}>
                        <span role="img" aria-label={states[i] === "ok" ? t("allowed") : states[i] === "part" ? t("partly blocked") : t("blocked")}>{states[i] === "ok" ? "✅" : states[i] === "part" ? "🟠" : "⛔"}</span>
                        <span>
                          <b>{need(n.id).name}</b>{n.from === view.day && view.day > 1 ? <b className={classes.warn}> {t("New")}</b> : null}{" "}
                          <span className={classes.small}>
                            {need(n.id).text}{[n.s, n.d].filter((x) => !(x in FW_PLACES)).map((x) => <b key={x}> {t("Address: {{net}}", { net: x })}</b>)}
                            {n.to ? <b className={classes.warn}> {n.to === view.day ? t("Last day") : t("Until day {{n}}", { n: n.to })}</b> : null}
                          </span>
                        </span>
                        {view.level === "easy" && states[i] === "no" && canEdit && !full && <button type="button" className={classes.link} onClick={() => add({ a: 1, s: n.s, d: n.d, p: n.p })}>{t("Add rule")}</button>}
                      </div>
                    ))}
                    {view.ended.map((n) => (
                      <div key={n.id} className={classes.item}>
                        <span aria-hidden>⌛</span>
                        <span><b className={classes.warn}>{t("Expired: {{name}}", { name: need(n.id).name })}</b> <span className={classes.small}>{t("Delete the rule for {{net}}.", { net: [n.s, n.d].find((x) => !(x in FW_PLACES)) })}</span></span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className={classes.stack}>
            {replay.open ? (
              <>
                {replay.done && me?.sum && (
                  <div className={classes.box} role="status" data-summary>
                    <Text fw={700}>{me.sum.clean ? `🏅 ${t("Perfect day: everything wanted got through, no attack did.")}` : t("Day {{n}} is over", { n: me.sum.day })}</Text>
                    <Text size="sm">
                      🛡️ {t("Attacks stopped: {{n}}", { n: last.filter((e) => e.o === "stop" || e.o === "tech").length })} · 💥 {t("got through: {{n}}", { n: last.filter((e) => e.o === "hit").length })} · ⛔ {t("wanted, but blocked: {{n}}", { n: last.filter((e) => e.need && e.o !== "ok").length })}
                    </Text>
                    <Text size="sm">{t("Points")} +{me.sum.score} · {t("Budget")} +{me.sum.money} · {t("Trust")} {me.sum.trust >= 0 ? "+" : "−"}{Math.abs(me.sum.trust)}</Text>
                    {me.sum.extra && (["service", "insure", "cert"] as const).some((k) => me.sum!.extra![k] > 0) && (
                      <Text size="sm" data-extra>💰 {t("Included in the budget")}: {(["service", "insure", "cert"] as const).filter((k) => me.sum!.extra![k] > 0).map((k) => `${upgrade(k).name} +${me.sum!.extra![k]}`).join(" · ")}</Text>
                    )}
                    {FW_ASSETS.filter((h) => mine!.down.includes(h)).map((h) => <Text key={h} size="sm" className={classes.bad}>💤 {t("{{name}} is broken and is down for a day.", { name: place(h) })}</Text>)}
                  </div>
                )}
                <div className={classes.box}>
                  <Text size="sm" fw={700}>{t("Log")}</Text>
                  {/* Neueste oben, solange es läuft; danach zuerst, was schiefging */}
                  <div className={classes.log}>
                    {(running ? seen.map((e, i) => ({ e, i })).reverse() : last.map((e, i) => ({ e, i })).sort((a, b) => rank(a.e) - rank(b.e))).map(({ e, i }) => <LogRow key={i} e={e} i={i} />)}
                  </div>
                </div>
              </>
            ) : canEdit ? (
              <>
                <RuleList rules={rules} setRules={setRules} slots={slots} nets={known} />
                {!full && <Button size="xs" variant="light" color="indigo" leftSection={<IconPlus size={15} />} data-add onClick={() => add({ a: 1, s: "inet", d: "web", p: "https" })}>{t("New rule")}</Button>}
                <div className={classes.box}>
                  <Text size="sm" fw={700}>{t("Upgrades")}</Text>
                  {FW_UPGRADE_GROUPS.map((g) => (
                    <div key={g.id} className={classes.group} data-group={g.id}>
                      <span className={classes.small}>{group(g.id)}</span>
                      <div className={classes.shop}>{g.list.map(upgradeButton)}</div>
                    </div>
                  ))}
                </div>
                {raids.length > 0 && goal !== undefined && (
                  <div className={classes.box} data-raids>
                    <Text size="sm" fw={700}>{t("Sabotage")}</Text>
                    <span className={classes.small}>{t("Send {{name}} one extra attack. Every connection that gets through brings you 12 points.", { name: nameOf(goal) })}</span>
                    <div className={classes.shop}>
                      {raids.map((a) => (
                        <button key={a.id} type="button" className={classes.offer} aria-pressed={raid === a.id} disabled={raid !== a.id && fwRaidPrice(a) > me!.money} onClick={() => { playSound("key"); setRaid(raid === a.id ? null : a.id); }}>
                          <Text size="sm" fw={700} component="span">{attack(a.id).name} · 💰 {fwRaidPrice(a)}</Text>
                          <span className={classes.small}>{place(a.s)} → {place(a.d)}, {service(a.p)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {last.length > 0 && (
                  <details className={classes.box}>
                    <summary style={{ cursor: "pointer", fontSize: 14, fontWeight: 700 }}>{t("Log of the last day")}</summary>
                    <div className={classes.log}>{last.map((e, i) => ({ e, i })).sort((a, b) => rank(a.e) - rank(b.e)).map(({ e, i }) => <LogRow key={i} e={e} i={i}>{sourceButton(e)}</LogRow>)}</div>
                  </details>
                )}
              </>
            ) : (
              <div className={classes.box}>
                <Text size="sm">
                  {over ? t("The game is over") : !mine ? t("You are watching. The rules of the players stay secret.") : mine.out ? t("You have been dismissed. Your points still count, the others keep playing.") : t("Your rules are active. The day starts when everyone is ready.")}
                </Text>
              </div>
            )}
          </div>
        </div>
      </div>
      {(replay.open || canEdit) && (
        <div className={classes.dock}>
          {running ? (
            <>
              <span className={classes.small}>{replay.shown} / {last.length}</span>
              <Group gap={6}>
                <Button size="xs" variant="default" aria-pressed={replay.fast} onClick={() => replay.setFast(!replay.fast)}>{replay.fast ? t("Slower") : t("Faster")}</Button>
                <Button size="xs" variant="default" data-skip onClick={replay.skip}>{t("Skip")}</Button>
              </Group>
            </>
          ) : replay.open ? (
            <>
              <span />
              <Button size="sm" color="indigo" data-next onClick={replay.close}>{over || mine?.out ? t("Close log") : t("Continue to day {{n}}", { n: view.day })}</Button>
            </>
          ) : (
            <>
              <span className={`${classes.small} ${blocked || !valid ? classes.warn : ""}`}>{!valid ? t("One address is not valid.") : blocked ? t("Wanted connections not working yet: {{n}}", { n: blocked }) : t("All wanted connections work.")}</span>
              <Button size="sm" color="teal" disabled={!valid || rules.length > slots} loading={busy} data-start onClick={start}>{t("Start day {{n}}", { n: view.day })}</Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
/** Reihenfolge im Protokoll: erst Schäden, dann gesperrte Aufträge */
const rank = (e: FwEntry) => ({ hit: 0, lost: 1, down: 2, tech: 3, stop: 4, ok: 5 })[e.o];
