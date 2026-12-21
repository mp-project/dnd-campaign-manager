import type { FastifyInstance } from "fastify";

import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import {
  RequestGameTableEffectParamsSchema,
  RequestGameTableParamsSchema,
  RequestGameTableVisitParamsSchema,
} from "#src/modules/game-table/domain/dto/RequestGameTableDto";
import { ResponseGameTableOpeningSchema } from "#src/modules/game-table/domain/dto/ResponseGameTableOpeningDto";
import { ResponseGameBoardSchema } from "#src/modules/game-table/domain/dto/ResponseGameBoardDto";
import { ResponseGameTableSchema } from "#src/modules/game-table/domain/dto/ResponseGameTableDto";
import {
  ApplySceneEffectSchema,
  ChangePresentSchema,
  ChangeSceneSchema,
  MoveCharactersSchema,
  PauseGameTableSchema,
  ShowOnBoardSchema,
  StartGameTableSchema,
  TakeSceneBackSchema,
  UpdateGameTableVisitSchema,
} from "#src/modules/game-table/domain/dto/RunGameTableDto";
import type { ApplySceneEffectController } from "#src/modules/game-table/http/controller/ApplySceneEffectController";
import type { ChangePresentController } from "#src/modules/game-table/http/controller/ChangePresentController";
import type { ChangeSceneController } from "#src/modules/game-table/http/controller/ChangeSceneController";
import type { GetGameBoardController } from "#src/modules/game-table/http/controller/GetGameBoardController";
import type { GetGameTableOpeningController } from "#src/modules/game-table/http/controller/GetGameTableOpeningController";
import type { GetGameTableController } from "#src/modules/game-table/http/controller/GetGameTableController";
import type { MoveCharactersController } from "#src/modules/game-table/http/controller/MoveCharactersController";
import type { PauseGameTableController } from "#src/modules/game-table/http/controller/PauseGameTableController";
import type { ShowOnBoardController } from "#src/modules/game-table/http/controller/ShowOnBoardController";
import type { StartGameTableController } from "#src/modules/game-table/http/controller/StartGameTableController";
import type { TakeSceneBackController } from "#src/modules/game-table/http/controller/TakeSceneBackController";
import type { UpdateGameTableVisitController } from "#src/modules/game-table/http/controller/UpdateGameTableVisitController";
import type { WithdrawStartController } from "#src/modules/game-table/http/controller/WithdrawStartController";
import { GAME_TABLE_PERMISSIONS } from "#src/modules/game-table/permissions/GameTablePermissions";

