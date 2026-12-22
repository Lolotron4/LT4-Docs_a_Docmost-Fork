// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Format und Qualität wählen ("Dateien umwandeln" und Musik-Player, auch App).
import { Group, Select, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import type { AudioConvertOptions, AudioFormat, AudioQuality } from "./audio-convert";

type Props = {
  value: AudioConvertOptions;
  onChange: (next: AudioConvertOptions) => void;
  disabled?: boolean;
  /** WAV wird größer statt kleiner und ist beim Komprimieren sinnlos */
  withWav?: boolean;
};

export function AudioOptions({ value, onChange, disabled, withWav }: Props) {
  const { t } = useTranslation();
  return (
    <Stack gap={4}>
      <Group grow align="flex-end">
        <Select
          label={t("Format")}
          value={value.format}
          onChange={(v) => v && onChange({ ...value, format: v as AudioFormat })}
          data={[
            { value: "mp3", label: t("MP3 (plays everywhere)") },
            { value: "ogg", label: "OGG (Vorbis)" },
            ...(withWav ? [{ value: "wav", label: t("WAV (uncompressed, large)") }] : []),
          ]}
          allowDeselect={false}
          disabled={disabled}
        />
        <Select
          label={t("Quality")}
          value={value.quality}
          onChange={(v) => v && onChange({ ...value, quality: v as AudioQuality })}
          data={[
            { value: "high", label: t("High (approx. 256 kbit/s)") },
            { value: "standard", label: t("Standard (approx. 192 kbit/s)") },
            { value: "small", label: t("Small (approx. 128 kbit/s)") },
            { value: "speech", label: t("Speech (approx. 64 kbit/s, mono)") },
          ]}
          allowDeselect={false}
          disabled={disabled || value.format === "wav"}
        />
      </Group>
      <Text size="xs" c="dimmed">
        {t("The conversion runs on your device. Compressing again a file that is already compressed costs some quality.")}
      </Text>
    </Stack>
  );
}
