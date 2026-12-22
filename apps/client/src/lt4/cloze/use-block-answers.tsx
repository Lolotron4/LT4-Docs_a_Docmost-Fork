// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Antworten eines Aufgaben-Blocks laden und speichern – gemeinsam für
 * Lückentext, Auswahlfragen, Zuordnen, Funktionen, Rechenaufgaben und
 * Chemie/Physik/Schaltung/Netzwerk/Wort-Detektiv. Gespeichert wird je nach
 * Block pro Person, pro Gruppe, für alle oder gar nicht (/cloze/*), ohne
 * Anmeldung nur im Browser.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { NodeViewProps } from "@tiptap/react";
import { ActionIcon, Badge, NativeSelect, Tooltip } from "@mantine/core";
import { useDebouncedCallback } from "@mantine/hooks";
import { IconChartBar } from "@tabler/icons-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAtom } from "jotai";
import { useTranslation } from "react-i18next";
import type { ClozeSaveMode } from "@docmost/editor-ext";
import { currentUserAtom } from "@/features/user/atoms/current-user-atom.ts";
import {
  type ClozeScope,
  clozeMineKey,
  clozeResultsKey,
  getMyClozeAnswers,
  readLocalAnswers,
  readLocalGroup,
  resetClozeAnswers,
  saveClozeAnswers,
  writeLocalAnswers,
  writeLocalGroup,
} from "./cloze-service";
import classes from "./cloze.module.css";

const MODE_INFO: Record<ClozeSaveMode, { label: string; hint: string; color: string }> = {
  person: { label: "Saved per person", hint: "Everyone has their own answers.", color: "blue" },
  all: { label: "Solutions only", hint: "Nothing is saved. Everyone sees the solution right away.", color: "grape" },
  allEdit: { label: "For everyone: editing", hint: "One set of answers that everyone fills in and sees together.", color: "violet" },
  group: { label: "Saved per group", hint: "Each group shares one set of answers.", color: "teal" },
  none: { label: "Not saved", hint: "Answers are cleared when the page is reloaded.", color: "gray" },
};

type SaveState = "idle" | "saving" | "saved" | "local" | "error";

interface BlockAnswersOptions<T> {
  editor: NodeViewProps["editor"];
  blockId: string;
  mode: ClozeSaveMode;
  /** Gruppen, die für diesen Block in Frage kommen (leer = alle eigenen) */
  groupIds: unknown;
  /** Block hat Aufgaben (sonst nichts laden/speichern) */
  active?: boolean;
  /** Wartezeit nach der letzten Eingabe, bis gespeichert wird */
  debounceMs: number;
  empty: T;
  decode: (raw: string[]) => T;
  /** Speicherart gewechselt (auch beim ersten Anzeigen): "geprüft" usw. zurücksetzen */
  onModeChange: () => void;
  /** Lohnt es sich, eine nur lokal vorhandene Antwort hochzuladen? */
  hasContent?: (raw: string[]) => boolean;
}

