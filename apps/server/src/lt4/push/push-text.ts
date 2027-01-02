// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Texte und Kategorien für Push-Benachrichtigungen. Reine Funktionen (ohne DB),
// damit sie sich leicht testen lassen. Die Texte entsprechen denen in der
// Glocke (apps/client/.../notification-item.tsx), nur ohne Formatierung.

import { gameIconsToEmoji } from '@docmost/editor-ext';

export const PUSH_CATEGORIES = [
  'mentions',
  'chat',
  'comments',
  'pageUpdates',
  'tasks',
  'feedback',
  'readConfirm',
  'access',
  'reviews',
  'system',
  'other',
] as const;

export type PushCategory = (typeof PUSH_CATEGORIES)[number];

export type PushSettings = {
  /** Kategorie -> an/aus */
  categories: Record<PushCategory, boolean>;
  /** Nicht senden, solange die Person LT4-Docs gerade offen hat */
  skipWhenOnline: boolean;
  /** Nur "Neue Benachrichtigung" anzeigen (Sperrbildschirm) */
  hideContent: boolean;
  /** Ruhezeiten (HH:MM in der Zeitzone der Person), leer = aus */
  quietFrom: string | null;
  quietTo: string | null;
};

export const DEFAULT_PUSH_CATEGORIES: Record<PushCategory, boolean> = {
  mentions: true,
  chat: true,
  comments: true,
  pageUpdates: false,
  tasks: true,
  feedback: true,
  readConfirm: true,
  access: true,
  reviews: true,
  system: true,
  other: true,
};

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function normalizePushSettings(raw: unknown): PushSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  const cats = (r.categories && typeof r.categories === 'object' ? r.categories : {}) as Record<string, unknown>;
  const categories = { ...DEFAULT_PUSH_CATEGORIES };
  for (const key of PUSH_CATEGORIES) {
    if (typeof cats[key] === 'boolean') categories[key] = cats[key] as boolean;
  }
  const quietFrom = typeof r.quietFrom === 'string' && TIME_RE.test(r.quietFrom) ? r.quietFrom : null;
  const quietTo = typeof r.quietTo === 'string' && TIME_RE.test(r.quietTo) ? r.quietTo : null;
  return {
    categories,
    skipWhenOnline: r.skipWhenOnline === true,
    hideContent: r.hideContent === true,
    quietFrom: quietFrom && quietTo ? quietFrom : null,
    quietTo: quietFrom && quietTo ? quietTo : null,
  };
}

export function pushCategoryOf(type: string): PushCategory {
  switch (type) {
    case 'comment.user_mention':
    case 'page.user_mention':
      return 'mentions';
    case 'lt4.chat_message':
    case 'lt4.call':
    case 'lt4.friend_request':
    case 'lt4.friend_accepted':
    case 'lt4.game_turn':
    case 'lt4.game_invite':
      return 'chat';
    case 'comment.created':
    case 'comment.resolved':
      return 'comments';
    case 'page.updated':
      return 'pageUpdates';
    case 'lt4.task_assigned':
    case 'lt4.task_due':
    case 'lt4.homework':
      return 'tasks';
    case 'lt4.freetext_feedback':
    case 'lt4.code_feedback':
    case 'lt4.competence_feedback':
    case 'lt4.peer_review':
      return 'feedback';
    case 'lt4.read_requested':
      return 'readConfirm';
    case 'page.permission_granted':
      return 'access';
    default:
      if (type.startsWith('page.verif') || type.startsWith('page.approval')) return 'reviews';
      if (type.startsWith('siem_destination.') || type.startsWith('base.import')) return 'system';
      return 'other';
  }
}

/** Liegt die Uhrzeit (Minuten seit Mitternacht) in den Ruhezeiten? Über Mitternacht erlaubt. */
export function isInQuietHours(settings: PushSettings, minutesNow: number): boolean {
  if (!settings.quietFrom || !settings.quietTo) return false;
  const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  const from = toMin(settings.quietFrom);
  const to = toMin(settings.quietTo);
  if (from === to) return false;
  return from < to ? minutesNow >= from && minutesNow < to : minutesNow >= from || minutesNow < to;
}

