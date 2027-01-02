// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Datenwerk": oben Kennzahlen und Arbeitsfläche, darunter das ausgewählte Modul, dann Bauen, Aufträge, Forschung, Umzug und Erfolge.
import { ReactNode, useEffect, useRef, useState } from "react";
import { Alert, Button, Group, Progress, SegmentedControl, Select, Stack, Text } from "@mantine/core";
import { IconArrowsMaximize, IconBolt, IconCopy, IconLayoutGrid } from "@tabler/icons-react";
import { modals } from "@mantine/modals";
import { useTranslation } from "react-i18next";
import {
  dwAiNeed, dwArea, DW_AREA, dwAreaCost, dwAreaLevel, dwBonus, DwCable, dwCableError, dwChoices, dwCopyCost, dwCores, DW_FILES, dwFlow, DwFlow, dwFreeShift, DW_GOALS, dwGoalValue, dwHas, DW_KINDS, dwKey, dwLab, dwLabCost, dwLabOpen, DW_LABS, dwNextCore, dwNode, DW_PERKS,
  dwPowerCost, dwPrice, dwRate, dwRefund, DwResult, DwRun, dwSize, dwSpace, dwSpaceCost, DwStep, dwSupply, DW_JUMP, dwTo, dwUpgradeCost, dwUpgradeMax, dwValue, dwWatt,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { formatBig } from "../big-number";
import { playSound } from "../game-sound";
import { SeatChips } from "../parts";
import { SaveButton } from "../tycoon-saves";
import { useDataworks } from "../use-dataworks";
import { CanvasHandle, DataworksCanvas, DwPick } from "./dataworks-canvas";
import { FILES, fileOf, GOALS, keyIcons, KINDS, LABS, percent, PERKS, TAGS } from "./dataworks-names";
import classes from "./dataworks.module.css";

const CABLE_ERRORS = {
  port: "This connection does not work.",
  double: "This cable is already plugged in.",
  circle: "Files must not run in a circle.",
  many: "There is no room for more cables.",
};
function clockText(ms: number) {
  const s = Math.ceil(ms / 1000);
  const two = (n: number) => String(n).padStart(2, "0");
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}
type Act = (kind: DwStep[0], ...values: number[]) => boolean;
interface PanelProps {
  r: DwRun;
  can: boolean;
  act: Act;
  big: (n: number, small?: number) => string;
}

/** Nächster Hinweis für den Einstieg, danach leer */
function hint(r: DwRun, flow: DwFlow): string {
  if (flow.speed < 0.95) return "Not enough power, everything runs slower. Get more under Build.";
  if (r.moves) return "";
  if (!r.cables.length) return "Drag a cable from the right dot of the download to the left dot of the upload. Tapping both dots works too.";
  if (r.nodes.every((n) => n.level === 1)) return "Credits are coming in. Tap a module and upgrade it once you can afford it.";
  if (!r.nodes.some((n) => DW_KINDS[n.k].id === "lab")) return "Under Build you get a laboratory. Connect it to the download as well to gain knowledge.";
  if (!r.labs.length) return "Spend your knowledge under Research to unlock new modules and files.";
  return "";
}

export function DataworksBoard({ view, game, seat, myTurn, busy, move, nameOf, clockOffset }: BoardProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language ?? "en";
  const own = seat === null ? null : view.seats[seat];
  const [tab, setTab] = useState("build");
  const [pick, setOne] = useState<DwPick>(null);
  const [marked, setMarked] = useState<number[]>([]);
  const setPick = (p: DwPick) => {
    setOne(p);
    setMarked([]);
  };
  const mark = (ids: number[]) => {
    setOne(null);
    setMarked(ids);
  };
  const [news, setNews] = useState<{ id: number; text: string } | null>(null);
  const [greeting, setGreeting] = useState(true);
  /** Wessen Rechenzentrum zu sehen ist */
  const [watch, setWatch] = useState(seat ?? 0);
  const canvas = useRef<CanvasHandle>(null);
  const ids = useRef(0);
  const big = (n: number, small = 0) => formatBig(n, lang, small);
  const tell = (text: string) => setNews({ id: ++ids.current, text });
  const goalText = (i: number) => t(GOALS[DW_GOALS[i][0]], { n: big(DW_GOALS[i][1]) });

  const onResult = (res: DwResult) => {
    if (!res.goals.length) return;
    playSound("good");
    tell(`🏅 ${res.goals.map(goalText).join(", ")}`);
  };
  const c = useDataworks({ view, own, busy, active: myTurn, others: game.seats.length > 1, clockOffset, send: move, onResult });
  useEffect(() => {
    if (!news) return;
    const timer = window.setTimeout(() => setNews(null), 5000);
    return () => clearTimeout(timer);
  }, [news]);
  // Beim Zuschauen läuft die Anzeige einmal pro Sekunde weiter
  const [, tick] = useState(0);
  useEffect(() => {
    if (myTurn || game.status !== "running") return;
    const timer = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(timer);
  }, [myTurn, game.status]);

  const live = (i: number): DwRun => {
    if (i === seat && c.run) return c.run;
    const { run, done } = view.seats[i];
    const r = { ...run };
    if (!done) dwTo(r, Math.min(c.now, view.limit && r.start ? r.start + view.limit : Infinity));
    return r;
  };
  const r = live(watch);
  const mine = watch === seat;
  const can = mine && myTurn && !c.over;
  const flow = dwFlow(r);
  const act: Act = (kind, ...values) => {
    const ok = c.act(kind, ...values);
    playSound(ok ? (kind === "v" ? "stick" : kind === "c" ? "clack" : kind === "r" || kind === "t" || kind === "k" ? "powerup" : "coin") : "error");
    return ok;
  };
  const connect = (cable: DwCable) => {
    const error = dwCableError(r, cable);
    if (error) {
      playSound("error");
      tell(t(CABLE_ERRORS[error]));
    } else act("c", ...cable);
  };
  const remove = (p: NonNullable<DwPick>) => {
    if ("cable" in p ? act("x", ...p.cable) : act("d", p.node)) setPick(null);
  };
  /** full = mit Ausbau; ohne Angabe, wenn das Geld dafür reicht */
  const copy = (ids: number[], full = r.credits >= dwCopyCost(r, ids, true)) => {
    const way = dwFreeShift(r, ids);
    const error = r.nodes.length + ids.length > dwSpace(r) ? "There are not enough places. Get more under Build."
      : !way ? "There is not enough free room here. Enlarge the building area under Build."
      : r.credits < dwCopyCost(r, ids, full) ? "You do not have enough credits for this copy." : "";
    if (error) {
      playSound("error");
      return tell(t(error));
    }
    if (!act("y", full ? 1 : 0, ...way!, ...ids)) return;
    // r ist der Stand vor dem Kopieren, neue Module zählen ab r.next
    const twins = ids.map((_, i) => r.next + i);
    if (ids.length === 1) setPick({ node: twins[0] });
    else mark(twins);
    canvas.current?.show(r.nodes.filter((n) => ids.includes(n.id)).map((n) => ({ ...n, x: n.x + way![0], y: n.y + way![1] })));
    tell(t(full ? "Copied with upgrades" : "Copied without upgrades"));
  };
  const group = marked.filter((id) => dwNode(r, id));
  const picked = pick && "node" in pick ? dwNode(r, pick.node) : null;
  const cable = pick && "cable" in pick ? r.cables.findIndex((x) => x.every((v, i) => v === pick.cable[i])) : -1;
  const ready = r.jobs.filter((j) => j.got >= j.need).length;
  const cores = r.cores - r.spent;
  const help = can ? hint(r, flow) : "";

  return (
    <Stack gap="xs">
      {game.seats.length > 1 && (
        <>
          <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => `${big(live(i).total)}${view.seats[i].done ? (view.seats[i].time !== null ? ` ✓ ${clockText(view.seats[i].time)}` : " ✓") : ""}`} />
          <Select
            size="xs" label={t("Data center shown")} allowDeselect={false} comboboxProps={{ zIndex: 500 }} value={String(watch)}
            onChange={(v) => { setWatch(Number(v)); setPick(null); }} data={game.seats.map((_, i) => ({ value: String(i), label: nameOf(i) }))}
          />
        </>
      )}
      {greeting && c.away > 0 && (
        <Alert color="green" p="xs" withCloseButton onClose={() => setGreeting(false)} closeButtonLabel={t("Close")}>
          {t("While you were away your data center earned {{n}} credits.", { n: big(c.away) })}
        </Alert>
      )}
      <div className={classes.stats}>
        <div data-credits={r.credits}><Text size="xs" c="dimmed">{t("Credits")}</Text><b>{big(r.credits)}</b><Text size="xs">{t("{{n}} per second", { n: big(dwRate(r), 1) })}</Text></div>
        <div data-know={r.know}><Text size="xs" c="dimmed">{t("Knowledge")}</Text><b>{big(r.know)}</b><Text size="xs">{t("{{n}} per second", { n: big(flow.know, 1) })}</Text></div>
        <div data-low={flow.speed < 1 || undefined}><Text size="xs" c="dimmed">{t("Electricity")}</Text><b>{big(flow.used)} / {big(flow.supply)} W</b><Text size="xs">{flow.speed < 1 ? t("Speed {{n}} %", { n: Math.floor(flow.speed * 100) }) : t("enough")}</Text></div>
        <div>
          <Text size="xs" c="dimmed">{view.limit ? t("Time left") : view.goal ? t("Goal") : t("Bonus")}</Text>
          <b>{view.limit ? (mine && c.left !== null ? clockText(c.left) : "–") : view.goal ? `${Math.floor(Math.min(100, (r.total / view.goal) * 100))} %` : `× ${big(dwBonus(r), 2)}`}</b>
          <Text size="xs">{t("{{n}} credits earned", { n: big(r.total) })}</Text>
        </div>
      </div>

      <DataworksCanvas
        key={watch} ref={canvas} r={r} flow={flow} can={can} pick={pick} onPick={setPick} marked={marked} onMark={mark} onCopy={(ids) => copy(ids)} big={big} onConnect={connect} onRemove={remove}
        onMove={(ids, dx, dy) => act("v", dx, dy, ...ids)}
      />
      <Text size="sm" fw={600} mih={22} ta="center" aria-live="polite">{news?.text ?? (help && `💡 ${t(help)}`)}</Text>

      {picked && <NodePanel r={r} flow={flow} id={picked.id} can={can} act={act} big={big} onRemove={() => remove({ node: picked.id })} copy={<CopyButtons r={r} can={can} big={big} ids={[picked.id]} onCopy={copy} />} />}
      {group.length > 0 && (
        <div className={classes.pick} data-panel="group">
          <Stack gap={6}>
            <div>
              <Text size="sm" fw={700}>{t("{{n}} modules", { n: group.length })}</Text>
              <Text size="xs" c="dimmed">{t("Copies keep the file type and the cables between the modules.")}</Text>
            </div>
            <CopyButtons r={r} can={can} big={big} ids={group} onCopy={copy} />
          </Stack>
        </div>
      )}
      {cable >= 0 && (
        <div className={classes.pick}>
          <Group justify="space-between">
            <div>
              <Text size="sm" fw={600}>{t("Cable")}</Text>
              <Text size="xs">{flow.cables[cable].wrong ? t("The files on this cable do not fit here.") : flow.cables[cable].mb > 0 ? <>{flow.cables[cable].mix.length > 1 ? flow.cables[cable].mix.map(([file, share]) => `${FILES[DW_FILES[file].id].icon} ${t(FILES[DW_FILES[file].id].name)} ${percent(share)}`).join(", ") : <>{keyIcons(flow.cables[cable].key)} {t(fileOf(flow.cables[cable].key).name)}</>} · {big(flow.cables[cable].mb, 1)} MB/s · {t("{{n}} files per second", { n: big(flow.cables[cable].files, 2) })}</> : t("Nothing is running here.")}</Text>
            </div>
            <Button size="xs" color="red" variant="light" disabled={!can} onClick={() => remove({ cable: r.cables[cable] })}>{t("Unplug")}</Button>
          </Group>
        </div>
      )}

      <Group justify="space-between" gap="xs">
        <SegmentedControl
          size="xs" value={tab} onChange={(x) => setTab(String(x))} style={{ flex: "1 1 320px" }} fullWidth
          data={[
            { value: "build", label: t("Build") }, { value: "jobs", label: `${t("Orders")}${ready ? ` (${ready})` : ""}` }, { value: "labs", label: t("Research") },
            { value: "move", label: `${t("Relocate")}${cores ? ` (${big(cores)})` : ""}` }, { value: "goals", label: t("Goals") },
          ]}
        />
        {can && r.start > 0 && (
          <SaveButton
            id={game.id} game="dataworks" suggestion={t("Data center {{n}}", { n: r.moves + 1 })} onOpen={c.sync}
            hint={t("You can continue the saved data center from the friends menu or in any chat: Play a game. It stands still until then and stays even if the chat is deleted. While you play, it is also saved automatically every 10 minutes.")}
          />
        )}
      </Group>
      {tab === "build" && <Build r={r} can={can} act={act} big={big} place={() => canvas.current?.free() ?? [600, 400]} onBuilt={() => setPick({ node: r.next })} />}
      {tab === "jobs" && <Jobs r={r} can={can} act={act} big={big} now={c.now} />}
      {tab === "labs" && <Labs r={r} can={can} act={act} big={big} />}
      {tab === "move" && <Move r={r} can={can} act={act} big={big} />}
      {tab === "goals" && (
        <Stack gap="xs">
          <Text size="xs" c="dimmed">{t("{{n}} of {{max}} goals reached, each gives 1 % more credits", { n: r.goals.length, max: DW_GOALS.length })}</Text>
          <div className={classes.goals}>
            {DW_GOALS.map(([kind, n], i) => (
              <div key={`${kind}${n}`} data-on={r.goals.includes(i) || undefined}>
                {r.goals.includes(i) ? "🏅 " : ""}{goalText(i)}
                {!r.goals.includes(i) && <Progress mt={3} size={3} value={Math.min(100, (dwGoalValue(r, kind) / n) * 100)} aria-hidden />}
              </div>
            ))}
          </div>
        </Stack>
      )}
    </Stack>
  );
}

