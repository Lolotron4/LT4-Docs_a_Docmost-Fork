// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Dialog "Bearbeitung sperren" – für Personen oder Gruppen, mit Dauer, Bereich und Grund.
import { useEffect, useMemo, useState } from "react";
import {
  Button,
  Checkbox,
  Group,
  Modal,
  SegmentedControl,
  Select,
  Stack,
  Text,
  Textarea,
} from "@mantine/core";
import { DateTimePicker } from "@mantine/dates";
import { useDebouncedValue } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import { useQueryClient } from "@tanstack/react-query";
import dayjs from "dayjs";
import { useTranslation } from "react-i18next";
import { useWorkspaceMembersQuery } from "@/features/workspace/queries/workspace-query.ts";
import { useGetGroupsQuery } from "@/features/group/queries/group-query.ts";
import { useGetSpacesQuery } from "@/features/space/queries/space-query.ts";
import useCurrentUser from "@/features/user/hooks/use-current-user";
import {
  createEditTimeout,
  DURATION_PRESETS,
  EDIT_TIMEOUTS_KEY,
} from "./edit-timeout-service";

const errorMessage = (err: any) => {
  const msg = err?.response?.data?.message ?? err?.message;
  return Array.isArray(msg) ? msg.join(", ") : msg;
};

interface Props {
  opened: boolean;
  onClose: () => void;
  /** Person vorauswählen (z. B. aus der Mitgliederliste) */
  presetUser?: { id: string; name: string } | null;
}

type Option = { value: string; label: string };

