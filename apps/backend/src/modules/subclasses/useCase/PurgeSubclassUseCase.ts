import type { AppDatabase } from "#core/db/pool";
import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import type { SubclassLifecycleCommandSchema } from "#src/modules/subclasses/domain/dto/UpdateSubclassDto";
import type { z } from "zod";
import { SUBCLASS_ACTIONS } from "#src/modules/subclasses/history/TrackedSubclass";
import type { SubclassesService } from "#src/modules/subclasses/service/SubclassesService";

type PurgeSubclassInput = {
  campaignId: string;
  subclassId: string;
  command: z.infer<typeof SubclassLifecycleCommandSchema>;
};

/**
 * Deletes one of the campaign's subclasses for good, active or archived, only while nothing uses,
 * links or refers to it (409 with `details.blockingUsages` otherwise). No undo.
 */
export class PurgeSubclassUseCase extends MutationUseCase<PurgeSubclassInput, void> {
  protected readonly action = SUBCLASS_ACTIONS.purge;

  constructor(
    history: HistoryPort,
    private readonly service: SubclassesService,
  ) {
    super(history);
  }

  protected async authorize(context: RequestContext, input: PurgeSubclassInput, db: AppDatabase): Promise<Authorization> {
    await this.service.assertCanWrite(context, input.campaignId, db);

    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: PurgeSubclassInput): Promise<void> {
    const found = await this.service.requireForWrite(scope.tx, input);

    await this.service.deleteSubclass(scope, found, input.command.expectedAssetVersion);
  }
}