type GameTableRouteControllers = {
  getGameTableController: GetGameTableController;
  getGameTableOpeningController: GetGameTableOpeningController;
  startGameTableController: StartGameTableController;
  withdrawStartController: WithdrawStartController;
  pauseGameTableController: PauseGameTableController;
  changePresentController: ChangePresentController;
  changeSceneController: ChangeSceneController;
  takeSceneBackController: TakeSceneBackController;
  updateGameTableVisitController: UpdateGameTableVisitController;
  moveCharactersController: MoveCharactersController;
  applySceneEffectController: ApplySceneEffectController;
  showOnBoardController: ShowOnBoardController;
  getGameBoardController: GetGameBoardController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Game table"];

const writeErrorResponses = errorResponses(400, 401, 403, 404, 409, 412);

/** The game table of a campaign, for game master and editors (every change answers the whole table), and the players' board. */
export function registerGameTableRoutes(app: FastifyInstance, controllers: GameTableRouteControllers): void {
  app.get(
    "/campaigns/:campaignId/game-table",
    {
      config: { permission: { key: GAME_TABLE_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "getGameTable",
        description:
          "The running session (null without one), the current scene with its conditions evaluated, the playthrough across all sessions, where the characters are and which places they visited.",
        security,
        params: RequestGameTableParamsSchema,
        response: {
          200: ResponseGameTableSchema,
          ...errorResponses(400, 401, 403, 404),
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getGameTableController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/game-table/opening",
    {
      config: { permission: { key: GAME_TABLE_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "getGameTableOpening",
        description:
          "The table with the running session, the current scene, its storyline and the campaign's flags, for whoever opens it: one answer instead of five. Later changes are read from `getGameTable`.",
        security,
        params: RequestGameTableParamsSchema,
        response: {
          200: ResponseGameTableOpeningSchema,
          ...errorResponses(400, 401, 403, 404),
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getGameTableOpeningController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/game-table/start",
    {
      config: { permission: { key: GAME_TABLE_PERMISSIONS.run } },
      schema: {
        tags,
        operationId: "startGameTable",
        description:
          "Starts a planned or invited session and tells its participants by push. The group enters the planned start scene, else goes on where it stopped. 409 `running`, `otherRunning`, `played`, `cancelled`, `notMember`; 412 for another version.",
        security,
        params: RequestGameTableParamsSchema,
        body: StartGameTableSchema,
        response: {
          200: ResponseGameTableSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.startGameTableController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/game-table/withdraw-start",
    {
      config: { permission: { key: GAME_TABLE_PERMISSIONS.run } },
      schema: {
        tags,
        operationId: "withdrawGameTableStart",
        description:
          "Takes back the start of the running session; it is planned or invited again. 409 `notRunning`.",
        security,
        params: RequestGameTableParamsSchema,
        response: {
          200: ResponseGameTableSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.withdrawStartController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/game-table/pause",
    {
      config: { permission: { key: GAME_TABLE_PERMISSIONS.run } },
      schema: {
        tags,
        operationId: "pauseGameTable",
        description:
          "Pauses the running session or goes on with it; the same state twice changes nothing. 409 `notRunning`.",
        security,
        params: RequestGameTableParamsSchema,
        body: PauseGameTableSchema,
        response: {
          200: ResponseGameTableSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.pauseGameTableController.handle(request)),
  );

  app.put(
    "/campaigns/:campaignId/game-table/present",
    {
      config: { permission: { key: GAME_TABLE_PERMISSIONS.run } },
      schema: {
        tags,
        operationId: "changeGameTablePresent",
        description:
          "Who sits at the table. 409 `notRunning`, `notMember` with `userIds`.",
        security,
        params: RequestGameTableParamsSchema,
        body: ChangePresentSchema,
        response: {
          200: ResponseGameTableSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.changePresentController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/game-table/scene",
    {
      config: { permission: { key: GAME_TABLE_PERMISSIONS.run } },
      schema: {
        tags,
        operationId: "changeGameTableScene",
        description:
          "Goes on to a scene of any storyline, or into free play. 409 `notRunning`, `sceneChanged` (another device was faster), `sameScene`, `sceneArchived`, `outcomeMissing`.",
        security,
        params: RequestGameTableParamsSchema,
        body: ChangeSceneSchema,
        response: {
          200: ResponseGameTableSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.changeSceneController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/game-table/scene/back",
    {
      config: { permission: { key: GAME_TABLE_PERMISSIONS.run } },
      schema: {
        tags,
        operationId: "takeGameTableSceneBack",
        description:
          "Takes the last change of scene back; effects applied meanwhile stay. 409 `notRunning`, `sceneChanged`, `nothingToTakeBack`.",
        security,
        params: RequestGameTableParamsSchema,
        body: TakeSceneBackSchema,
        response: {
          200: ResponseGameTableSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.takeSceneBackController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/game-table/visits/:visitId",
    {
      config: { permission: { key: GAME_TABLE_PERMISSIONS.run } },
      schema: {
        tags,
        operationId: "updateGameTableVisit",
        description:
          "Notes or clears the outcome of a scene played, also without a running session, and ticks its steps. 409 `outcomeMissing`, `stepMissing`.",
        security,
        params: RequestGameTableVisitParamsSchema,
        body: UpdateGameTableVisitSchema,
        response: {
          200: ResponseGameTableSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateGameTableVisitController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/game-table/visits/:visitId/effects/:effectKey",
    {
      config: { permission: { key: GAME_TABLE_PERMISSIONS.run } },
      schema: {
        tags,
        operationId: "applyGameTableEffect",
        description:
          "Takes over one effect of a scene played: flag, quest state, reputation, or an item for a character. 409 `effectApplied`, `effectOutcome`, `characterMissing`, `reputationDisabled`, `atLimit`.",
        security,
        params: RequestGameTableEffectParamsSchema,
        body: ApplySceneEffectSchema,
        response: {
          200: ResponseGameTableSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.applySceneEffectController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/game-table/whereabouts",
    {
      config: { permission: { key: GAME_TABLE_PERMISSIONS.run } },
      schema: {
        tags,
        operationId: "moveGameTableCharacters",
        description:
          "Characters arrive at a place (null: unknown). 409 `notRunning`, `placeArchived`.",
        security,
        params: RequestGameTableParamsSchema,
        body: MoveCharactersSchema,
        response: {
          200: ResponseGameTableSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.moveCharactersController.handle(request)),
  );

  app.put(
    "/campaigns/:campaignId/game-table/board",
    {
      config: { permission: { key: GAME_TABLE_PERMISSIONS.run } },
      schema: {
        tags,
        operationId: "showOnGameBoard",
        description:
          "Shows a scene (picture and text to read aloud) or story content on the players' board, or nothing. Story content is shared with all players for good. 409 `notRunning`, `sceneArchived`, or content that can't be shared.",
        security,
        params: RequestGameTableParamsSchema,
        body: ShowOnBoardSchema,
        response: {
          200: ResponseGameTableSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.showOnBoardController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/board",
    {
      config: { permission: { key: GAME_TABLE_PERMISSIONS.readBoard } },
      schema: {
        tags,
        operationId: "getGameBoard",
        description:
          "What the players see of the running session: its clock and what the game master shows. Story content comes as a reference, read like any content shared with the viewer.",
        security,
        params: RequestGameTableParamsSchema,
        response: {
          200: ResponseGameBoardSchema,
          ...errorResponses(400, 401, 403, 404),
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getGameBoardController.handle(request)),
  );
}
