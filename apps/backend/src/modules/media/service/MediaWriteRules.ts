import type { PublicService } from "#core/app/publicService";
import type { AppDatabase } from "#core/db/pool";
import { ForbiddenError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import { isSysAdminRole } from "#core/permissions/roles";
import type { AssetsService } from "#src/modules/assets/index";

/**
 * Who writes media of a campaign. Game master, editors and administrators handle every file;
 * players only pictures of content they write themselves (their characters): they upload for
 * such content, attach only files they uploaded, take any picture off it and change only the
 * pictures they uploaded.
 * Deleting files stays with game master and editors.
 */
export class MediaWriteRules {
  constructor(private readonly assets: PublicService<AssetsService>) {}

  /** Game master, editors and administrators; everybody else writes only for their own content. */
  isEditor(context: RequestContext, campaignId: string): boolean {
    const role = context.campaign?.campaignId === campaignId ? context.campaign.campaignRole : null;
    return isSysAdminRole(context.systemRole) || role === "OWNER" || role === "EDITOR";
  }

  /** Starting an upload: editors as before; players name content they write (403 `mediaForContent` without). */
  async assertCanUpload(context: RequestContext, campaignId: string, assetId: string | undefined, db: AppDatabase): Promise<void> {
    if (this.isEditor(context, campaignId)) {
      await this.assets.assertCanWrite(context, "EDIT", campaignId, db);
      return;
    }
    if (!assetId) {
      throw new ForbiddenError("Players upload only for content they write", { reason: "mediaForContent" });
    }
    await this.assets.assertCanWriteAsset(context, "EDIT", { campaignId, assetId }, db);
  }

  /** Parts, completing, aborting, reading an upload: editors as before; the upload service lets only its uploader on. */
  async assertCanHandleUpload(context: RequestContext, campaignId: string, db: AppDatabase): Promise<void> {
    if (this.isEditor(context, campaignId)) await this.assets.assertCanWrite(context, "EDIT", campaignId, db);
    else this.assets.assertAuthenticated(context);
  }

  /**
   * Attaching, changing or taking off a picture of one asset. Editors need the campaign's write
   * right; players the asset's (authors). A player attaches only files they uploaded themselves
   * (`MediaService.attach` with `onlyUploadedBy`).
   */
  async assertCanChangeAssetMedia(
    context: RequestContext,
    input: { campaignId: string; assetId: string },
    db: AppDatabase,
  ): Promise<void> {
    if (this.isEditor(context, input.campaignId)) {
      await this.assets.assertCanWrite(context, "EDIT", input.campaignId, db);
      await this.assets.assertNotPrivateToOther(context.actorId, input.assetId, db);
      return;
    }
    await this.assets.assertCanWriteAsset(context, "EDIT", input, db);
  }

  /**
   * Changing one picture (texts, visibility, order): a player only one they uploaded themselves, so
   * a picture the game master hung onto their character keeps what the game master set. Taking it
   * off is the author's (`assertCanChangeAssetMedia` alone).
   */
  async assertMayChangeAssignment(
    context: RequestContext,
    input: { campaignId: string; assignmentId: string },
    media: { assignmentFileUploader(db: AppDatabase, assignmentId: string): Promise<string | null | undefined> },
    db: AppDatabase,
  ): Promise<void> {
    if (this.isEditor(context, input.campaignId)) return;
    const uploader = await media.assignmentFileUploader(db, input.assignmentId);
    if (uploader !== undefined && uploader !== context.actorId) {
      throw new ForbiddenError("Players change only pictures they uploaded", { reason: "notUploader" });
    }
  }
}
