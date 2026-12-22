// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Mini-Player für die ganze Web-App; "Zur Seite" wechselt ohne Neuladen.
import { useNavigate } from "react-router-dom";
import MusicMiniPlayer from "./music-mini-player";

export default function MusicMiniPlayerHost() {
  const navigate = useNavigate();
  return <MusicMiniPlayer onOpenSource={(href) => navigate(href)} />;
}
