import type { AppDatabase } from "#core/db/pool";
import { lockForKey } from "#core/db/advisoryLock";
import type { EntitlementsPort } from "#core/entitlements/index";
import type { RequestContext } from "#core/http/requestContext";
import { isSysAdminRole } from "#core/permissions/roles";
import { StorageError } from "#core/storage/index";
import { type MediaLimits, mediaLimitsOf, toMediaCategory } from "#src/modules/media/domain/MediaLimits";
import type {
  CampaignOwner,
  MediaRepository,
} from "#src/modules/media/domain/repository/MediaRepository";

type MediaStorageUsage = {
  usedBytes: number;
  totalBytes: number;
  account: { usedBytes: number; totalBytes: number };
};

/** Bytes an account keeps outside its campaigns' media (library entries), counted into its storage. */
export type AccountStorageSource = (db: AppDatabase, accountId: string) => Promise<number>;

/**
 * Limits of a campaign, from the entitlements of the owner's plan (`#core/entitlements`); they apply
 * with every storage. Per file and per campaign, per owner across all their campaigns (archived
 * ones too) plus what other modules keep for the account (`registerAccountStorage`), and open
 * uploads per uploading account (from that account's own plan). Only administrators and the
 * campaign owner get to see the numbers.
 */
export class MediaQuotaService {
  private readonly accountSources: AccountStorageSource[] = [];

  constructor(
    private readonly db: AppDatabase,
    private readonly repository: MediaRepository,
    private readonly entitlements: EntitlementsPort,
  ) {}

  /** Adds bytes another module keeps for an account to that account's storage. */
  registerAccountStorage(source: AccountStorageSource): void {
    this.accountSources.push(source);
  }

  /** What the account's storage holds: its campaigns' files and running uploads, and every registered source. */
  async accountUsage(db: AppDatabase, accountId: string, now: Date): Promise<number> {
    let total = await this.repository.sumOwnerUsage(db, accountId, now);

    for (const source of this.accountSources) total += await source(db, accountId);
    return total;
  }

  /** The account's storage (`media.accountBytes`). May use its own connection, so call it before a transaction. */
  async findAccountLimit(accountId: string): Promise<number> {
    return (await this.entitlements.forAccount(accountId))["media.accountBytes"];
  }

  /**
   * Refuses (413 `STORAGE_QUOTA_EXCEEDED`, scope `account`, with the numbers: the account's own)
   * when `sizeBytes` more don't fit the account's storage; a write whose size isn't known yet
   * passes 0 and needs a byte left. Run it under `lockOwner`.
   */
  async assertAccountFits(db: AppDatabase, input: { accountId: string; limitBytes: number; sizeBytes: number; now: Date }): Promise<void> {
    const usedBytes = await this.accountUsage(db, input.accountId, input.now);

    if (usedBytes + Math.max(input.sizeBytes, 1) > input.limitBytes) {
      throw quotaExceeded(true, { scope: "account", usedBytes, totalBytes: input.limitBytes });
    }
  }

  /** May use its own connection, so call it before opening a transaction. */
  async findLimits(ownerUserId: string): Promise<MediaLimits> {
    return mediaLimitsOf(await this.entitlements.forAccount(ownerUserId));
  }

  /** The uploader's own plan, whatever campaign they upload to. Call it before a transaction. */
  async findMaxOpenUploads(actorId: string): Promise<number> {
    return (await this.entitlements.forAccount(actorId))["media.openUploads"];
  }

  /** Tells the entitlements what an account uses, for its own plan page. */
  registerUsage(): void {
    this.entitlements.registerUsage("media.campaignBytes", async (accountId) => ({
      campaigns: await this.repository.listOwnerCampaignUsage(this.db, accountId, new Date()),
    }));
    this.entitlements.registerUsage("media.accountBytes", async (accountId) => ({
      used: await this.accountUsage(this.db, accountId, new Date()),
    }));
    this.entitlements.registerUsage("media.openUploads", async (accountId) => ({
      used: await this.repository.countOpenUploadsBy(this.db, accountId, new Date()),
    }));
  }

  maySeeUsage(owner: CampaignOwner, viewer: Pick<RequestContext, "actorId" | "systemRole">): boolean {
    return owner.ownerUserId === viewer.actorId || isSysAdminRole(viewer.systemRole);
  }

  /** Null for everybody else. */
  async findVisibleUsage(
    context: RequestContext,
    campaignId: string,
  ): Promise<MediaStorageUsage | null> {
    const owner = await this.repository.findCampaignOwner(this.db, campaignId);

    if (!owner || !this.maySeeUsage(owner, context)) {
      return null;
    }

    const limits = await this.findLimits(owner.ownerUserId);
    const now = new Date();

    return {
      usedBytes: await this.repository.sumCampaignUsage(this.db, campaignId, now),
      totalBytes: limits.totalBytes,
      account: {
        usedBytes: await this.accountUsage(this.db, owner.ownerUserId, now),
        totalBytes: limits.accountTotalBytes,
      },
    };
  }

