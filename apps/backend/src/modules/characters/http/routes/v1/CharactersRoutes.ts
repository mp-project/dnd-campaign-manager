import type { FastifyInstance } from "fastify";

import { READS_ONLY } from "#core/campaign/campaignWrites";
import { errorResponseDto } from "#core/http/dto";
import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { ResponseAssetUsagesSchema } from "#src/modules/asset-links/index";
import { CreateCharacterSchema } from "#src/modules/characters/domain/dto/CreateCharacterDto";
import { PreviewCharacterSchema } from "#src/modules/characters/domain/dto/PreviewCharacterDto";
import {
  RequestCharacterItemParamsSchema,
  RequestInventoryItemParamsSchema,
  RequestCharactersParamsSchema,
  RequestCharactersQuerySchema,
} from "#src/modules/characters/domain/dto/RequestCharacterDto";
import {
  ResponseCharacterFullSchema,
  ResponseCharacterListSchema,
  ResponseCharacterPreviewSchema,
  ResponseCharacterSchema,
  ResponseUpdateCharacterSchema,
} from "#src/modules/characters/domain/dto/ResponseCharacterDto";
import {
  CharacterLifecycleCommandSchema,
  UpdateCharacterSchema,
} from "#src/modules/characters/domain/dto/UpdateCharacterDto";
import type { CreateCharacterController } from "#src/modules/characters/http/controller/CreateCharacterController";
import type { DeleteCharacterController } from "#src/modules/characters/http/controller/DeleteCharacterController";
import type { GetCharacterController } from "#src/modules/characters/http/controller/GetCharacterController";
import type { GetCharacterUsagesController } from "#src/modules/characters/http/controller/GetCharacterUsagesController";
import type { ListCharactersController } from "#src/modules/characters/http/controller/ListCharactersController";
import type { PreviewCharacterController } from "#src/modules/characters/http/controller/PreviewCharacterController";
import type { RestoreCharacterController } from "#src/modules/characters/http/controller/RestoreCharacterController";
import type { UpdateCharacterController } from "#src/modules/characters/http/controller/UpdateCharacterController";
import { CHARACTERS_PERMISSIONS } from "#src/modules/characters/permissions/CharactersPermissions";
import { ChangeCharacterStateSchema } from "#src/modules/characters/domain/dto/ChangeCharacterStateDto";
import { GroupRestSchema } from "#src/modules/characters/domain/dto/GroupRestDto";
import { ResponseCharacterStateChangeSchema, ResponseGroupRestSchema } from "#src/modules/characters/domain/dto/ResponseCharacterStateDto";
import type { ChangeCharacterStateController } from "#src/modules/characters/http/controller/ChangeCharacterStateController";
import type { AwardExperienceController } from "#src/modules/characters/http/controller/AwardExperienceController";
import type { GrantMilestoneController } from "#src/modules/characters/http/controller/GrantMilestoneController";
import type { LevelUpCharacterController } from "#src/modules/characters/http/controller/LevelUpCharacterController";
import { LevelUpSchema } from "#src/modules/characters/domain/dto/LevelUpDto";
import { AwardExperienceSchema, GrantMilestoneSchema, ResponseProgressChangeSchema } from "#src/modules/characters/domain/dto/ProgressDto";
import type { GroupRestController } from "#src/modules/characters/http/controller/GroupRestController";
import { AddInventoryItemSchema, ChangeInventoryItemSchema } from "#src/modules/characters/domain/dto/InventoryDto";
import type { AddInventoryItemController } from "#src/modules/characters/http/controller/AddInventoryItemController";
import type { ChangeInventoryItemController } from "#src/modules/characters/http/controller/ChangeInventoryItemController";

