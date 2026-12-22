// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Eigene Seite "Dateien umwandeln" (Seitenleiste), ohne Bezug zu einer Seite.
import { Container, Stack, Text, Title } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import { ConvertPanel } from "./convert-panel";

export default function ConvertPage() {
  const { t } = useTranslation();
  return (
    <Container size="sm" pt="xl" pb="xl">
      <DocumentTitle title={t("Convert files")} />
      <Stack gap="md">
        <div>
          <Title order={2}>{t("Convert files")}</Title>
          <Text size="sm" c="dimmed">
            {t("PDF to Word, PDF to images, Word to PDF, images to PDF, and converting or compressing audio files. The conversion runs in your browser. Only Word to PDF with the office service sends the file to this server.")}
          </Text>
        </div>
        <ConvertPanel request={{}} />
      </Stack>
    </Container>
  );
}
