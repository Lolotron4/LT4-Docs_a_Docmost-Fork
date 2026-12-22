// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Eigene Änderungen sofort anzeigen und nacheinander speichern. Schnelle
 * Klicks überholen sich so nicht: solange für eine Kompetenz noch etwas
 * unterwegs ist, gilt der zuletzt gewählte Stand.
 */
import { useCallback, useMemo, useRef, useState } from "react";
import {
  type CompetenceEntry,
  type CompetenceRating,
  type CompetenceRatingKind,
  getCompetenceRating,
  latestCompetenceRatings,
  localDateString,
} from "@docmost/editor-ext";

type Pending = { entry: CompetenceEntry; seq: number };

export function useCompetenceDraft(opts: {
  ratings: CompetenceRating[];
  userId: string;
  kind: CompetenceRatingKind;
  save: (entries: CompetenceEntry[]) => Promise<void>;
  onError: (err: any) => void;
}) {
  const { ratings, userId, kind } = opts;
  const [pending, setPending] = useState<Record<string, Pending>>({});
  const pendingRef = useRef(pending);
  const latestOpts = useRef(opts);
  latestOpts.current = opts;
  const queue = useRef<Promise<void>>(Promise.resolve());
  const seq = useRef(0);

  const update = (next: Record<string, Pending>) => {
    pendingRef.current = next;
    setPending(next);
  };

  const merged = useMemo(() => {
    const entries = Object.values(pending);
    if (!entries.length) return ratings;
    // Der Server zählt Tage in seiner Zeitzone: nie älter als sein letzter Eintrag
    const date = ratings.reduce((d, r) => (r.date > d ? r.date : d), localDateString());
    return [
      ...ratings.filter(
        (r) => !(r.userId === userId && r.kind === kind && r.date === date && pending[r.rowId]),
      ),
      ...entries.map((p) => ({ ...p.entry, userId, kind, date })),
    ];
  }, [ratings, pending, userId, kind]);
  const mergedRef = useRef(merged);
  mergedRef.current = merged;

  const change = useCallback((rowId: string, patch: Partial<Omit<CompetenceEntry, "rowId">>) => {
    const o = latestOpts.current;
    const current =
      pendingRef.current[rowId]?.entry ??
      getCompetenceRating(latestCompetenceRatings(mergedRef.current), o.userId, o.kind, rowId);
    const entry: CompetenceEntry = {
      rowId,
      levelId: current?.levelId ?? null,
      comment: current?.comment ?? "",
      ...patch,
    };
    const mySeq = ++seq.current;
    update({ ...pendingRef.current, [rowId]: { entry, seq: mySeq } });
    const save = o.save;
    queue.current = queue.current.then(async () => {
      try {
        await save([entry]);
      } catch (err) {
        latestOpts.current.onError(err);
      }
      if (pendingRef.current[rowId]?.seq === mySeq) {
        const { [rowId]: _done, ...rest } = pendingRef.current;
        update(rest);
      }
    });
  }, []);

  return { ratings: merged, change, saving: Object.keys(pending).length > 0 };
}
