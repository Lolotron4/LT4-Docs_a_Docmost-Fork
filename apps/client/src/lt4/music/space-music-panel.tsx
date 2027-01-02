// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Inhalt des Musik-Players in der Kopfzeile: laufender Titel, Musik des Bereichs
// (einzelne Dateien ausschließbar) sowie eigene Playlisten und gespeicherte Alben.
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ActionIcon, Badge, Button, Group, Loader, Menu, Stack, Tabs, Text, TextInput, Tooltip, UnstyledButton } from "@mantine/core";
import {
  IconArrowsShuffle,
  IconChevronDown,
  IconChevronRight,
  IconDisc,
  IconDotsVertical,
  IconExternalLink,
  IconEyeOff,
  IconFileText,
  IconMusic,
  IconPlayerPauseFilled,
  IconPlayerPlayFilled,
  IconPlaylist,
  IconPlaylistAdd,
  IconRadio,
  IconRestore,
  IconSearch,
  IconUsersMinus,
  IconX,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { formatMusicTime } from "@docmost/editor-ext";
import { buildPageUrl } from "@/features/page/page.utils.ts";
import { useGetSpaceBySlugQuery } from "@/features/space/queries/space-query.ts";
import { CoverArt, SeekBar, TransportButtons, VolumeControl } from "./music-controls";
import { musicCoverUrl, musicEngine, useMusicState } from "./music-engine";
import { AddToListModal } from "./music-list-modals";
import {
  fetchMusicList,
  musicListSourceId,
  playMusicList,
  useMusicListAction,
  useMusicLists,
  type IMusicList,
  type MusicTrackInput,
} from "./music-lists-service";
import {
  spaceSource,
  spaceSourceId,
  syncSpaceSource,
  useExcludeTrack,
  useSpaceMusic,
  type ISpaceTrack,
} from "./space-music-service";
import pageClasses from "./music-page.module.css";
import classes from "./music.module.css";

const clsx = (...c: unknown[]) => c.filter(Boolean).join(" ");

function NowPlaying() {
  const { t } = useTranslation();
  const state = useMusicState();
  const { source, current } = state;
  const sourceId = source?.id;
  // Solange das Menü offen ist, wird hier bedient statt im Mini-Player
  useEffect(() => {
    if (!sourceId) return;
    musicEngine.setVisible(sourceId, true);
    return () => musicEngine.setVisible(sourceId, false);
  }, [sourceId]);
  if (!source || !current) return null;

  const isStream = current.kind === "stream";
  const title = (isStream && state.streamTitle) || current.name || current.fileName || t("Track");
  return (
    <div className={pageClasses.tracks} style={{ padding: 12 }}>
      <Group gap={10} wrap="nowrap">
        <div className={classes.miniCover}>
          <CoverArt url={musicCoverUrl(source.covers, current.trackId)} fallback={isStream ? <IconRadio size={20} /> : <IconMusic size={20} />} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Text size="sm" fw={600} truncate="end" title={title}>
            {title}
          </Text>
          <Text size="xs" c="dimmed" truncate="end">
            {[current.artist, source.title].filter(Boolean).join(" · ")}
          </Text>
        </div>
        <Tooltip label={t("Stop and close")} withArrow>
          <ActionIcon size={26} variant="subtle" color="gray" onClick={() => musicEngine.stop()} aria-label={t("Stop and close")}>
            <IconX size={15} />
          </ActionIcon>
        </Tooltip>
      </Group>
      <SeekBar state={state} hideStreamTitle={isStream && !!state.streamTitle} />
      {state.error && (
        <Text size="xs" c="red">
          {t(state.error)}
        </Text>
      )}
      <Group justify="space-between" wrap="nowrap" mt={4}>
        <TransportButtons state={state} />
        <VolumeControl state={state} />
      </Group>
    </div>
  );
}

function SpaceTracks({ slug }: { slug: string }) {
  const { t } = useTranslation();
  const { data: space } = useGetSpaceBySlugQuery(slug);
  const { data, isPending, isError } = useSpaceMusic(space?.id);
  const exclude = useExcludeTrack(space?.id);
  const state = useMusicState();
  const [query, setQuery] = useState("");
  const [showExcluded, setShowExcluded] = useState(false);
  const [adding, setAdding] = useState<MusicTrackInput[] | null>(null);

  const tracks = useMemo(() => data?.tracks.filter((x) => !x.excluded) ?? [], [data]);
  const excluded = useMemo(() => data?.tracks.filter((x) => x.excluded) ?? [], [data]);

  useEffect(() => {
    if (space && data) syncSpaceSource(space, tracks);
  }, [space, data, tracks]);

  if (isError) {
    return (
      <Text size="sm" c="red">
        {t("The music could not be loaded.")}
      </Text>
    );
  }
  if (isPending || !space) return <Loader size="sm" />;

  const isCurrent = state.source?.id === spaceSourceId(space.id);
  const playing = isCurrent && state.playing;
  const q = query.trim().toLowerCase();
  const shown = q ? tracks.filter((x) => `${x.name} ${x.artist} ${x.fileName} ${x.pageTitle ?? ""}`.toLowerCase().includes(q)) : tracks;

  const play = (track: ISpaceTrack) => {
    const index = tracks.indexOf(track);
    if (isCurrent && state.current?.trackId === track.id) musicEngine.toggle();
    else if (isCurrent) musicEngine.playIndex(index);
    else musicEngine.playSource(spaceSource(space, tracks), index);
  };
  const shuffle = () =>
    musicEngine.playSource(spaceSource(space, tracks, true), Math.floor(Math.random() * tracks.length));

  return (
    <Stack gap="sm">
      <Group gap="xs">
        <Button
          size="xs"
          radius="xl"
          leftSection={playing ? <IconPlayerPauseFilled size={14} /> : <IconPlayerPlayFilled size={14} />}
          disabled={!tracks.length}
          onClick={() => (isCurrent ? musicEngine.toggle() : play(tracks[0]))}
        >
          {playing ? t("Pause") : t("Play")}
        </Button>
        <Button size="xs" radius="xl" variant="default" leftSection={<IconArrowsShuffle size={14} />} disabled={tracks.length < 2} onClick={shuffle}>
          {t("Shuffle")}
        </Button>
        <Text size="xs" c="dimmed">
          {t("{{count}} tracks", { count: tracks.length })}
        </Text>
      </Group>

      {tracks.length > 8 && (
        <TextInput
          size="xs"
          leftSection={<IconSearch size={14} />}
          placeholder={t("Search")}
          aria-label={t("Search")}
          value={query}
          onChange={(e) => setQuery(e.currentTarget.value)}
        />
      )}

      {shown.length > 0 ? (
        <div className={pageClasses.tracks}>
          {shown.map((tr) => {
            const active = isCurrent && state.current?.trackId === tr.id;
            return (
              <div
                key={tr.id}
                className={clsx(classes.row, active && classes.rowActive)}
                onClick={() => play(tr)}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
                  e.preventDefault();
                  play(tr);
                }}
                role="button"
                tabIndex={0}
                aria-label={t("Play {{name}}", { name: tr.name })}
              >
                <span className={classes.rowIndex}>
                  {active ? (
                    <span className={clsx(classes.bars, !state.playing && classes.barsPaused)}>
                      <span />
                      <span />
                      <span />
                    </span>
                  ) : (
                    tracks.indexOf(tr) + 1
                  )}
                </span>
                <div className={classes.rowBody}>
                  <div className={classes.rowTitle} title={tr.fileName}>
                    {tr.name}
                  </div>
                  <Text component="div" size="xs" c="dimmed" className={classes.rowArtist}>
                    {[tr.artist, tr.pageTitle || t("untitled")].filter(Boolean).join(" · ")}
                  </Text>
                </div>
                <Text size="xs" c="dimmed" className={classes.rowMeta}>
                  {tr.durationSec ? formatMusicTime(tr.durationSec) : ""}
                </Text>
                <div onClick={(e) => e.stopPropagation()}>
                  <Menu position="bottom-end" shadow="md">
                    <Menu.Target>
                      <ActionIcon size={26} variant="subtle" color="gray" aria-label={`${t("Track options")}: ${tr.name}`}>
                        <IconDotsVertical size={15} />
                      </ActionIcon>
                    </Menu.Target>
                    <Menu.Dropdown>
                      <Menu.Item leftSection={<IconFileText size={15} />} component={Link} to={buildPageUrl(slug, tr.pageSlugId, tr.pageTitle ?? undefined)}>
                        {t("Open page")}
                      </Menu.Item>
                      <Menu.Item
                        leftSection={<IconPlaylistAdd size={15} />}
                        onClick={() => setAdding([{ attachmentId: tr.id, name: tr.name, artist: tr.artist, durationSec: tr.durationSec }])}
                      >
                        {t("Add to playlist…")}
                      </Menu.Item>
                      <Menu.Divider />
                      <Menu.Label>{t("Exclude from the player")}</Menu.Label>
                      <Menu.Item leftSection={<IconEyeOff size={15} />} onClick={() => exclude.mutate({ id: tr.id, scope: "me", excluded: true })}>
                        {t("Only for me")}
                      </Menu.Item>
                      {data.canExcludeForAll && (
                        <Menu.Item leftSection={<IconUsersMinus size={15} />} onClick={() => exclude.mutate({ id: tr.id, scope: "all", excluded: true })}>
                          {t("For everyone in this space")}
                        </Menu.Item>
                      )}
                    </Menu.Dropdown>
                  </Menu>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Text size="sm" c="dimmed" ta="center" py="md">
          {q
            ? t("Nothing found.")
            : excluded.length
              ? t("All audio files of this space are excluded from the player.")
              : t("There are no audio files on the pages of this space yet.")}
        </Text>
      )}

      {excluded.length > 0 && (
        <div>
          <Button
            size="compact-xs"
            variant="subtle"
            color="gray"
            leftSection={showExcluded ? <IconChevronDown size={14} /> : <IconChevronRight size={14} />}
            aria-expanded={showExcluded}
            onClick={() => setShowExcluded((v) => !v)}
          >
            {t("Excluded from the player ({{count}})", { count: excluded.length })}
          </Button>
          {showExcluded && (
            <div className={pageClasses.tracks} style={{ marginTop: 6 }}>
              {excluded.map((tr) => (
                <div key={tr.id} className={classes.row} style={{ cursor: "default" }}>
                  <div className={classes.rowBody}>
                    <Text component="div" c="dimmed" className={classes.rowTitle} title={tr.fileName}>
                      {tr.name}
                    </Text>
                  </div>
                  <Badge size="xs" variant="light" color="gray">
                    {tr.excluded === "all" ? t("For everyone") : t("Only for me")}
                  </Badge>
                  <Tooltip label={t("Include again")} withArrow>
                    <ActionIcon
                      size={26}
                      variant="subtle"
                      color="gray"
                      aria-label={`${t("Include again")}: ${tr.name}`}
                      onClick={() => exclude.mutate({ id: tr.id, scope: tr.excluded!, excluded: false })}
                    >
                      <IconRestore size={15} />
                    </ActionIcon>
                  </Tooltip>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      <AddToListModal tracks={adding} onClose={() => setAdding(null)} />
    </Stack>
  );
}

function MyLists() {
  const { t } = useTranslation();
  const { data, isPending, isError } = useMusicLists();
  const state = useMusicState();
  const start = useMusicListAction(async (id: string) => playMusicList(await fetchMusicList(id)));

  if (isPending) return <Loader size="sm" />;
  if (isError) {
    return (
      <Text size="sm" c="red">
        {t("The music could not be loaded.")}
      </Text>
    );
  }
  const saved = data.saved.flatMap((id) => data.albums.find((a) => a.id === id) ?? []);
  const section = (label: string, lists: IMusicList[]) =>
    lists.length > 0 && (
      <div>
        <Text size="xs" c="dimmed" fw={600} mb={4}>
          {label}
        </Text>
        {lists.map((l) => {
          const isCurrent = state.source?.id === musicListSourceId(l.id);
          return (
            <UnstyledButton
              key={l.id}
              className={pageClasses.pick}
              disabled={!l.trackCount || start.isPending}
              aria-label={t("Play {{name}}", { name: l.title })}
              onClick={() => (isCurrent ? musicEngine.toggle() : start.mutate(l.id))}
            >
              {l.type === "album" ? <IconDisc size={16} /> : <IconPlaylist size={16} />}
              <Text size="sm" truncate="end" style={{ flex: 1 }} fw={isCurrent ? 600 : undefined}>
                {l.title}
              </Text>
              <Text size="xs" c="dimmed">
                {t("{{count}} tracks", { count: l.trackCount })}
              </Text>
              {isCurrent && state.playing ? <IconPlayerPauseFilled size={14} /> : <IconPlayerPlayFilled size={14} />}
            </UnstyledButton>
          );
        })}
      </div>
    );

  return (
    <Stack gap="md">
      {!data.playlists.length && !saved.length && (
        <Text size="sm" c="dimmed">
          {t("You have no playlists or saved albums yet.")}
        </Text>
      )}
      {section(t("My playlists"), data.playlists)}
      {section(t("Saved albums"), saved)}
      <Button component={Link} to="/music" size="xs" variant="default" leftSection={<IconExternalLink size={14} />} style={{ alignSelf: "flex-start" }}>
        {t("Manage playlists and albums")}
      </Button>
    </Stack>
  );
}

export default function SpaceMusicPanel({ slug }: { slug: string }) {
  const { t } = useTranslation();
  return (
    <Stack gap="md">
      <NowPlaying />
      <Tabs defaultValue="space" keepMounted={false}>
        <Tabs.List mb="sm">
          <Tabs.Tab value="space" leftSection={<IconMusic size={15} />}>
            {t("This space")}
          </Tabs.Tab>
          <Tabs.Tab value="lists" leftSection={<IconPlaylist size={15} />}>
            {t("Playlists and albums")}
          </Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="space">
          <SpaceTracks slug={slug} />
        </Tabs.Panel>
        <Tabs.Panel value="lists">
          <MyLists />
        </Tabs.Panel>
      </Tabs>
    </Stack>
  );
}
