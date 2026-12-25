// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Fenster mit dem geteilten Bildschirm einer anderen Person.
import { useEffect, useRef, useState } from "react";
import { ActionIcon, Button, Group, Loader, Paper, Text, Tooltip } from "@mantine/core";
import { IconArrowsDiagonal, IconArrowsDiagonalMinimize2, IconMaximize, IconX } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { callEngine, useCallState } from "./call-engine";
import classes from "./call.module.css";

export function ScreenView() {
  const { t } = useTranslation();
  const userId = useCallState((s) => s.watching);
  const stream = useCallState((s) => s.screen);
  const link = useCallState((s) => s.screenLink);
  const deafened = useCallState((s) => s.deafened);
  const speakerId = useCallState((s) => s.prefs.speakerId);
  const volume = useCallState((s) => (userId ? (s.prefs.volumes[userId] ?? 1) : 1));
  const name = useCallState((s) => s.call?.participants.find((p) => p.userId === userId)?.name ?? "?");
  const [big, setBig] = useState(false);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = video.current;
    if (!el || !stream) return;
    el.srcObject = stream;
    void el.play().catch(() => undefined);
  }, [stream]);
  useEffect(() => {
    if (video.current) video.current.volume = volume;
  }, [volume, stream]);
  useEffect(() => {
    if (video.current && speakerId) callEngine.applySpeaker(video.current);
  }, [speakerId, stream]);

  if (!userId) return null;
  const title = t("Screen of {{name}}", { name });
  const full = () => {
    const el = video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (el?.requestFullscreen) void el.requestFullscreen().catch(() => undefined);
    else el?.webkitEnterFullscreen?.();
  };
  return (
    <Paper role="region" aria-label={title} className={classes.screen} data-big={big || undefined} withBorder shadow="xl" radius="lg">
      <Group justify="space-between" wrap="nowrap" gap="xs" px="sm" py={6}>
        <Text size="sm" fw={600} truncate>
          {title}
        </Text>
        <Group gap={2} wrap="nowrap">
          <Tooltip label={big ? t("Smaller") : t("Larger")} withArrow>
            <ActionIcon variant="subtle" color="gray" onClick={() => setBig((b) => !b)} aria-label={big ? t("Smaller") : t("Larger")}>
              {big ? <IconArrowsDiagonalMinimize2 size={16} /> : <IconArrowsDiagonal size={16} />}
            </ActionIcon>
          </Tooltip>
          <Tooltip label={t("Full screen")} withArrow>
            <ActionIcon variant="subtle" color="gray" onClick={full} aria-label={t("Full screen")}>
              <IconMaximize size={16} />
            </ActionIcon>
          </Tooltip>
          <Tooltip label={t("Close")} withArrow>
            <ActionIcon variant="subtle" color="gray" onClick={() => callEngine.unwatchScreen()} aria-label={t("Close")}>
              <IconX size={16} />
            </ActionIcon>
          </Tooltip>
        </Group>
      </Group>
      <div className={classes.screenBody}>
        <video ref={video} autoPlay playsInline muted={deafened} onDoubleClick={full} />
        {link !== "connected" && (
          <div className={classes.screenWait}>
            {link === "failed" ? (
              <>
                <Text size="sm">{t("No connection")}</Text>
                <Button size="xs" mt="xs" onClick={() => callEngine.watchScreen(userId)}>
                  {t("Try again")}
                </Button>
              </>
            ) : (
              <Loader size="sm" color="white" />
            )}
          </div>
        )}
      </div>
    </Paper>
  );
}