/** Minuten seit Mitternacht in einer Zeitzone (ungültige Zone -> UTC). */
export function minutesInTimezone(date: Date, timezone: string | null | undefined): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone || 'UTC',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date);
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
    return h * 60 + m;
  } catch {
    return date.getUTCHours() * 60 + date.getUTCMinutes();
  }
}

export type PushTextInput = {
  type: string;
  data: Record<string, any> | null;
  actorName: string | null;
  pageTitle: string | null;
  locale: string | null;
  hideContent?: boolean;
};

export type PushText = { title: string; body: string };

/** Game-Icons gibt es außerhalb von LT4-Docs nicht, dort steht 🎮. */
const plain = (p: PushText): PushText => ({ title: gameIconsToEmoji(p.title), body: gameIconsToEmoji(p.body) });

type Lang = 'de' | 'en';

const T: Record<Lang, Record<string, string>> = {
  de: {
    someone: 'Jemand',
    untitled: 'Unbenannte Seite',
    hidden: 'Du hast eine neue Benachrichtigung.',
    generic: 'Neue Benachrichtigung',
    'comment.user_mention': '{name} hat dich in einem Kommentar erwähnt',
    'comment.created': '{name} hat eine Seite kommentiert',
    'comment.resolved': '{name} hat einen Kommentar erledigt',
    'page.user_mention': '{name} hat dich auf einer Seite erwähnt',
    'page.permission_granted.writer': '{name} hat dir Schreibrecht für eine Seite gegeben',
    'page.permission_granted': '{name} hat dir Leserecht für eine Seite gegeben',
    'page.updated': '{name} hat eine Seite bearbeitet',
    'page.verified': '{name} hat eine Seite geprüft',
    'page.approval_requested': '{name} bittet dich, eine Seite freizugeben',
    'page.approval_rejected': '{name} hat eine Seite zur Überarbeitung zurückgegeben',
    'page.verification_invalidated': '{name} hat eine geprüfte Seite geändert',
    'page.verification_expiring': 'Die Prüfung einer Seite läuft bald ab',
    'page.verification_expired': 'Die Prüfung einer Seite ist abgelaufen',
    'lt4.read_requested': '{name} bittet dich, das Lesen einer Seite zu bestätigen',
    'lt4.freetext_feedback': '{name} hat deine Antwort bewertet',
    'lt4.freetext_feedback.returned': '{name} hat deine Antwort zur Überarbeitung zurückgegeben',
    'lt4.code_feedback': '{name} hat dein Programm geprüft',
    'lt4.competence_feedback': '{name} hat dir eine Rückmeldung zum Kompetenzraster gegeben',
    'lt4.code_feedback.returned': '{name} hat dein Programm zur Überarbeitung zurückgegeben',
    'lt4.peer_review.assigned': '{name} bittet dich, Antworten anderer zu bewerten',
    'lt4.peer_review.assigned.noactor': 'Du sollst Antworten anderer bewerten',
    'lt4.peer_review': '{name} hat dir Feedback gegeben',
    'lt4.peer_review.noactor': 'Du hast Feedback bekommen',
    'lt4.chat_message': '{name} hat dir geschrieben',
    'lt4.chat_message.group': '{name} hat in „{group}“ geschrieben',
    'lt4.call': '{name} ruft dich an',
    'lt4.friend_request': '{name} möchte mit dir befreundet sein',
    'lt4.friend_accepted': '{name} hat deine Freundschaftsanfrage angenommen',
    'lt4.game_turn': 'Du bist in einem Spiel am Zug',
    'lt4.game_invite': '{name} lädt dich zu einem Spiel ein',
    'lt4.task_assigned': '{name} hat dir eine Aufgabe zugewiesen',
    'lt4.task_assigned.noactor': 'Dir wurde eine Aufgabe zugewiesen',
    'lt4.task_due.overdue': 'Eine Aufgabe ist überfällig',
    'lt4.task_due.today': 'Eine Aufgabe ist heute fällig',
    'lt4.task_due': 'Eine Aufgabe ist morgen fällig',
    'lt4.homework.new.homework': '{name} hat eine Hausaufgabe eingetragen',
    'lt4.homework.new.exam': '{name} hat eine Klassenarbeit eingetragen',
    'lt4.homework.new.event': '{name} hat einen Termin eingetragen',
    'lt4.homework.moved.homework': '{name} hat eine Hausaufgabe verschoben',
    'lt4.homework.moved.exam': '{name} hat eine Klassenarbeit verschoben',
    'lt4.homework.moved.event': '{name} hat einen Termin verschoben',
    'lt4.homework.reminder.homework': 'Hausaufgabe noch offen',
    'lt4.homework.reminder.exam': 'Bald ist eine Klassenarbeit',
    'lt4.homework.reminder.event': 'Bald ist ein Termin',
    'siem_destination.failing': 'SIEM-Ziel {dest} meldet Fehler',
    'siem_destination.disabled': 'SIEM-Ziel {dest} wurde abgeschaltet',
    'siem_destination.recovered': 'SIEM-Ziel {dest} läuft wieder',
    'base.import_completed': '{count} Zeilen aus {file} importiert',
    'base.import_failed': '{file} konnte nicht importiert werden',
    test: 'Test: Push-Benachrichtigungen funktionieren auf diesem Gerät.',
  },
  en: {
    someone: 'Someone',
    untitled: 'Untitled page',
    hidden: 'You have a new notification.',
    generic: 'New notification',
    'comment.user_mention': '{name} mentioned you in a comment',
    'comment.created': '{name} commented on a page',
    'comment.resolved': '{name} resolved a comment',
    'page.user_mention': '{name} mentioned you on a page',
    'page.permission_granted.writer': '{name} gave you edit access to a page',
    'page.permission_granted': '{name} gave you view access to a page',
    'page.updated': '{name} updated a page',
    'page.verified': '{name} verified a page',
    'page.approval_requested': '{name} submitted a page for your approval',
    'page.approval_rejected': '{name} returned a page for revision',
    'page.verification_invalidated': '{name} changed a verified page',
    'page.verification_expiring': 'Page verification expires soon',
    'page.verification_expired': 'Page verification has expired',
    'lt4.read_requested': '{name} asked you to confirm that you have read a page',
    'lt4.freetext_feedback': '{name} graded your answer',
    'lt4.competence_feedback': '{name} gave you feedback on your competence grid',
    'lt4.freetext_feedback.returned': '{name} returned your answer for revision',
    'lt4.code_feedback': '{name} checked your program',
    'lt4.code_feedback.returned': '{name} returned your program for revision',
    'lt4.peer_review.assigned': '{name} asked you to review answers of others',
    'lt4.peer_review.assigned.noactor': 'You were asked to review answers of others',
    'lt4.peer_review': '{name} gave you peer feedback',
    'lt4.peer_review.noactor': 'You received peer feedback',
    'lt4.chat_message': '{name} sent you a message',
    'lt4.chat_message.group': '{name} wrote in “{group}”',
    'lt4.call': '{name} is calling you',
    'lt4.friend_request': '{name} wants to be your friend',
    'lt4.friend_accepted': '{name} accepted your friend request',
    'lt4.game_turn': 'It is your turn in a game',
    'lt4.game_invite': '{name} invites you to a game',
    'lt4.task_assigned': '{name} assigned a task to you',
    'lt4.task_assigned.noactor': 'A task was assigned to you',
    'lt4.task_due.overdue': 'A task is overdue',
    'lt4.task_due.today': 'A task is due today',
    'lt4.task_due': 'A task is due tomorrow',
    'lt4.homework.new.homework': '{name} added homework',
    'lt4.homework.new.exam': '{name} added a test',
    'lt4.homework.new.event': '{name} added an event',
    'lt4.homework.moved.homework': '{name} moved homework to another day',
    'lt4.homework.moved.exam': '{name} moved a test to another day',
    'lt4.homework.moved.event': '{name} moved an event to another day',
    'lt4.homework.reminder.homework': 'Homework still open',
    'lt4.homework.reminder.exam': 'A test is coming up',
    'lt4.homework.reminder.event': 'An event is coming up',
    'siem_destination.failing': 'SIEM destination {dest} is failing',
    'siem_destination.disabled': 'SIEM destination {dest} was disabled',
    'siem_destination.recovered': 'SIEM destination {dest} recovered',
    'base.import_completed': 'Imported {count} rows from {file}',
    'base.import_failed': "Couldn't import {file}",
    test: 'Test: push notifications work on this device.',
  },
};

