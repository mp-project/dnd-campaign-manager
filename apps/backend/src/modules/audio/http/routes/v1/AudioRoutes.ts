import type { FastifyInstance } from "fastify";

import { errorResponseDto } from "#core/http/dto";
import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { ResponseAssetUsagesSchema } from "#src/modules/asset-links/index";
import { CreatePlaylistSchema } from "#src/modules/audio/domain/dto/CreatePlaylistDto";
import { CreateSoundSchema } from "#src/modules/audio/domain/dto/CreateSoundDto";
import {
  RequestAudioParamsSchema,
  RequestPlaylistItemParamsSchema,
  RequestPlaylistsQuerySchema,
  RequestSoundItemParamsSchema,
  RequestSoundsQuerySchema,
} from "#src/modules/audio/domain/dto/RequestAudioDto";
import {
  ResponsePlaylistListSchema,
  ResponsePlaylistSchema,
  ResponseUpdatePlaylistSchema,
} from "#src/modules/audio/domain/dto/ResponsePlaylistDto";
import {
  ResponseSoundListSchema,
  ResponseSoundSchema,
  ResponseUpdateSoundSchema,
} from "#src/modules/audio/domain/dto/ResponseSoundDto";
import { AudioLifecycleCommandSchema, UpdatePlaylistSchema } from "#src/modules/audio/domain/dto/UpdatePlaylistDto";
import { UpdateSoundSchema } from "#src/modules/audio/domain/dto/UpdateSoundDto";
import type { ListPlaylistsController } from "#src/modules/audio/http/controller/ListPlaylistsController";
import type { CreatePlaylistController } from "#src/modules/audio/http/controller/CreatePlaylistController";
import type { GetPlaylistController } from "#src/modules/audio/http/controller/GetPlaylistController";
import type { UpdatePlaylistController } from "#src/modules/audio/http/controller/UpdatePlaylistController";
import type { DeletePlaylistController } from "#src/modules/audio/http/controller/DeletePlaylistController";
import type { RestorePlaylistController } from "#src/modules/audio/http/controller/RestorePlaylistController";
import type { GetPlaylistUsagesController } from "#src/modules/audio/http/controller/GetPlaylistUsagesController";
import type { ListSoundsController } from "#src/modules/audio/http/controller/ListSoundsController";
import type { CreateSoundController } from "#src/modules/audio/http/controller/CreateSoundController";
import type { GetSoundController } from "#src/modules/audio/http/controller/GetSoundController";
import type { UpdateSoundController } from "#src/modules/audio/http/controller/UpdateSoundController";
import type { DeleteSoundController } from "#src/modules/audio/http/controller/DeleteSoundController";
import type { RestoreSoundController } from "#src/modules/audio/http/controller/RestoreSoundController";
import type { GetSoundUsagesController } from "#src/modules/audio/http/controller/GetSoundUsagesController";
import { AUDIO_PERMISSIONS } from "#src/modules/audio/permissions/AudioPermissions";