function CopyButtons({ r, can, big, ids, onCopy }: Omit<PanelProps, "act"> & { ids: number[]; onCopy: (ids: number[], full: boolean) => void }) {
  const { t } = useTranslation();
  const [bare, full] = [dwCopyCost(r, ids, false), dwCopyCost(r, ids, true)];
  const button = (cost: number, all: boolean, label: string) => (
    <Button size="xs" variant="light" leftSection={<IconCopy size={14} />} disabled={!can || r.credits < cost} onClick={() => onCopy(ids, all)}>{label} · {big(cost)}</Button>
  );
  return (
    <Group gap={6}>
      {full > bare && button(full, true, t("Copy with upgrades"))}
      {button(bare, false, full > bare ? t("Copy without upgrades") : t("Copy"))}
    </Group>
  );
}

function NodePanel({ r, flow, id, can, act, big, onRemove, copy }: PanelProps & { flow: DwFlow; id: number; onRemove: () => void; copy: ReactNode }) {
  const { t } = useTranslation();
  const node = dwNode(r, id)!;
  const kind = DW_KINDS[node.k];
  const look = KINDS[kind.id];
  const f = flow.nodes[id];
  const choices = dwChoices(r, node.k);
  const most = dwUpgradeMax(r, node);
  const jump = DW_JUMP - (node.level % DW_JUMP);
  const states = {
    ok: "Has room for more files.",
    none: kind.outs && !r.cables.some((x) => x[0] === id) ? "The output is not connected." : "No files arrive here.",
    wrong: "The files on one of the cables do not fit here.",
    full: "Fully loaded: an upgrade here lets more through.",
    wait: "Is waiting: the next module cannot take more.",
  };
  const up = (n: number, label: string) => (
    <Button key={label} size="xs" disabled={!can || n < 1 || r.credits < dwUpgradeCost(r, node, n)} onClick={() => act("u", id, n)} aria-label={`${t("Upgrade module")} ${label}: ${big(dwUpgradeCost(r, node, Math.max(1, n)))}`}>
      {label} · {big(dwUpgradeCost(r, node, Math.max(1, n)))}
    </Button>
  );
  return (
    <div className={classes.pick} data-panel={kind.id}>
      <Stack gap={6}>
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <div>
            <Text size="sm" fw={700}>{t(look.name)} · {t("Level {{n}}", { n: node.level })}</Text>
            <Text size="xs" c="dimmed">{t(look.about)}</Text>
          </div>
          <Button size="compact-xs" color="red" variant="subtle" disabled={!can} onClick={onRemove} style={{ flexShrink: 0 }}>{t("Remove (+{{n}})", { n: big(dwRefund(r, node)) })}</Button>
        </Group>
        <Text size="xs">{big(f.use, 1)} / {big(f.cap, 1)} MB/s · {big(dwWatt(r, node.k, node.level))} W · {t(states[f.state])}</Text>
        {choices.length > 0 && (
          <Group gap={6}>
            {choices.map((i) => {
              const file = DW_FILES[i];
              return (
                <Button key={file.id} size="compact-sm" variant={node.set === i ? "filled" : "default"} disabled={!can} onClick={() => node.set !== i && act("s", id, i)}>
                  {file.parts ? `${file.parts.map((p) => FILES[DW_FILES[p].id].icon).join(" + ")} → ` : ""}{FILES[file.id].icon} {t(FILES[file.id].name)}
                </Button>
              );
            })}
          </Group>
        )}
        {choices.length > 0 && <Text size="xs" c="dimmed">{t("{{size}} MB and {{value}} credits per file", { size: big(dwSize(r, dwKey(node.set, 0)), 1), value: big(dwValue(r, dwKey(node.set, 0)), 1) })}</Text>}
        <Group gap={6}>
          {up(1, "+1")}
          {up(jump, `+${jump}`)}
          {most > 1 && most !== jump && up(most, `+${most} (${t("Maximum")})`)}
        </Group>
        <Text size="xs" c="dimmed">{t("At level {{n}} the speed doubles.", { n: node.level + jump })}</Text>
        {copy}
      </Stack>
    </div>
  );
}

