// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Einträge im Kalender (klein) und in der Liste (groß).
import { CSSProperties, DragEvent, ReactNode } from "react";
import { Link } from "react-router-dom";
import { Badge, Card, Checkbox, Group, Text, UnstyledButton } from "@mantine/core";
import { IconBook2, IconCalendarEvent, IconChecklist, IconInbox, IconPencilExclamation } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { useSetHomeworkDone } from "./homework-service";
import { CalendarItem, CalendarKind } from "./homework-utils";
import classes from "./homework.module.css";

export const KIND_META: Record<CalendarKind, { label: string; icon: typeof IconBook2 }> = {
  homework: { label: "Homework", icon: IconBook2 },
  exam: { label: "Class test", icon: IconPencilExclamation },
  event: { label: "Appointment", icon: IconCalendarEvent },
  task: { label: "Task", icon: IconChecklist },
  assignment: { label: "Assignment", icon: IconInbox },
};

export function itemColors(color: string): CSSProperties {
  // Auf hellen Farben ist weiße Schrift nicht lesbar
  const light = color === "yellow" || color === "lime" || color === "orange";
  return {
    "--chip-bg": `var(--mantine-color-${color}-light)`,
    // -light-color ist bei Gelb und Petrol zu blass für kleine Schrift
    "--chip-text": `light-dark(color-mix(in srgb, var(--mantine-color-${color}-9) 70%, black), var(--mantine-color-${color}-2))`,
    "--chip-border": `var(--mantine-color-${color}-filled)`,
    "--chip-filled-text": light ? "var(--mantine-color-black)" : "var(--mantine-color-white)",
  } as CSSProperties;
}

export function DoneCheckbox({ item, size = "sm" }: { item: CalendarItem; size?: "xs" | "sm" }) {
  const { t } = useTranslation();
  const setDone = useSetHomeworkDone();
  const id = item.homework!.id;
  // Sofort zeigen, was gerade gespeichert wird
  const done = setDone.isPending ? setDone.variables.done : item.done;
  return (
    <Checkbox
      size={size}
      checked={done}
      aria-label={t("Done")}
      onChange={(e) => setDone.mutate({ id, done: e.currentTarget.checked })}
    />
  );
}

function OpenItem({
  item,
  className,
  onOpen,
  children,
}: {
  item: CalendarItem;
  className: string;
  onOpen: (item: CalendarItem) => void;
  children: ReactNode;
}) {
  return item.href ? (
    <UnstyledButton component={Link} to={item.href} className={className} draggable={false}>
      {children}
    </UnstyledButton>
  ) : (
    <UnstyledButton className={className} onClick={() => onOpen(item)}>
      {children}
    </UnstyledButton>
  );
}

const label = (item: CalendarItem) => (item.subject ? `${item.subject}: ${item.title}` : item.title);

export function ItemChip({
  item,
  onOpen,
  onDragStart,
  onDragEnd,
}: {
  item: CalendarItem;
  onOpen: (item: CalendarItem) => void;
  onDragStart: (item: CalendarItem, e: DragEvent) => void;
  onDragEnd: () => void;
}) {
  const { t } = useTranslation();
  const Icon = KIND_META[item.kind].icon;
  return (
    <div
      className={classes.chip}
      style={itemColors(item.color)}
      data-kind={item.kind}
      data-done={item.done || undefined}
      draggable={!!item.homework?.canManage}
      onDragStart={(e) => onDragStart(item, e)}
      onDragEnd={onDragEnd}
      title={[t(KIND_META[item.kind].label), item.time, label(item), item.context].filter(Boolean).join(" · ")}
    >
      {item.kind === "homework" ? (
        <span className={classes.chipIcon}>
          <DoneCheckbox item={item} size="xs" />
        </span>
      ) : (
        <Icon size={14} className={classes.chipIcon} />
      )}
      <OpenItem item={item} className={classes.chipButton} onOpen={onOpen}>
        <span className={classes.chipText}>
          {item.time && <b>{item.time} </b>}
          {label(item)}
        </span>
        {item.context && <span className={classes.chipContext}>{item.context}</span>}
      </OpenItem>
    </div>
  );
}

export function ItemRow({
  item,
  onOpen,
  dateLabel,
}: {
  item: CalendarItem;
  onOpen: (item: CalendarItem) => void;
  dateLabel?: string;
}) {
  const { t } = useTranslation();
  const Icon = KIND_META[item.kind].icon;
  const when = [dateLabel, item.time].filter(Boolean).join(", ");
  return (
    <Card withBorder padding="sm" radius="md" className={classes.row} style={itemColors(item.color)}>
      <Group wrap="nowrap" gap="sm">
        {item.kind === "homework" ? (
          <DoneCheckbox item={item} />
        ) : (
          <Icon size={20} style={{ flexShrink: 0, color: "var(--chip-border)" }} />
        )}
        <OpenItem item={item} className={classes.rowButton} onOpen={onOpen}>
          <Text
            fw={500}
            c={item.done ? "dimmed" : undefined}
            td={item.done ? "line-through" : undefined}
            style={{ overflowWrap: "anywhere" }}
          >
            {item.title}
          </Text>
          <Text size="xs" c="dimmed">
            {[t(KIND_META[item.kind].label), item.subject, item.context].filter(Boolean).join(" · ")}
          </Text>
        </OpenItem>
        {when && (
          <Badge variant="light" color="gray" tt="none" style={{ flexShrink: 0 }}>
            {when}
          </Badge>
        )}
      </Group>
    </Card>
  );
}
