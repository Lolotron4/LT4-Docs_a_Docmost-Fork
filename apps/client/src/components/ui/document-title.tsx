import React from "react";
import { Helmet } from "react-helmet-async";
import { gameIconsToEmoji } from "@docmost/editor-ext";
import { getAppName } from "@/lib/config.ts";

type DocumentTitleProps = {
  title?: string;
  withAppName?: boolean;
  children?: React.ReactNode;
};

export function DocumentTitle({
  title,
  withAppName = true,
  children,
}: DocumentTitleProps) {
  const appName = getAppName();

  let documentTitle = appName;
  if (title) {
    documentTitle = withAppName ? `${title} - ${appName}` : title;
  }

  return (
    <Helmet>
      <title>{gameIconsToEmoji(documentTitle)}</title>
      {children}
    </Helmet>
  );
}
