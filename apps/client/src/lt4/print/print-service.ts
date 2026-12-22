// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// API der Druckvorlagen (/api/lt4-print-templates/*) und eingebaute Vorlagen.
import api from "@/lib/api-client";
import { normalizePrintConfig, type PrintConfig } from "@docmost/editor-ext";

export type PrintTemplateScope = "private" | "workspace" | "page";

export interface IPrintTemplate {
  id: string;
  scope: PrintTemplateScope;
  name: string;
  config: PrintConfig;
  creatorName: string | null;
  canEdit: boolean;
  /** Gesetzt bei einer hinterlegten fertigen Druckdatei (PDF) */
  file: { id: string; name: string; size: number } | null;
}

export interface IPrintTemplateList {
  items: IPrintTemplate[];
  canShare: boolean;
  canEditPage: boolean;
}

export const PRINT_TEMPLATES_KEY = "lt4-print-templates";

export async function listPrintTemplates(pageId: string): Promise<IPrintTemplateList> {
  const req = await api.post<IPrintTemplateList>("/lt4-print-templates/list", { pageId });
  return req.data;
}

export async function createPrintTemplate(data: {
  scope: PrintTemplateScope;
  name: string;
  config: PrintConfig;
  pageId?: string;
  attachmentId?: string;
}): Promise<{ id: string }> {
  const req = await api.post<{ id: string }>("/lt4-print-templates/create", data);
  return req.data;
}

export async function updatePrintTemplate(data: {
  id: string;
  name?: string;
  config?: PrintConfig;
}): Promise<void> {
  await api.post("/lt4-print-templates/update", data);
}

export async function deletePrintTemplate(id: string): Promise<void> {
  await api.post("/lt4-print-templates/delete", { id });
}

export interface BuiltinTemplate {
  id: string;
  /** Übersetzungsschlüssel */
  name: string;
  config: PrintConfig;
}

const smallMargins = { top: 14, right: 12, bottom: 14, left: 12 };

export const BUILTIN_TEMPLATES: BuiltinTemplate[] = [
  { id: "builtin:a4", name: "A4 light", config: normalizePrintConfig({}) },
  { id: "builtin:a4-dark", name: "A4 dark", config: normalizePrintConfig({ scheme: "dark" }) },
  { id: "builtin:a3", name: "A3 light", config: normalizePrintConfig({ format: "A3", scale: 130 }) },
  {
    id: "builtin:a3-dark",
    name: "A3 dark",
    config: normalizePrintConfig({ format: "A3", scale: 130, scheme: "dark" }),
  },
  {
    id: "builtin:a5",
    name: "A5 light",
    config: normalizePrintConfig({ format: "A5", scale: 80, margins: smallMargins }),
  },
  {
    id: "builtin:a5-dark",
    name: "A5 dark",
    config: normalizePrintConfig({ format: "A5", scale: 80, margins: smallMargins, scheme: "dark" }),
  },
  {
    id: "builtin:worksheet",
    name: "Worksheet A4 (name, class, date)",
    config: normalizePrintConfig({ nameLine: true }),
  },
];
