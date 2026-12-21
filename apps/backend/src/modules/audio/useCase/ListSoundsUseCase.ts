import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { RequestSoundsQueryDto } from "#src/modules/audio/domain/dto/RequestAudioDto";
import { type ResponseSoundListDto, toSoundListItem } from "#src/modules/audio/domain/dto/ResponseSoundDto";
import type { AudioService } from "#src/modules/audio/service/AudioService";

/** Every sound of the campaign by name, each with its tracks. */
export class ListSoundsUseCase {
  constructor(
    private readonly service: AudioService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; query: RequestSoundsQueryDto }): Promise<ResponseSoundListDto> {
    const access = await this.assets.access(context, input.campaignId);
    const rows = await this.service.listSounds(access, { campaignId: input.campaignId, ...input.query });
    const tracks = await this.service.tracksOf(rows.map(({ asset }) => asset.id));

    return { data: rows.map((row) => toSoundListItem(row, tracks.get(row.asset.id) ?? [])) };
  }
}
