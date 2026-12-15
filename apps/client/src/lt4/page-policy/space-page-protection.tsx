// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Bereichseinstellungen > Seitenschutz: Schutz für alle Seiten eines Bereichs
// und die Löschregel "Direkt löschen für alle mit Schreibrecht".
import React, { useEffect, useState } from "react";
import { Alert, Button, Divider, Group, Stack, Switch, Text, Title } from "@mantine/core";
import { IconInfoCircle } from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { queryClient } from "@/main.tsx";
import {
  ISpacePagePolicy,
  NO_SPACE_POLICY,
  getSpacePagePolicy,
  setSpacePagePolicy,
} from "./page-policy-service";
import { PAGE_POLICY_KEY, PROTECTION_FLAG_LABELS, lt4ErrorMessage } from "./page-policy";

const SPACE_POLICY_KEY = "lt4-space-page-policy";

export default function SpacePageProtectionSettings({ spaceId }: { spaceId?: string }) {
  const { t } = useTranslation();
  const { data } = useQuery({
    queryKey: [SPACE_POLICY_KEY, spaceId],
    queryFn: () => getSpacePagePolicy(spaceId!),
    enabled: !!spaceId,
  });
  const [policy, setPolicy] = useState<ISpacePagePolicy>(NO_SPACE_POLICY);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data) setPolicy({ ...NO_SPACE_POLICY, ...data });
  }, [data]);

  const dirty =
    !!data &&
    (Object.keys(NO_SPACE_POLICY) as (keyof ISpacePagePolicy)[]).some(
      (k) => !!data[k] !== !!policy[k],
    );

  const save = async () => {
    if (!spaceId) return;
    setBusy(true);
    try {
      const next = await setSpacePagePolicy({ spaceId, ...policy });
      queryClient.setQueryData([SPACE_POLICY_KEY, spaceId], next);
      queryClient.invalidateQueries({ queryKey: [PAGE_POLICY_KEY] });
      queryClient.invalidateQueries({ queryKey: ["pages"] });
      notifications.show({ message: t("Page protection saved") });
    } catch (err) {
      notifications.show({ color: "red", message: lt4ErrorMessage(err, t, t("An error occurred")) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack gap="sm" mt="md">
      <Title order={5}>{t("Page protection for the whole space")}</Title>
      <Text size="sm" c="dimmed">
        {t(
          "Applies to all pages of this space, in addition to the protection of single pages. Admins of the space and people who manage spaces are not restricted.",
        )}
      </Text>
      {PROTECTION_FLAG_LABELS.map((f) => (
        <Switch
          key={f.key}
          label={t(f.label)}
          description={t(f.description)}
          checked={!!policy[f.key]}
          onChange={(e) => {
            const checked = e.currentTarget.checked;
            setPolicy((prev) => ({ ...prev, [f.key]: checked }));
          }}
        />
      ))}

      <Divider my="xs" />
      <Title order={5}>{t("Deleting pages")}</Title>
      <Switch
        label={t("Everyone with edit access can delete pages directly")}
        description={t(
          "Also people whose role does not allow deleting pages. Without this, the role decides; people without the right can only mark pages for deletion.",
        )}
        checked={policy.directDelete}
        disabled={policy.noDelete}
        onChange={(e) => {
          const checked = e.currentTarget.checked;
          setPolicy((prev) => ({ ...prev, directDelete: checked }));
        }}
      />
      <Alert color="gray" variant="light" p="xs" icon={<IconInfoCircle size={16} />}>
        <Text size="sm">
          {policy.noDelete
            ? t("Only admins can delete pages in this space, so direct deleting has no effect.")
            : t(
                "Pages protected with \"Only admins can delete\" stay protected: the protection of the page is stronger than this setting.",
              )}
        </Text>
      </Alert>

      <Group justify="flex-end">
        <Button loading={busy} disabled={!dirty} onClick={save}>
          {t("Save")}
        </Button>
      </Group>
    </Stack>
  );
}