type AudioRouteControllers = {
  listPlaylistsController: ListPlaylistsController;
  createPlaylistController: CreatePlaylistController;
  getPlaylistController: GetPlaylistController;
  updatePlaylistController: UpdatePlaylistController;
  deletePlaylistController: DeletePlaylistController;
  restorePlaylistController: RestorePlaylistController;
  getPlaylistUsagesController: GetPlaylistUsagesController;
  listSoundsController: ListSoundsController;
  createSoundController: CreateSoundController;
  getSoundController: GetSoundController;
  updateSoundController: UpdateSoundController;
  deleteSoundController: DeleteSoundController;
  restoreSoundController: RestoreSoundController;
  getSoundUsagesController: GetSoundUsagesController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Audio"];

const readErrorResponses = errorResponses(401, 403, 404);

const writeErrorResponses = errorResponses(400, 401, 403, 404, 409, 412);

/** Playlists and sounds of a campaign; tracks and pictures go through the media routes. */
export function registerAudioRoutes(app: FastifyInstance, controllers: AudioRouteControllers): void {
  app.get(
    "/campaigns/:campaignId/playlists",
    {
      config: { permission: { key: AUDIO_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "listPlaylists",
        security,
        params: RequestAudioParamsSchema,
        querystring: RequestPlaylistsQuerySchema,
        response: { 200: ResponsePlaylistListSchema, 400: errorResponseDto, ...readErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listPlaylistsController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/playlists",
    {
      config: { permission: { key: AUDIO_PERMISSIONS.create } },
      schema: {
        tags,
        operationId: "createPlaylist",
        security,
        params: RequestAudioParamsSchema,
        body: CreatePlaylistSchema,
        response: { 201: ResponsePlaylistSchema, ...writeErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createPlaylistController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/playlists/:playlistId",
    {
      config: { permission: { key: AUDIO_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "getPlaylist",
        security,
        params: RequestPlaylistItemParamsSchema,
        response: { 200: ResponsePlaylistSchema, 400: errorResponseDto, ...readErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getPlaylistController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/playlists/:playlistId",
    {
      config: { permission: { key: AUDIO_PERMISSIONS.update } },
      schema: {
        tags,
        operationId: "updatePlaylist",
        security,
        params: RequestPlaylistItemParamsSchema,
        body: UpdatePlaylistSchema,
        response: { 200: ResponseUpdatePlaylistSchema, ...writeErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updatePlaylistController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/playlists/:playlistId",
    {
      config: { permission: { key: AUDIO_PERMISSIONS.delete } },
      schema: {
        tags,
        operationId: "deletePlaylist",
        security,
        params: RequestPlaylistItemParamsSchema,
        querystring: AudioLifecycleCommandSchema,
        response: { 200: ResponsePlaylistSchema, ...writeErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deletePlaylistController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/playlists/:playlistId/restore",
    {
      config: { permission: { key: AUDIO_PERMISSIONS.restore } },
      schema: {
        tags,
        operationId: "restorePlaylist",
        security,
        params: RequestPlaylistItemParamsSchema,
        body: AudioLifecycleCommandSchema,
        response: { 200: ResponsePlaylistSchema, ...writeErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.restorePlaylistController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/playlists/:playlistId/usages",
    {
      config: { permission: { key: AUDIO_PERMISSIONS.readUsages } },
      schema: {
        tags,
        operationId: "getPlaylistUsages",
        security,
        params: RequestPlaylistItemParamsSchema,
        response: { 200: ResponseAssetUsagesSchema, 400: errorResponseDto, ...readErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getPlaylistUsagesController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/sounds",
    {
      config: { permission: { key: AUDIO_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "listSounds",
        security,
        params: RequestAudioParamsSchema,
        querystring: RequestSoundsQuerySchema,
        response: { 200: ResponseSoundListSchema, 400: errorResponseDto, ...readErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listSoundsController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/sounds",
    {
      config: { permission: { key: AUDIO_PERMISSIONS.create } },
      schema: {
        tags,
        operationId: "createSound",
        security,
        params: RequestAudioParamsSchema,
        body: CreateSoundSchema,
        response: { 201: ResponseSoundSchema, ...writeErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createSoundController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/sounds/:soundId",
    {
      config: { permission: { key: AUDIO_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "getSound",
        security,
        params: RequestSoundItemParamsSchema,
        response: { 200: ResponseSoundSchema, 400: errorResponseDto, ...readErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getSoundController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/sounds/:soundId",
    {
      config: { permission: { key: AUDIO_PERMISSIONS.update } },
      schema: {
        tags,
        operationId: "updateSound",
        security,
        params: RequestSoundItemParamsSchema,
        body: UpdateSoundSchema,
        response: { 200: ResponseUpdateSoundSchema, ...writeErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateSoundController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/sounds/:soundId",
    {
      config: { permission: { key: AUDIO_PERMISSIONS.delete } },
      schema: {
        tags,
        operationId: "deleteSound",
        security,
        params: RequestSoundItemParamsSchema,
        querystring: AudioLifecycleCommandSchema,
        response: { 200: ResponseSoundSchema, ...writeErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteSoundController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/sounds/:soundId/restore",
    {
      config: { permission: { key: AUDIO_PERMISSIONS.restore } },
      schema: {
        tags,
        operationId: "restoreSound",
        security,
        params: RequestSoundItemParamsSchema,
        body: AudioLifecycleCommandSchema,
        response: { 200: ResponseSoundSchema, ...writeErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.restoreSoundController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/sounds/:soundId/usages",
    {
      config: { permission: { key: AUDIO_PERMISSIONS.readUsages } },
      schema: {
        tags,
        operationId: "getSoundUsages",
        security,
        params: RequestSoundItemParamsSchema,
        response: { 200: ResponseAssetUsagesSchema, 400: errorResponseDto, ...readErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getSoundUsagesController.handle(request)),
  );
}
