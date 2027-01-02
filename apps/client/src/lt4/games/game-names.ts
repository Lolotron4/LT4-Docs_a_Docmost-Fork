// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { useTranslation } from "react-i18next";
import { gameInfo } from "./catalog";
import { IGame, isShared } from "./games-service";

/** Namen der Plätze: Person oder "Computer n". */
export function useSeatName(game: IGame | undefined) {
  const { t } = useTranslation();
  return (seat: number): string => {
    const s = game?.seats[seat];
    if (!s) return "?";
    if (typeof s.local === "string") return s.local || s.name || t("Player {{n}}", { n: seat + 1 });
    if (s.guest) return t("{{name}} (guest)", { name: s.name ?? "?" });
    if (!s.bot) return s.name ?? t("Former member");
    const n = game!.seats.slice(0, seat + 1).filter((x) => x.bot).length;
    return game!.seats.filter((x) => x.bot).length > 1 ? t("Computer {{n}}", { n }) : t("Computer");
  };
}

/** Name und Symbol eines Spiels; unbekannte Spiele (neuerer Server) behalten ihre Kennung. */
export function useGameLabel() {
  const { t } = useTranslation();
  return (id: string) => {
    const info = gameInfo(id);
    return { name: info ? t(info.name) : id, icon: info?.icon ?? "🎮" };
  };
}

/** Gewählte Einstellungen als kurzer Text. */
export function useOptionText() {
  const { t } = useTranslation();
  return (game: string, options: Record<string, unknown>) =>
    (gameInfo(game)?.options ?? [])
      .filter((o) => o.values && (!o.when || o.when(options as Record<string, string | number | boolean>)))
      .map((o) => {
        const v = o.values!.find((x) => x.value === options[o.key]);
        return v ? `${t(o.label)}: ${t(v.label)}` : null;
      })
      .filter(Boolean)
      .join(" · ");
}

export function useResultText(game: IGame | undefined, meId: string | undefined) {
  const { t } = useTranslation();
  const nameOf = useSeatName(game);
  if (!game) return "";
  if (game.status === "cancelled") return t("Game cancelled");
  if (!game.result) return "";
  const { winners } = game.result;
  if (!winners.length && game.game === "outbreak") return game.options.mode === "free" ? t("Simulation finished") : t("The city has fallen");
  if (!winners.length && game.game === "march") return t("The computer wins");
  if (!winners.length && game.game === "feud" && game.result.reason !== "Both fortresses held out equally well") return t("The computer wins");
  if (!winners.length && game.game === "runes") return t("Your run is over");
  if (!winners.length && game.game === "starwatch") return t("The swarm was stronger this time");
  if (!winners.length && game.game === "heap") return t("Game over");
  if (!winners.length) return game.seats.length > 1 || game.game === "feud" ? t("It is a draw") : t("Game over");
  if (winners.length === 1 && !isShared(game) && game.seats[winners[0]]?.userId === meId) return t("You won!");
  return t("Winner: {{names}}", { names: winners.map(nameOf).join(", ") });
}
