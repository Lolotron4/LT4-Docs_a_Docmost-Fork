// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// API des Datei-Managers (/api/lt4-files/*).
import api from "@/lib/api-client";
import { saveAs } from "file-saver";

export type FileKind =
  | "image"
  | "video"
  | "audio"
  | "pdf"
  | "document"
  | "archive"
  | "other";
export type FileStatus = "used" | "unused" | "trash";
export type FileSort = "date" | "name" | "size";

export interface IFileUsage {
  id: string;
  title: string | null;
  slugId: string;
  spaceSlug: string;
  spaceName: string;
  trashed: boolean;
}

export interface IManagedFile {
  id: string;
  fileName: string;
  fileExt: string;
  mimeType: string | null;
  fileSize: number | null;
  type: string;
  kind: FileKind;
  status: FileStatus;
  createdAt: string;
  creator: { id: string; name: string | null; avatarUrl: string | null } | null;
  space: { id: string; name: string; slug: string };
  page: { id: string; title: string | null; slugId: string; deleted: boolean };
  /** Speicherort: auf diesem Server oder auf einem externen Speicherziel. */
  location: "internal" | string;
  /** ID des externen Speicherziels, wenn die Datei ausgelagert ist. */
  locationId?: string | null;
  /** Name des externen Speicherziels, wenn die Datei ausgelagert ist. */
  locationName?: string | null;
  url: string;
  usedIn: IFileUsage[];
  hiddenUsages: number;
  canDelete: boolean;
  /** Audiodatei durch eine umgewandelte Fassung ersetzen */
  canReplace: boolean;
}

export interface IFileList {
  items: IManagedFile[];
  total: number;
  totalSize: number;
  limit: number;
  offset: number;
}

export interface IFileStats {
  count: number;
  size: number;
  unusedCount: number;
  unusedSize: number;
  trashCount: number;
  trashSize: number;
  byKind: { kind: FileKind; count: number; size: number }[];
  bySpace: {
    spaceId: string;
    name: string;
    slug: string;
    count: number;
    size: number;
    unusedSize: number;
  }[];
  canManage: boolean;
  cleanableCount: number;
  cleanableSize: number;
  bulkMinAgeHours: number;
}

export interface IFileListParams {
  spaceId?: string | null;
  query?: string;
  kind?: FileKind | "all";
  status?: FileStatus | "all";
  mine?: boolean;
  sort?: FileSort;
  order?: "asc" | "desc";
  limit?: number;
  offset?: number;
}

async function post<T>(url: string, body?: unknown): Promise<T> {
  const req = await api.post<T>(url, body);
  return req.data;
}

export const listFiles = (params: IFileListParams) =>
  post<IFileList>("/lt4-files/list", params);

export const getFileStats = (spaceId?: string | null) =>
  post<IFileStats>("/lt4-files/stats", { spaceId: spaceId ?? undefined });

export const deleteFiles = (ids: string[]) =>
  post<{ deleted: number; freed: number; skipped: string[] }>(
    "/lt4-files/delete",
    { ids },
  );

export const deleteUnusedFiles = (data: {
  spaceId?: string | null;
  includeTrash?: boolean;
  dryRun?: boolean;
}) =>
  post<{ deleted: number; freed: number; count: number; size: number }>(
    "/lt4-files/delete-unused",
    { ...data, spaceId: data.spaceId ?? undefined },
  );

export async function replaceAudioFile(id: string, file: File) {
  const form = new FormData();
  form.append("file", file);
  await api.post(`/lt4-files/replace-audio/${id}`, form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
}

export async function downloadFilesZip(ids: string[]) {
  const blob = (await api.post("/lt4-files/zip", { ids }, {
    responseType: "blob",
  })) as unknown as Blob;
  saveAs(blob, `lt4-dateien-${new Date().toISOString().slice(0, 10)}.zip`);
}

export function downloadFile(file: Pick<IManagedFile, "url" | "fileName">) {
  const a = document.createElement("a");
  a.href = file.url;
  a.download = file.fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function formatSize(n: number | null | undefined) {
  if (n == null) return "–";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toLocaleString(undefined, { maximumFractionDigits: i === 0 ? 0 : 1 })} ${units[i]}`;
}