function Row({ badge, title, text, children, id }: { badge?: ReactNode; title: ReactNode; text: ReactNode; children?: ReactNode; id?: string }) {
  return (
    <div className={classes.row} data-row={id}>
      {badge}
      <div><Text size="sm" fw={600} lh={1.25}>{title}</Text><Text size="xs" c="dimmed" component="div">{text}</Text></div>
      {children}
    </div>
  );
}

function Build({ r, can, act, big, place, onBuilt }: PanelProps & { place: () => [number, number]; onBuilt: () => void }) {
  const { t } = useTranslation();
  const space = dwSpaceCost(r);
  const area = dwAreaCost(r);
  const fields = (level: number) => {
    const { w, h } = dwArea(r, level);
    return `${w / DW_AREA.grid} × ${h / DW_AREA.grid}`;
  };
  const full = r.nodes.length >= dwSpace(r);
  const known = DW_KINDS.map((k, i) => [k, i] as const).filter(([k]) => dwLab(r, k.know));
  return (
    <Stack gap="xs">
      <div className={classes.list}>
        <Row id="power" badge={<span className={classes.badge} style={{ background: "#f59f00" }}><IconBolt size={20} /></span>} title={t("Power connection")} text={t("From {{a}} W to {{b}} W", { a: big(dwSupply(r)), b: big(dwSupply(r, r.power + 1)) })}>
          <Button size="xs" disabled={!can || r.credits < dwPowerCost(r)} onClick={() => act("p")}>{big(dwPowerCost(r))}</Button>
        </Row>
        <Row id="space" badge={<span className={classes.badge} style={{ background: "#868e96" }}><IconLayoutGrid size={20} /></span>} title={t("Places")} text={t("{{n}} of {{max}} places used", { n: r.nodes.length, max: dwSpace(r) })}>
          {space !== null && <Button size="xs" disabled={!can || r.credits < space} onClick={() => act("w")}>+2 · {big(space)}</Button>}
        </Row>
        <Row
          id="area" badge={<span className={classes.badge} style={{ background: "#a31515" }}><IconArrowsMaximize size={20} /></span>} title={t("Building area")}
          text={area === null ? t("{{a}} fields, it cannot get any bigger", { a: fields(dwAreaLevel(r)) }) : t("From {{a}} to {{b}} fields", { a: fields(dwAreaLevel(r)), b: fields(dwAreaLevel(r) + 1) })}
        >
          {area !== null && <Button size="xs" disabled={!can || r.credits < area} onClick={() => act("f")} aria-label={t("Enlarge the building area for {{cost}} credits", { cost: big(area) })}>{big(area)}</Button>}
        </Row>
      </div>
      {full && <Text size="xs" c="orange">{t("All places are used. Get more space or remove a module.")}</Text>}
      <div className={classes.list}>
        {known.map(([k, i]) => {
          const look = KINDS[k.id];
          const cost = dwPrice(r, i);
          return (
            <Row key={k.id} id={k.id} badge={<span className={classes.badge} style={{ background: look.color }}><look.icon size={20} /></span>} title={t(look.name)} text={t(look.about)}>
              <Button size="xs" disabled={!can || full || r.credits < cost} onClick={() => act("a", i, ...place()) && onBuilt()} aria-label={t("Build {{name}} for {{cost}} credits", { name: t(look.name), cost: big(cost) })}>{big(cost)}</Button>
            </Row>
          );
        })}
      </div>
      {known.length < DW_KINDS.length && <Text size="xs" c="dimmed">{t("Research unlocks {{n}} more modules.", { n: DW_KINDS.length - known.length })}</Text>}
    </Stack>
  );
}

