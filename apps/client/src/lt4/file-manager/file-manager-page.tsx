// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Seiten des Datei-Managers: /files (alle Bereiche) und /s/:spaceSlug/files.
import { useParams } from "react-router-dom";
import { Container, Group, Loader, Text, Title } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import { useGetSpaceBySlugQuery } from "@/features/space/queries/space-query.ts";
import FileManager from "./file-manager";

export default function FileManagerPage() {
  const { t } = useTranslation();
  return (
    <Container size={1100} py="lg">
      <DocumentTitle title={t("Files")} />
      <Title order={3} mb="xs">
        {t("Files")}
      </Title>
      <Text size="sm" c="dimmed" mb="md">
        {t(
          "All files and images in the spaces you can see: search, check where they are used, download them and remove files nobody needs anymore.",
        )}
      </Text>
      <FileManager />
    </Container>
  );
}

export function SpaceFilesPage() {
  const { t } = useTranslation();
  const { spaceSlug } = useParams();
  const { data: space, isLoading } = useGetSpaceBySlugQuery(spaceSlug);
  return (
    <Container size={1100} py="lg">
      <DocumentTitle title={`${t("Files")}${space ? ` – ${space.name}` : ""}`} />
      <Title order={3} mb="xs">
        {t("Files")}
        {space ? ` – ${space.name}` : ""}
      </Title>
      <Text size="sm" c="dimmed" mb="md">
        {t("All files and images in this space.")}
      </Text>
      {isLoading || !space ? (
        <Group justify="center" p="xl">
          <Loader size="sm" />
        </Group>
      ) : (
        <FileManager spaceId={space.id} />
      )}
    </Container>
  );
}
