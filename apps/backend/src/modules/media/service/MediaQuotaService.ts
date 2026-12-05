import type { AppDatabase } from "#core/db/pool";
import type { RequestContext } from "#core/http/requestContext";
import { isSysAdminRole } from "#core/permissions/roles";
import { lockForKey } from "#core/db/advisoryLock";
import { StorageError } from "#core/storage/index";
import {
  applyMediaLimitOverrides,
  MAX_OPEN_UPLOADS_PER_ACCOUNT,
  type MediaLimits,
  type MediaLimitsProvider,
  toMediaCategory,
} from "#src/modules/media/domain/MediaLimits";
import type {
  CampaignOwner,
  MediaRepository,
} from "#src/modules/media/domain/repository/MediaRepository";

type MediaStorageUsage = {
  usedBytes: number;
  totalBytes: number;
  account: { usedBytes: number; totalBytes: number };
};

/**
 * Limits of a campaign: the defaults, unless a provider replaces them; they apply with every
 * storage. Per file and per campaign, per owner across all their campaigns (archived ones too), and
 * open uploads per uploading account. Only administrators and the campaign owner get to see the
 * numbers.
 */
export class MediaQuotaService {
  private limitsProvider: MediaLimitsProvider | null = null;

  constructor(
    private readonly db: AppDatabase,
    private readonly repository: MediaRepository,
  ) {}

  registerLimitsProvider(provider: MediaLimitsProvider): void {
    if (this.limitsProvider) {
      throw new Error("A media limits provider is already registered");
    }

    this.limitsProvider = provider;
  }

  /** May use its own connection, so call it before opening a transaction. */
  async findLimits(campaignId: string): Promise<MediaLimits> {
    return applyMediaLimitOverrides(
      (await this.limitsProvider?.findOverrides(campaignId)) ?? null,
    );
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

    const limits = await this.findLimits(campaignId);
    const now = new Date();

    return {
      usedBytes: await this.repository.sumCampaignUsage(this.db, campaignId, now),
      totalBytes: limits.totalBytes,
      account: {
        usedBytes: await this.repository.sumOwnerUsage(this.db, owner.ownerUserId, now),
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

    if ((await this.repository.countOpenUploadsBy(db, upload.actorId, upload.now)) >= MAX_OPEN_UPLOADS_PER_ACCOUNT) {
      // About the uploader's own uploads, so the number is no secret.
      throw new StorageError("TOO_MANY_OPEN_UPLOADS", "Too many uploads are open at the same time", {
        statusCode: 409,
        details: { maxOpenUploads: MAX_OPEN_UPLOADS_PER_ACCOUNT },
      });
    }

    const usedBytes = await this.repository.sumCampaignUsage(db, upload.campaignId, upload.now);

    if (usedBytes + upload.sizeBytes > limits.totalBytes) {
      throw quotaExceeded(upload.revealLimits, { scope: "campaign", usedBytes, totalBytes: limits.totalBytes });
    }

    const accountBytes = await this.repository.sumOwnerUsage(db, upload.ownerUserId, upload.now);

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
    await lockForKey(db, `media-quota:owner:${upload.ownerUserId}`);
    await lockForKey(db, `media-quota:uploader:${upload.actorId}`);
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
