import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { RequestCharactersQueryDto } from "#src/modules/characters/domain/dto/RequestCharacterDto";
import type { ResponseCharacterListDto } from "#src/modules/characters/domain/dto/ResponseCharacterDto";
import type { CharactersService } from "#src/modules/characters/service/CharactersService";

/** The characters of the campaign by name; those of other players in the group view. */
export class ListCharactersUseCase {
  constructor(
    private readonly service: CharactersService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; query: RequestCharactersQueryDto },
  ): Promise<ResponseCharacterListDto> {
    const access = await this.assets.access(context, input.campaignId);
    const rows = await this.service.list(access, { campaignId: input.campaignId, ...input.query });

    return this.service.toListResponse(access, rows);
  }
}