function Jobs({ r, can, act, big, now }: PanelProps & { now: number }) {
  const { t } = useTranslation();
  const wait = Math.max(0, Math.ceil((r.swap - now) / 1000));
  return (
    <Stack gap="xs">
      <Text size="xs" c="dimmed">{t("Upload the requested files. More symbols than requested do no harm, infected files do not count.")}</Text>
      {!r.jobs.length && <Text size="sm">{t("The first orders come once you plug in a cable.")}</Text>}
      <div className={classes.list}>
        {r.jobs.map((j, i) => {
          const done = j.got >= j.need;
          const reward = j.reward * (dwHas(r, "clerk") ? 1.5 : 1);
          return (
            <Row
              key={i} id={`job${i}`} title={<>{keyIcons(dwKey(j.file, j.tags))} {big(j.need)} × {t(FILES[DW_FILES[j.file].id].name)}</>}
              text={<>
                {TAGS.filter(([tag]) => j.tags & tag).map(([, , name]) => t(name)).join(", ") || t("no special wishes")}<br />
                {t("Reward")}: {j.pay === "know" ? `🧪 ${t("{{n}} knowledge", { n: big(reward) })}` : `💰 ${t("{{n}} credits", { n: big(reward) })}`}
                <Progress mt={4} size="sm" color={done ? "green" : "blue"} value={(j.got / j.need) * 100} aria-label={t("Progress")} />
                {big(j.got)} / {big(j.need)}
              </>}
            >
              {done ? <Button size="xs" color="green" disabled={!can} onClick={() => act("o", i)}>{t("Settle")}</Button> : <Button size="xs" variant="default" disabled={!can || wait > 0} onClick={() => act("n", i)}>{wait ? `${wait} s` : t("Swap")}</Button>}
            </Row>
          );
        })}
      </div>
      <Text size="xs" c="dimmed">{t("Orders completed")}: {big(r.done)}</Text>
    </Stack>
  );
}

