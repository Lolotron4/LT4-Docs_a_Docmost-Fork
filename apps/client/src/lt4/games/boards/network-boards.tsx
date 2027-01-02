// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Lernspiele für Netzwerktechnik: Subnetz-Rennen und Port-Alarm.
import { useEffect, useRef, useState } from "react";
import { Badge, Button, Group, Paper, Stack, Text, TextInput } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { advancePorts, answerPort, portExpiry, portLife, PortRun, portsOpen, portTask } from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { isTyping } from "../use-directions";
import { formatClock, SeatChips, useNow } from "../parts";
import { StartScreen } from "./arcade-boards";
import { playSound, useSoundOn } from "../game-sound";
import classes from "../games.module.css";

// ------------------------------------------------------------- Subnetz-Rennen

const FIELD_NAMES: Record<string, string> = {
  network: "Network address", broadcast: "Broadcast address", first: "First usable host", last: "Last usable host", hosts: "Usable hosts", mask: "Subnet mask", prefix: "Prefix length",
};
interface Task { kind: string; ip: string; prefix: number; n: number; k: number; ask: string[] }
function useTaskText() {
  const { t } = useTranslation();
  return {
    question: (x: Task) =>
      x.kind === "split" ? t("Split {{net}} into {{n}} networks of equal size.", { net: `${x.ip}/${x.prefix}`, n: x.n })
        : x.kind === "fit" ? t("A network should hold {{n}} devices. Take the smallest one that fits.", { n: x.n })
          : t("Which network does {{ip}} belong to?", { ip: `${x.ip}/${x.prefix}` }),
    label: (x: Task, f: string) => (f === "subnet" ? t("Address of network no. {{k}}", { k: x.k }) : x.kind === "split" && f === "prefix" ? t("New prefix length") : t(FIELD_NAMES[f])),
  };
}
export function SubnetsBoard(p: BoardProps) {
  const { view, game, seat, myTurn, busy, move, nameOf, clockOffset } = p;
  const { t } = useTranslation();
  const text = useTaskText();
  const me = seat === null ? null : view.seats[seat];
  const now = useNow(myTurn && me?.start !== null, clockOffset, 500);
  const finished = !myTurn && view.solutions.length > 0;
  return (
    <Stack gap="sm">
      {game.seats.length > 1 && (
        <SeatChips
          game={game} turn={null} nameOf={nameOf}
          info={(i) => { const s = view.seats[i]; return s.done === null ? `${s.at}/${view.count}` : s.done < 0 ? t("out") : `✓ ${formatClock(s.done)}`; }}
        />
      )}
      {myTurn && me.start === null ? (
        <StartScreen busy={busy} onStart={() => move({ t: "start" })}>
          {t("{{n}} tasks about subnets. Your time starts when you press the button. A wrong check costs {{m}} seconds.", { n: view.count, m: view.costs.wrong })}
        </StartScreen>
      ) : myTurn ? (
        <>
          <Group justify="center" gap="md">
            {view.count > 1 && <Badge size="lg" variant="light">{t("Task {{n}} of {{m}}", { n: me.at + 1, m: view.count })}</Badge>}
            <Badge size="lg" variant="light">{formatClock(now - me.start + me.penalty)}</Badge>
            {me.penalty > 0 && <Badge size="lg" variant="light" color="red">+{me.penalty / 1000} s</Badge>}
          </Group>
          <SubnetForm key={me.at} {...p} task={view.tasks[me.at]} />
        </>
      ) : null}
      {(finished || view.solutions.length > 0) && (
        <Stack gap={6} maw={560} mx="auto" w="100%">
          <Text size="sm" fw={600}>{t("Solutions")}</Text>
          {view.solutions.map((s: Record<string, string>, i: number) => (
            <Paper key={i} withBorder p="xs" radius="md">
              <Text size="sm" fw={600}>{i + 1}. {text.question(view.tasks[i])}</Text>
              <Text size="sm">{view.tasks[i].ask.map((f: string) => `${text.label(view.tasks[i], f)}: ${f === "prefix" ? "/" : ""}${s[f]}`).join(" · ")}</Text>
            </Paper>
          )).reverse()}
        </Stack>
      )}
    </Stack>
  );
}
function SubnetForm({ view, seat, busy, move, task }: BoardProps & { task: Task }) {
  const { t } = useTranslation();
  const text = useTaskText();
  const [a, setA] = useState<Record<string, string>>({});
  const [changed, setChanged] = useState<Set<string>>(new Set());
  const me = view.seats[seat!];
  const wrong = (f: string) => me.wrong.includes(f) && !changed.has(f);
  const ready = task.ask.every((f) => a[f]?.trim());
  const checked = me.wrong.length > 0;
  useSoundOn(me.wrong, (n) => n.length > 0 && "error");
  return (
    <Paper withBorder p="md" radius="md" maw={560} mx="auto" w="100%">
      <form onSubmit={(e) => { e.preventDefault(); if (!ready || busy) return; setChanged(new Set()); move({ t: "check", at: me.at, a }); }}>
        <Stack gap="sm">
          <Text fw={700} size="lg" ta="center">{text.question(task)}</Text>
          <div className={classes.subnetFields}>
            {task.ask.map((f, i) => (
              <TextInput
                key={f} label={text.label(task, f)} value={a[f] ?? ""} data-field={f} maxLength={40} autoComplete="off" spellCheck={false} data-autofocus={i === 0 || undefined} autoFocus={i === 0}
                inputMode={f === "hosts" || f === "prefix" ? "numeric" : "decimal"} placeholder={f === "hosts" ? "0" : f === "prefix" ? "/" : "0.0.0.0"} error={wrong(f)}
                rightSection={checked && !me.wrong.includes(f) && !changed.has(f) ? <Text c="green" fw={700} aria-label={t("Correct")}>✓</Text> : undefined}
                // Handytastaturen haben teils nur ein Komma
                onChange={(e) => { const v = e.currentTarget.value.replace(/,/g, "."); setA((x) => ({ ...x, [f]: v })); setChanged((x) => new Set(x).add(f)); }}
              />
            ))}
          </div>
          {checked && !changed.size && <Text size="sm" c="red" ta="center" aria-live="polite">{t("The marked answers are not right yet.")}</Text>}
          <Group justify="center">
            <Button type="submit" loading={busy} disabled={!ready}>{t("Check")}</Button>
            {checked && <Button variant="subtle" color="gray" disabled={busy} onClick={() => move({ t: "reveal", at: me.at })}>{t("Show the solution (+{{n}} s)", { n: view.costs.reveal })}</Button>}
          </Group>
        </Stack>
      </form>
    </Paper>
  );
}

