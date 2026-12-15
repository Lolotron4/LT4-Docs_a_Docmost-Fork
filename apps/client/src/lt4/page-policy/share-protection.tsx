// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Seitenschutz auf geteilten Seiten (Gäste): "Seite kopieren" ausblenden,
// Kopieren unterbinden, Drucken/PDF sperren.
import { useEffect } from "react";
import { atom, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { useDisablePrint } from "@/lt4/security/hooks/use-disable-print.ts";
import { useBlockCopy } from "./block-copy";

export interface IShareProtection {
  noCopy?: boolean;
  noExport?: boolean;
}

export const shareProtectionAtom = atom<IShareProtection>({});

export function ShareProtectionHost({ protection }: { protection?: IShareProtection | null }) {
  const { t } = useTranslation();
  const setState = useSetAtom(shareProtectionAtom);
  const noCopy = !!protection?.noCopy;
  const noExport = !!protection?.noExport;
  useEffect(() => {
    setState({ noCopy, noExport });
    return () => setState({});
  }, [noCopy, noExport, setState]);
  useBlockCopy(noCopy);
  useDisablePrint(noExport ? t("This page is protected and cannot be exported.") : null);
  return null;
}