function Labs({ r, can, act, big }: PanelProps) {
  const { t } = useTranslation();
  const rest = DW_LABS.map((_, i) => i).filter((i) => !r.labs.includes(i));
  const open = rest.filter((i) => dwLabOpen(r, i));
  // Was bezahlbar oder bald dran ist, dazu die nächsten vier
  const near = open.filter((i, k) => k < 4 || dwLabCost(r, i) <= r.know * 3);
  const need = dwAiNeed(r);
  return (
    <Stack gap="xs">
      {(r.ai > 0 || dwLab(r, "train")) && (
        <Row
          id="ai" badge={<span className={classes.badge} style={{ background: KINDS.train.color }}><KINDS.train.icon size={20} /></span>} title={`${t("AI level {{n}}", { n: r.ai })} (+${big((1.25 ** r.ai - 1) * 100)} %)`}
          text={<>{t("Training data")}: {big(r.data)} / {big(need)}<Progress mt={4} size="sm" color="orange" value={Math.min(100, (r.data / need) * 100)} aria-label={t("Training data")} /></>}
        >
          <Button size="xs" color="orange" disabled={!can || r.data < need} onClick={() => act("t")}>{t("Next level")}</Button>
        </Row>
      )}
      <Text size="xs" c="dimmed">{t("{{n}} of {{max}} research projects finished. They are kept when moving.", { n: r.labs.length, max: DW_LABS.length })}</Text>
      <div className={classes.list}>
        {near.map((i) => {
          const [name, effect] = LABS[DW_LABS[i].id];
          return (
            <Row key={i} id={DW_LABS[i].id} title={t(name)} text={t(effect)}>
              <Button size="xs" color="violet" disabled={!can || r.know < dwLabCost(r, i)} onClick={() => act("r", i)} aria-label={`${t("Research {{name}}", { name: t(name) })} · ${big(dwLabCost(r, i))}`}>🧪 {big(dwLabCost(r, i))}</Button>
            </Row>
          );
        })}
      </div>
      {rest.length > near.length && <Text size="xs" c="dimmed">{t("{{n}} more projects follow later.", { n: rest.length - near.length })}</Text>}
      {r.labs.length > 0 && <div className={classes.goals}>{r.labs.map((i) => <div key={i} data-on><b>✓ {t(LABS[DW_LABS[i].id][0])}</b><br />{t(LABS[DW_LABS[i].id][1])}</div>)}</div>}
    </Stack>
  );
}