export function pushLang(locale: string | null | undefined): Lang {
  return locale && locale.toLowerCase().startsWith('en') ? 'en' : 'de';
}

function messageKey(type: string, data: Record<string, any>, hasActor: boolean): string {
  switch (type) {
    case 'page.permission_granted':
      return data.role === 'writer' ? 'page.permission_granted.writer' : type;
    case 'lt4.freetext_feedback':
    case 'lt4.code_feedback':
      return data.kind === 'returned' ? `${type}.returned` : type;
    case 'lt4.peer_review':
      if (data.kind === 'assigned') {
        return hasActor ? 'lt4.peer_review.assigned' : 'lt4.peer_review.assigned.noactor';
      }
      return hasActor && !data.anonymous ? type : 'lt4.peer_review.noactor';
    case 'lt4.chat_message':
      return data.conversationKind === 'group' ? 'lt4.chat_message.group' : type;
    case 'lt4.task_assigned':
      return hasActor ? type : 'lt4.task_assigned.noactor';
    case 'lt4.homework':
      return `lt4.homework.${data.event}.${data.kind}`;
    case 'lt4.task_due':
      return data.kind === 'overdue' ? 'lt4.task_due.overdue' : data.kind === 'today' ? 'lt4.task_due.today' : type;
    default:
      return type;
  }
}