export function useBlockAnswers<T>(opts: BlockAnswersOptions<T>) {
  const { editor, blockId, mode, active = true, empty, decode } = opts;
  // @ts-ignore – wird vom Seiten-Editor gesetzt
  const pageId: string | null = editor.storage?.pageId ?? null;
  const [currentUser] = useAtom(currentUserAtom);
  const queryClient = useQueryClient();

  // "Nicht speichern – nur Lösungen" (Wert "all"): nichts speichern, alle sehen die Lösung
  const solutionOnly = mode === "all";
  const noSave = mode === "none" || solutionOnly;
  const isAll = mode === "all" || mode === "allEdit";
  const shared = isAll || mode === "group";
  const scope: ClozeScope = mode === "group" ? "group" : isAll ? "all" : "person";
  const canLoad = !!pageId && !!currentUser?.user?.id && !noSave && active;

  const mine = useQuery({
    queryKey: clozeMineKey(pageId || ""),
    queryFn: () => getMyClozeAnswers(pageId!),
    enabled: canLoad,
    staleTime: shared ? 5_000 : 60_000,
    // gemeinsame Antworten (Gruppe/alle) regelmäßig nachladen
    refetchInterval: shared ? 10_000 : false,
    retry: 1,
  });
  const useServer = canLoad && !mine.isError;

  const groupIds = Array.isArray(opts.groupIds) ? (opts.groupIds as string[]) : [];
  const eligibleGroups = useMemo(() => {
    const all = mine.data?.groups ?? [];
    return groupIds.length ? all.filter((g) => groupIds.includes(g.id)) : all;
  }, [mine.data?.groups, groupIds.join(",")]);
  const [groupId, setGroupId] = useState<string | null>(() => readLocalGroup(blockId));
  const activeGroupId =
    mode === "group" && useServer
      ? eligibleGroups.find((g) => g.id === groupId)?.id ?? eligibleGroups[0]?.id ?? null
      : null;

  const userId = currentUser?.user?.id ?? "guest";
  const scopeKey = isAll ? "all" : mode === "group" ? `g:${activeGroupId ?? "local"}` : `u:${userId}`;
  const localScope = `${blockId}:${scopeKey}`;
  const readLocal = () => readLocalAnswers(pageId, localScope) ?? [];

  const [value, setValue] = useState<T>(() => (noSave ? empty : decode(readLocal())));
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const lastEdit = useRef(0);
  const loadedScope = useRef<string | null>(null);

  const serverItem = useMemo(
    () => mine.data?.items.find((i) => i.clozeId === blockId && i.scopeKey === scopeKey) ?? null,
    [mine.data, blockId, scopeKey],
  );

  // Antworten vom Server übernehmen. Beim ersten Laden immer; bei gemeinsamen
  // Antworten auch später, solange hier gerade niemand etwas eingibt.
  useEffect(() => {
    if (!useServer || !mine.data) return;
    const first = loadedScope.current !== scopeKey;
    if (!first && (!shared || Date.now() - lastEdit.current < 4000)) return;
    loadedScope.current = scopeKey;
    if (serverItem) {
      const next = decode(serverItem.answers);
      setValue((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
      writeLocalAnswers(pageId, localScope, serverItem.answers);
      return;
    }
    const local = first && mode === "person" ? readLocal() : [];
    const hasContent = opts.hasContent ?? ((raw: string[]) => raw.length > 0);
    if (hasContent(local)) {
      // offline Eingegebenes nachträglich hochladen
      push(local);
    } else if (first || shared) {
      setValue(first && mode === "person" ? decode(local) : empty);
    }
  }, [mine.data, scopeKey, useServer]);

  useEffect(() => {
    opts.onModeChange();
    if (noSave) setValue(empty);
  }, [mode]);

  const noGroup = mode === "group" && useServer && !!mine.data && eligibleGroups.length === 0;
  const readOnly = solutionOnly || noGroup;

  async function push(raw: string[], isCheck = false) {
    if (noSave) return;
    if (!useServer || !pageId || !blockId) {
      setSaveState("local");
      return;
    }
    if (mode === "group" && !activeGroupId) return;
    setSaveState("saving");
    try {
      await saveClozeAnswers({ pageId, clozeId: blockId, scope, groupId: activeGroupId, answers: raw, checked: isCheck });
      setSaveState("saved");
      queryClient.invalidateQueries({ queryKey: clozeResultsKey(pageId, blockId) });
      if (shared) queryClient.invalidateQueries({ queryKey: clozeMineKey(pageId) });
    } catch {
      setSaveState("error");
    }
  }
  const debouncedPush = useDebouncedCallback((raw: string[]) => push(raw), opts.debounceMs);

  /** Sofort speichern (statt nach der Wartezeit) */
  function pushNow(raw: string[], isCheck = false) {
    debouncedPush.cancel?.();
    return push(raw, isCheck);
  }

  /** Eingabe übernehmen: anzeigen, lokal ablegen, nach kurzer Pause speichern */
  function edit(next: T, raw: string[]) {
    lastEdit.current = Date.now();
    setValue(next);
    if (!noSave) writeLocalAnswers(pageId, localScope, raw);
    debouncedPush(raw);
  }

  /** "Prüfen": den aktuellen Stand als geprüft speichern */
  function saveChecked(raw: string[]) {
    if (readOnly || noSave) return;
    pushNow(raw, true);
  }

  /** Alles löschen, auch auf dem Server */
  async function reset() {
    lastEdit.current = Date.now();
    setValue(empty);
    writeLocalAnswers(pageId, localScope, null);
    debouncedPush.cancel?.();
    if (!useServer || !pageId || readOnly) return;
    try {
      await resetClozeAnswers({ pageId, clozeId: blockId, scope, groupId: activeGroupId });
      setSaveState("idle");
      if (shared) queryClient.invalidateQueries({ queryKey: clozeMineKey(pageId) });
    } catch {
      setSaveState("error");
    }
  }

  return {
    pageId,
    mode,
    value,
    scopeKey,
    solutionOnly,
    shared,
    noGroup,
    readOnly,
    /** Server lässt die Ergebnis-Übersicht zu (Schreibrecht auf der Seite) */
    canViewResults: useServer && !!mine.data?.canEdit,
    /** Gruppenauswahl in der Kopfzeile (nur bei Speicherart "pro Gruppe") */
    groups: mode === "group" && useServer ? eligibleGroups : [],
    activeGroupId,
    selectGroup: (id: string) => {
      setGroupId(id);
      writeLocalGroup(blockId, id);
    },
    saveState,
    updatedByName: serverItem?.updatedByName ?? null,
    edit,
    pushNow,
    saveChecked,
    reset,
  };
}

type BlockAnswers = Pick<
  ReturnType<typeof useBlockAnswers<unknown>>,
  "mode" | "groups" | "activeGroupId" | "selectGroup" | "saveState" | "shared" | "updatedByName"
>;

/** Kopfzeile: Gruppe wählen, Speicherart, Knopf "Ergebnisse" (nur mit onResults) */
export function AnswerModeControls({
  answers,
  onResults,
  mr,
}: {
  answers: BlockAnswers;
  onResults?: () => void;
  mr?: number;
}) {
  const { t } = useTranslation();
  const info = MODE_INFO[answers.mode];
  const { groups } = answers;
  return (
    <>
      {groups.length > 1 && (
        <NativeSelect
          size="xs"
          mr={mr}
          value={answers.activeGroupId ?? ""}
          aria-label={t("Group")}
          data={groups.map((g) => ({ value: g.id, label: g.name }))}
          onChange={(e) => answers.selectGroup(e.currentTarget.value)}
        />
      )}
      {groups.length === 1 && (
        <Badge variant="light" color="teal" tt="none" radius="sm" mr={mr}>
          {groups[0].name}
        </Badge>
      )}
      <Tooltip label={t(info.hint)} withArrow>
        <Badge variant="dot" color={info.color} tt="none" radius="sm" mr={mr} className={classes.modeBadge}>
          {t(info.label)}
        </Badge>
      </Tooltip>
      {onResults && (
        <Tooltip label={t("Results")} withArrow>
          <ActionIcon variant="subtle" color="gray" onClick={onResults} aria-label={t("Results")}>
            <IconChartBar size={18} />
          </ActionIcon>
        </Tooltip>
      )}
    </>
  );
}

/** Fußzeile: "Speichert …", "Gespeichert", letzte Änderung */
export function AnswerSaveStatus({ answers }: { answers: BlockAnswers }) {
  const { t } = useTranslation();
  const { saveState, shared, updatedByName, mode } = answers;
  return (
    <>
      {saveState === "saving" && t("Saving...")}
      {saveState === "saved" && t("Saved")}
      {saveState === "local" && t("Saved in this browser only")}
      {saveState === "error" && t("Could not save")}
      {saveState === "idle" && shared && updatedByName && t("Last change by {{name}}", { name: updatedByName })}
      {mode === "none" && t("Answers are not saved")}
    </>
  );
}
