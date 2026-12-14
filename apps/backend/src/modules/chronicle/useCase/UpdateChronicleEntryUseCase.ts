import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import type { RealtimeBroker } from "#core/realtime/index";
import type { AssetsService } from "#src/modules/assets/index";
import {
  type ResponseChronicleEntryDto,
  toChronicleEntryResponse,
} from "#src/modules/chronicle/domain/dto/ResponseChronicleEntryDto";
import type { UpdateChronicleEntryDto } from "#src/modules/chronicle/domain/dto/UpdateChronicleEntryDto";
import type { ChroniclePath, ChronicleService } from "#src/modules/chronicle/service/ChronicleService";

/** Changes an entry (a recorded one only its session, readers and thread); logged, every chronicle reloads. */
export class UpdateChronicleEntryUseCase {
  constructor(
    private readonly service: ChronicleService,
    private readonly assets: PublicService<AssetsService>,
    private readonly realtime: RealtimeBroker,
  ) {}

  async execute(
    context: RequestContext,
    input: ChroniclePath & { command: UpdateChronicleEntryDto },
  ): Promise<ResponseChronicleEntryDto> {
    const access = await this.assets.access(context, input.campaignId);
    const row = await this.service.update(access, input, input.command, new Date());

    logEvent(
      LOG_EVENTS.chronicle.entryChanged,
      { id: row.id, fields: Object.keys(input.command).filter((key) => key !== "expectedVersion") },
      { campaignId: row.campaignId },
    );
    this.realtime.invalidate(
      { kind: "campaignMembers", campaignId: row.campaignId },
      { resource: "chronicle", campaignId: row.campaignId },
    );

    return toChronicleEntryResponse(row, { full: true });
  }
}
