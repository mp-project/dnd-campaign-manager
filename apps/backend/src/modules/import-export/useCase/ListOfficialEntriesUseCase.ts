import { NotFoundError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import type { OfficialContentKind } from "#src/modules/import-export/imports/contentClosure";
import type { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";

/** One kind of the official content of the campaign's ruleset to choose pieces from, with what the campaign holds already. */
export class ListOfficialEntriesUseCase {
  constructor(private readonly imports: CampaignImportsService) {}

  async execute(context: RequestContext, input: { campaignId: string; kind: OfficialContentKind }) {
    const rulesetId = context.campaign?.rulesetId;

    if (!rulesetId) throw new NotFoundError("Campaign not found");
    return { data: await this.imports.officialEntries(rulesetId, input.campaignId, input.kind) };
  }
}
