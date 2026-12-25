// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Geheimschrift": Zahl antippen, Buchstaben tippen.
import { useEffect, useMemo, useRef, useState } from "react";
import { Badge, Button, Group, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { BoardProps } from "../board-types";
import { isTyping } from "../use-directions";
import { formatClock, SeatChips, useNow } from "../parts";
import { StartScreen } from "./arcade-boards";
import { useSoundOn } from "../game-sound";
import classes from "../games.module.css";

const ROWS: Record<string, string[]> = { de: ["QWERTZUIOPÜ", "ASDFGHJKLÖÄ", "YXCVBNM"], en: ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"] };

export function CipherBoard({ view, game, seat, myTurn, busy, move, nameOf, clockOffset }: BoardProps) {
  const { t } = useTranslation();
  const me = seat === null ? null : view.seats[seat];
  const now = useNow(myTurn && me?.start !== null, clockOffset, 500);
  const cells: (number | string)[] = view.cells;
  const known: Record<string, string> = view.known;
  const open = useMemo(() => [...new Set(cells.filter((c): c is number => typeof c === "number" && !known[c]))], [cells, known]);
  const [picked, setPicked] = useState<number | null>(null);
  const at = picked !== null && open.includes(picked) ? picked : (open[0] ?? null);
  const used = new Set(Object.values(known));
  // Wörter zusammenhalten
  const words = useMemo(() => {
    const out: { c: number | string; i: number }[][] = [[]];
    cells.forEach((c, i) => (c === " " ? out.push([]) : out[out.length - 1].push({ c, i })));
    return out;
  }, [cells]);
  const guess = (c: string) => {
    if (!myTurn || busy || at === null || used.has(c)) return;
    move({ t: "guess", at: me.round, n: at, c });
    // Weiter zur nächsten offenen Zahl, falls es stimmt
    const next = open[(open.indexOf(at) + 1) % open.length];
    setPicked(null);
    after.current = { n: at, next };
  };
  const after = useRef<{ n: number; next: number } | null>(null);
  useEffect(() => {
    const a = after.current;
    if (!a) return;
    after.current = null;
    setPicked(known[a.n] ? a.next : a.n);
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps
  useSoundOn(`${me?.errors ?? 0}|${Object.keys(known).length}|${me?.round}`, (now, old) => {
    const [a, b] = [old.split("|").map(Number), now.split("|").map(Number)];
    if (a[2] !== b[2]) return null;
    return b[0] > a[0] ? "error" : b[1] > a[1] ? "good" : null;
  });
  const live = useRef({ guess, open, at });
  live.current = { guess, open, at };
  useEffect(() => {
    if (!myTurn) return;
    const down = (e: KeyboardEvent) => {
      if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const { open: o, at: n, guess: go } = live.current;
      const k = e.key.toUpperCase();
      const turn = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (turn && n !== null) setPicked(o[(o.indexOf(n) + turn + o.length) % o.length]);
      else if (/^[A-ZÄÖÜ]$/.test(k) && !e.repeat) go(k);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [myTurn]);
  const lang = game.options?.lang === "en" ? "en" : "de";
  const wrong = me?.wrong;
  return (
    <Stack gap="sm">
      {game.seats.length > 1 && (
        <SeatChips
          game={game} turn={null} nameOf={nameOf}
          info={(i) => { const s = view.seats[i]; const n = s.solved.filter(Boolean).length; return s.out ? t("out") : s.done !== null ? `${n}/${view.count} ✓ ${formatClock(s.done)}` : `${n}/${view.count} · ${s.part} %`; }}
        />
      )}
      {myTurn && me.start === null ? (
        <StartScreen busy={busy} onStart={() => move({ t: "start" })}>
          {t("Each letter is replaced by a number. The same number always means the same letter. Your time starts when you press the button.")}
        </StartScreen>
      ) : myTurn ? (
        <>
          <Group justify="center" gap="md">
            {view.count > 1 && <Badge size="lg" variant="light">{t("Text {{n}} of {{m}}", { n: me.round + 1, m: view.count })}</Badge>}
            <Badge size="lg" variant="light">{formatClock(now - me.start + me.penalty)}</Badge>
            {view.max > 0 && <Badge size="lg" variant="light" color={me.errors ? "red" : "gray"}>{t("Mistakes")}: {me.errors}/{view.max}</Badge>}
          </Group>
          <div className={classes.cipher}>
            {words.map((w, k) => (
              <span key={k} className={classes.cipherWord}>
                {w.map(({ c, i }) => typeof c === "string" ? <span key={i} className={classes.cipherSign}>{c}</span> : (
                  <button
                    key={i} type="button" className={classes.cipherCell} data-n={c} data-on={c === at || undefined} data-given={view.given.includes(c) || undefined} data-wrong={wrong?.n === c || undefined}
                    disabled={!!known[c]} onClick={() => setPicked(c)} aria-label={`${c}: ${known[c] ?? t("Empty")}`}
                  >
                    <b>{known[c] ?? ""}</b><i>{c}</i>
                  </button>
                ))}
              </span>
            ))}
          </div>
          <Text ta="center" size="sm" mih={22} c="red" fw={600} aria-live="polite">{wrong ? `✗ ${t("{{n}} is not {{c}}", { n: wrong.n, c: wrong.c })}` : ""}</Text>
          <Stack gap={5} align="center">
            {ROWS[lang].map((r) => (
              <div key={r} className={classes.cipherKeys}>
                {[...r].map((c) => <button key={c} type="button" data-key={c} disabled={used.has(c) || busy} onClick={(e) => { e.currentTarget.blur(); guess(c); }}>{c}</button>)}
              </div>
            ))}
          </Stack>
          <Group justify="center" gap="xs">
            <Button size="xs" variant="default" disabled={busy || at === null} onClick={() => move({ t: "hint", at: me.round, n: at })}>{t("Reveal this letter (+{{n}} s)", { n: view.costs.hint })}</Button>
            <Button size="xs" variant="subtle" color="gray" disabled={busy} onClick={() => move({ t: "skip", at: me.round })}>{t("Skip text")}</Button>
          </Group>
          <Text size="xs" c="dimmed" ta="center">{t("Tap a number and then a letter. Letters that are already placed are locked.")}</Text>
        </>
      ) : null}
      {view.texts.length > 0 && (
        <Stack gap={4} align="center">
          <Text size="sm" fw={600}>{t("Solutions")}</Text>
          {view.texts.map((x: string, i: number) => <Text key={i} size="sm" ta="center">{me.solved[i] ? "✓" : "✗"} {x}</Text>)}
        </Stack>
      )}
    </Stack>
  );
}
