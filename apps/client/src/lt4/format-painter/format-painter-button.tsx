// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Nur relative Importe: die Client-App nutzt diese Datei mit.
import type { MouseEvent } from "react";
import { ActionIcon, Tooltip, type ActionIconProps } from "@mantine/core";
import { IconBrush } from "@tabler/icons-react";
import { useEditorState, type Editor } from "@tiptap/react";
import { getFormatPainterMode } from "@docmost/editor-ext";

type Props = ActionIconProps & {
  editor: Editor | null;
  /** Beschriftung, solange der Pinsel ruht bzw. aktiv ist. */
  label: string;
  activeLabel: string;
  activeClassName?: string;
  iconSize?: number;
  withinPortal?: boolean;
};

/** Einmal klicken: für ein Ziel. Doppelklick: bis Esc oder erneutem Klick. */
export function FormatPainterButton({
  editor,
  label,
  activeLabel,
  activeClassName,
  iconSize = 16,
  withinPortal = true,
  className,
  ...props
}: Props) {
  const mode = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e && !e.isDestroyed ? getFormatPainterMode(e) : "off",
  });
  const active = !!mode && mode !== "off";

  const onClick = (event: MouseEvent) => {
    if (!editor?.isInitialized || event.detail > 2) return;
    const chain = editor.chain().focus(undefined, { scrollIntoView: false });
    if (event.detail === 2) chain.startFormatPainter({ sticky: true }).run();
    else if (active) chain.stopFormatPainter().run();
    else chain.startFormatPainter().run();
  };

  return (
    <Tooltip
      label={active ? activeLabel : label}
      withArrow
      multiline
      maw={260}
      withinPortal={withinPortal}
    >
      <ActionIcon
        {...props}
        className={[className, active && activeClassName].filter(Boolean).join(" ")}
        aria-label={label}
        aria-pressed={active}
        onMouseDown={(e) => e.preventDefault()}
        onClick={onClick}
      >
        <IconBrush size={iconSize} />
      </ActionIcon>
    </Tooltip>
  );
}
