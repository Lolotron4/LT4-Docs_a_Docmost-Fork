// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Eigene Benachrichtigungen und Erinnerungen (gelten auch für Push).
import { ActionIcon, Popover, Select, Stack, Switch, Text, Tooltip } from "@mantine/core";
import { IconBellCog } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { IHomeworkSettings, useSaveHomeworkSettings } from "./homework-service";

const HOURS = Array.from({ length: 24 }, (_, h) => ({ value: String(h), label: `${String(h).padStart(2, "0")}:00` }));

export function HomeworkSettings({ settings }: { settings: IHomeworkSettings }) {
  const { t } = useTranslation();
  const save = useSaveHomeworkSettings();
  const current = { ...settings, ...(save.isPending ? save.variables : {}) };
  return (
    <Popover position="bottom-end" width={300} withinPortal>
      <Popover.Target>
        <Tooltip label={t("Reminders")}>
          <ActionIcon variant="default" size={36} aria-label={t("Reminders")}>
            <IconBellCog size={18} />
          </ActionIcon>
        </Tooltip>
      </Popover.Target>
      <Popover.Dropdown>
        <Stack gap="sm">
          <Switch
            label={t("Notify me about new and moved entries")}
            checked={current.notifyNew}
            onChange={(e) => save.mutate({ notifyNew: e.currentTarget.checked })}
          />
          <Switch
            label={t("Remind me of open entries")}
            checked={current.remind}
            onChange={(e) => save.mutate({ remind: e.currentTarget.checked })}
          />
          <Select
            label={t("When")}
            disabled={!current.remind}
            allowDeselect={false}
            comboboxProps={{ withinPortal: false }}
            data={[
              { value: "1", label: t("1 day before") },
              { value: "2", label: t("2 days before") },
              { value: "3", label: t("3 days before") },
            ]}
            value={String(current.remindDays)}
            onChange={(v) => v && save.mutate({ remindDays: Number(v) })}
          />
          <Select
            label={t("Starting at")}
            disabled={!current.remind}
            allowDeselect={false}
            comboboxProps={{ withinPortal: false }}
            data={HOURS}
            value={String(current.remindHour)}
            onChange={(v) => v && save.mutate({ remindHour: Number(v) })}
          />
          <Text size="xs" c="dimmed">
            {t("Appears in the bell and, if switched on, as a push notification.")}
          </Text>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}
