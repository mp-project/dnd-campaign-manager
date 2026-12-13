import type { PublicService } from "#core/app/publicService";
import { ForbiddenError } from "#core/error/http/index";
import { MutationUseCase } from "#core/history/MutationUseCase";
import { authorized, type Authorization } from "#core/history/authorization";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService, ContentAccess } from "#src/modules/assets/index";
import type { ChangeInventoryItemDto } from "#src/modules/characters/domain/dto/InventoryDto";
import type { ResponseCharacterFullDto } from "#src/modules/characters/domain/dto/ResponseCharacterDto";
import type { CharacterWithAsset } from "#src/modules/characters/domain/repository/CharactersRepository";
import { CHARACTER_ACTIONS } from "#src/modules/characters/history/TrackedCharacter";
import type { CharactersService } from "#src/modules/characters/service/CharactersService";

type ChangeInventoryItemInput = { campaignId: string; characterId: string; instanceId: string; command: ChangeInventoryItemDto };
type Prepared = { access: ContentAccess; found: CharacterWithAsset };

/**
 * One change of an item a character holds (equip, attune, charges, quantity, name, give, remove,
 * identify). Answers with the whole character, its sheet computed anew.
 */
export class ChangeInventoryItemUseCase extends MutationUseCase<ChangeInventoryItemInput, ResponseCharacterFullDto, Prepared> {
  protected readonly action = CHARACTER_ACTIONS.changeItem;

  constructor(
    history: HistoryPort,
    private readonly service: CharactersService,
    private readonly assets: PublicService<AssetsService>,
  ) {
    super(history);
  }

  protected override async prepare(context: RequestContext, input: ChangeInventoryItemInput): Promise<Prepared> {
    const access = await this.assets.access(context, input.campaignId);
    const found = await this.service.requireReadableCharacter(access, input);
    await this.service.inventory.assertMayChange(access, found, this.service.db);
    if (input.command.action === "IDENTIFY" && !access.isFullView) {
      throw new ForbiddenError("Only the game master lets players know an item", { reason: "identify" });
    }
    return { access, found };
  }

  protected async authorize(): Promise<Authorization> {
    return authorized();
  }

  protected async perform(scope: ActionScope, context: RequestContext, input: ChangeInventoryItemInput, { access, found }: Prepared) {
    await this.service.inventory.change(scope, access, found, input.instanceId, input.command);
    return this.service.toWriteResponse(found, context, scope.tx);
  }
}
