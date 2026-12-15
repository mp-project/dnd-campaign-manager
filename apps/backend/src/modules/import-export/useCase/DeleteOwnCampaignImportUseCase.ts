import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";

/** Drops an import of a whole campaign and its file (not while the worker is at it); the campaign stays. */
export class DeleteOwnCampaignImportUseCase {
  constructor(
    private readonly service: CampaignImportsService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(context: RequestContext, input: { importId: string }): Promise<void> {
    const actorId = await this.campaigns.requireActorId(context);

    await this.service.remove(await this.service.requireOwnCampaignImport(actorId, input.importId, new Date()));
  }
}
