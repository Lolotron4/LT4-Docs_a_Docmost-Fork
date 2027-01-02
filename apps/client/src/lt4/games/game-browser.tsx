// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Spieleliste der Spielauswahl: drei Ansichten, Filter, Sortierung, Favoriten und zuletzt gespielte Spiele.
import { ReactNode, useState } from "react";
import { ActionIcon, Badge, Button, Chip, Group, SegmentedControl, Select, Stack, Text, TextInput, Tooltip, UnstyledButton, VisuallyHidden } from "@mantine/core";
import { IconAdjustmentsHorizontal, IconGridDots, IconLayoutGrid, IconList, IconSearch, IconStar, IconStarFilled, IconX } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { LT4_VERSION } from "../version";
import { GameInfo, GAMES } from "./catalog";
import {
  filterCount, filterGames, GameFilter, gamesById, hasComputer, hasCoop, hasEndless, isNew, KINDS, LENGTHS, NO_FILTER, PACES, SHELF, SORTS, sortGames, useGameShelf, View,
} from "./library";
import { oneDevice } from "./place";
import classes from "./game-browser.module.css";

const VIEW_ICONS: { id: View; label: string; icon: ReactNode }[] = [
  { id: "tiles", label: "Tiles", icon: <IconLayoutGrid size={16} /> },
  { id: "list", label: "List", icon: <IconList size={16} /> },
  { id: "icons", label: "Icons", icon: <IconGridDots size={16} /> },
];
/** So viele zuletzt gespielte Spiele stehen über der Liste */
const RECENT_SHOWN = 6;
const people = (g: GameInfo) => (g.players[0] === g.players[1] ? `${g.players[0]}` : `${g.players[0]}–${g.players[1]}`);

