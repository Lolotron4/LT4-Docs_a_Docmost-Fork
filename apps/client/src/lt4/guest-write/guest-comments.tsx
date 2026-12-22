// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Kommentare unter einer geteilten Seite, für Gäste mit erweitertem Zugriff.
import { useEffect, useRef, useState } from "react";
import { ActionIcon, Badge, Button, Group, Stack, Text, Textarea, Title, Tooltip } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconPencil, IconTrash, IconX } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { useAtom } from "jotai";
import clsx from "clsx";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import { timeAgo } from "@/lib/time.ts";
import { GuestText } from "@/lt4/page-notes/guest-text";
import {
  GUEST_COMMENT_MAX,
  GuestComment,
  guestQuoteAtom,
  useCreateGuestComment,
  useDeleteGuestComment,
  useGuestComments,
  useGuestSession,
  useUpdateGuestComment,
} from "./guest-write-service";
import classes from "./guest-write.module.css";

export function GuestComments({ pageId }: { pageId: string }) {
  const { data: session } = useGuestSession(pageId);
  if (!session?.enabled || !session.name) return null;
  return <CommentSection pageId={pageId} />;
}

function CommentSection({ pageId }: { pageId: string }) {
  const { t } = useTranslation();
  const { data } = useGuestComments(pageId, true);
  const create = useCreateGuestComment(pageId);
  const [quote, setQuote] = useAtom(guestQuoteAtom);
  const input = useRef<HTMLTextAreaElement>(null);
  const handled = useRef(quote.request);

  useEffect(() => {
    if (handled.current === quote.request) return;
    handled.current = quote.request;
    input.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    input.current?.focus({ preventScroll: true });
  }, [quote.request]);

  // Zitat gehört zur Seite, auf der es markiert wurde
  useEffect(() => () => setQuote((q) => ({ ...q, text: "" })), [setQuote]);

  const items = data?.items ?? [];
  const threads = items.filter((c) => !c.parentCommentId);

  return (
    <section className={clsx("print-hide", classes.comments)} aria-label={t("Comments")}>
      <Title order={2} size="h4">
        {t("Comments")}
      </Title>
      {threads.map((thread) => (
        <Thread
          key={thread.id}
          pageId={pageId}
          thread={thread}
          replies={items.filter((c) => c.parentCommentId === thread.id)}
        />
      ))}
      {data && !threads.length && (
        <Text size="sm" c="dimmed">
          {t("No comments yet. Write the first one.")}
        </Text>
      )}
      <div>
        {quote.text && (
          <Group className={classes.quote} wrap="nowrap" gap={6} mb={6}>
            <Text size="sm" style={{ flex: 1 }}>
              {quote.text}
            </Text>
            <ActionIcon
              size="xs"
              variant="subtle"
              color="gray"
              aria-label={t("Remove quote")}
              onClick={() => setQuote((q) => ({ ...q, text: "" }))}
            >
              <IconX size={13} />
            </ActionIcon>
          </Group>
        )}
        <Composer
          inputRef={input}
          placeholder={t("Add a comment...")}
          label={t("Send comment")}
          onSend={async (text) => {
            await create.mutateAsync({ text, selection: quote.text || undefined });
            setQuote((q) => ({ ...q, text: "" }));
          }}
        />
      </div>
    </section>
  );
}

function Thread({
  pageId,
  thread,
  replies,
}: {
  pageId: string;
  thread: GuestComment;
  replies: GuestComment[];
}) {
  const { t } = useTranslation();
  const create = useCreateGuestComment(pageId);
  const [replying, setReplying] = useState(false);

  return (
    <article className={classes.thread}>
      {thread.selection && (
        <Text size="sm" className={classes.quote} mb={8}>
          {thread.selection}
        </Text>
      )}
      <Comment pageId={pageId} comment={thread} canDelete={!replies.length} />
      {replies.length > 0 && (
        <div className={classes.replies}>
          {replies.map((r) => (
            <Comment key={r.id} pageId={pageId} comment={r} canDelete />
          ))}
        </div>
      )}
      {thread.resolved ? null : replying ? (
        <div className={classes.replies}>
          <Composer
            autoFocus
            placeholder={t("Reply...")}
            label={t("Send comment")}
            onCancel={() => setReplying(false)}
            onSend={async (text) => {
              await create.mutateAsync({ text, parentCommentId: thread.id });
              setReplying(false);
            }}
          />
        </div>
      ) : (
        <Button size="compact-xs" variant="subtle" mt={6} onClick={() => setReplying(true)}>
          {t("Reply to comment")}
        </Button>
      )}
    </article>
  );
}

