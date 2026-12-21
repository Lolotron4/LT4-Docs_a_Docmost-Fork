// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { ReactNode } from "react";
import { useAtom } from "jotai";
import { currentUserAtom } from "@/features/user/atoms/current-user-atom.ts";
import { Navigate } from "react-router-dom";
import useUserRole from "@/hooks/use-user-role.tsx";
import { Lt4Permission } from "./role-permissions";

/** Zeigt eine Seite nur mit dem Rollenrecht, sonst geht es zur Ausweichseite. */
export default function RequirePermission({
  permission,
  fallback = "/settings/account/profile",
  children,
}: {
  permission: Lt4Permission;
  fallback?: string;
  children: ReactNode;
}) {
  const [currentUser] = useAtom(currentUserAtom);
  const { can } = useUserRole();
  // Beim ersten Laden sind die Rechte noch unbekannt: nicht vorschnell umleiten
  if (!currentUser?.user) return null;
  return can(permission) ? <>{children}</> : <Navigate to={fallback} replace />;
}
