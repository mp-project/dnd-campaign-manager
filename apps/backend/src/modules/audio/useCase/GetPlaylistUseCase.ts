import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { ResponsePlaylistDto } from "#src/modules/audio/domain/dto/ResponsePlaylistDto";
import type { AudioService } from "#src/modules/audio/service/AudioService";

/** One playlist with its tracks, for game masters, editors and administrators. */
export class GetPlaylistUseCase {
  constructor(
    private readonly service: AudioService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; playlistId: string }): Promise<ResponsePlaylistDto> {
    const access = await this.assets.access(context, input.campaignId);
    const found = await this.service.requireReadablePlaylist(access, input);

    return this.service.toPlaylistResponse(found, this.service.db);
  }
}
