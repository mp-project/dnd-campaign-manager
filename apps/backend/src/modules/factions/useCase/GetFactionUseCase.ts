import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import {
  type FactionNamed,
  type ResponseFactionDto,
  toFactionFullResponse,
  toFactionPlayerResponse,
} from "#src/modules/factions/domain/dto/ResponseFactionDto";
import type { FactionsService } from "#src/modules/factions/service/FactionsService";

/** The full view for GMs, editors and administrators; players the player view of a shared faction. */
export class GetFactionUseCase {
  constructor(
    private readonly service: FactionsService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; factionId: string }): Promise<ResponseFactionDto> {
    const access = await this.assets.access(context, input.campaignId);
    const found = await this.service.requireReadableFaction(access, input);
    const named = (await this.service.namedOf([found], access)).get(found.faction.id) as FactionNamed;

    return access.isFullView ? toFactionFullResponse(found, named) : toFactionPlayerResponse(found, named);
  }
}
