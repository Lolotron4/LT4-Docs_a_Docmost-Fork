// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Mikrofontest vor dem Gespräch: mit jeder Stufe der Rauschunterdrückung kurz
// aufnehmen und vergleichen. Die Aufnahmen bleiben im Browser.
import { useCallback, useEffect, useRef, useState } from "react";
import { ActionIcon, Button, Group, Progress, Stack, Text } from "@mantine/core";
import { IconMicrophone, IconPlayerPlayFilled, IconPlayerStopFilled } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { callEngine, NoiseMode, useCallState } from "./call-engine";
import classes from "./call.module.css";

const SECONDS = 5;
const MODES: NoiseMode[] = ["strong", "browser", "off"];

interface Take {
  url: string;
  fallback: boolean;
}

/** Nimmt das Mikrofon so auf, wie andere es im Gespräch hören würden. */
async function record(mode: NoiseMode, signal: AbortSignal, onLevel: (level: number, done: number) => void) {
  const opened = await callEngine.openMic(callEngine.getState().prefs.micId, mode);
  if (typeof opened === "string") throw new Error(opened);
  let ctx: AudioContext | null = null;
  let timer: number | undefined;
  try {
    let fallback = opened.noiseFallback;
    let stream = opened.mic;
    if (opened.filter) {
      try {
        stream = opened.filter.connect(opened.mic);
      } catch {
        fallback = true;
      }
    }
    ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    const stopped = new Promise<void>((resolve, reject) => {
      recorder.onstop = () => resolve();
      recorder.onerror = () => reject(new Error("record"));
    });
    recorder.start();
    const start = performance.now();
    timer = window.setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      const peak = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      const done = (performance.now() - start) / 1000 / SECONDS;
      onLevel(Math.min(1, peak * 1.5), Math.min(1, done));
      if ((done >= 1 || signal.aborted) && recorder.state === "recording") recorder.stop();
    }, 80);
    await stopped;
    if (signal.aborted) return null;
    return { url: URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType })), fallback };
  } finally {
    window.clearInterval(timer);
    void ctx?.close().catch(() => undefined);
    callEngine.discard(opened);
  }
}

export function MicTest({ onRecorded }: { onRecorded?: () => void }) {
  const { t } = useTranslation();
  const busy = useCallState((s) => s.phase !== "idle");
  const speakerId = useCallState((s) => s.prefs.speakerId);
  const [takes, setTakes] = useState<Partial<Record<NoiseMode, Take>>>({});
  const [recording, setRecording] = useState<NoiseMode | null>(null);
  const [playing, setPlaying] = useState<NoiseMode | null>(null);
  const [level, setLevel] = useState({ level: 0, done: 0 });
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const urls = useRef<string[]>([]);

  const stopPlaying = useCallback(() => {
    audio.current?.pause();
    audio.current = null;
    setPlaying(null);
  }, []);

  // Fenster zu oder Anruf beginnt: Mikrofon sofort freigeben
  useEffect(() => {
    if (!busy) return;
    abort.current?.abort();
    stopPlaying();
  }, [busy, stopPlaying]);
  useEffect(
    () => () => {
      abort.current?.abort();
      audio.current?.pause();
      urls.current.forEach((u) => URL.revokeObjectURL(u));
    },
    [],
  );

  const start = async (mode: NoiseMode) => {
    stopPlaying();
    setError(null);
    setLevel({ level: 0, done: 0 });
    setRecording(mode);
    const ctl = (abort.current = new AbortController());
    try {
      const take = await record(mode, ctl.signal, (l, done) => setLevel({ level: l, done }));
      if (!take) return;
      urls.current.push(take.url);
      setTakes((old) => ({ ...old, [mode]: take }));
      onRecorded?.();
      play(mode, take);
    } catch (err) {
      const reason = (err as Error).message;
      setError(
        reason === "denied"
          ? t("The browser blocks the microphone. Allow it in the address bar.")
          : reason === "none"
            ? t("No microphone found.")
            : t("The recording did not work."),
      );
    } finally {
      setRecording(null);
    }
  };

  const play = (mode: NoiseMode, take: Take) => {
    stopPlaying();
    const el = new Audio(take.url);
    if (speakerId) callEngine.applySpeaker(el);
    el.onended = () => setPlaying(null);
    audio.current = el;
    setPlaying(mode);
    void el.play().catch(() => setPlaying(null));
  };

  const label: Record<NoiseMode, string> = { strong: t("Strong"), browser: t("Standard"), off: t("Off") };
  return (
    <Stack gap={6}>
      <div>
        <Text size="sm" fw={500}>
          {t("Microphone test")}
        </Text>
        <Text size="xs" c="dimmed">
          {busy
            ? t("Only possible while you are not in a voice chat.")
            : t(
                "Record {{count}} seconds with each level of noise suppression, for example while typing, and compare. The recordings stay in this browser.",
                { count: SECONDS },
              )}
        </Text>
      </div>
      {!busy &&
        MODES.map((mode) => {
          const take = takes[mode];
          return (
            <Group key={mode} gap="xs" wrap="nowrap" className={classes.take}>
              <Text size="sm" w={72}>
                {label[mode]}
              </Text>
              {recording === mode ? (
                <Stack gap={3} style={{ flex: 1 }}>
                  <Progress value={level.level * 100} color="green" size="md" transitionDuration={60} aria-label={t("Volume")} />
                  <Progress value={level.done * 100} size={3} color="red" aria-label={t("Recording…")} />
                </Stack>
              ) : (
                <>
                  <Button
                    size="compact-xs"
                    variant="light"
                    disabled={!!recording}
                    leftSection={<IconMicrophone size={13} />}
                    onClick={() => void start(mode)}
                    aria-label={t("Record with “{{level}}”", { level: label[mode] })}
                  >
                    {take ? t("Record again") : t("Record")}
                  </Button>
                  {take && (
                    <ActionIcon
                      size="sm"
                      radius="xl"
                      disabled={!!recording}
                      onClick={() => (playing === mode ? stopPlaying() : play(mode, take))}
                      aria-label={
                        playing === mode ? t("Stop") : t("Listen to “{{level}}”", { level: label[mode] })
                      }
                    >
                      {playing === mode ? <IconPlayerStopFilled size={12} /> : <IconPlayerPlayFilled size={12} />}
                    </ActionIcon>
                  )}
                  {take?.fallback && (
                    <Text size="xs" c="orange">
                      {t("not available here")}
                    </Text>
                  )}
                </>
              )}
            </Group>
          );
        })}
      {error && (
        <Text size="xs" c="red" role="alert">
          {error}
        </Text>
      )}
    </Stack>
  );
}
