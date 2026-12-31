// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import React, { useState } from "react";
import type { Editor } from "@tiptap/react";
import { Button, Group, Menu, NumberInput } from "@mantine/core";
import {
  IconArrowAutofitHeight,
  IconArrowAutofitWidth,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  getTableSize,
  MAX_TABLE_SIZE,
  MIN_COLUMN_WIDTH,
  MIN_ROW_HEIGHT,
  setTableSize,
  type TableSizeKind,
} from "@docmost/editor-ext";

interface SizeSubmenuProps {
  editor: Editor;
  kind: TableSizeKind;
  /** Zeile oder Spalte des Griffs, sonst gilt die Auswahl. */
  index?: number;
}

export function SizeSubmenu({ editor, kind, index }: SizeSubmenuProps) {
  const { t } = useTranslation();
  const Icon = kind === "row" ? IconArrowAutofitHeight : IconArrowAutofitWidth;

  return (
    <Menu.Sub position="right-start">
      <Menu.Sub.Target>
        <Menu.Sub.Item leftSection={<Icon size={16} />}>
          {t(kind === "row" ? "Row height" : "Column width")}
        </Menu.Sub.Item>
      </Menu.Sub.Target>
      <Menu.Sub.Dropdown>
        <SizeForm editor={editor} kind={kind} index={index} />
      </Menu.Sub.Dropdown>
    </Menu.Sub>
  );
}

// Eigene Komponente: wird erst beim Öffnen eingehängt und liest dann die aktuelle Größe
function SizeForm({ editor, kind, index }: SizeSubmenuProps) {
  const { t } = useTranslation();
  const [current] = useState(() => getTableSize(editor, kind, index));
  const [value, setValue] = useState<number | string>(
    current.size ?? current.shown ?? "",
  );
  const size = Number(value);
  const valid = value !== "" && size > 0;
  const apply = () => valid && setTableSize(editor, kind, size, index);

  return (
    <div
      style={{ padding: 8, width: 210 }}
      // Mantine-Menüs reagieren sonst auf Tasten im Eingabefeld
      onKeyDown={(e) => {
        if (e.key !== "Escape") e.stopPropagation();
      }}
    >
      <NumberInput
        size="xs"
        label={t(kind === "row" ? "Height in pixels" : "Width in pixels")}
        value={value}
        onChange={(next) => setValue(Number(next) || "")}
        min={kind === "row" ? MIN_ROW_HEIGHT : MIN_COLUMN_WIDTH}
        max={MAX_TABLE_SIZE}
        step={10}
        allowDecimal={false}
        allowNegative={false}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            apply();
          }
        }}
      />
      <Group gap={6} mt={8} grow>
        <Button
          size="compact-xs"
          variant="default"
          onClick={() => {
            setTableSize(editor, kind, null, index);
            const { shown } = getTableSize(editor, kind, index);
            setValue(shown ?? "");
          }}
        >
          {t("Automatic")}
        </Button>
        <Button size="compact-xs" onClick={apply} disabled={!valid}>
          {t("Apply")}
        </Button>
      </Group>
    </div>
  );
}