export function GameBrowser({ disabledGames, filter, onFilter, onPick }: {
  disabledGames: string[];
  filter: GameFilter;
  onFilter: (f: GameFilter) => void;
  onPick: (g: GameInfo) => void;
}) {
  const { t } = useTranslation();
  const shelf = useGameShelf();
  const [more, setMore] = useState(false);
  const { view, sort, favorites, recent } = shelf;
  const set = (change: Partial<GameFilter>) => onFilter({ ...filter, ...change });
  const ctx = { t, favorites, recent, version: LT4_VERSION };
  const games = GAMES.filter((g) => !disabledGames.includes(g.id));
  // Zahlen an den Arten: Treffer, wenn man diese Art statt der jetzigen wählt
  const anyKind = filterGames(games, { ...filter, kind: null }, ctx);
  const list = sortGames(filterGames(games, filter, ctx), sort, ctx);
  const count = filterCount(filter);
  const filtered = !!count || !!filter.kind || !!filter.query.trim();
  const groups = sort === "kind" && !filter.kind
    ? KINDS.map((k) => ({ ...k, games: list.filter((g) => SHELF[g.id]?.kinds[0] === k.id) })).filter((k) => k.games.length)
    : null;
  const show = (items: GameInfo[], as: View = view) => <GameSet games={items} view={as} favorites={favorites} onStar={shelf.toggleFavorite} onPick={onPick} />;
  const select = <K extends "length" | "pace">(key: K, label: string, values: readonly { id: string; label: string }[]) => (
    <Select
      size="xs" label={t(label)} placeholder={t("Any")} clearable comboboxProps={{ zIndex: 500 }} value={filter[key]}
      data={values.map((v) => ({ value: v.id, label: t(v.label) }))} onChange={(v) => set({ [key]: v } as Partial<GameFilter>)}
    />
  );
  const toggle = (key: "favorite" | "computer" | "device" | "coop" | "endless" | "fresh", label: string) => (
    <Chip size="xs" checked={filter[key]} onChange={(on) => set({ [key]: on })}>{label}</Chip>
  );
  return (
    <Stack gap="sm">
      <Group gap="xs" wrap="nowrap">
        <TextInput
          style={{ flex: 1 }} leftSection={<IconSearch size={16} />} placeholder={t("Search games…")} aria-label={t("Search games…")} value={filter.query}
          onChange={(e) => set({ query: e.currentTarget.value })} data-autofocus
        />
        <Tooltip label={t("Filter")} withArrow zIndex={450}>
          <ActionIcon
            hiddenFrom="sm" size={36} variant={count ? "filled" : "default"} aria-expanded={more} onClick={() => setMore((x) => !x)}
            aria-label={count ? t("Filter ({{n}} active)", { n: count }) : t("Filter")}
          >
            <IconAdjustmentsHorizontal size={18} />
          </ActionIcon>
        </Tooltip>
        <SegmentedControl
          aria-label={t("View")} value={view} onChange={(v) => shelf.change(() => ({ view: v as View }))}
          data={VIEW_ICONS.map((v) => ({
            value: v.id,
            label: (
              <Tooltip label={t(v.label)} withArrow zIndex={450}>
                <span className={classes.viewIcon}>{v.icon}<VisuallyHidden>{t(v.label)}</VisuallyHidden></span>
              </Tooltip>
            ),
          }))}
        />
      </Group>
      <div className={classes.kinds} role="group" aria-label={t("Type of game")}>
        <Chip size="xs" checked={!filter.kind} onChange={() => set({ kind: null })}>{t("All")} · {anyKind.length}</Chip>
        {KINDS.map((k) => {
          const n = anyKind.filter((g) => SHELF[g.id]?.kinds.includes(k.id)).length;
          return (
            <Chip key={k.id} size="xs" checked={filter.kind === k.id} disabled={!n && filter.kind !== k.id} onChange={(on) => set({ kind: on ? k.id : null })}>
              <span aria-hidden>{k.icon} </span>{t(k.label)} · {n}
            </Chip>
          );
        })}
      </div>
      <Stack gap="xs" visibleFrom={more ? undefined : "sm"}>
        <div className={classes.selects}>
          {!oneDevice() && (
            <Select
              size="xs" label={t("How many of you are playing?")} placeholder={t("Any")} clearable comboboxProps={{ zIndex: 500 }} value={filter.people ? String(filter.people) : null}
              data={[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ value: String(n), label: n === 1 ? t("Just me") : t("{{n}} people", { n }) }))}
              onChange={(v) => set({ people: v ? Number(v) : null })}
            />
          )}
          {select("length", "Duration", LENGTHS)}
          {select("pace", "How you play", PACES)}
          <Select
            size="xs" label={t("Sort by")} allowDeselect={false} comboboxProps={{ zIndex: 500 }} value={sort} data={SORTS.map((o) => ({ value: o.id, label: t(o.label) }))}
            onChange={(v) => v && shelf.change(() => ({ sort: v as (typeof SORTS)[number]["id"] }))}
          />
        </div>
        <Group gap={6}>
          {toggle("favorite", `⭐ ${t("Favorites")}`)}
          {toggle("computer", `🤖 ${t("Against the computer")}`)}
          {toggle("device", `📱 ${t("Together on one device")}`)}
          {!oneDevice() && toggle("coop", `🤝 ${t("Together as a team")}`)}
          {toggle("endless", `♾️ ${t("Endless mode")}`)}
          {games.some((g) => isNew(g, LT4_VERSION)) && toggle("fresh", `✨ ${t("New")}`)}
        </Group>
      </Stack>
      <Group justify="space-between" mih={26}>
        <Text size="xs" c="dimmed" role="status">
          {filtered ? t("{{n}} of {{all}} games", { n: list.length, all: games.length }) : t("{{n}} games", { n: games.length })}
        </Text>
        {filtered && <Button size="compact-xs" variant="subtle" leftSection={<IconX size={12} />} onClick={() => onFilter(NO_FILTER)}>{t("Reset filters")}</Button>}
      </Group>
      {!filtered && <Shortcuts title={t("Favorites")} games={gamesById(favorites, disabledGames)} show={show} />}
      {!filtered && sort !== "recent" && <Shortcuts title={t("Recently played")} games={gamesById(recent, disabledGames).slice(0, RECENT_SHOWN)} show={show} />}
      {groups
        ? groups.map((k) => (
          <section key={k.id} aria-label={t(k.label)}>
            <Text size="sm" fw={700} mb={6}><span aria-hidden>{k.icon} </span>{t(k.label)}</Text>
            {show(k.games)}
          </section>
        ))
        : show(list)}
      {!list.length && (
        <Text size="sm" c="dimmed" ta="center" py="md">
          {filter.favorite && !favorites.length ? t("No favorites yet. Click the star on a game to keep it here.") : t("No games found")}
        </Text>
      )}
      <Text size="xs" c="dimmed">🤖 {t("= can also be played against the computer")}  · 📱 {t("= can be played by several people on one device")} {!oneDevice() && ` · 🤝 ${t("= can be played together as a team")}`} · ♾️ {t("= can be played in endless mode")} · {t("Durations are approximate.")}</Text>
    </Stack>
  );
}

