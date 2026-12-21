import { useAppVersion } from "@/features/workspace/queries/workspace-query.ts";
import { isCloud } from "@/lib/config.ts";
import classes from "@/components/settings/settings.module.css";
import { Indicator, Text, Tooltip } from "@mantine/core";
import React from "react";
import semverGt from "semver/functions/gt";
import { useTranslation } from "react-i18next";
import { LT4_REPO_URL, LT4_VERSION } from "@/lt4/version";

export default function AppVersion() {
  const { t } = useTranslation();
  const { data: appVersion } = useAppVersion(!isCloud());
  // LT4-Fork: Der Update-Hinweis gilt für LT4-Docs, nicht für Docmost.
  const latestVersion = appVersion?.lt4LatestVersion;
  let hasUpdate = false;
  try {
    hasUpdate = !!latestVersion && semverGt(latestVersion, LT4_VERSION);
  } catch (err) {
    console.error(err);
  }

  return (
    <div className={classes.text}>
      <Text
        size="sm"
        c="dimmed"
        component="a"
        display="block"
        href="https://github.com/docmost/docmost/releases"
        target="_blank"
      >
        {appVersion?.currentVersion && <>Docmost v{appVersion.currentVersion}</>}
      </Text>
      <Tooltip
        position="right"
        offset={55}
        label={t("{{latestVersion}} is available", {
          latestVersion: `LT4-Docs v${latestVersion}`,
        })}
        disabled={!hasUpdate}
      >
        <Indicator
          label={t("New update")}
          color="gray"
          inline
          size={16}
          position="middle-end"
          style={{ cursor: "pointer" }}
          disabled={!hasUpdate}
          onClick={(event) => {
            // Ein Klick auf den Text öffnet schon den Link darunter.
            if ((event.target as HTMLElement).closest("a")) return;
            window.open(appVersion?.lt4ReleaseUrl, "_blank");
          }}
        >
          <Text
            size="sm"
            c="dimmed"
            component="a"
            mr={54}
            href={hasUpdate ? appVersion?.lt4ReleaseUrl : LT4_REPO_URL}
            target="_blank"
          >
            LT4-Docs v{LT4_VERSION}
          </Text>
        </Indicator>
      </Tooltip>
    </div>
  );
}
