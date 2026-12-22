// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Das Raster selbst: Kompetenzen als Zeilen, Stufen als Spalten. Wird von
 * Lernenden (eigene Einschätzung) und im Dialog der Lehrkraft (Einschätzung
 * für eine Person) benutzt. Auf schmalen Bildschirmen werden aus den Zeilen
 * Karten mit untereinander stehenden Stufen.
 */
import { Fragment, useMemo, useState } from "react";
import { ActionIcon, Anchor, Group, Text, Textarea, Tooltip } from "@mantine/core";
import { IconCheck, IconExternalLink, IconMessage2, IconSchool, IconUser } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  COMPETENCE_MAX_COMMENT,
  type CompetenceAttributes,
  type CompetenceRating,
  type CompetenceRatingKind,
  competenceAreas,
  competenceHistory,
  competenceLevelColor,
  getCompetenceRating,
  latestCompetenceRatings,
} from "@docmost/editor-ext";
import classes from "./competence.module.css";

const clsx = (...c: unknown[]) => c.filter(Boolean).join(" ");

/** Stufe als Nummer in Farbe; outline = Einschätzung der Lehrkraft. */
export function LevelDot(props: { level: number; count: number; outline?: boolean; label?: string }) {
  const { level, count, outline, label } = props;
  const dot = (
    <span
      className={clsx(classes.dot, outline && classes.dotOutline)}
      style={{ ["--lt4-level" as any]: `var(--mantine-color-${competenceLevelColor(level, count)}-5)` }}
      aria-label={label}
    >
      {level + 1}
    </span>
  );
  return label ? (
    <Tooltip label={label} withArrow>
      {dot}
    </Tooltip>
  ) : (
    dot
  );
}

type Props = {
  attrs: CompetenceAttributes;
  ratings: CompetenceRating[];
  userId: string;
  /** Wessen Einschätzung hier geändert wird; null = nur ansehen */
  editKind: CompetenceRatingKind | null;
  /** Ansicht der Lehrkraft: Beschriftung "Selbst" statt "Ich" */
  teacherView?: boolean;
  allowComment: boolean;
  onChange?: (rowId: string, patch: { levelId?: string | null; comment?: string }) => void;
};

