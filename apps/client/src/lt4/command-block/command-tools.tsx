// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** Rechenhilfen (Bereich, Farbe, Drehung) sowie Import und Export der Kette. */
import { useState } from "react";
import { ActionIcon, Alert, Button, ColorInput, Group, Modal, NumberInput, Select, Stack, Tabs, Text, Textarea, TextInput, Tooltip } from "@mantine/core";
import { IconCheck, IconCopy, IconCornerDownLeft, IconInfoCircle } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import type { McCommandEntry } from "@docmost/editor-ext";
import { useCopy } from "./command-entry";
import { areaSelector, axisQuaternion, degToRad, hexToInt, importCommands, parsePos, toSetblocks, type Facing } from "./mc-tools";
import classes from "./command-block.module.css";

function Result({ label, value, onInsert }: { label: string; value: string | null; onInsert: ((v: string) => void) | null }) {
  const { t } = useTranslation();
  const [copied, copy] = useCopy();
  return (
    <div>
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      <Group gap={4} wrap="nowrap">
        <code className={classes.result}>{value ?? "–"}</code>
        <Tooltip label={copied !== null ? t("Copied") : t("Copy")} withinPortal>
          <ActionIcon variant="subtle" color="gray" disabled={!value} onClick={() => value && copy(value)} aria-label={t("Copy")}>
            {copied !== null ? <IconCheck size={16} /> : <IconCopy size={16} />}
          </ActionIcon>
        </Tooltip>
        {onInsert && (
          <Tooltip label={t("Insert at the cursor")} withinPortal>
            <ActionIcon variant="subtle" disabled={!value} onClick={() => value && onInsert(value)} aria-label={t("Insert at the cursor")}>
              <IconCornerDownLeft size={16} />
            </ActionIcon>
          </Tooltip>
        )}
      </Group>
    </div>
  );
}

export function ToolsPanel({ onInsert }: { onInsert: ((v: string) => void) | null }) {
  const { t } = useTranslation();
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [color, setColor] = useState("#ff8800");
  const [deg, setDeg] = useState(90);
  const [axis, setAxis] = useState<"x" | "y" | "z">("y");
  const pa = parsePos(a);
  const pb = parsePos(b);
  const int = hexToInt(color);
  const angle = deg || 0;
  return (
    <Tabs defaultValue="area" keepMounted={false}>
      <Tabs.List mb="sm">
        <Tabs.Tab value="area">{t("Area")}</Tabs.Tab>
        <Tabs.Tab value="color">{t("Color")}</Tabs.Tab>
        <Tabs.Tab value="rotation">{t("Rotation")}</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="area">
        <Stack gap="xs">
          <Text size="xs" c="dimmed">
            {t("Two opposite corners of an area (F3 > Targeted block). Selects everything in between.")}
          </Text>
          <Group grow gap="xs">
            <TextInput size="xs" label={t("Corner 1")} placeholder="10 64 -5" value={a} onChange={(e) => setA(e.currentTarget.value)} error={!!a && !pa} />
            <TextInput size="xs" label={t("Corner 2")} placeholder="20 70 5" value={b} onChange={(e) => setB(e.currentTarget.value)} error={!!b && !pb} />
          </Group>
          <Result label={t("For selectors: @a[…]")} value={pa && pb ? areaSelector(pa, pb) : null} onInsert={onInsert} />
          <Result label={t("For /fill and /clone")} value={pa && pb ? `${pa.join(" ")} ${pb.join(" ")}` : null} onInsert={onInsert} />
        </Stack>
      </Tabs.Panel>
      <Tabs.Panel value="color">
        <Stack gap="xs">
          <ColorInput size="xs" label={t("Color")} value={color} onChange={setColor} popoverProps={{ withinPortal: true }} />
          <Result label={t("In text (color)")} value={int === null ? null : `"${color}"`} onInsert={onInsert} />
          <Result label={t("As a number (leather armour, potions)")} value={int === null ? null : String(int)} onInsert={onInsert} />
          <Result
            label={t("As a list (particles)")}
            value={int === null ? null : `[${[int >> 16, (int >> 8) & 255, int & 255].map((n) => (n / 255).toFixed(2)).join(",")}]`}
            onInsert={onInsert}
          />
        </Stack>
      </Tabs.Panel>
      <Tabs.Panel value="rotation">
        <Stack gap="xs">
          <Group grow gap="xs">
            <NumberInput size="xs" label={t("Angle in degrees")} value={deg} onChange={(v) => setDeg(Number(v))} />
            <Select size="xs" label={t("Axis")} value={axis} data={["x", "y", "z"]} allowDeselect={false} onChange={(v) => v && setAxis(v as "x" | "y" | "z")} comboboxProps={{ withinPortal: true }} />
          </Group>
          <Result label={t("Radians")} value={degToRad(angle)} onInsert={onInsert} />
          <Result label={t("For left_rotation of display entities")} value={axisQuaternion(axis, angle)} onInsert={onInsert} />
        </Stack>
      </Tabs.Panel>
    </Tabs>
  );
}

export function PlaceModal({ opened, onClose, entries }: { opened: boolean; onClose: () => void; entries: McCommandEntry[] }) {
  const { t } = useTranslation();
  const [facing, setFacing] = useState<Facing>("east");
  const [copied, copy] = useCopy();
  const used = entries.filter((e) => e.command.trim());
  const text = toSetblocks(used, facing).join("\n");
  return (
    <Modal opened={opened} onClose={onClose} title={t("Place chain with /setblock")} size="lg" centered>
      <Stack gap="sm">
        <Select
          label={t("Direction of the chain (seen from you)")}
          value={facing}
          allowDeselect={false}
          onChange={(v) => v && setFacing(v as Facing)}
          data={[
            { value: "east", label: t("East") },
            { value: "west", label: t("West") },
            { value: "south", label: t("South") },
            { value: "north", label: t("North") },
            { value: "up", label: t("Up") },
          ]}
        />
        <Textarea readOnly autosize minRows={4} maxRows={14} value={text} classNames={{ input: classes.mono }} aria-label={t("Commands")} />
        <Alert variant="light" color="gray" icon={<IconInfoCircle size={18} />}>
          {t("Run all lines from the same place, e.g. as a function (.mcfunction). In the chat only 256 characters fit; longer lines need a command block. Blocks at the target are replaced.")}
        </Alert>
        <Group justify="flex-end">
          <Button leftSection={copied !== null ? <IconCheck size={16} /> : <IconCopy size={16} />} disabled={!text} onClick={() => copy(text)}>
            {copied !== null ? t("Copied") : t("Copy all")}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

export function ImportModal({ opened, onClose, onImport }: { opened: boolean; onClose: () => void; onImport: (text: string) => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const count = importCommands(text).length;
  return (
    <Modal opened={opened} onClose={onClose} title={t("Paste commands")} size="lg" centered>
      <Stack gap="sm">
        <Text size="sm" c="dimmed">
          {t("One command per line, or the content of a .mcfunction file. Lines with # become notes. The commands are added to the end of the chain.")}
        </Text>
        <Textarea data-autofocus autosize minRows={6} maxRows={16} value={text} onChange={(e) => setText(e.currentTarget.value)} classNames={{ input: classes.mono }} aria-label={t("Commands")} />
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button
            disabled={!count}
            onClick={() => {
              onImport(text);
              setText("");
              onClose();
            }}
          >
            {t("Add {{n}} commands", { n: count })}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
