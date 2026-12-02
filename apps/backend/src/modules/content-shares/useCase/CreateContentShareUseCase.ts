import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { CreateContentShareDto } from "#src/modules/content-shares/domain/dto/CreateContentShareDto";
import {
  type ResponseContentShareFullDto,
  toContentShareFullResponse,
} from "#src/modules/content-shares/domain/dto/ResponseContentShareDto";
import { ContentSharesService } from "#src/modules/content-shares/service/ContentSharesService";

export type CreateContentShareInput = { campaignId: string; command: CreateContentShareDto };

/** Shares are no content, so this runs in a plain transaction without history. */
export class CreateContentShareUseCase {
  constructor(
    private readonly sharesService: ContentSharesService,
    private readonly assetsService: PublicService<AssetsService>,
  ) {}

  async execute(context: RequestContext, input: CreateContentShareInput): Promise<ResponseContentShareFullDto> {
    const actorId = this.assetsService.assertAuthenticated(context);

    // Checked first, so nobody outside the campaign triggers the cleanup.
    await this.assetsService.assertCanWrite(context, "SHARE", input.campaignId,
      this.sharesService.db,
    );
    await this.sharesService.deleteExpired(input.campaignId);

    const { rulesetId } = await this.assetsService.resolveCampaignViewer(context, input.campaignId);

    const { response, shareId } = await this.sharesService.transactionManager.inTransaction(async (tx) => {
      await this.assetsService.assertCanWrite(context, "SHARE", input.campaignId, tx);

      const share = await this.sharesService.createShare(
        tx,
        { actorId, campaignId: input.campaignId, rulesetId },
        input.command,
      );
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

    await this.sharesService.publishChange("created", { campaignId: input.campaignId, actorId, shareId });

    return response;
  }
}
