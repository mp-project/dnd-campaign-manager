import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { ResponseCharacterDto } from "#src/modules/characters/domain/dto/ResponseCharacterDto";
import type { CharactersService } from "#src/modules/characters/service/CharactersService";

/** The whole character with its sheet for its player, game master and editors; the group view for other players. */
export class GetCharacterUseCase {
  constructor(
    private readonly service: CharactersService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; characterId: string }): Promise<ResponseCharacterDto> {
    const access = await this.assets.access(context, input.campaignId);
    const found = await this.service.requireReadableCharacter(access, input);

    return this.service.toResponse(access, found);
  }
}
