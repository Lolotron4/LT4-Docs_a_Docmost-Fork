// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Prüfungsmodus: läuft in der App-Hülle auf jeder Seite. Bewusst getrennt von
// exam-page-view.tsx, damit die Hülle nicht den ganzen Editor mitlädt.
import { useEffect, useRef } from "react";
import { notifications } from "@mantine/notifications";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { buildPageUrl } from "@/features/page/page.utils";
import { EXAM_ACTIVE_KEY, getMyActiveExams } from "./exam-service";

/** Laufende Prüfungen der Person, alle 15 Sekunden neu. */
export function useMyActiveExams() {
  return useQuery({
    queryKey: [EXAM_ACTIVE_KEY],
    queryFn: getMyActiveExams,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
    retry: false,
    staleTime: 5_000,
  });
}

/**
 * Läuft für die angemeldete Person gerade eine Prüfung mit gesperrten
 * Seiten, wird sie automatisch dorthin geleitet (z. B. wenn die Lehrkraft
 * startet, während alle noch auf einer anderen Seite sind).
 */
export function ExamWatcher() {
  const navigate = useNavigate();
  const location = useLocation();
  const { ready } = useTranslation();
  const { data } = useMyActiveExams();
  const exam = data?.exams.find((e) => e.lockScope !== "none");
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!exam || !ready) return;
    if (location.pathname.includes(exam.slugId)) return;
    const url = buildPageUrl(exam.spaceSlug, exam.slugId, exam.title ?? undefined);
    if (handled.current !== `${exam.examId}:${location.pathname}`) {
      handled.current = `${exam.examId}:${location.pathname}`;
      // Texte erst beim Anzeigen übersetzen (die Sprache kann gerade noch laden)
      notifications.show({ color: "red", title: <Tr k="Exam" />, message: <Tr k="Your exam has started." /> });
      navigate(url);
    }
  }, [exam?.examId, location.pathname, ready]);

  return null;
}

function Tr({ k }: { k: string }) {
  const { t } = useTranslation();
  return <>{t(k)}</>;
}
