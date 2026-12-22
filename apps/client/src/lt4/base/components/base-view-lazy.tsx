// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Datenbank-Ansichten für die Web-App: laden erst, wenn eine Seite eine Datenbank zeigt.
import { type ComponentProps, type ReactNode, Suspense } from "react";
import { Box } from "@mantine/core";
import { ErrorBoundary } from "react-error-boundary";
import { lazyWithPrefetch } from "@/lib/lazy-prefetch.ts";
import { LoadError } from "@/lt4/components/load-error";
import type { BaseView as BaseViewComponent } from "./base-view";
import { BaseTableSkeleton } from "./base-table-skeleton";

const LazyBaseView = lazyWithPrefetch(() => import("./base-view").then((m) => ({ default: m.BaseView })));

export function BaseView(props: ComponentProps<typeof BaseViewComponent>) {
  return (
    <ErrorBoundary fallback={<LoadError />}>
      <Suspense fallback={<BaseTableSkeleton />}>
        <LazyBaseView {...props} />
      </Suspense>
    </ErrorBoundary>
  );
}

export function BasePageView(props: { page: any; editable?: boolean; titleSlot?: ReactNode }) {
  return (
    <Box style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      {props.titleSlot}
      <BaseView pageId={props.page.id} editable={props.editable} />
    </Box>
  );
}