/** Ohne Seite: Fach und Aufgabe als Überschrift, damit man die App nicht öffnen muss. */
function homeworkText(body: string, data: Record<string, any>, lang: Lang): PushText {
  const title = [data.subject, data.title].filter((v) => typeof v === 'string' && v).join(': ');
  const [y, m, d] = String(data.dueDate ?? '').split('-').map(Number);
  const day = new Date(Date.UTC(y, m - 1, d));
  const date = Number.isNaN(day.getTime())
    ? ''
    : day.toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'numeric',
        timeZone: 'UTC',
      });
  return plain({ title: (title || 'LT4-Docs').slice(0, 120), body: (date ? `${body} (${date})` : body).slice(0, 240) });
}

export function renderPushText(input: PushTextInput): PushText {
  const t = T[pushLang(input.locale)];
  if (input.hideContent) return { title: 'LT4-Docs', body: t.hidden };
  const data = input.data && typeof input.data === 'object' ? input.data : {};
  const key = messageKey(input.type, data, !!input.actorName);
  const template = t[key] ?? t.generic;
  const body = template
    .replace('{name}', input.actorName || t.someone)
    .replace('{group}', String(data.conversationName ?? ''))
    .replace('{dest}', String(data.destinationName ?? ''))
    .replace('{file}', String(data.fileName ?? ''))
    .replace('{count}', String(data.importedRows ?? ''));
  if (input.type === 'lt4.homework') return homeworkText(body, data, pushLang(input.locale));
  const title = input.pageTitle !== null ? input.pageTitle.trim() || t.untitled : 'LT4-Docs';
  return plain({ title: title.slice(0, 120), body: body.slice(0, 240) });
}

export function pushTestText(locale: string | null | undefined): PushText {
  return { title: 'LT4-Docs', body: T[pushLang(locale)].test };
}
