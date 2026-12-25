// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Malen und Raten: Zeichenfläche, Farben, Wort und Rateliste. Wer malt, sieht die eigenen Striche sofort;
// geschickt wird mehrmals pro Sekunde nur, was dem Server noch fehlt.
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { ActionIcon, Badge, Button, Group, Paper, ScrollArea, Stack, Text, TextInput, Tooltip } from "@mantine/core";
import { IconArrowBackUp, IconEraser, IconSend, IconTrash } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { BoardProps } from "../board-types";
import { formatClock, PauseBar, ReadyScreen, SeatChips, SeatDot, useNow } from "../parts";
import classes from "../games.module.css";

interface Stroke { c: number; w: number; p: string }
const W = 1000;
const H = 700;
// Reihenfolge = Nummer im Spielstand; 0 ist das Papier (Radiergummi)
const COLORS = ["#ffffff", "#212529", "#868e96", "#e03131", "#f76707", "#fcc419", "#40c057", "#2b8a3e", "#4dabf7", "#1864ab", "#9c36b5", "#f783ac", "#8d5524", "#ffd8a8"];
const COLOR_NAMES = ["White", "Black", "Gray", "Red", "Orange", "Yellow", "Light green", "Dark green", "Light blue", "Dark blue", "Purple", "Pink", "Brown", "Skin tone"];
const WIDTHS = [5, 12, 28, 60];
const SEND_MS = 350;
const MAX_PART = 12_000;

// Punkt als vier Zeichen: x und y je zwei, in Viertel-Schritten
const SIGNS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-.";
const code = (v: number, max: number) => {
  const n = Math.round(Math.max(0, Math.min(max, v)) * 4);
  return SIGNS[n >> 6] + SIGNS[n & 63];
};
const value = (s: string, i: number) => (SIGNS.indexOf(s[i]) * 64 + SIGNS.indexOf(s[i + 1])) / 4;

/** Zeichnet die ersten „points“ Punkte aller Striche. */
function paint(el: HTMLCanvasElement, strokes: Stroke[], points = Infinity) {
  const c = el.getContext("2d")!;
  c.setTransform(el.width / W, 0, 0, el.height / H, 0, 0);
  c.fillStyle = COLORS[0];
  c.fillRect(0, 0, W, H);
  c.lineCap = c.lineJoin = "round";
  let left = points;
  for (const s of strokes) {
    const n = Math.min(left, s.p.length / 4);
    if (n <= 0) break;
    left -= n;
    c.strokeStyle = COLORS[s.c];
    c.lineWidth = WIDTHS[s.w];
    c.beginPath();
    let [x, y] = [value(s.p, 0), value(s.p, 2)];
    c.moveTo(x, y);
    c.lineTo(x + 0.01, y);
    for (let i = 1; i < n; i++) {
      const [a, b] = [value(s.p, i * 4), value(s.p, i * 4 + 2)];
      c.quadraticCurveTo(x, y, (x + a) / 2, (y + b) / 2);
      [x, y] = [a, b];
    }
    c.lineTo(x, y);
    c.stroke();
  }
}
const size = (el: HTMLCanvasElement) => {
  const px = Math.min(1.6, window.devicePixelRatio || 1);
  el.width = W * px;
  el.height = H * px;
};
const total = (s: Stroke[]) => s.reduce((a, x) => a + x.p.length / 4, 0);