function Shortcuts({ title, games, show }: { title: string; games: GameInfo[]; show: (g: GameInfo[], as: View) => ReactNode }) {
  if (!games.length) return null;
  return (
    <section aria-label={title}>
      <Text size="sm" fw={700} mb={6}>{title}</Text>
      {show(games, "icons")}
    </section>
  );
}

function GameSet({ games, view, favorites, onStar, onPick }: { games: GameInfo[]; view: View; favorites: string[]; onStar: (id: string) => void; onPick: (g: GameInfo) => void }) {
  const { t } = useTranslation();
  if (!games.length) return null;
  return (
    <div className={classes[view]}>
      {games.map((g) => {
        const star = favorites.includes(g.id);
        const label = star ? t("Remove from favorites") : t("Add to favorites");
        const fresh = isNew(g, LT4_VERSION) && <Badge size="xs" variant="light" className={classes.fresh}>{t("New")}</Badge>;
        const length = LENGTHS.find((l) => l.id === SHELF[g.id]?.length);
        const kind = KINDS.find((k) => k.id === SHELF[g.id]?.kinds[0]);
        const signs = `${hasComputer(g) ? "🤖" : ""}${g.local ? "📱" : ""}${!oneDevice() && hasCoop(g) ? "🤝" : ""}${hasEndless(g) ? "♾️" : ""}`;
        return (
          <div key={g.id} className={classes.item}>
            <UnstyledButton className={classes.pick} data-game={g.id} title={view === "icons" ? t(g.about) : undefined} onClick={() => onPick(g)}>
              <span className={classes.icon} aria-hidden>{g.icon}</span>
              <span className={classes.text}>
                <span className={classes.name}>{t(g.name)}{view !== "icons" && fresh}</span>
                {view !== "icons" && <span className={classes.about}>{t(g.about)}</span>}
                {view === "tiles" && <span className={classes.meta}>👤 {people(g)}{length && ` · ${t(length.label)}`}{signs && ` · ${signs}`}</span>}
              </span>
              {view === "list" && (
                <span className={classes.facts}>
                  <span className={classes.kind}>{kind && t(kind.label)}</span>
                  <span className={classes.people}>👤 {people(g)}</span>
                  <span className={classes.length}>{length && t(length.label)}</span>
                  <span className={classes.signs}>{signs}</span>
                </span>
              )}
            </UnstyledButton>
            <ActionIcon
              className={classes.star} data-on={star || undefined} variant="subtle" color={star ? "yellow" : "gray"} size="sm" aria-pressed={star}
              aria-label={`${label}: ${t(g.name)}`} title={label} onClick={() => onStar(g.id)}
            >
              {star ? <IconStarFilled size={14} /> : <IconStar size={14} />}
            </ActionIcon>
          </div>
        );
      })}
    </div>
  );
}
