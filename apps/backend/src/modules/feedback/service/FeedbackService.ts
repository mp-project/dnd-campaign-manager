import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";

import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import { ConflictError, NotFoundError, ValidationError } from "#core/error/http/index";
import { notifyAdminChange } from "#core/events/adminChanges";
import type { EventBus } from "#core/events/EventBus";
import type { RequestContext } from "#core/http/requestContext";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import { cleanupOrphanedObjects, type StoragePort } from "#core/storage/index";
import { detectMimeTypeFromMagicBytes } from "#core/storage/mime";
import type { PublicService } from "#core/app/publicService";
import type { CreateFeedbackReportDto } from "#src/modules/feedback/domain/dto/CreateFeedbackReportDto";
import type { FeedbackReportRow, FeedbackRepository } from "#src/modules/feedback/domain/repository/FeedbackRepository";
import { FEEDBACK_SUBMITTED_EVENT, type FeedbackSubmittedEvent } from "#src/modules/feedback/events/FeedbackSubmittedEvent";
import type { UsersService } from "#src/modules/users/service/UsersService";

const DAY_MS = 24 * 60 * 60 * 1000;
/** How long log and screenshot are kept, and how long the report itself. */
const ATTACHMENTS_KEEP_MS = 90 * DAY_MS;
const REPORT_KEEP_MS = 365 * DAY_MS;
/** A screenshot belongs to the sending of its report, not to later. */
const SCREENSHOT_WINDOW_MS = 15 * 60 * 1000;
const ORPHAN_AGE_MS = 60 * 60 * 1000;
const CLEANUP_BATCH = 200;
const STORAGE_PREFIX = "feedback/";
const PICTURE_EXTENSIONS: Readonly<Record<string, string>> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" };

export class FeedbackService {
  constructor(
    private readonly db: AppDatabase,
    private readonly transactionManager: TransactionManager,
    private readonly repository: FeedbackRepository,
    private readonly storage: StoragePort,
    private readonly eventBus: EventBus,
    private readonly campaigns: CampaignAccessPort,
    private readonly users: PublicService<UsersService>,
  ) {}

  actorIdOf(context: RequestContext): string {
    return this.users.assertAuthenticated(context);
  }

  /** Stores the report and tells the admin website and the team; a campaign the account isn't in is left out. */
  async submit(actorId: string, input: CreateFeedbackReportDto, now: Date = new Date()): Promise<FeedbackReportRow> {
    const campaign = input.campaignId ? await this.campaigns.findCampaignRole(input.campaignId, actorId, this.db) : null;
    const report = await this.transactionManager.inTransaction(async (tx) => {
      const row = await this.repository.create(tx, {
        ...input,
        campaignId: campaign?.role ? campaign.campaignId : null,
        userId: actorId,
        createdAt: now,
      });
      const event: FeedbackSubmittedEvent = {
        id: randomUUID(),
        name: FEEDBACK_SUBMITTED_EVENT,
        occurredAt: now,
        campaignId: null,
        actorId,
        payload: { reportId: row.id },
      };

      await this.eventBus.record(tx, [event]);
      await notifyAdminChange(tx, { resource: "feedback", reportId: row.id });
      return row;
    });

    logEvent(LOG_EVENTS.feedback.submitted, { id: report.id, kind: report.kind, log: report.log !== null });
    return report;
  }

  /**
   * Adds the picture of the page to an own report just sent (once). The bytes decide what it is;
   * anything but WebP, JPEG or PNG is refused.
   */
  async addScreenshot(actorId: string, reportId: string, bytes: Buffer, now: Date = new Date()): Promise<void> {
    const report = await this.repository.findById(this.db, reportId);

    if (!report || report.userId !== actorId) throw new NotFoundError("Report not found");
    if (report.screenshotKey || now.getTime() - report.createdAt.getTime() > SCREENSHOT_WINDOW_MS) {
      throw new ConflictError("The report takes no screenshot", { reason: "screenshotClosed" });
    }

    const contentType = detectMimeTypeFromMagicBytes(bytes) ?? "";
    const extension = PICTURE_EXTENSIONS[contentType];

    if (!extension) throw new ValidationError("The screenshot must be a WebP, JPEG or PNG picture", { reason: "notPicture" });
    const key = `${STORAGE_PREFIX}${report.id}/${randomUUID()}.${extension}`;

    await this.storage.put({ key, stream: Readable.from(bytes), contentType, contentLength: bytes.length });
    const added = await this.transactionManager.inTransaction(async (tx) => {
      const updated = await this.repository.updateScreenshot(tx, report.id, key);

      if (updated) await notifyAdminChange(tx, { resource: "feedback", reportId: report.id });
      return updated;
    });

    if (!added) {
      await this.storage.delete(key);
      throw new ConflictError("The report takes no screenshot", { reason: "screenshotClosed" });
    }
  }

  async findWithSender(reportId: string): Promise<{ report: FeedbackReportRow; senderName: string } | null> {
    const report = await this.repository.findById(this.db, reportId);

    if (!report) return null;
    const [sender] = await this.users.listPublicSummaries([report.userId]);
    return { report, senderName: sender?.displayName ?? "Unbekannt" };
  }

  /** Removes log and screenshot after 90 days, reports after a year, and pictures no report names any more. */
  async cleanup(now: Date): Promise<void> {
    const expired = await this.repository.listWithAttachmentsBefore(
      this.db,
      new Date(now.getTime() - ATTACHMENTS_KEEP_MS),
      CLEANUP_BATCH,
    );

    for (const { screenshotKey } of expired) if (screenshotKey) await this.storage.delete(screenshotKey);
    if (expired.length > 0) await this.repository.updateAttachmentsRemoved(this.db, expired.map((row) => row.id));
    await this.repository.deleteBefore(this.db, new Date(now.getTime() - REPORT_KEEP_MS));

    if (!this.storage.listKeys) return;
    await cleanupOrphanedObjects({
      storage: this.storage,
      prefix: STORAGE_PREFIX,
      isReferenced: async (key) => (await this.repository.isScreenshotKeyInUse(this.db, key)) || (await this.isRecent(key, now)),
    });
  }

  /** An upload stores the picture before its row names it, so young ones stay. */
  private async isRecent(key: string, now: Date): Promise<boolean> {
    const stat = await this.storage.stat?.(key);

    return !stat?.lastModified || now.getTime() - stat.lastModified.getTime() < ORPHAN_AGE_MS;
  }
}