export function DrawingBoard(p: BoardProps) {
  const { view, game, seat, myTurn, busy, move, nameOf, clockOffset } = p;
  const { t } = useTranslation();
  const now = useNow(view.phase === "choose" || view.phase === "draw", clockOffset);
  const left = view.until - now;
  if (view.phase === "ready") {
    return <ReadyScreen {...p}>{t("One person draws a word, the others guess it. Quick guesses count more.")}</ReadyScreen>;
  }
  const drawing = seat === view.drawer;
  const letters: (string | null)[] = view.mask ?? [];
  return (
    <Stack gap="xs">
      <SeatChips
        game={game} turn={game.status === "running" ? view.drawer : null} nameOf={nameOf}
        info={(i) => `${view.score[i]}${view.drawer === i ? " 🎨" : view.found[i] ? " ✓" : ""}`}
      />
      <Group justify="center" gap="lg">
        <Text size="sm">{t("Picture {{n}} of {{m}}", { n: Math.min(view.turn + 1, view.turns), m: view.turns })}</Text>
        {(view.phase === "draw" || view.phase === "choose") && <Badge size="xl" color={left < 11_000 ? "red" : "blue"}>{formatClock(left)}</Badge>}
      </Group>
      {view.phase === "choose" && (
        <Paper withBorder p="lg" radius="md">
          <Stack align="center" gap="sm">
            {view.choice ? (
              <>
                <Text fw={600}>{t("Which word do you want to draw?")}</Text>
                <Group justify="center">{view.choice.map((w: string, i: number) => <Button key={w} size="md" variant="light" loading={busy} onClick={() => move({ t: "word", i })}>{w}</Button>)}</Group>
              </>
            ) : (
              <Text>{t("{{name}} is choosing a word …", { name: nameOf(view.drawer) })}</Text>
            )}
          </Stack>
        </Paper>
      )}
      {view.word ? (
        <Text ta="center" fw={700} size="lg">{drawing && view.phase === "draw" ? t("Draw: {{word}}", { word: view.word }) : t("The word was {{word}}", { word: view.word })}</Text>
      ) : view.mask ? (
        <Text ta="center" className={classes.wordMask} aria-label={t("{{n}} letters", { n: letters.length })}>{letters.map((c, i) => <span key={i}>{c ?? "_"}</span>)}</Text>
      ) : null}
      {view.phase === "show" && (
        <PauseBar {...p} label="Continue">
          <Text size="sm">{view.gained.map((g: number, i: number) => `${nameOf(i)} +${g}`).join(" · ")}</Text>
        </PauseBar>
      )}
      <div className={classes.drawLayout}>
        <div className={classes.drawMain}>
          {drawing && view.phase === "draw" && myTurn ? <Easel key={view.turn} {...p} /> : view.phase !== "choose" && <Picture key={view.turn} strokes={view.strokes} />}
        </div>
        {view.phase !== "choose" && <Guesses {...p} open={view.phase === "draw" && !drawing && myTurn} />}
      </div>
    </Stack>
  );
}

/** Bild der anderen: neue Striche wachsen nach, statt auf einmal dazustehen */
function Picture({ strokes }: { strokes: Stroke[] }) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const shown = useRef(total(strokes));
  const now = useRef(strokes);
  now.current = strokes;
  useEffect(() => size(canvas.current!), []);
  useEffect(() => {
    let id = 0;
    const step = () => {
      const all = total(now.current);
      shown.current = all < shown.current ? all : Math.min(all, shown.current + Math.max(0.6, (all - shown.current) / 14));
      paint(canvas.current!, now.current, Math.floor(shown.current));
      if (shown.current < all) id = requestAnimationFrame(step);
    };
    step();
    return () => cancelAnimationFrame(id);
  }, [strokes]);
  return <canvas ref={canvas} className={classes.easel} role="img" aria-label={t("Picture")} />;
}

