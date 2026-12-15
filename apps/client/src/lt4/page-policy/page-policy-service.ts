// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Seitenregeln: Seitenschutz pro Seite und Löschanfragen.
import api from "@/lib/api-client";

export interface IProtectionFlags {
  noCopy: boolean;
  noOffline: boolean;
  noOtherSpace: boolean;
  noExport: boolean;
  /** nur Admins des Bereichs dürfen löschen */
  noDelete: boolean;
}

/** Seitenschutz und Löschregel eines ganzen Bereichs */
export interface ISpacePagePolicy extends IProtectionFlags {
  /** alle mit Schreibrecht dürfen direkt löschen (auch ohne Rollenrecht) */
  directDelete: boolean;
}

export interface IDeleteRequest {
  id: string;
  pageId: string;
  reason: string | null;
  createdAt: string;
  requestedById: string | null;
  requestedByName: string | null;
  requestedByAvatarUrl: string | null;
}

export interface IPagePolicyInfo {
  canManage: boolean;
  canDeleteDirectly: boolean;
  canCreateRootPage: boolean;
  /** wirksam für mich (Admins: alles false) */
  protection: IProtectionFlags;
  /** eingestellt (eigener + geerbter Schutz) */
  effective: IProtectionFlags;
  own: (IProtectionFlags & { includeChildren: boolean }) | null;
  inheritedFrom: { id: string; slugId: string; title: string | null } | null;
  space: ISpacePagePolicy;
  deleteRequest: IDeleteRequest | null;
}

export interface IDeleteRequestItem extends IDeleteRequest {
  title: string | null;
  icon: string | null;
  slugId: string;
  spaceId: string;
  spaceName: string;
  spaceSlug: string;
  childCount: number;
}

export const NO_PROTECTION: IProtectionFlags = {
  noCopy: false,
  noOffline: false,
  noOtherSpace: false,
  noExport: false,
  noDelete: false,
};

export const NO_SPACE_POLICY: ISpacePagePolicy = { ...NO_PROTECTION, directDelete: false };

export async function getSpacePagePolicy(spaceId: string): Promise<ISpacePagePolicy> {
  const req = await api.post<ISpacePagePolicy>("/lt4-page-policy/space/get", { spaceId });
  return req.data;
}

export async function setSpacePagePolicy(
  data: ISpacePagePolicy & { spaceId: string },
): Promise<ISpacePagePolicy> {
  const req = await api.post<ISpacePagePolicy>("/lt4-page-policy/space/set", data);
  return req.data;
}

export async function getPagePolicyInfo(pageId: string): Promise<IPagePolicyInfo> {
  const req = await api.post<IPagePolicyInfo>("/lt4-page-policy/info", { pageId });
  return req.data;
}

export async function setPageProtection(
  data: IProtectionFlags & { pageId: string; includeChildren: boolean },
): Promise<IPagePolicyInfo> {
  const req = await api.post<IPagePolicyInfo>("/lt4-page-policy/protection/set", data);
  return req.data;
}

export async function createDeleteRequest(pageId: string, reason?: string | null) {
  const req = await api.post<IDeleteRequest>("/lt4-page-policy/delete-requests/create", {
    pageId,
    reason: reason || null,
  });
  return req.data;
}

export async function cancelDeleteRequest(pageId: string) {
  await api.post("/lt4-page-policy/delete-requests/cancel", { pageId });
}

export interface IDecideResult {
  ok: boolean;
  approved: boolean;
  page: { id: string; slugId: string; spaceId: string; parentPageId: string | null };
}

export async function approveDeleteRequest(pageId: string) {
  const req = await api.post<IDecideResult>("/lt4-page-policy/delete-requests/approve", { pageId });
  return req.data;
}

export async function rejectDeleteRequest(pageId: string) {
  const req = await api.post<IDecideResult>("/lt4-page-policy/delete-requests/reject", { pageId });
  return req.data;
}

export async function listDeleteRequests() {
  const req = await api.post<{ canDecide: boolean; items: IDeleteRequestItem[] }>(
    "/lt4-page-policy/delete-requests/list",
  );
  return req.data;
}

export async function countDeleteRequests() {
  const req = await api.post<{ canDecide: boolean; count: number }>(
    "/lt4-page-policy/delete-requests/count",
  );
  return req.data;
}
