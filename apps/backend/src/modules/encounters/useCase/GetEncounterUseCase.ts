import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import {
  type EncounterFigures,
  type EncounterNamed,
  type ResponseEncounterDto,
  toEncounterFullResponse,
  toEncounterPlayerResponse,
} from "#src/modules/encounters/domain/dto/ResponseEncounterDto";
import type { EncountersService } from "#src/modules/encounters/service/EncountersService";

/** The full view for GMs, editors and administrators; players the player view of a shared encounter. */
export class GetEncounterUseCase {
  constructor(
    private readonly service: EncountersService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; encounterId: string }): Promise<ResponseEncounterDto> {
    const access = await this.assets.access(context, input.campaignId);
    const found = await this.service.requireReadableEncounter(access, input);
    const named = (await this.service.namedOf([found], access)).get(found.encounter.id) as EncounterNamed;

    if (!access.isFullView) {
      return toEncounterPlayerResponse(found, named);
    }

    const figures = (await this.service.figuresOf([found])).get(found.encounter.id) as EncounterFigures;

    return toEncounterFullResponse(found, named, figures);
  }
}
