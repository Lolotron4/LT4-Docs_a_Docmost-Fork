// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** Einstellungen des Redstone-Simulators (Web + App, nur relative Importe). */
import { useState } from "react";
import { Button, Fieldset, Group, Modal, NumberInput, Select, SimpleGrid, Stack, Switch, Text, TextInput, Textarea } from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  normalizeRedstoneView,
  normalizeRsSize,
  RS_MAX_H,
  RS_MAX_W,
  type RedstoneAttributes,
  type RsMap,
  rsInside,
  rsPos,
} from "@docmost/editor-ext";

export const clampHeight = (v: unknown) => Math.max(240, Math.min(1000, Math.round(Number(v)) || 420));

export default function RedstoneSettingsModal(props: {
  attrs: RedstoneAttributes;
  blocks: RsMap;
  onClose: () => void;
  onSave: (next: Partial<RedstoneAttributes>) => void;
}) {
  const { t } = useTranslation();
  const { attrs, blocks } = props;
  const [title, setTitle] = useState(attrs.title ?? "");
  const [prompt, setPrompt] = useState(attrs.prompt ?? "");
  const start = normalizeRsSize(attrs.width, attrs.layers, attrs.depth);
  const [width, setWidth] = useState<number | string>(start.w);
  const [layers, setLayers] = useState<number | string>(start.h);
  const [depth, setDepth] = useState<number | string>(start.l);
  const [view, setView] = useState(normalizeRedstoneView(attrs.view));
  const [height, setHeight] = useState<number | string>(clampHeight(attrs.height));
  const [showPower, setShowPower] = useState(attrs.showPower !== false);
  const [allowExplore, setAllowExplore] = useState(attrs.allowExplore !== false);
  const size = normalizeRsSize(width, layers, depth);
  const lost = [...blocks.keys()].filter((k) => !rsInside(size, ...rsPos(k))).length;

  return (
    <Modal opened onClose={props.onClose} title={t("Redstone simulator")} size="lg">
      <Stack gap="sm">
        <TextInput label={t("Title")} value={title} onChange={(e) => setTitle(e.currentTarget.value)} maxLength={120} />
        <Textarea
          label={t("Instructions for readers")}
          value={prompt}
          onChange={(e) => setPrompt(e.currentTarget.value)}
          autosize
          minRows={2}
          maxRows={6}
        />
        <Fieldset legend={t("Building plot")}>
          <SimpleGrid cols={3} spacing="sm">
            <NumberInput label={t("Width (west–east)")} value={width} min={3} max={RS_MAX_W} onChange={(v) => setWidth(Number(v) || "")} />
            <NumberInput label={t("Depth (north–south)")} value={depth} min={3} max={RS_MAX_W} onChange={(v) => setDepth(Number(v) || "")} />
            <NumberInput label={t("Layers")} value={layers} min={2} max={RS_MAX_H} onChange={(v) => setLayers(Number(v) || "")} />
          </SimpleGrid>
          {lost > 0 && (
            <Text size="xs" c="red" mt={6}>
              {t("{{count}} blocks lie outside the new plot and will be removed.", { count: lost })}
            </Text>
          )}
        </Fieldset>
        <Fieldset legend={t("Display")}>
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
            <Select
              label={t("View when opening")}
              value={view}
              allowDeselect={false}
              comboboxProps={{ withinPortal: true }}
              data={[
                { value: "split", label: t("2D and 3D side by side") },
                { value: "2d", label: "2D" },
                { value: "3d", label: "3D" },
              ]}
              onChange={(v) => setView(normalizeRedstoneView(v))}
            />
            <NumberInput label={t("Height (pixels)")} value={height} min={240} max={1000} step={20} onChange={(v) => setHeight(Number(v) || "")} />
          </SimpleGrid>
          <Switch
            mt="sm"
            label={t("Show signal strength as a number (2D)")}
            checked={showPower}
            onChange={(e) => setShowPower(e.currentTarget.checked)}
          />
        </Fieldset>
        <Fieldset legend={t("Readers")}>
          <Switch
            label={t("May try out changes (own copy, not saved)")}
            checked={allowExplore}
            onChange={(e) => setAllowExplore(e.currentTarget.checked)}
          />
          <Text size="xs" c="dimmed" mt={6}>
            {t("Levers, buttons and pressure plates can always be operated by readers.")}
          </Text>
        </Fieldset>
        <Group justify="flex-end" mt="xs">
          <Button variant="default" onClick={props.onClose}>
            {t("Cancel")}
          </Button>
          <Button
            onClick={() =>
              props.onSave({
                title: title.trim(),
                prompt,
                width: size.w,
                layers: size.h,
                depth: size.l,
                view,
                height: clampHeight(height),
                showPower,
                allowExplore,
              })
            }
          >
            {t("Save")}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
