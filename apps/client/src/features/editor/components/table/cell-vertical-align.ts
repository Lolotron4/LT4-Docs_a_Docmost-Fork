// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import type { ElementType } from "react";
import {
  IconAlignBoxCenterBottom,
  IconAlignBoxCenterMiddle,
  IconAlignBoxCenterTop,
} from "@tabler/icons-react";
import type { CellVerticalAlign } from "@docmost/editor-ext";

export const VERTICAL_ALIGN_ITEMS: {
  name: string;
  value: CellVerticalAlign;
  icon: ElementType;
}[] = [
  { name: "Align top", value: "top", icon: IconAlignBoxCenterTop },
  { name: "Align middle", value: "middle", icon: IconAlignBoxCenterMiddle },
  { name: "Align bottom", value: "bottom", icon: IconAlignBoxCenterBottom },
];