function Move({ r, can, act, big }: PanelProps) {
  const { t } = useTranslation();
  const more = dwCores(r);
  const free = r.cores - r.spent;
  const ask = () =>
    modals.openConfirmModal({
      title: t("Move to a new data center?"),
      children: <Text size="sm">{t("Credits, knowledge, module levels, media library and AI levels start over, and half of the power connection stays. Modules, cables, research, space and goals are kept. You get {{n}} computing cores, each gives 10 % more credits for good.", { n: big(more) })}</Text>,
      labels: { confirm: t("Relocate"), cancel: t("Cancel") },
      zIndex: 450,
      onConfirm: () => act("g"),
    });
  return (
    <Stack gap="xs">
      <Row id="move" title={t("Move to a new data center")} text={<>
        {t("Start over with the same setup and get computing cores for all credits you have ever earned. Each core gives 10 % more credits for good.")}<br />
        {t("Computing cores")}: <b>{big(r.cores)}</b> · {t("free")}: <b>{big(free)}</b>
      </>}>
        <Button size="xs" disabled={!can || !more} onClick={ask}>{more ? t("Move (+{{n}} cores)", { n: big(more) }) : t("Next core at {{n}} credits", { n: big(dwNextCore(r)) })}</Button>
      </Row>
      <div className={classes.list}>
        {DW_PERKS.map((p, i) => (
          <Row key={p.id} id={p.id} title={t(PERKS[p.id][0])} text={t(PERKS[p.id][1])}>
            {r.perks.includes(i) ? <Text size="lg" c="green" fw={700} aria-label={t("Active")}>✓</Text> : <Button size="xs" color="violet" disabled={!can || free < p.cost} onClick={() => act("k", i)}>{t("Cores")}: {big(p.cost)}</Button>}
          </Row>
        ))}
      </div>
    </Stack>
  );
}