export function EditTimeoutModal({ opened, onClose, presetUser }: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { data: me } = useCurrentUser();

  const [targetType, setTargetType] = useState<"user" | "group">("user");
  const [userId, setUserId] = useState<string | null>(null);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [spaceId, setSpaceId] = useState<string>("all");
  const [duration, setDuration] = useState<string>("60");
  const [until, setUntil] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [blockComments, setBlockComments] = useState(true);
  const [saving, setSaving] = useState(false);

  const [userSearch, setUserSearch] = useState("");
  const [groupSearch, setGroupSearch] = useState("");
  const [debUser] = useDebouncedValue(userSearch, 300);
  const [debGroup] = useDebouncedValue(groupSearch, 300);
  const { data: members } = useWorkspaceMembersQuery({ query: debUser, limit: 25 });
  const { data: groups } = useGetGroupsQuery({ query: debGroup, limit: 25 });
  const { data: spaces } = useGetSpacesQuery({ limit: 100 });

  useEffect(() => {
    if (!opened) return;
    setTargetType("user");
    setUserId(presetUser?.id ?? null);
    setGroupId(null);
    setSpaceId("all");
    setDuration("60");
    setUntil(null);
    setReason("");
    setBlockComments(true);
  }, [opened, presetUser?.id]);

  // Gewählte Einträge behalten, auch wenn die Suche sie nicht mehr liefert
  const [knownUsers, setKnownUsers] = useState<Option[]>([]);
  const [knownGroups, setKnownGroups] = useState<Option[]>([]);
  useEffect(() => {
    const fresh = (members?.items ?? [])
      .filter((u: any) => u.id !== me?.user?.id && !u.deactivatedAt)
      .map((u: any) => ({ value: u.id, label: u.name || u.email }));
    setKnownUsers((prev) => [...prev, ...fresh.filter((o) => !prev.some((p) => p.value === o.value))]);
  }, [members, me?.user?.id]);
  useEffect(() => {
    const fresh = (groups?.items ?? []).map((g) => ({ value: g.id, label: g.name }));
    setKnownGroups((prev) => [...prev, ...fresh.filter((o) => !prev.some((p) => p.value === o.value))]);
  }, [groups]);

  const userOptions = useMemo(() => {
    const opts = [...knownUsers];
    if (presetUser && !opts.some((o) => o.value === presetUser.id)) {
      opts.unshift({ value: presetUser.id, label: presetUser.name });
    }
    return opts;
  }, [knownUsers, presetUser]);

  const spaceOptions: Option[] = [
    { value: "all", label: t("All spaces") },
    ...(spaces?.items ?? []).map((s) => ({ value: s.id, label: s.name })),
  ];

  const preset = DURATION_PRESETS.find((p) => p.value === duration);
  const untilDate = until ? new Date(until) : null;
  const untilInvalid = duration === "custom" && (!untilDate || untilDate.getTime() <= Date.now());
  const hasTarget = targetType === "user" ? !!userId : !!groupId;

  const submit = async () => {
    if (!hasTarget || untilInvalid) return;
    setSaving(true);
    try {
      await createEditTimeout({
        userId: targetType === "user" ? userId : null,
        groupId: targetType === "group" ? groupId : null,
        spaceId: spaceId === "all" ? null : spaceId,
        minutes: preset && preset.minutes > 0 ? preset.minutes : null,
        endsAt: duration === "custom" && untilDate ? untilDate.toISOString() : null,
        reason: reason.trim() || null,
        blockComments,
      });
      notifications.show({ message: t("Editing timeout started") });
      void queryClient.invalidateQueries({ queryKey: [EDIT_TIMEOUTS_KEY] });
      onClose();
    } catch (err) {
      notifications.show({ color: "red", message: errorMessage(err) || t("Failed to start the timeout") });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal opened={opened} onClose={onClose} title={t("Pause editing")} size="lg">
      <Stack gap="md">
        <Text size="sm" c="dimmed">
          {t(
            "The person or group can still read pages, but cannot edit, create, move or delete pages until the timeout ends. Open editors switch to read-only immediately.",
          )}
        </Text>

        <SegmentedControl
          value={targetType}
          onChange={(v) => setTargetType(v as "user" | "group")}
          data={[
            { value: "user", label: t("Person") },
            { value: "group", label: t("Group") },
          ]}
        />

        {targetType === "user" ? (
          <Select
            label={t("Person")}
            placeholder={t("Search for a person")}
            data={userOptions}
            value={userId}
            onChange={(v) => setUserId((v as string) ?? null)}
            searchable
            searchValue={userSearch}
            onSearchChange={setUserSearch}
            nothingFoundMessage={t("No members found")}
            data-testid="lt4-timeout-user"
            comboboxProps={{ withinPortal: true }}
          />
        ) : (
          <Select
            label={t("Group")}
            description={t("Members with your role or a higher one stay unaffected.")}
            placeholder={t("Search for a group")}
            data={knownGroups}
            value={groupId}
            onChange={(v) => setGroupId((v as string) ?? null)}
            searchable
            searchValue={groupSearch}
            onSearchChange={setGroupSearch}
            nothingFoundMessage={t("No groups found")}
            comboboxProps={{ withinPortal: true }}
          />
        )}

        <Group grow align="flex-start">
          <Select
            label={t("Duration")}
            data={DURATION_PRESETS.map((p) => ({ value: p.value, label: t(p.label) }))}
            value={duration}
            onChange={(v) => setDuration(v ?? "60")}
            allowDeselect={false}
            data-testid="lt4-timeout-duration"
            comboboxProps={{ withinPortal: true }}
          />
          <Select
            label={t("Where")}
            data={spaceOptions}
            value={spaceId}
            onChange={(v) => setSpaceId(v ?? "all")}
            allowDeselect={false}
            searchable
            comboboxProps={{ withinPortal: true }}
          />
        </Group>

        {duration === "custom" && (
          <DateTimePicker
            label={t("Ends at")}
            value={until}
            onChange={(v) => setUntil(v as string | null)}
            valueFormat="DD.MM.YYYY HH:mm"
            minDate={dayjs().format("YYYY-MM-DD")}
            popoverProps={{ withinPortal: true }}
            error={until && untilInvalid ? t("The end must be in the future") : null}
          />
        )}

        <Textarea
          label={t("Reason")}
          description={t("Shown to the affected people.")}
          placeholder={t("e.g. Deleted content of others")}
          value={reason}
          onChange={(e) => setReason(e.currentTarget.value)}
          maxLength={500}
          autosize
          minRows={2}
        />

        <Checkbox
          label={t("Also block comments")}
          checked={blockComments}
          onChange={(e) => setBlockComments(e.currentTarget.checked)}
        />

        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button
            color="orange"
            onClick={submit}
            loading={saving}
            disabled={!hasTarget || untilInvalid}
          >
            {t("Pause editing")}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
