import React, { type ElementType } from "react";
import type { Editor } from "@tiptap/react";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { ColorSwatch, Menu } from "@mantine/core";
import {
  IconArrowBarDown,
  IconArrowBarLeft,
  IconArrowBarRight,
  IconArrowBarUp,
  IconBoxMargin,
  IconBoxMultiple,
  IconBrush,
  IconColumnInsertRight,
  IconColumnRemove,
  IconEraser,
  IconPalette,
  IconRowInsertBottom,
  IconRowRemove,
  IconSquareToggle,
  IconTableRow,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { divideCell, type DivideSide } from "@docmost/editor-ext";
import { CustomColorSection } from "@/lt4/colors/custom-color-section";
import { useTableClear } from "../hooks/use-table-clear";
import { TABLE_COLORS } from "../../table-background-color";
import { AlignmentSubmenu } from "./alignment-submenu";
import { SizeSubmenu } from "./size-submenu";

// side on which the new, empty cell appears
const DIVIDE_ITEMS: { name: string; side: DivideSide; icon: ElementType }[] = [
  { name: "New cell on the left", side: "left", icon: IconArrowBarLeft },
  { name: "New cell on the right", side: "right", icon: IconArrowBarRight },
  { name: "New cell above", side: "up", icon: IconArrowBarUp },
  { name: "New cell below", side: "down", icon: IconArrowBarDown },
];

interface CellChevronMenuProps {
  editor: Editor;
  cellPos: number;
  tableNode: ProseMirrorNode;
  tablePos: number;
}

export const CellChevronMenu = React.memo(function CellChevronMenu({
  editor,
  cellPos,
  tableNode,
  tablePos,
}: CellChevronMenuProps) {
  const { t } = useTranslation();

  const clearCell = useTableClear(editor, tableNode, tablePos, {
    kind: "cell",
    cellPos,
  });

  const setBackground = (color: string, name: string) => {
    editor
      .chain()
      .focus()
      .updateAttributes("tableCell", {
        backgroundColor: color || null,
        backgroundColorName: color ? name : null,
      })
      .updateAttributes("tableHeader", {
        backgroundColor: color || null,
        backgroundColorName: color ? name : null,
      })
      .run();
  };

  return (
    <>
      <Menu.Sub position="right-start">
        <Menu.Sub.Target>
          <Menu.Sub.Item leftSection={<IconPalette size={16} />}>
            {t("Background color")}
          </Menu.Sub.Item>
        </Menu.Sub.Target>
        <Menu.Sub.Dropdown>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: 8,
              padding: 8,
            }}
          >
            {TABLE_COLORS.map((c) => (
              <button
                key={c.name}
                type="button"
                onClick={() => setBackground(c.color, c.name)}
                aria-label={t(c.name)}
                style={{
                  border: "none",
                  background: "transparent",
                  padding: 0,
                  cursor: "pointer",
                }}
              >
                <ColorSwatch
                  color={c.color || "#ffffff"}
                  size={22}
                  style={{
                    border: c.color === "" ? "1px solid #e5e7eb" : undefined,
                  }}
                />
              </button>
            ))}
          </div>
          <div style={{ padding: "0 8px 8px", width: 200 }}>
            <CustomColorSection
              kind="table"
              presetColors={TABLE_COLORS.map((c) => c.color)}
              onApply={(color) => setBackground(color, "custom")}
            />
          </div>
        </Menu.Sub.Dropdown>
      </Menu.Sub>

      <AlignmentSubmenu editor={editor} />
      <SizeSubmenu editor={editor} kind="row" />
      <SizeSubmenu editor={editor} kind="column" />

      <Menu.Item
        leftSection={<IconBrush size={16} />}
        onClick={() => editor.chain().focus().startFormatPainter().run()}
      >
        {t("Copy formatting")}
      </Menu.Item>

      <Menu.Item
        leftSection={<IconBoxMargin size={16} />}
        onClick={() => editor.chain().focus().mergeCells().run()}
        disabled={!editor?.can().mergeCells()}
      >
        {t("Merge cells")}
      </Menu.Item>
      <Menu.Sub position="right-start">
        <Menu.Sub.Target>
          <Menu.Sub.Item leftSection={<IconSquareToggle size={16} />}>
            {t("Split cell")}
          </Menu.Sub.Item>
        </Menu.Sub.Target>
        <Menu.Sub.Dropdown>
          {DIVIDE_ITEMS.map((item) => (
            <Menu.Item
              key={item.side}
              leftSection={<item.icon size={16} />}
              onClick={() => divideCell(editor, item.side, cellPos)}
            >
              {t(item.name)}
            </Menu.Item>
          ))}
          {editor.can().splitCell() && (
            <Menu.Item
              leftSection={<IconBoxMultiple size={16} />}
              onClick={() => editor.chain().focus().splitCell().run()}
            >
              {t("Back into single cells")}
            </Menu.Item>
          )}
        </Menu.Sub.Dropdown>
      </Menu.Sub>
      <Menu.Item
        leftSection={<IconTableRow size={16} />}
        onClick={() => editor.chain().focus().toggleHeaderCell().run()}
      >
        {t("Toggle header cell")}
      </Menu.Item>

      <Menu.Divider />

      <Menu.Item
        leftSection={<IconColumnInsertRight size={16} />}
        onClick={() => editor.chain().focus().addColumnAfter().run()}
      >
        {t("Add column right")}
      </Menu.Item>
      <Menu.Item
        leftSection={<IconRowInsertBottom size={16} />}
        onClick={() => editor.chain().focus().addRowAfter().run()}
      >
        {t("Add row below")}
      </Menu.Item>

      <Menu.Item leftSection={<IconEraser size={16} />} onClick={clearCell}>
        {t("Clear cell")}
      </Menu.Item>
      <Menu.Item
        leftSection={<IconColumnRemove size={16} />}
        onClick={() => editor.chain().focus().deleteColumn().run()}
      >
        {t("Delete column")}
      </Menu.Item>
      <Menu.Item
        leftSection={<IconRowRemove size={16} />}
        onClick={() => editor.chain().focus().deleteRow().run()}
      >
        {t("Delete row")}
      </Menu.Item>
    </>
  );
});