// ------------------------------------------------------------- Port-Alarm

export function PortsBoard(p: BoardProps) {
  const { view, game, seat, myTurn, busy, move, nameOf } = p;
  const { t } = useTranslation();
  const run: PortRun | null = seat === null ? null : view.runs[seat];
  return (
    <Stack gap="xs">
      {game.seats.length > 1 && <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => `${view.runs[i]?.score ?? 0} · ♥ ${view.runs[i]?.lives ?? view.lives}${view.done[i] ? " ✓" : ""}`} />}
      {myTurn && !run ? (
        <StartScreen busy={busy} onStart={() => move({ t: "start" })}>
          {view.mode === "type" ? t("Type the port of an arriving service and press Enter before the packet reaches the server.") : t("Choose the right port for each arriving service before the packet reaches the server.")}
        </StartScreen>
      ) : myTurn ? (
        <PortPlay {...p} />
      ) : run ? (
        <>
          <Text ta="center" fw={700}>{t("{{n}} points, {{m}} tasks solved", { n: run.score, m: run.solved })}</Text>
          {view.missed.length > 0 && (
            <Stack gap={4} align="center">
              <Text size="sm" fw={600}>{t("To remember")}</Text>
              <Group gap="xs" justify="center">
                {[...new Map(view.missed.map((x: { name: string; port: number }) => [x.name, x.port])).entries()].map(([name, port]) => <Badge key={String(name)} size="lg" variant="light" tt="none">{String(name)} = {String(port)}</Badge>)}
              </Group>
            </Stack>
          )}
        </>
      ) : null}
    </Stack>
  );
}
function PortPlay({ view, seat, move, clockOffset }: BoardProps) {
  const { t } = useTranslation();
  const now = useNow(true, clockOffset, 80);
  const { seed, mode, level } = view;
  const sent = useRef<Map<number, { port: number; at: number }>>(new Map());
  const [run, setRun] = useState<PortRun>(view.runs[seat!]);
  const [chosen, setChosen] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  // Neuer Stand vom Server: noch nicht bestätigte eigene Antworten wieder anwenden
  useEffect(() => {
    const r: PortRun = structuredClone(view.runs[seat!]);
    for (const [n, a] of sent.current) if (n >= r.base && !r.gone.includes(n)) answerPort(r, n, a.port, a.at, seed, mode, level);
    setRun(r);
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown: PortRun = structuredClone(run);
  advancePorts(shown, now, mode, level);
  const open = shown.end === null ? portsOpen(shown, now, mode, level) : [];
  const current = chosen !== null && open.includes(chosen) ? chosen : (open[0] ?? null);
  const lives = useRef(shown.lives);
  useEffect(() => {
    // Ein Paket ist durchgekommen
    if (shown.lives < lives.current && !note) setNote({ ok: false, text: t("A packet got through!") });
    lives.current = shown.lives;
  }, [shown.lives]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!note) return;
    const id = window.setTimeout(() => setNote(null), 2200);
    return () => window.clearTimeout(id);
  }, [note]);
  const answer = (n: number, port: number) => {
    const at = Date.now() + clockOffset;
    const r = structuredClone(shown);
    const right = answerPort(r, n, port, at, seed, mode, level);
    const task = portTask(seed, n, level);
    if (!right && mode === "type") return false;
    sent.current.set(n, { port, at });
    playSound(right ? "good" : "error");
    setRun(r);
    setChosen(null);
    setNote({ ok: right, text: `${task.name} = ${task.port}` });
    move({ t: "answer", n, port });
    return right;
  };
  const submit = () => {
    if (!text) return;
    const port = Number(text);
    const n = open.find((x) => portTask(seed, x, level).port === port);
    if (n === undefined) {
      setNote({ ok: false, text: t("No packet needs port {{n}}.", { n: port }) });
      playSound("error");
    }
    else answer(n, port);
    setText("");
  };
  const live = useRef({ answer, current });
  live.current = { answer, current };
  useEffect(() => {
    if (mode !== "pick") return;
    const down = (e: KeyboardEvent) => {
      const { answer: go, current: n } = live.current;
      if (isTyping(e) || n === null || !/^[1-4]$/.test(e.key) || e.repeat) return;
      e.preventDefault();
      go(n, portTask(seed, n, level).options[Number(e.key) - 1]);
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [mode, seed, level]);
  return (
    <Stack gap="xs" maw={640} mx="auto" w="100%">
      <Group justify="center" gap="lg">
        <Text size="sm">{t("Points")}: <b>{shown.score}</b></Text>
        <Text size="sm">{t("Fended off")}: <b>{shown.solved}</b></Text>
        <Text size="sm" c="pink" fw={700} aria-label={`${t("Lives")}: ${shown.lives}`}>{"♥".repeat(Math.max(0, shown.lives))}{"♡".repeat(Math.max(0, view.lives - shown.lives))}</Text>
      </Group>
      <div className={classes.portLanes}>
        {open.map((n) => {
          const left = Math.max(0, Math.min(1, (portExpiry(shown, n, mode, level) - now) / portLife(n, mode)));
          return (
            <button
              key={n} type="button" className={classes.portPacket} data-n={n} data-on={(mode === "pick" && n === current) || undefined} data-hot={left < 0.3 || undefined}
              style={{ top: (n % 6) * 38 + 6, left: `calc((100% - 210px) * ${1 - left})` }} onClick={() => setChosen(n)} tabIndex={mode === "pick" ? 0 : -1}
            >
              📨 {portTask(seed, n, level).name}
            </button>
          );
        })}
        <span className={classes.portServer} aria-hidden>🗄️</span>
      </div>
      <Text ta="center" fw={700} mih={24} c={note?.ok ? "green" : "red"} aria-live="polite">{note ? `${note.ok ? "✓" : "✗"} ${note.text}` : ""}</Text>
      {shown.end !== null ? (
        <Text ta="center" fw={600}>{t("The result is coming …")}</Text>
      ) : mode === "type" ? (
        <TextInput
          size="lg" maw={260} mx="auto" autoFocus inputMode="numeric" value={text} maxLength={5} placeholder={t("Port and Enter")} aria-label={t("Port")}
          onChange={(e) => setText(e.currentTarget.value.replace(/\D/g, ""))} onKeyDown={(e) => e.key === "Enter" && submit()}
          rightSection={<Button size="compact-sm" variant="subtle" onClick={submit}>OK</Button>} rightSectionWidth={52}
        />
      ) : (
        <Stack gap={6} align="center">
          <Text size="sm">{current === null ? t("Waiting for the next packet …") : <>{t("Which port does this service use?")} <b>{portTask(seed, current, level).name}</b></>}</Text>
          <div className={classes.portChoices}>
            {(current === null ? [null, null, null, null] : portTask(seed, current, level).options).map((port, i) => (
              <Button key={i} size="md" variant="default" disabled={port === null} data-port={port ?? undefined} onClick={(e) => { e.currentTarget.blur(); if (port !== null) answer(current!, port); }}>
                <Text span size="xs" c="dimmed" mr={6} visibleFrom="xs">{i + 1}</Text>{port ?? "–"}
              </Button>
            ))}
          </div>
        </Stack>
      )}
    </Stack>
  );
}
