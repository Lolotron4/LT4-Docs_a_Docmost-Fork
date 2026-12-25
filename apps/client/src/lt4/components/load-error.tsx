// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { Alert, Button, Group, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

/** Nachgeladener Teil fehlt (ohne Netz, nach einem Update): Hinweis statt leerer Seite. */
export function LoadError() {
  const { t } = useTranslation();
  return (
    <Alert color="gray" variant="light" my="xs">
      <Group justify="space-between" gap="xs">
        <Text size="sm">{t("Something went wrong")}</Text>
        <Button variant="default" size="xs" onClick={() => window.location.reload()}>
          {t("Reload")}
        </Button>
      </Group>
    </Alert>
  );
}
