// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Sticker im Chat: Auswahl neben der Eingabezeile und Anzeige in der Nachricht.
import { useMemo, useRef, useState } from "react";
import {
  ActionIcon,
  Button,
  Group,
  Loader,
  Popover,
  ScrollArea,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import { IconClock, IconSticker } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useSetAtom } from "jotai";
import useUserRole from "@/hooks/use-user-role.tsx";
import { errorMessage } from "@/lt4/common/request";
import { friendsDrawerAtom } from "./friends-atoms";
import {
  groupStickers,
  type ISticker,
  recentStickers,
  rememberSticker,
  stickerUrl,
  useStickers,
} from "./sticker-service";
import classes from "./friends.module.css";

function StickerGrid({ items, onPick }: { items: ISticker[]; onPick: (s: ISticker) => void }) {
  return (
    <SimpleGrid cols={3} spacing={4} verticalSpacing={4}>
      {items.map((s) => (
        <UnstyledButton
          key={s.id}
          className={classes.stickerTile}
          onClick={() => onPick(s)}
          title={s.name}
          aria-label={s.name}
        >
          <img src={stickerUrl(s.id)} alt="" loading="lazy" draggable={false} />
        </UnstyledButton>
      ))}
    </SimpleGrid>
  );
}

function StickerPicker({ onPick }: { onPick: (s: ISticker) => void }) {
  const { t } = useTranslation();
  const { can } = useUserRole();
  const closeDrawer = useSetAtom(friendsDrawerAtom);
  const { data, isLoading, error } = useStickers();
  const [query, setQuery] = useState("");
  const [recentIds] = useState(recentStickers);
  const all = useMemo(() => (data?.items ?? []).filter((s) => !s.hidden), [data]);
  const viewport = useRef<HTMLDivElement>(null);
  const q = query.trim().toLowerCase();
  const recent = recentIds.flatMap((id) => all.find((s) => s.id === id) ?? []);
  const groups = groupStickers(data?.groups ?? [], all).filter((g) => g.items.length);
  // Die Suche findet auch ganze Gruppen über ihren Namen
  const found = groups
    .map(({ group, items }) => ({
      group,
      items: group?.name.toLowerCase().includes(q) ? items : items.filter((s) => s.name.toLowerCase().includes(q)),
    }))
    .filter((g) => g.items.length);
  const sections = [
    ...(recent.length && !q ? [{ key: "recent", title: t("Recently used"), items: recent }] : []),
    ...found.map(({ group, items }) => ({
      key: group?.id ?? "none",
      title: group?.name ?? (groups.length > 1 ? t("More stickers") : t("All stickers")),
      items,
    })),
  ];
  const jump = (i: number) => {
    const box = viewport.current;
    const el = box?.querySelectorAll<HTMLElement>("section")[i];
    if (box && el) box.scrollTo({ top: box.scrollTop + el.getBoundingClientRect().top - box.getBoundingClientRect().top });
  };

  if (isLoading) return <Loader size="sm" mx="auto" display="block" my="md" />;
  if (error) {
    return (
      <Text size="xs" c="red">
        {t(errorMessage(error) ?? "Error")}
      </Text>
    );
  }
  if (!all.length) {
    return (
      <Stack gap="xs" align="center" py="sm">
        <IconSticker size={32} stroke={1.5} opacity={0.5} />
        <Text size="sm" c="dimmed" ta="center">
          {t("There are no stickers in this workspace yet.")}
        </Text>
        {can("emojis") && (
          <Button component={Link} to="/settings/stickers" size="xs" variant="light" onClick={() => closeDrawer(false)}>
            {t("Upload stickers")}
          </Button>
        )}
      </Stack>
    );
  }
  return (
    <Stack gap="xs">
      <TextInput
        size="xs"
        placeholder={t("Search stickers…")}
        aria-label={t("Search stickers…")}
        value={query}
        onChange={(e) => setQuery(e.currentTarget.value)}
        data-autofocus
      />
      {groups.length > 1 && !q && (
        <ScrollArea type="auto" scrollbarSize={6} offsetScrollbars="x">
          <Group gap={4} wrap="nowrap">
            {sections.map((s, i) => (
              <Tooltip key={s.key} label={s.title} withArrow zIndex={410}>
                <UnstyledButton className={classes.stickerTab} onClick={() => jump(i)} aria-label={s.title}>
                  {s.key === "recent" ? (
                    <IconClock size={20} />
                  ) : (
                    <img src={stickerUrl(s.items[0].id)} alt="" draggable={false} />
                  )}
                </UnstyledButton>
              </Tooltip>
            ))}
          </Group>
        </ScrollArea>
      )}
      <ScrollArea h={280} type="auto" offsetScrollbars viewportRef={viewport}>
        {sections.map((s) => (
          <section key={s.key} className={classes.stickerSection}>
            <Text size="xs" fw={600} c="dimmed" mb={4} truncate>
              {s.title}
            </Text>
            <StickerGrid items={s.items} onPick={onPick} />
          </section>
        ))}
        {!sections.length && (
          <Text size="xs" c="dimmed" ta="center" my="md">
            {t("No stickers found")}
          </Text>
        )}
      </ScrollArea>
    </Stack>
  );
}

/** Knopf in der Eingabezeile; ein Klick auf einen Sticker sendet ihn sofort. */
export function StickerButton({ onSend }: { onSend: (stickerId: string) => void }) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);
  return (
    <Popover opened={opened} onChange={setOpened} width={300} position="top-start" shadow="md" zIndex={400} trapFocus>
      <Popover.Target>
        <Tooltip label={t("Sticker")} withArrow disabled={opened}>
          <ActionIcon variant="subtle" color="gray" onClick={() => setOpened((o) => !o)} aria-label={t("Sticker")}>
            <IconSticker size={18} />
          </ActionIcon>
        </Tooltip>
      </Popover.Target>
      <Popover.Dropdown>
        <StickerPicker
          onPick={(s) => {
            setOpened(false);
            rememberSticker(s.id);
            onSend(s.id);
          }}
        />
      </Popover.Dropdown>
    </Popover>
  );
}

const SHOWN = 160;

export function StickerContent({ data, name }: { data: any; name: string }) {
  const { t } = useTranslation();
  const [gone, setGone] = useState(false);
  if (gone || !data?.stickerId) {
    return (
      <Text size="sm" fs="italic" c="dimmed">
        {t("The sticker “{{name}}” is no longer available.", { name })}
      </Text>
    );
  }
  const w = Number(data.width) || SHOWN;
  const h = Number(data.height) || SHOWN;
  const k = SHOWN / Math.max(w, h);
  return (
    <img
      src={stickerUrl(data.stickerId)}
      alt={name}
      title={name}
      width={Math.round(w * k)}
      height={Math.round(h * k)}
      loading="lazy"
      className={classes.sticker}
      onError={() => setGone(true)}
    />
  );
}
