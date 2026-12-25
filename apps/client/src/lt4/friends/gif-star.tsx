// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Stern auf einem GIF: als Favorit merken oder wieder entfernen.
import { ActionIcon } from "@mantine/core";
import { IconStar, IconStarFilled } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import classes from "./friends.module.css";

export function GifStar({ favorite, onToggle }: { favorite: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  const label = favorite ? t("Remove from favorites") : t("Add to favorites");
  return (
    <ActionIcon
      size={24}
      radius="xl"
      className={classes.gifStar}
      data-favorite={favorite || undefined}
      onClick={onToggle}
      aria-pressed={favorite}
      aria-label={label}
      title={label}
    >
      {favorite ? <IconStarFilled size={14} /> : <IconStar size={14} />}
    </ActionIcon>
  );
}
