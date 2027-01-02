// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Laufendes Spiel im Block: dasselbe wie im Spielfenster, nur ohne Fenster. Ist das Fenster offen, macht der Block Pause.
import { type ReactNode, useEffect, useRef, useState } from "react";
import { ActionIcon, Center, Group, Loader, Text, Tooltip } from "@mantine/core";
import { IconArrowsMaximize, IconLayoutSidebarRight, IconX } from "@tabler/icons-react";
import { useAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { errorText } from "../../friends/friends-service";
import { AudioControl } from "../audio-control";
import { GameContent } from "../game-window";
import { openGameAtom, useGame } from "../games-service";
import { useKeyGuard } from "./use-key-guard";
import classes from "./game-block.module.css";

export default function InlineGame({ id, onOpen, onClose }: { id: string; onOpen: (id: string) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const query = useGame(id);
  const [inWindow, openWindow] = useAtom(openGameAtom);
  const [menu, setMenu] = useState(false);
  const [side, setSide] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const engaged = useKeyGuard(box);
  const ready = !!query.data && !inWindow;
  // Der Knopf „Spielen“ ist weg: Tasten sollen gleich im Spiel ankommen, nicht im Text der Seite
  useEffect(() => {
    if (ready) box.current?.focus({ preventScroll: true });
  }, [ready, id]);
  return (
    <div ref={box} tabIndex={-1} className={classes.play} data-game-play data-engaged={(engaged && ready) || undefined} role="group" aria-label={t("Game")}>
      <Group gap={4} justify="flex-end" mb={4}>
        {ready && <AudioControl game={query.data.game.game} opened={menu} setOpened={setMenu} />}
        {ready && <HeadButton label={side ? t("Hide players and rules") : t("Show players and rules")} pressed={side} onClick={() => setSide(!side)}><IconLayoutSidebarRight size={18} /></HeadButton>}
        {ready && <HeadButton label={t("Play in the large window")} onClick={() => openWindow(id)}><IconArrowsMaximize size={18} /></HeadButton>}
        <HeadButton label={t("Close game")} onClick={onClose}><IconX size={18} /></HeadButton>
      </Group>
      {inWindow ? (
        <Center mih={160}><Text c="dimmed">{t("The game window is open. Close it to go on here.")}</Text></Center>
      ) : query.data ? (
        <GameContent key={id} side={side} state={query.data} fetchedAt={query.dataUpdatedAt} onOpen={onOpen} onClose={onClose} />
      ) : (
        <Center mih={240}>{query.isError ? <Text c="red">{t(errorText(query.error))}</Text> : <Loader />}</Center>
      )}
    </div>
  );
}

/** Gibt den Fokus gleich zurück, sonst löst die Leertaste im Spiel den Knopf noch einmal aus */
function HeadButton({ label, pressed, onClick, children }: { label: string; pressed?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Tooltip label={label} withArrow>
      <ActionIcon
        variant="subtle" color="gray" aria-label={label} aria-pressed={pressed}
        onClick={(e) => {
          e.currentTarget.closest<HTMLElement>("[data-game-play]")?.focus({ preventScroll: true });
          onClick();
        }}
      >
        {children}
      </ActionIcon>
    </Tooltip>
  );
}
