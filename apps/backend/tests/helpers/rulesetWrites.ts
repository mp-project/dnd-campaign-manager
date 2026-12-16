import type { FastifyInstance } from "fastify";

import { createErrorPayload } from "#core/error/errorPayload";
import { mapErrorToHttp } from "#core/error/errorMapper";
import { appContainerOf } from "#src/app";
import { RULESET_MODULE_DEPENDENCIES, type RulesetModuleDependencies } from "#src/modules/ruleset/index";
import type { TestActor } from "#test/helpers/buildTestApp";
import type { GlobalAnswer } from "#test/helpers/globalContent";

/**
 * Stands in for the admin website's ruleset writes: the ruleset module's use cases through the
 * kernel's `writes`, with the actor's rights. Errors come back as the status and payload a route
 * would have answered.
 */
export function rulesetWrites(app: FastifyInstance) {
  const writes = async () => {
    await app.ready();
    return appContainerOf(app).dependencies.require<RulesetModuleDependencies>(RULESET_MODULE_DEPENDENCIES).writes;
  };

  const answer = async (status: number, write: () => Promise<unknown>): Promise<GlobalAnswer> => {
    try {
      const body = JSON.parse(JSON.stringify((await write()) ?? null)) as unknown;
      return { statusCode: status, json: <T>() => body as T };
    } catch (error) {
      const mapped = mapErrorToHttp(error);
      if (mapped.statusCode >= 500) throw error;
      const body = createErrorPayload({ ...mapped, requestId: "test" });
      return { statusCode: mapped.statusCode, json: <T>() => body as T };
    }
  };

  return {
    create: (actor: TestActor, command: unknown) => answer(201, async () => (await writes()).create(actor, command)),
    update: (actor: TestActor, rulesetId: string, command: unknown) =>
      answer(200, async () => (await writes()).update(actor, rulesetId, command)),
    delete: (actor: TestActor, rulesetId: string) => answer(204, async () => (await writes()).delete(actor, rulesetId)),
  };
}