function Comment({
  pageId,
  comment,
  canDelete,
}: {
  pageId: string;
  comment: GuestComment;
  canDelete: boolean;
}) {
  const { t } = useTranslation();
  const update = useUpdateGuestComment(pageId);
  const remove = useDeleteGuestComment(pageId);
  const [editing, setEditing] = useState(false);

  const confirmDelete = () =>
    modals.openConfirmModal({
      title: t("Are you sure you want to delete this comment?"),
      centered: true,
      labels: { confirm: t("Delete"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: () => remove.mutate({ commentId: comment.id }),
    });

  return (
    <div>
      <Group gap={8} wrap="nowrap">
        <CustomAvatar size="sm" name={comment.author ?? "?"} />
        <Group gap={6} style={{ flex: 1, minWidth: 0 }}>
          <Text size="sm" fw={600}>
            {comment.author ?? t("Unknown")}
          </Text>
          {comment.isGuest && (
            <Badge size="xs" variant="light" color="gray">
              {t("Guest")}
            </Badge>
          )}
          {comment.resolved && (
            <Badge size="xs" variant="light" color="green">
              {t("Resolved")}
            </Badge>
          )}
          <Text size="xs" c="dimmed">
            {timeAgo(new Date(comment.createdAt))}
            {comment.editedAt && ` · ${t("edited")}`}
          </Text>
        </Group>
        {comment.isOwn && !editing && (
          <Group gap={2} wrap="nowrap">
            <Tooltip label={t("Edit comment")} withArrow>
              <ActionIcon
                size="sm"
                variant="subtle"
                color="gray"
                aria-label={t("Edit comment")}
                onClick={() => setEditing(true)}
              >
                <IconPencil size={15} />
              </ActionIcon>
            </Tooltip>
            {canDelete && (
              <Tooltip label={t("Delete comment")} withArrow>
                <ActionIcon
                  size="sm"
                  variant="subtle"
                  color="gray"
                  aria-label={t("Delete comment")}
                  onClick={confirmDelete}
                >
                  <IconTrash size={15} />
                </ActionIcon>
              </Tooltip>
            )}
          </Group>
        )}
      </Group>
      <div className={classes.text}>
        {editing ? (
          <Composer
            autoFocus
            initial={comment.text}
            placeholder={t("Add a comment...")}
            label={t("Save")}
            onCancel={() => setEditing(false)}
            onSend={async (text) => {
              await update.mutateAsync({ commentId: comment.id, text });
              setEditing(false);
            }}
          />
        ) : (
          <GuestText text={comment.text} />
        )}
      </div>
    </div>
  );
}

function Composer({
  initial = "",
  placeholder,
  label,
  onSend,
  onCancel,
  autoFocus,
  inputRef,
}: {
  initial?: string;
  placeholder: string;
  label: string;
  onSend: (text: string) => Promise<void>;
  onCancel?: () => void;
  autoFocus?: boolean;
  inputRef?: React.Ref<HTMLTextAreaElement>;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    try {
      await onSend(text.trim());
      setText("");
    } catch {
      // Meldung kommt aus der Mutation, der Text bleibt stehen
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack gap={6}>
      <Textarea
        ref={inputRef}
        autosize
        minRows={2}
        maxRows={12}
        maxLength={GUEST_COMMENT_MAX}
        placeholder={placeholder}
        aria-label={placeholder}
        value={text}
        autoFocus={autoFocus}
        onChange={(e) => setText(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void send();
        }}
      />
      <Group gap={6} justify="flex-end">
        {onCancel && (
          <Button size="compact-sm" variant="default" onClick={onCancel}>
            {t("Cancel")}
          </Button>
        )}
        <Button size="compact-sm" onClick={send} loading={busy} disabled={!text.trim()}>
          {label}
        </Button>
      </Group>
    </Stack>
  );
}
