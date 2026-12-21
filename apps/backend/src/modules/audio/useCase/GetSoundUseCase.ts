import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { ResponseSoundDto } from "#src/modules/audio/domain/dto/ResponseSoundDto";
import type { AudioService } from "#src/modules/audio/service/AudioService";

/** One sound with its tracks, for game masters, editors and administrators. */
export class GetSoundUseCase {
  constructor(
    private readonly service: AudioService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; soundId: string }): Promise<ResponseSoundDto> {
    const access = await this.assets.access(context, input.campaignId);
    const found = await this.service.requireReadableSound(access, input);

    return this.service.toSoundResponse(found, this.service.db);
  }
}
