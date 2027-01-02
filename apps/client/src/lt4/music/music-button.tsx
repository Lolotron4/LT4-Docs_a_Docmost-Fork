// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Symbol "Musik-Player" in der Kopfzeile, nur in Bereichen. Öffnet die Musik des
// Bereichs und die eigenen Playlisten als Seitenleiste.
import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";
import { ActionIcon, Center, Drawer, Group, Indicator, Loader, Text, Tooltip } from "@mantine/core";
import { IconMusic } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { lazyWithPrefetch } from "@/lib/lazy-prefetch.ts";
import { musicEngine } from "./music-engine";

// Erst laden, wenn das Menü aufgeht (die Kopfzeile steht auf jeder Seite)
const SpaceMusicPanel = lazyWithPrefetch(() => import("./space-music-panel"));

const isPlaying = () => musicEngine.getSnapshot().playing;

export function MusicButton() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const slug = /^\/s\/([^/]+)/.exec(pathname)?.[1];
  const [opened, setOpened] = useState(false);
  const playing = useSyncExternalStore(musicEngine.subscribe, isPlaying, isPlaying);

  // Nach einem Seitenwechsel (z. B. "Seite öffnen") ist die Seite wieder zu sehen
  useEffect(() => setOpened(false), [pathname]);

  if (!slug) return null;

  return (
    <>
      <Tooltip label={t("Music player")} withArrow>
        <ActionIcon
          variant="subtle"
          color="dark"
          size="sm"
          aria-label={t("Music player")}
          aria-haspopup="dialog"
          aria-expanded={opened}
          onClick={() => setOpened((o) => !o)}
        >
          <Indicator offset={3} size={8} disabled={!playing}>
            <IconMusic size={20} />
          </Indicator>
        </ActionIcon>
      </Tooltip>
      <Drawer
        opened={opened}
        onClose={() => setOpened(false)}
        position="right"
        size={420}
        title={
          <Group gap="xs">
            <IconMusic size={18} />
            <Text fw={600}>{t("Music player")}</Text>
          </Group>
        }
      >
        <Suspense
          fallback={
            <Center py="xl">
              <Loader size="sm" />
            </Center>
          }
        >
          <SpaceMusicPanel slug={decodeURIComponent(slug)} />
        </Suspense>
      </Drawer>
    </>
  );
}