export default function CompetenceGrid(props: Props) {
  const { attrs, ratings, userId, editKind, teacherView, allowComment, onChange } = props;
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage || "de-DE";
  const latest = useMemo(() => latestCompetenceRatings(ratings), [ratings]);
  const [openComment, setOpenComment] = useState<string | null>(null);
  const levels = attrs.levels;
  const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(locale, { dateStyle: "medium" });
  const selfLabel = teacherView ? t("Self-assessment") : t("Me");

  return (
    <div className={classes.gridWrap}>
      <table className={classes.grid}>
        <thead>
          <tr>
            <th className={classes.textCol}>{t("Competence")}</th>
            {levels.map((l, i) => (
              <th key={l.id}>
                <Group gap={6} wrap="nowrap">
                  <LevelDot level={i} count={levels.length} />
                  <span>{l.name}</span>
                </Group>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {competenceAreas(attrs.rows).map((g, gi) => (
            <Fragment key={gi}>
              {g.area && (
                <tr className={classes.areaRow}>
                  <th colSpan={levels.length + 1}>{g.area}</th>
                </tr>
              )}
              {g.rows.map((row) => {
                const self = getCompetenceRating(latest, userId, "self", row.id);
                const teacher = getCompetenceRating(latest, userId, "teacher", row.id);
                const history = competenceHistory(ratings, userId, "self", row.id, levels);
                const own = editKind === "teacher" ? teacher : self;
                const other = editKind === "teacher" ? self : teacher;
                const editing = openComment === row.id;
                const showNotes = editing || !!own?.comment || !!other?.comment;
                return (
                  <Fragment key={row.id}>
                    <tr className={clsx(showNotes && classes.hasNotes)}>
                      <td className={classes.textCol}>
                        <Group gap={4} wrap="nowrap" align="flex-start" justify="space-between">
                          <span className={classes.rowText}>{row.text}</span>
                          {editKind && allowComment && (
                            <Tooltip
                              label={editKind === "teacher" ? t("Write feedback") : t("Write a comment")}
                              withArrow
                            >
                              <ActionIcon
                                size="sm"
                                variant="subtle"
                                color="gray"
                                className={classes.noPrint}
                                aria-label={editKind === "teacher" ? t("Write feedback") : t("Write a comment")}
                                aria-expanded={editing}
                                onClick={() => setOpenComment(editing ? null : row.id)}
                              >
                                <IconMessage2 size={15} />
                              </ActionIcon>
                            </Tooltip>
                          )}
                        </Group>
                        {row.link && (
                          <Anchor
                            href={row.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            size="xs"
                            className={classes.link}
                          >
                            <IconExternalLink size={12} /> {t("Practice material")}
                          </Anchor>
                        )}
                        {history.length > 1 && (
                          <Group gap={3} mt={4} wrap="wrap" aria-label={t("Progress")}>
                            {history.slice(-8).map((h, i) => (
                              <Fragment key={h.date}>
                                {i > 0 && (
                                  <Text span size="xs" c="dimmed">
                                    →
                                  </Text>
                                )}
                                <LevelDot
                                  level={h.level}
                                  count={levels.length}
                                  label={`${fmt(h.date)}: ${levels[h.level].name}`}
                                />
                              </Fragment>
                            ))}
                          </Group>
                        )}
                      </td>
                      {levels.map((l, i) => {
                        const isSelf = self?.levelId === l.id;
                        const isTeacher = teacher?.levelId === l.id;
                        const isOwn = own?.levelId === l.id;
                        const text = row.cells[l.id];
                        const content = (
                          <>
                            <span className={classes.cellLevel}>
                              {i + 1}. {l.name}
                            </span>
                            {text && <span className={classes.cellText}>{text}</span>}
                            {!text && !isSelf && !isTeacher && (
                              <span className={classes.emptyMark} aria-hidden />
                            )}
                            {(isSelf || isTeacher) && (
                              <span className={classes.marks}>
                                {isSelf && (
                                  <span className={clsx(classes.mark, classes.markSelf)}>
                                    {teacherView ? <IconUser size={12} /> : <IconCheck size={12} />} {selfLabel}
                                  </span>
                                )}
                                {isTeacher && (
                                  <span className={clsx(classes.mark, classes.markTeacher)}>
                                    <IconSchool size={12} /> {t("Teacher")}
                                  </span>
                                )}
                              </span>
                            )}
                          </>
                        );
                        const style = {
                          ["--lt4-level" as any]: `var(--mantine-color-${competenceLevelColor(i, levels.length)}-5)`,
                        };
                        return (
                          <td key={l.id} className={classes.levelCol}>
                            {editKind ? (
                              <button
                                type="button"
                                style={style}
                                className={clsx(classes.cell, classes.cellButton, isOwn && classes.cellActive)}
                                aria-pressed={isOwn}
                                aria-label={`${row.text}: ${l.name}`}
                                onClick={() => onChange?.(row.id, { levelId: isOwn ? null : l.id })}
                              >
                                {content}
                              </button>
                            ) : (
                              <div style={style} className={clsx(classes.cell, isSelf && classes.cellActive)}>
                                {content}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                    {showNotes && (
                      <tr className={classes.notesRow}>
                        <td colSpan={levels.length + 1}>
                          {other?.comment && (
                            <div className={clsx(classes.note, editKind !== "teacher" && classes.noteTeacher)}>
                              <strong>{editKind === "teacher" ? t("Self-assessment") : t("Teacher")}:</strong>{" "}
                              {other.comment}
                            </div>
                          )}
                          {editing ? (
                            <CommentField
                              initial={own?.comment ?? ""}
                              placeholder={
                                editKind === "teacher"
                                  ? t("What is going well? What is the next step?")
                                  : t("How do I know? What do I want to practise next?")
                              }
                              onDone={(comment) => {
                                setOpenComment((cur) => (cur === row.id ? null : cur));
                                if (comment !== (own?.comment ?? "")) onChange?.(row.id, { comment });
                              }}
                            />
                          ) : (
                            own?.comment && (
                              <div className={clsx(classes.note, editKind === "teacher" && classes.noteTeacher)}>
                                <strong>{editKind === "teacher" ? t("Teacher") : t("My comment")}:</strong>{" "}
                                {own.comment}
                              </div>
                            )
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Speichert beim Verlassen des Feldes; Escape verwirft. */
function CommentField(props: { initial: string; placeholder: string; onDone: (v: string) => void }) {
  const [value, setValue] = useState(props.initial);
  return (
    <Textarea
      autoFocus
      autosize
      minRows={2}
      maxRows={8}
      size="sm"
      maxLength={COMPETENCE_MAX_COMMENT}
      value={value}
      placeholder={props.placeholder}
      aria-label={props.placeholder}
      onChange={(e) => setValue(e.currentTarget.value)}
      onBlur={() => props.onDone(value.trim())}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        props.onDone(props.initial);
      }}
    />
  );
}
