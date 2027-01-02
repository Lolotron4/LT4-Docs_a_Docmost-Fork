// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** Eingebetteter Player. YouTube meldet, wenn ein Video zu Ende ist oder nicht eingebettet werden darf. */
import { useEffect, useRef } from "react";

const YOUTUBE = "https://www.youtube-nocookie.com";

type Props = { url: string; title: string; onEnded?: () => void; onFail?: () => void };

export function EmbedFrame({ url, title, onEnded, onFail }: Props) {
  const ref = useRef<HTMLIFrameElement>(null);
  const on = useRef({ onEnded, onFail });
  on.current = { onEnded, onFail };
  const youtube = url.startsWith(`${YOUTUBE}/`);

  useEffect(() => {
    if (!youtube) return;
    let over = false;
    const receive = (e: MessageEvent) => {
      if (over || e.origin !== YOUTUBE || e.source !== ref.current?.contentWindow) return;
      let data: any;
      try {
        data = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
      } catch {
        return;
      }
      const ended =
        (data?.event === "onStateChange" && data.info === 0) ||
        (data?.event === "infoDelivery" && data.info?.playerState === 0);
      if (ended && on.current.onEnded) {
        over = true;
        on.current.onEnded();
      } else if (data?.event === "onError" && on.current.onFail) {
        over = true;
        on.current.onFail();
      }
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [url, youtube]);

  const listen = () => {
    const send = (msg: object) => ref.current?.contentWindow?.postMessage(JSON.stringify(msg), YOUTUBE);
    send({ event: "listening", id: 1, channel: "widget" });
    for (const name of ["onStateChange", "onError"]) {
      send({ event: "command", func: "addEventListener", args: [name], id: 1, channel: "widget" });
    }
  };

  return (
    <iframe
      ref={ref}
      src={url}
      title={title}
      loading="lazy"
      allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
      allowFullScreen
      // YouTube verlangt die Herkunft der Seite (sonst Fehler 153)
      referrerPolicy="strict-origin-when-cross-origin"
      onLoad={youtube ? listen : undefined}
    />
  );
}
