// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Erinnert vor der Fälligkeit an offene Hausaufgaben, Klassenarbeiten und Termine.
// Tag und Uhrzeit stellt jede Person selbst ein (Standard: am Vortag ab 15 Uhr).
import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { NotificationService } from '../../core/notification/notification.service';
import { hasPermission } from '../roles/role-store';
import { localDay } from '../tasks/task-reminder.service';
import { HOMEWORK_NOTIFICATION, notificationData } from './homework.service';
import { addDays, normalizeHomeworkSettings, reminderDue } from './homework-rules';

const INTERVAL_MS = 60 * 1000;
/** Nach "neu eingetragen"/"verschoben" so lange keine zusätzliche Erinnerung */
const QUIET_AFTER_ANNOUNCE_MS = 6 * 60 * 60 * 1000;

@Injectable()
export class HomeworkReminderService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(HomeworkReminderService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly notificationService: NotificationService,
  ) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.tick(), INTERVAL_MS);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async tick(now = new Date()) {
    if (this.running) return;
    this.running = true;
    try {
      await this.remind(now);
    } catch (err) {
      this.logger.error(`Hausaufgaben-Erinnerungen fehlgeschlagen: ${err}`);
    } finally {
      this.running = false;
    }
  }

  private async remind(now: Date) {
    // Grobe Vorauswahl in UTC mit Puffer für Zeitzonen, genaue Prüfung pro Person
    const utcToday = now.toISOString().slice(0, 10);
    const { rows } = await sql<{
      id: string;
      workspaceId: string;
      kind: string;
      title: string;
      subject: string | null;
      dueDate: string;
      creatorId: string | null;
      shared: boolean;
      announcedAt: Date | null;
      userId: string;
      role: string | null;
      timezone: string | null;
      homework: unknown;
    }>`
      WITH due AS (
        SELECT h.* FROM lt4_homework h
        LEFT JOIN spaces s ON s.id = h.space_id
        WHERE h.due_date BETWEEN ${utcToday}::date AND ${addDays(utcToday, 4)}::date
          AND s.deleted_at IS NULL
      ),
      recipients AS (
        SELECT d.id, d.creator_id AS user_id FROM due d WHERE d.group_id IS NULL AND d.space_id IS NULL
        UNION
        SELECT d.id, gu.user_id FROM due d JOIN group_users gu ON gu.group_id = d.group_id
        UNION
        SELECT d.id, sm.user_id FROM due d JOIN space_members sm ON sm.space_id = d.space_id
        UNION
        SELECT d.id, gu.user_id FROM due d
          JOIN space_members sm ON sm.space_id = d.space_id
          JOIN group_users gu ON gu.group_id = sm.group_id
      )
      SELECT d.id, d.workspace_id AS "workspaceId", d.kind, d.title, d.subject,
        d.due_date::text AS "dueDate", d.creator_id AS "creatorId",
        (d.group_id IS NOT NULL OR d.space_id IS NOT NULL) AS shared,
        d.announced_at AS "announcedAt",
        u.id AS "userId", u.role, u.timezone, u.settings->'homework' AS homework
      FROM recipients r
      JOIN due d ON d.id = r.id
      JOIN users u ON u.id = r.user_id AND u.deleted_at IS NULL AND u.deactivated_at IS NULL
      LEFT JOIN lt4_homework_state st ON st.homework_id = d.id AND st.user_id = u.id
      WHERE st.done_at IS NULL AND st.reminded_at IS NULL
    `.execute(this.db);

    for (const r of rows) {
      const settings = normalizeHomeworkSettings(r.homework);
      if (!reminderDue(settings, r.dueDate, localDay(now, r.timezone))) continue;
      // Jede Erinnerung nur einmal, auch bei mehreren Server-Prozessen
      const claimed = await this.db
        .insertInto('lt4HomeworkState')
        .values({ homeworkId: r.id, userId: r.userId, remindedAt: now })
        .onConflict((oc) =>
          oc
            .columns(['homeworkId', 'userId'])
            .doUpdateSet({ remindedAt: now })
            .where('lt4HomeworkState.remindedAt', 'is', null),
        )
        .returning('homeworkId')
        .executeTakeFirst()
        // Eintrag inzwischen gelöscht
        .catch(() => undefined);
      if (!claimed) continue;

      const own = r.creatorId === r.userId;
      // Wer für andere einträgt (Lehrkraft), braucht keine Erinnerung an die eigene Aufgabe
      if (own && r.shared && hasPermission({ id: r.userId, role: r.role, workspaceId: r.workspaceId }, 'homework')) {
        continue;
      }
      const announced = r.announcedAt ? now.getTime() - new Date(r.announcedAt).getTime() : Infinity;
      if (!own && settings.notifyNew && announced < QUIET_AFTER_ANNOUNCE_MS) continue;
      try {
        await this.notificationService.create({
          userId: r.userId,
          workspaceId: r.workspaceId,
          type: HOMEWORK_NOTIFICATION,
          actorId: null,
          data: notificationData(r, 'reminder'),
        });
      } catch (err) {
        this.logger.warn(`Erinnerung fehlgeschlagen: ${err}`);
      }
    }
  }
}
