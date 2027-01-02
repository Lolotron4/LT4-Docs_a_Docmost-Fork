// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Ersatz für das angemeldete Konto: In der App gibt es nur die Person am Gerät (für Code aus apps/client).
import { atom } from "jotai";

export const userAtom = atom({ id: "local", name: "Du" });