  /**
   * Everybody else only learns that the file doesn't fit, not the numbers behind it, nor whether
   * the campaign or the owner's account is full. Run it again under `lockForUpload`, where it counts.
   */
  async assertWithinLimits(
    db: AppDatabase,
    upload: {
      campaignId: string;
      ownerUserId: string;
      actorId: string;
      limits: MediaLimits;
      maxOpenUploads: number;
      mimeType: string;
      sizeBytes: number;
      now: Date;
      revealLimits: boolean;
    },
  ): Promise<void> {
    const { limits } = upload;
    const category = toMediaCategory(upload.mimeType);
    const maxBytes = limits.maxFileBytes[category];

    if (upload.sizeBytes > maxBytes) {
      throw new StorageError("MAX_UPLOAD_SIZE_EXCEEDED", "The file is too large for this campaign", {
        statusCode: 413,
        ...(upload.revealLimits ? { details: { category, maxBytes } } : {}),
      });
    }

    if ((await this.repository.countOpenUploadsBy(db, upload.actorId, upload.now)) >= upload.maxOpenUploads) {
      // About the uploader's own uploads and plan, so the number is no secret.
      throw new StorageError("TOO_MANY_OPEN_UPLOADS", "Too many uploads are open at the same time", {
        statusCode: 409,
        details: { maxOpenUploads: upload.maxOpenUploads },
      });
    }

    await this.assertTotalsFit(db, upload);
  }

  /**
   * Whether several files fit at once (an import): each within its type's limit, all together
   * within the campaign's and the owner's space. Open uploads don't count against an import.
   */
  async assertBatchWithinLimits(
    db: AppDatabase,
    batch: {
      campaignId: string;
      ownerUserId: string;
      limits: MediaLimits;
      files: readonly { mimeType: string; sizeBytes: number }[];
      /** Bytes besides the files whose types aren't known yet (only the space counts for them). */
      extraBytes?: number;
      now: Date;
      revealLimits: boolean;
    },
  ): Promise<void> {
    for (const file of batch.files) {
      const category = toMediaCategory(file.mimeType);
      const maxBytes = batch.limits.maxFileBytes[category];

      if (file.sizeBytes > maxBytes) {
        throw new StorageError("MAX_UPLOAD_SIZE_EXCEEDED", "A file is too large for this campaign", {
          statusCode: 413,
          ...(batch.revealLimits ? { details: { category, maxBytes } } : {}),
        });
      }
    }
    await this.assertTotalsFit(db, {
      ...batch,
      sizeBytes: batch.files.reduce((sum, file) => sum + file.sizeBytes, batch.extraBytes ?? 0),
    });
  }

  private async assertTotalsFit(
    db: AppDatabase,
    upload: { campaignId: string; ownerUserId: string; limits: MediaLimits; sizeBytes: number; now: Date; revealLimits: boolean },
  ): Promise<void> {
    const { limits } = upload;
    const usedBytes = await this.repository.sumCampaignUsage(db, upload.campaignId, upload.now);

    if (usedBytes + upload.sizeBytes > limits.totalBytes) {
      throw quotaExceeded(upload.revealLimits, { scope: "campaign", usedBytes, totalBytes: limits.totalBytes });
    }

    const accountBytes = await this.accountUsage(db, upload.ownerUserId, upload.now);

    if (accountBytes + upload.sizeBytes > limits.accountTotalBytes) {
      throw quotaExceeded(upload.revealLimits, {
        scope: "account",
        usedBytes: accountBytes,
        totalBytes: limits.accountTotalBytes,
      });
    }
  }

  /**
   * Makes uploads wait that count against the same space or the same uploader, so several can't
   * use the same free bytes or open slots. Owner before uploader, always in this order.
   */
  async lockForUpload(db: AppDatabase, upload: { ownerUserId: string; actorId: string }): Promise<void> {
    await this.lockOwner(db, upload.ownerUserId);
    await lockForKey(db, `media-quota:uploader:${upload.actorId}`);
  }

  /** The owner's space alone: completing an upload turns its reservation into a file under it. */
  async lockOwner(db: AppDatabase, ownerUserId: string): Promise<void> {
    await lockForKey(db, `media-quota:owner:${ownerUserId}`);
  }
}

function quotaExceeded(
  revealLimits: boolean,
  details: { scope: "campaign" | "account"; usedBytes: number; totalBytes: number },
): StorageError {
  return new StorageError("STORAGE_QUOTA_EXCEEDED", "The storage is full", {
    statusCode: 413,
    ...(revealLimits ? { details } : {}),
  });
}
