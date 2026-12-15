// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { useEffect, useState } from "react";
import { APP_VERSION, installedVersion } from "../version";

/** Installierte Version für die Anzeige (Einstellungen › Updates und Daten). */
export function useAppVersion(): string {
  const [v, setV] = useState(APP_VERSION);
  useEffect(() => {
    let alive = true;
    installedVersion().then((x) => alive && setV(x));
    return () => {
      alive = false;
    };
  }, []);
  return v;
}
