import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { AddInventoryItemSchema } from "#src/modules/characters/domain/dto/InventoryDto";
import { RequestCharacterItemParamsSchema } from "#src/modules/characters/domain/dto/RequestCharacterDto";
import type { AddInventoryItemUseCase } from "#src/modules/characters/useCase/AddInventoryItemUseCase";

export class AddInventoryItemController extends AbstractController {
  constructor(private readonly useCase: AddInventoryItemUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId, characterId } = RequestCharacterItemParamsSchema.parse(request.params);
      const command = AddInventoryItemSchema.parse(request.body);

      return this.created(await this.useCase.execute(request.requestContext, { campaignId, characterId, command }));
    });
}
