import type { PublicService } from "#core/app/publicService";
import { MutationUseCase } from "#core/history/MutationUseCase";
import { authorized, type Authorization } from "#core/history/authorization";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService, ContentAccess } from "#src/modules/assets/index";
import type { AddInventoryItemDto } from "#src/modules/characters/domain/dto/InventoryDto";
import type { ResponseCharacterFullDto } from "#src/modules/characters/domain/dto/ResponseCharacterDto";
import type { CharacterWithAsset } from "#src/modules/characters/domain/repository/CharactersRepository";
import { CHARACTER_ACTIONS } from "#src/modules/characters/history/TrackedCharacter";
import type { CharactersService } from "#src/modules/characters/service/CharactersService";

type AddInventoryItemInput = { campaignId: string; characterId: string; command: AddInventoryItemDto };
type Prepared = { access: ContentAccess; found: CharacterWithAsset };

/** An item of the compendium into a character's inventory. Answers with the whole character, its sheet computed anew. */
export class AddInventoryItemUseCase extends MutationUseCase<AddInventoryItemInput, ResponseCharacterFullDto, Prepared> {
  protected readonly action = CHARACTER_ACTIONS.addItem;

  constructor(
    history: HistoryPort,
    private readonly service: CharactersService,
    private readonly assets: PublicService<AssetsService>,
  ) {
    super(history);
  }

  protected override async prepare(context: RequestContext, input: AddInventoryItemInput): Promise<Prepared> {
    const access = await this.assets.access(context, input.campaignId);
    const found = await this.service.requireReadableCharacter(access, input);
    await this.service.inventory.assertMayChange(access, found, this.service.db);
    return { access, found };
  }

  protected async authorize(): Promise<Authorization> {
    return authorized();
  }

  protected async perform(scope: ActionScope, context: RequestContext, input: AddInventoryItemInput, { access, found }: Prepared) {
    await this.service.inventory.add(scope, access, found, input.command);
    return this.service.toWriteResponse(found, context, scope.tx);
  }
}
