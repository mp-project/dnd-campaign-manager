import type { FastifyInstance } from "fastify";

import { createErrorPayload } from "#core/error/errorPayload";
import { mapErrorToHttp } from "#core/error/errorMapper";
import { appContainerOf } from "#src/app";
import { ASSETS_MODULE_DEPENDENCIES, type AssetsModuleDependencies } from "#src/modules/assets/index";
import type { TestActor } from "#test/helpers/buildTestApp";

/** An answer shaped like `app.inject`'s, so tests check status and body alike. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- like `app.inject`, whose `json()` is `any` too
export type GlobalAnswer = { statusCode: number; json<T = any>(): T };

/**
 * Global rule content from before the workbenches (the official package of a ruleset without one,
 * and what a workbench takes over when it is set up), written with the kinds' own use cases
 * through `AssetsService.global` and the actor's rights. Errors come back as the status and
 * payload a route would have answered.
 */
export function globalContent(app: FastifyInstance) {
  const writer = (assetType: string) =>
    appContainerOf(app).dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES).service.global.writer(assetType);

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
    create: (actor: TestActor, assetType: string, command: unknown, parentId?: string) =>
      answer(201, () => writer(assetType).create(actor, command, parentId)),
    update: (actor: TestActor, assetType: string, id: string, command: unknown) =>
      answer(200, () => writer(assetType).update(actor, id, command)),
    archive: (actor: TestActor, assetType: string, id: string, command: unknown) =>
      answer(200, () => writer(assetType).archive(actor, id, command)),
    restore: (actor: TestActor, assetType: string, id: string, command: unknown) =>
      answer(200, () => writer(assetType).restore(actor, id, command)),
  };
}
