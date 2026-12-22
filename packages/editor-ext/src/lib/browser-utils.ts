// LT4: own file without ProseMirror imports, so the app shell (config.ts) doesn't pull in the editor libraries
import { sanitizeUrl as braintreeSanitizeUrl } from "@braintree/sanitize-url";

export function sanitizeUrl(url: string | undefined): string {
  if (!url) return "";

  // Checked and kept as given, since the sanitizer's output decodes percent-escapes.
  return braintreeSanitizeUrl(url) === "about:blank" ? "" : url.trim();
}

export function isHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const { protocol } = new URL(url);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

// Only web urls survive, kept as given because sanitizeUrl decodes percent-escapes.
export function sanitizeHttpUrl(url: string | null | undefined): string {
  const trimmed = url?.trim() ?? "";
  return isHttpUrl(trimmed) && isHttpUrl(sanitizeUrl(trimmed)) ? trimmed : "";
}

export function isInternalFileUrl(url: string | undefined): boolean {
  if (!url) return false;
  const normalized = url.trim();
  return normalized.startsWith("/api/files/") || normalized.startsWith("/files/");
}

// app file urls, plus the files/ path an export with attachments points to
export function renderableFileUrl(url: string | undefined): string {
  return isInternalFileUrl(url) || url?.trim().startsWith("files/")
    ? sanitizeUrl(url)
    : "";
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Some browsers expose the Clipboard API but disallow writes.
    }
  }
  try {
    return execCommandCopy(text);
  } catch {
    return false;
  }
}

export function execCommandCopy(text: string): boolean {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  textarea.style.top = "-9999px";
  document.body.appendChild(textarea);
  try {
    textarea.select();
    return document.execCommand("copy");
  } finally {
    textarea.remove();
  }
}
