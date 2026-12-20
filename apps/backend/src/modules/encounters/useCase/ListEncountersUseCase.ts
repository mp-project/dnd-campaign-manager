import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService, ContentAccess } from "#src/modules/assets/index";
import type { RequestEncountersQueryDto } from "#src/modules/encounters/domain/dto/RequestEncounterDto";
import {
  type EncounterFigures,
  type EncounterNamed,
  type ResponseEncounterListDto,
  toEncounterListItemFull,
  toEncounterListItemPlayer,
} from "#src/modules/encounters/domain/dto/ResponseEncounterDto";
import type { EncountersService } from "#src/modules/encounters/service/EncountersService";

/** The encounters the viewer reads, by name: all of the campaign for GMs and editors, the shared active ones for players. */
export class ListEncountersUseCase {
  constructor(
    private readonly service: EncountersService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; query: RequestEncountersQueryDto }): Promise<ResponseEncounterListDto> {
    return this.listFor(await this.assets.access(context, input.campaignId), input);
  }

  /** The same list for a viewer whose access is resolved already. */
  async listFor(access: ContentAccess, input: { campaignId: string; query: RequestEncountersQueryDto }): Promise<ResponseEncounterListDto> {
    const rows = await this.service.list(access, { campaignId: input.campaignId, ...input.query });
    const named = await this.service.namedOf(rows, access);
    const namedOf = (row: (typeof rows)[number]) => named.get(row.encounter.id) as EncounterNamed;

    if (!access.isFullView) {
      return { data: rows.map((row) => toEncounterListItemPlayer(row, namedOf(row))) };
    }

    const figures = await this.service.figuresOf(rows);

    return {
      data: rows.map((row) => toEncounterListItemFull(row, namedOf(row), figures.get(row.encounter.id) as EncounterFigures)),
    };
  }
}