type CharactersRouteControllers = {
  listCharactersController: ListCharactersController;
  createCharacterController: CreateCharacterController;
  getCharacterController: GetCharacterController;
  updateCharacterController: UpdateCharacterController;
  deleteCharacterController: DeleteCharacterController;
  restoreCharacterController: RestoreCharacterController;
  getCharacterUsagesController: GetCharacterUsagesController;
  previewCharacterController: PreviewCharacterController;
  changeCharacterStateController: ChangeCharacterStateController;
  groupRestController: GroupRestController;
  awardExperienceController: AwardExperienceController;
  grantMilestoneController: GrantMilestoneController;
  levelUpCharacterController: LevelUpCharacterController;
  addInventoryItemController: AddInventoryItemController;
  changeInventoryItemController: ChangeInventoryItemController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Characters"];

const readErrorResponses = errorResponses(401, 403, 404);

const writeErrorResponses = errorResponses(400, 401, 403, 404, 409, 412);

export function registerCharactersRoutes(app: FastifyInstance, controllers: CharactersRouteControllers): void {
  app.get(
    "/campaigns/:campaignId/characters",
    {
      config: {
        permission: { key: CHARACTERS_PERMISSIONS.read },
      },
      schema: {
        tags,
        operationId: "listCharacters",
        security,
        params: RequestCharactersParamsSchema,
        querystring: RequestCharactersQuerySchema,
        response: {
          200: ResponseCharacterListSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listCharactersController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/characters/preview",
    {
      config: {
        readsContent: true,
        permission: { key: CHARACTERS_PERMISSIONS.create },
        whileReadOnly: READS_ONLY,
      },
      schema: {
        tags,
        operationId: "previewCharacter",
        summary: "Compute a character's build without storing it, with every choice it asks",
        security,
        params: RequestCharactersParamsSchema,
        body: PreviewCharacterSchema,
        response: {
          200: ResponseCharacterPreviewSchema,
          ...errorResponses(400, 401, 403, 404, 409),
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.previewCharacterController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/characters/rest",
    {
      config: {
        permission: { key: CHARACTERS_PERMISSIONS.groupRest },
      },
      schema: {
        tags,
        operationId: "restCharacterGroup",
        summary: "Let the group's characters take a short or long rest",
        security,
        params: RequestCharactersParamsSchema,
        body: GroupRestSchema,
        response: {
          200: ResponseGroupRestSchema,
          ...errorResponses(400, 401, 403, 404, 409),
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.groupRestController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/characters/experience",
    {
      config: { permission: { key: CHARACTERS_PERMISSIONS.award } },
      schema: {
        tags,
        operationId: "awardCharacterExperience",
        summary: "Give characters experience points (negative takes back), never below 0",
        security,
        params: RequestCharactersParamsSchema,
        body: AwardExperienceSchema,
        response: { 200: ResponseProgressChangeSchema, ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.awardExperienceController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/characters/milestone",
    {
      config: { permission: { key: CHARACTERS_PERMISSIONS.award } },
      schema: {
        tags,
        operationId: "grantCharacterMilestone",
        summary: "Release a level by milestone for every active character or the ones named",
        security,
        params: RequestCharactersParamsSchema,
        body: GrantMilestoneSchema,
        response: { 200: ResponseProgressChangeSchema, ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.grantMilestoneController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/characters/:characterId/level-up",
    {
      config: { permission: { key: CHARACTERS_PERMISSIONS.update } },
      schema: {
        tags,
        operationId: "levelUpCharacter",
        summary: "One level more: one class a level higher (or a new class) and the new level's hit points",
        description:
          "Players advance their own character up to the level available (experience or milestone, 403 `levelNotAvailable`); game master and editors always. Rolled hit points only where the campaign allows them (409 `rollingDisabled`).",
        security,
        params: RequestCharacterItemParamsSchema,
        body: LevelUpSchema,
        response: { 200: ResponseCharacterFullSchema, ...writeErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.levelUpCharacterController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/characters/:characterId/state",
    {
      config: {
        permission: { key: CHARACTERS_PERMISSIONS.changeState },
      },
      schema: {
        tags,
        operationId: "changeCharacterState",
        summary: "Change a character's live state: hit points, conditions, resources, slots, rests",
        security,
        params: RequestCharacterItemParamsSchema,
        body: ChangeCharacterStateSchema,
        response: {
          200: ResponseCharacterStateChangeSchema,
          ...errorResponses(400, 401, 403, 404, 409),
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.changeCharacterStateController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/characters/:characterId/inventory",
    {
      config: {
        permission: { key: CHARACTERS_PERMISSIONS.changeInventory },
      },
      schema: {
        tags,
        operationId: "addCharacterInventoryItem",
        summary: "Give a character an item of the compendium",
        security,
        params: RequestCharacterItemParamsSchema,
        body: AddInventoryItemSchema,
        response: {
          201: ResponseCharacterFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.addInventoryItemController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/characters/:characterId/inventory/:instanceId",
    {
      config: {
        permission: { key: CHARACTERS_PERMISSIONS.changeInventory },
      },
      schema: {
        tags,
        operationId: "changeCharacterInventoryItem",
        summary: "Change an item a character holds: equip, attune, charges, quantity, name, give, remove, identify",
        security,
        params: RequestInventoryItemParamsSchema,
        body: ChangeInventoryItemSchema,
        response: {
          200: ResponseCharacterFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.changeInventoryItemController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/characters",
    {
      config: {
        permission: { key: CHARACTERS_PERMISSIONS.create },
      },
      schema: {
        tags,
        operationId: "createCharacter",
        security,
        params: RequestCharactersParamsSchema,
        body: CreateCharacterSchema,
        response: {
          201: ResponseCharacterFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createCharacterController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/characters/:characterId",
    {
      config: {
        permission: { key: CHARACTERS_PERMISSIONS.read },
      },
      schema: {
        tags,
        operationId: "getCharacter",
        security,
        params: RequestCharacterItemParamsSchema,
        response: {
          200: ResponseCharacterSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getCharacterController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/characters/:characterId",
    {
      config: {
        permission: { key: CHARACTERS_PERMISSIONS.update },
      },
      schema: {
        tags,
        operationId: "updateCharacter",
        security,
        params: RequestCharacterItemParamsSchema,
        body: UpdateCharacterSchema,
        response: {
          200: ResponseUpdateCharacterSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateCharacterController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/characters/:characterId",
    {
      config: {
        permission: { key: CHARACTERS_PERMISSIONS.delete },
      },
      schema: {
        tags,
        operationId: "deleteCharacter",
        security,
        params: RequestCharacterItemParamsSchema,
        querystring: CharacterLifecycleCommandSchema,
        response: {
          200: ResponseCharacterFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteCharacterController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/characters/:characterId/restore",
    {
      config: {
        permission: { key: CHARACTERS_PERMISSIONS.restore },
      },
      schema: {
        tags,
        operationId: "restoreCharacter",
        security,
        params: RequestCharacterItemParamsSchema,
        body: CharacterLifecycleCommandSchema,
        response: {
          200: ResponseCharacterFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.restoreCharacterController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/characters/:characterId/usages",
    {
      config: {
        permission: { key: CHARACTERS_PERMISSIONS.readUsages },
      },
      schema: {
        tags,
        operationId: "getCharacterUsages",
        security,
        params: RequestCharacterItemParamsSchema,
        response: {
          200: ResponseAssetUsagesSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getCharacterUsagesController.handle(request)),
  );
}
