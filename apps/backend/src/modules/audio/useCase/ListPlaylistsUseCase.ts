import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { RequestPlaylistsQueryDto } from "#src/modules/audio/domain/dto/RequestAudioDto";
import { type ResponsePlaylistListDto, toPlaylistListItem } from "#src/modules/audio/domain/dto/ResponsePlaylistDto";
import type { AudioService } from "#src/modules/audio/service/AudioService";

/** Every playlist of the campaign by name, each with its tracks. */
export class ListPlaylistsUseCase {
  constructor(
    private readonly service: AudioService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; query: RequestPlaylistsQueryDto }): Promise<ResponsePlaylistListDto> {
    const access = await this.assets.access(context, input.campaignId);
    const rows = await this.service.listPlaylists(access, { campaignId: input.campaignId, ...input.query });
    const tracks = await this.service.tracksOf(rows.map(({ asset }) => asset.id));

    return { data: rows.map((row) => toPlaylistListItem(row, tracks.get(row.asset.id) ?? [])) };
  }
}