function Easel({ view, busy, move }: BoardProps) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const mine = useRef<Stroke[]>(view.strokes.map((s: Stroke) => ({ ...s })));
  const [color, setColor] = useState(1);
  const [width, setWidth] = useState(1);
  const [, draw] = useReducer((x: number) => x + 1, 0);
  const pen = useRef<number | null>(null);
  const live = useRef({ busy, move, server: view.strokes as Stroke[] });
  live.current = { busy, move, server: view.strokes };

  /** Nächster Schritt, der den Stand des Servers dem eigenen Bild näherbringt */
  const sync = useCallback(() => {
    const { busy: wait, move: send, server } = live.current;
    if (wait) return;
    const own = mine.current;
    const i = server.findIndex((s, k) => !own[k] || s.c !== own[k].c || s.w !== own[k].w || s.p !== own[k].p);
    if (i < 0) {
      const s = own[server.length];
      if (s) send({ t: "line", i: server.length, at: 0, c: s.c, w: s.w, p: s.p.slice(0, MAX_PART) });
      return;
    }
    const s = own[i];
    if (!own.length) send({ t: "clear" });
    else if (s && i === server.length - 1 && s.c === server[i].c && s.w === server[i].w && s.p.startsWith(server[i].p)) {
      const at = server[i].p.length;
      send({ t: "line", i, at, c: s.c, w: s.w, p: s.p.slice(at, at + MAX_PART) });
    } else send({ t: "back", n: server.length });
  }, []);
  useEffect(() => {
    size(canvas.current!);
    paint(canvas.current!, mine.current);
    const id = window.setInterval(sync, SEND_MS);
    return () => window.clearInterval(id);
  }, [sync]);

  const point = (e: { clientX: number; clientY: number }) => {
    const box = canvas.current!.getBoundingClientRect();
    return code(((e.clientX - box.left) / box.width) * W, W) + code(((e.clientY - box.top) / box.height) * H, H);
  };
  const add = (p: string) => {
    const s = mine.current[mine.current.length - 1];
    const n = s.p.length;
    if (n && Math.abs(value(s.p, n - 4) - value(p, 0)) + Math.abs(value(s.p, n - 2) - value(p, 2)) < 3) return;
    s.p += p;
  };
  const back = () => {
    mine.current.pop();
    paint(canvas.current!, mine.current);
    draw();
  };
  const backRef = useRef(back);
  backRef.current = back;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        backRef.current();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <Stack gap={6}>
      <canvas
        ref={canvas} className={classes.easel} style={{ cursor: "crosshair" }} role="img" aria-label={t("Draw here")}
        onPointerDown={(e) => {
          if (pen.current !== null || (e.pointerType === "mouse" && e.button !== 0)) return;
          e.preventDefault();
          pen.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          mine.current.push({ c: color, w: width, p: "" });
          add(point(e));
          paint(canvas.current!, mine.current);
          draw();
        }}
        onPointerMove={(e) => {
          if (pen.current !== e.pointerId) return;
          const all = e.nativeEvent.getCoalescedEvents?.() ?? [];
          for (const x of all.length ? all : [e.nativeEvent]) add(point(x));
          paint(canvas.current!, mine.current);
        }}
        onPointerUp={(e) => { if (pen.current === e.pointerId) pen.current = null; }}
        onPointerCancel={() => (pen.current = null)}
      />
      <Group gap={5} justify="center">
        {COLORS.map((c, i) => i > 0 && (
          <Tooltip key={c} label={t(COLOR_NAMES[i])} withArrow zIndex={450}>
            <button type="button" className={classes.paintColor} style={{ background: c }} data-on={color === i || undefined} aria-pressed={color === i} aria-label={t(COLOR_NAMES[i])} onClick={() => setColor(i)} />
          </Tooltip>
        ))}
      </Group>
      <Group gap="xs" justify="center">
        {WIDTHS.map((w, i) => (
          <ActionIcon key={w} size={36} variant={width === i ? "filled" : "default"} aria-pressed={width === i} aria-label={t("Pen width {{n}}", { n: i + 1 })} onClick={() => setWidth(i)}>
            <span style={{ width: 5 + i * 6, height: 5 + i * 6, borderRadius: "50%", background: "currentColor" }} />
          </ActionIcon>
        ))}
        <Tooltip label={t("Eraser")} withArrow zIndex={450}>
          <ActionIcon size={36} variant={color === 0 ? "filled" : "default"} aria-label={t("Eraser")} aria-pressed={color === 0} onClick={() => setColor(0)}><IconEraser size={20} /></ActionIcon>
        </Tooltip>
        <Tooltip label={t("Undo")} withArrow zIndex={450}>
          <ActionIcon size={36} variant="default" aria-label={t("Undo")} disabled={!mine.current.length} onClick={back}><IconArrowBackUp size={20} /></ActionIcon>
        </Tooltip>
        <Tooltip label={t("Clear all")} withArrow zIndex={450}>
          <ActionIcon size={36} variant="default" color="red" aria-label={t("Clear all")} disabled={!mine.current.length} onClick={() => { mine.current = []; paint(canvas.current!, []); draw(); }}><IconTrash size={20} /></ActionIcon>
        </Tooltip>
      </Group>
    </Stack>
  );
}

function Guesses({ view, seat, move, nameOf, open }: BoardProps & { open: boolean }) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Mit Klammern: neuere Browser geben hier ein Promise zurück, das React als Aufräumfunktion aufriefe
    end.current?.scrollIntoView({ block: "nearest" });
  }, [view.guesses.length]);
  useEffect(() => setText(""), [view.turn]);
  const send = () => {
    if (!text.trim()) return;
    move({ t: "guess", x: text });
    setText("");
  };
  return (
    <Stack gap="xs" className={classes.drawGuesses}>
      {open && (
        <TextInput
          value={text} maxLength={40} placeholder={t("Your guess …")} aria-label={t("Your guess …")} data-autofocus autoComplete="off" enterKeyHint="send"
          onChange={(e) => setText(e.currentTarget.value)} onKeyDown={(e) => e.key === "Enter" && send()}
          rightSection={<ActionIcon variant="subtle" aria-label={t("Send")} onClick={send}><IconSend size={18} /></ActionIcon>}
        />
      )}
      {view.phase === "draw" && seat !== null && view.found[seat] && <Text size="sm" c="green" fw={600}>✓ {t("You have guessed it!")}</Text>}
      <ScrollArea.Autosize mah={260} type="auto">
        <Stack gap={3} aria-live="polite">
          {view.guesses.map((g: { s: number; x: string; k: string }, i: number) => (
            <Group key={i} gap={6} wrap="nowrap" align="flex-start">
              <SeatDot seat={g.s} />
              <Text size="sm" c={g.k === "yes" ? "green" : g.k === "near" ? "orange" : undefined} fw={g.k === "no" ? 400 : 700}>
                {g.k === "yes" ? t("{{name}} has guessed it!", { name: nameOf(g.s) }) : g.k === "near" ? `${g.x} – ${t("almost!")}` : g.x}
              </Text>
            </Group>
          ))}
          <div ref={end} />
        </Stack>
      </ScrollArea.Autosize>
    </Stack>
  );
}
