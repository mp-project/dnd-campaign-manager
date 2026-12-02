import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import {
  type ResponseContentShareFullDto,
  toContentShareFullResponse,
} from "#src/modules/content-shares/domain/dto/ResponseContentShareDto";
import type { UpdateContentShareDto } from "#src/modules/content-shares/domain/dto/UpdateContentShareDto";
import { ContentSharesService } from "#src/modules/content-shares/service/ContentSharesService";

export type UpdateContentShareInput = { campaignId: string; shareId: string; command: UpdateContentShareDto };

/** Shares are no content, so this runs in a plain transaction without history. */
export class UpdateContentShareUseCase {
  constructor(
    private readonly sharesService: ContentSharesService,
    private readonly assetsService: PublicService<AssetsService>,
  ) {}

  async execute(context: RequestContext, input: UpdateContentShareInput): Promise<ResponseContentShareFullDto> {
    const actorId = this.assetsService.assertAuthenticated(context);

    // Checked first, so nobody outside the campaign triggers the cleanup.
    await this.assetsService.assertCanWrite(context, "SHARE", input.campaignId,
      this.sharesService.db,
    );
    await this.sharesService.deleteExpired(input.campaignId);

    const { response, shareId } = await this.sharesService.transactionManager.inTransaction(async (tx) => {
      await this.assetsService.assertCanWrite(context, "SHARE", input.campaignId, tx);

      const share = await this.sharesService.updateShare(tx, { ...input, actorId });
      const recipients = await this.sharesService.listActiveRecipients(
        input.campaignId,
        [share.id],
        tx,
      );
      const asset = await this.assetsService.requireAsset(tx, share.assetId);

      return {
        response: toContentShareFullResponse(share, recipients.get(share.id) ?? [], asset),
        shareId: share.id,
      };
    });

    await this.sharesService.publishChange("updated", { campaignId: input.campaignId, actorId, shareId });

    return response;
  }
}
