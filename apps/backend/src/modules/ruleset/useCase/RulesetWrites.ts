import { withParsedCommands } from "#core/error/parsedCommands";
import type { RequestContext } from "#core/http/requestContext";
import { CreateRulesetSchema } from "#src/modules/ruleset/domain/dto/CreateRulesetDto";
import { RequestRulesetParamsSchema } from "#src/modules/ruleset/domain/dto/RequestRulesetDto";
import type {
  ResponseRulesetDto,
  ResponseUpdateRulesetDto,
} from "#src/modules/ruleset/domain/dto/ResponseRulesetDto";
import { UpdateRulesetSchema } from "#src/modules/ruleset/domain/dto/UpdateRulesetDto";
import type { CreateRulesetUseCase } from "#src/modules/ruleset/useCase/CreateRulesetUseCase";
import type { DeleteRulesetUseCase } from "#src/modules/ruleset/useCase/DeleteRulesetUseCase";
import type { UpdateRulesetUseCase } from "#src/modules/ruleset/useCase/UpdateRulesetUseCase";

/**
 * Writes of rulesets. There are no routes for them here: the admin website writes rulesets through
 * the kernel. Commands are parsed with the DTO schemas; one they refuse is a `ValidationError`.
 */
export type RulesetWrites = {
  create(context: RequestContext, command: unknown): Promise<ResponseRulesetDto>;
  update(context: RequestContext, rulesetId: string, command: unknown): Promise<ResponseUpdateRulesetDto>;
  delete(context: RequestContext, rulesetId: string): Promise<void>;
};

export function rulesetWrites(useCases: {
  create: CreateRulesetUseCase;
  update: UpdateRulesetUseCase;
  delete: DeleteRulesetUseCase;
}): RulesetWrites {
  const rulesetIdOf = (rulesetId: string) => RequestRulesetParamsSchema.parse({ rulesetId }).rulesetId;

  return {
    create: (context, command) =>
      withParsedCommands(() => useCases.create.execute(context, CreateRulesetSchema.parse(command))),
    update: (context, rulesetId, command) =>
      withParsedCommands(() =>
        useCases.update.execute(context, {
          rulesetId: rulesetIdOf(rulesetId),
          command: UpdateRulesetSchema.parse(command),
        }),
      ),
    delete: (context, rulesetId) =>
      withParsedCommands(() => useCases.delete.execute(context, { rulesetId: rulesetIdOf(rulesetId) })),
  };
}
