// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Notiztext für Gäste: Links ohne Abfragen, die eine Anmeldung brauchen.
import { useMemo } from "react";
import { Anchor } from "@mantine/core";
import { splitChatText } from "@/lt4/friends/chat-links";

export function GuestText({ text }: { text: string }) {
  const parts = useMemo(() => splitChatText(text, window.location.origin), [text]);
  return (
    <>
      {parts.map((p, i) =>
        p.kind === "external" ? (
          <Anchor key={i} href={p.url} target="_blank" rel="noopener noreferrer nofollow" inherit>
            {p.text}
          </Anchor>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}
