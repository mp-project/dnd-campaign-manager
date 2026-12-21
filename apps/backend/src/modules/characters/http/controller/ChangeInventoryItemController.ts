import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { ChangeInventoryItemSchema } from "#src/modules/characters/domain/dto/InventoryDto";
import { RequestInventoryItemParamsSchema } from "#src/modules/characters/domain/dto/RequestCharacterDto";
import type { ChangeInventoryItemUseCase } from "#src/modules/characters/useCase/ChangeInventoryItemUseCase";

export class ChangeInventoryItemController extends AbstractController {
  constructor(private readonly useCase: ChangeInventoryItemUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId, characterId, instanceId } = RequestInventoryItemParamsSchema.parse(request.params);
      const command = ChangeInventoryItemSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, characterId, instanceId, command }));
    });
}
