import { CommandProps, EmojiMenuItemType } from "./types";
import { searchGameIcons } from "@docmost/editor-ext";
import { pickableCustomEmojis } from "@/lt4/game-icons/custom-emojis";
import { buildEmojiIndex, isGameIcon, getFrequentlyUsedEmoji, sortFrequentlyUsedEmoji } from "./utils";

const MAX_RESULTS = 5;

const searchEmoji = async (query: string): Promise<EmojiMenuItemType[]> => {
  if (query === "") {
    return sortFrequentlyUsedEmoji(getFrequentlyUsedEmoji());
  }

  const q = query.toLowerCase();
  const index = await buildEmojiIndex();

  const emojis = index
    .filter((e) => !isGameIcon(e.id) && (e.name.includes(q) || e.id.includes(q)))
    .slice(0, MAX_RESULTS);
  const custom = pickableCustomEmojis()
    .filter((e) => e.name.includes(q))
    .slice(0, MAX_RESULTS);
  // LT4: Spiele, deren Name so beginnt, zuerst, übrige Game-Icons nach den Emojis
  const found = searchGameIcons(q);
  const named = found.filter((i) => i.group === "games" && i.name.toLowerCase().startsWith(q));
  const games = named.slice(0, MAX_RESULTS);
  const others = found.filter((i) => !named.includes(i)).slice(0, MAX_RESULTS - games.length);

  return [...custom, ...games, ...emojis, ...others]
    .map((entry) => ({
      id: entry.id,
      emoji: entry.native,
      command: ({ editor, range }: CommandProps) => {
        editor.chain().focus().deleteRange(range).insertContent(entry.native + " ").run();
      },
    }));
};

export const getEmojiItems = async ({
  query,
}: {
  query: string;
}): Promise<EmojiMenuItemType[]> => {
  return searchEmoji(query);
};

export default getEmojiItems;
