// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Sehr große Zahlen kurz anzeigen. Achtung: "Billion" ist im Deutschen 10^12, im Englischen 10^9.
const DE = ["Mio.", "Mrd.", "Bio.", "Brd.", "Trio.", "Trd.", "Quadrio.", "Quadrd.", "Quintio.", "Quintrd."];
const EN = ["M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];

/** small = Nachkommastellen bei Zahlen unter 100 */
export function formatBig(value: number, language = "en", small = 0): string {
  const de = language.startsWith("de");
  const locale = de ? "de-DE" : "en-US";
  const cut = (n: number, digits: number) => (Math.floor(n * 10 ** digits + 1e-6) / 10 ** digits).toLocaleString(locale, { minimumFractionDigits: 0, maximumFractionDigits: digits });
  if (value < 1e6) return cut(value, value < 100 ? small : 0);
  // log10 kann knapp unter der ganzen Zahl landen
  const group = Math.floor(Math.log10(value * (1 + 1e-12)) / 3);
  const unit = (de ? DE : EN)[group - 2];
  if (unit) {
    const n = value / 1000 ** group;
    return `${cut(n, n < 10 ? 2 : n < 100 ? 1 : 0)} ${unit}`;
  }
  const exp = Math.floor(Math.log10(value));
  return `${cut(value / 10 ** exp, 2)} · 10^${exp}`;
}
