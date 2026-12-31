// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

/** Beträge und Stückzahlen kurz und in der eigenen Sprache: 1,2 Mio. € */
export function useMoney() {
  const { i18n } = useTranslation();
  return useMemo(() => {
    const lang = i18n.language || "en-US";
    const full = new Intl.NumberFormat(lang, { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
    const short = new Intl.NumberFormat(lang, { style: "currency", currency: "EUR", notation: "compact", maximumSignificantDigits: 3 });
    return (n: number) => (Math.abs(n) < 100_000 ? full : short).format(n);
  }, [i18n.language]);
}
export function useCount() {
  const { i18n } = useTranslation();
  return useMemo(() => {
    const lang = i18n.language || "en-US";
    const full = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
    const short = new Intl.NumberFormat(lang, { notation: "compact", maximumSignificantDigits: 3 });
    return (n: number) => (Math.abs(n) < 100_000 ? full : short).format(n);
  }, [i18n.language]);
}
