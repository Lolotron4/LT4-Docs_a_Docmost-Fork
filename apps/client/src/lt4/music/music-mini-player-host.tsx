// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Mini-Player für die ganze Web-App; "Zur Seite" wechselt ohne Neuladen.
import { Suspense, useSyncExternalStore } from "react";
import { useNavigate } from "react-router-dom";
import { lazyWithPrefetch } from "@/lib/lazy-prefetch.ts";
import { musicEngine } from "./music-engine";

const MusicMiniPlayer = lazyWithPrefetch(() => import("./music-mini-player"));

const hasMusic = () => {
  const { source, current } = musicEngine.getSnapshot();
  return !!source && !!current;
};

export default function MusicMiniPlayerHost() {
  const navigate = useNavigate();
  const active = useSyncExternalStore(musicEngine.subscribe, hasMusic, hasMusic);
  if (!active) return null;
  return (
    <Suspense fallback={null}>
      <MusicMiniPlayer onOpenSource={(href) => navigate(href)} />
    </Suspense>
  );
}
