import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { errorResponses } from "#core/http/errorResponses";
import { MEDIA_READ_ROUTE_RATE_LIMIT } from "#core/http/rateLimit";
import { sendHttpResponse } from "#core/http/httpResponse";
import { ResponseCampaignImportSchema } from "#src/modules/import-export/index";
import { AdoptMarketplacePackageSchema } from "#src/modules/marketplace/domain/dto/AdoptMarketplacePackageDto";
import {
  CopyFromLibrarySchema,
  ResponseLibraryCopySchema,
  SaveToLibrarySchema,
} from "#src/modules/marketplace/domain/dto/LibraryCopyDto";
import type { CopyFromLibraryController } from "#src/modules/marketplace/http/controller/CopyFromLibraryController";
import type { SaveToLibraryController } from "#src/modules/marketplace/http/controller/SaveToLibraryController";
import {
  CreateMarketplacePackageSchema,
  MarketplaceSelectionSchema,
} from "#src/modules/marketplace/domain/dto/CreateMarketplacePackageDto";
import { ReportMarketplacePackageSchema } from "#src/modules/marketplace/domain/dto/ReportMarketplacePackageDto";
import {
  RequestMarketplaceCampaignParamsSchema,
  RequestMarketplaceCoverParamsSchema,
  RequestMarketplacePackageListQuerySchema,
  RequestMarketplacePackageParamsSchema,
} from "#src/modules/marketplace/domain/dto/RequestMarketplacePackageDto";
import {
  ResponseMarketplacePackageListSchema,
  ResponseMarketplacePackageSchema,
  ResponseMarketplaceSelectionSchema,
  ResponseOwnMarketplacePackageListSchema,
  ResponseOwnMarketplacePackageSchema,
} from "#src/modules/marketplace/domain/dto/ResponseMarketplacePackageDto";
import type { AdoptMarketplaceCampaignController } from "#src/modules/marketplace/http/controller/AdoptMarketplaceCampaignController";
import type { AdoptMarketplacePackageController } from "#src/modules/marketplace/http/controller/AdoptMarketplacePackageController";
import type { GetMarketplaceCoverController } from "#src/modules/marketplace/http/controller/GetMarketplaceCoverController";
import type { GetMarketplacePackageController } from "#src/modules/marketplace/http/controller/GetMarketplacePackageController";
import type { ListMarketplacePackagesController } from "#src/modules/marketplace/http/controller/ListMarketplacePackagesController";
import type { ListOwnMarketplacePackagesController } from "#src/modules/marketplace/http/controller/ListOwnMarketplacePackagesController";
import type { PreviewMarketplaceSelectionController } from "#src/modules/marketplace/http/controller/PreviewMarketplaceSelectionController";
import type { ReportMarketplacePackageController } from "#src/modules/marketplace/http/controller/ReportMarketplacePackageController";
import type { SubmitMarketplacePackageController } from "#src/modules/marketplace/http/controller/SubmitMarketplacePackageController";
import type { DeleteMarketplacePackageController } from "#src/modules/marketplace/http/controller/DeleteMarketplacePackageController";
import { MARKETPLACE_PERMISSIONS } from "#src/modules/marketplace/permissions/MarketplacePermissions";

type MarketplaceRouteControllers = {
  copyFromLibraryController: CopyFromLibraryController;
  saveToLibraryController: SaveToLibraryController;
  listMarketplacePackagesController: ListMarketplacePackagesController;
  getMarketplacePackageController: GetMarketplacePackageController;
  getMarketplaceCoverController: GetMarketplaceCoverController;
  listOwnMarketplacePackagesController: ListOwnMarketplacePackagesController;
  previewMarketplaceSelectionController: PreviewMarketplaceSelectionController;
  submitMarketplacePackageController: SubmitMarketplacePackageController;
  deleteMarketplacePackageController: DeleteMarketplacePackageController;
  reportMarketplacePackageController: ReportMarketplacePackageController;
  adoptMarketplacePackageController: AdoptMarketplacePackageController;
  adoptMarketplaceCampaignController: AdoptMarketplaceCampaignController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Marketplace"];
/** Publishing reads the campaign; the package's file is stored apart and changes nothing in it. */
const publishWhileReadOnly = "publishing reads the campaign; the package's file is stored apart";

/** Packages others published (approved by reviewers), the account's own, publishing and adopting. */
export function registerMarketplaceRoutes(app: FastifyInstance, controllers: MarketplaceRouteControllers): void {
  app.get(
    "/marketplace/packages",
    {
      config: { permission: { key: MARKETPLACE_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "listMarketplacePackages",
        description: "Approved packages others find, by words, kind, language, edition and tag; `sort` popular (default), updated or name.",
        security,
        querystring: RequestMarketplacePackageListQuerySchema,
        response: { 200: ResponseMarketplacePackageListSchema, ...errorResponses(400, 401, 403) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listMarketplacePackagesController.handle(request)),
  );

  app.get(
    "/marketplace/packages/:packageId",
    {
      config: { permission: { key: MARKETPLACE_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "getMarketplacePackage",
        description: "A listed package's page with its listed version's contents; 404 for packages others can't see.",
        security,
        params: RequestMarketplacePackageParamsSchema,
        response: { 200: ResponseMarketplacePackageSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getMarketplacePackageController.handle(request)),
  );

  app.get(
    "/marketplace/covers/:token",
    {
      config: {
        cache: "signedLink",
        public: "signed cover link; the signature stands for the package being visible when it was handed out",
        rateLimit: MEDIA_READ_ROUTE_RATE_LIMIT,
      },
      schema: {
        tags,
        operationId: "getMarketplaceCover",
        description: "Delivers a package's cover link when the storage can't sign links itself (local storage in development).",
        params: RequestMarketplaceCoverParamsSchema,
        response: errorResponses(404),
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getMarketplaceCoverController.handle(request)),
  );

  app.delete(
    "/marketplace/packages/:packageId",
    {
      config: { permission: { key: MARKETPLACE_PERMISSIONS.manage } },
      schema: {
        tags,
        operationId: "deleteMarketplacePackage",
        description:
          "Deletes an own package or library entry for good: every version with its file, reports and adoptions. Campaigns that took it over keep their copies and get no updates of it; a published package frees its place in the plan's limit. Others' packages are 404.",
        security,
        params: RequestMarketplacePackageParamsSchema,
        response: { 204: z.null(), ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteMarketplacePackageController.handle(request)),
  );

  app.post(
    "/marketplace/packages/:packageId/reports",
    {
      config: { permission: { key: MARKETPLACE_PERMISSIONS.report } },
      schema: {
        tags,
        operationId: "reportMarketplacePackage",
        description: "Reports a listed package to the reviewers; once per account (409 `alreadyReported`), never one's own (409 `ownPackage`).",
        security,
        params: RequestMarketplacePackageParamsSchema,
        body: ReportMarketplacePackageSchema,
        response: { 204: z.null(), ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.reportMarketplacePackageController.handle(request)),
  );

  app.post(
    "/marketplace/packages/:packageId/adoptions",
    {
      config: { permission: { key: MARKETPLACE_PERMISSIONS.adoptCampaign } },
      schema: {
        tags,
        operationId: "adoptMarketplaceCampaign",
        description:
          "Adopts a campaign package as an own campaign: an import of a whole campaign (`/me/campaign-imports`), checked by the worker, then confirmed with name and ruleset. A content package is 409 `packageKind`; another open import 409 `importRunning`.",
        security,
        params: RequestMarketplacePackageParamsSchema,
        response: { 202: ResponseCampaignImportSchema, ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.adoptMarketplaceCampaignController.handle(request)),
  );

  app.get(
    "/me/marketplace/packages",
    {
      config: { cache: "private", permission: { key: MARKETPLACE_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "listOwnMarketplacePackages",
        description: "The account's packages with every version and review, and how many the plan allows.",
        security,
        response: { 200: ResponseOwnMarketplacePackageListSchema, ...errorResponses(401, 403) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listOwnMarketplacePackagesController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/marketplace/selection",
    {
      config: { permission: { key: MARKETPLACE_PERMISSIONS.publish }, whileReadOnly: publishWhileReadOnly },
      schema: {
        tags,
        operationId: "previewMarketplaceSelection",
        description: "What a content package of the chosen content would hold: what comes along, which official content it names, what can't go.",
        security,
        params: RequestMarketplaceCampaignParamsSchema,
        body: MarketplaceSelectionSchema,
        response: { 200: ResponseMarketplaceSelectionSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.previewMarketplaceSelectionController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/marketplace/packages",
    {
      config: { permission: { key: MARKETPLACE_PERMISSIONS.publish }, whileReadOnly: publishWhileReadOnly },
      schema: {
        tags,
        operationId: "submitMarketplacePackage",
        description:
          "Submits a version for review (the game master's): a new package within the plan's limit (409 `packageLimit`; a library entry within the account's storage instead, 413 `STORAGE_QUOTA_EXCEEDED`), or with `packageId` a new version of an own one (409 `kindChanged`, `versionPending`, `labelTaken`). Content that can't go along is 409 `contentUnavailable` with `assetIds`. The worker builds its file.",
        security,
        params: RequestMarketplaceCampaignParamsSchema,
        body: CreateMarketplacePackageSchema,
        response: { 202: ResponseOwnMarketplacePackageSchema, ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.submitMarketplacePackageController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/marketplace/adoptions",
    {
      config: { permission: { key: MARKETPLACE_PERMISSIONS.adopt } },
      schema: {
        tags,
        operationId: "adoptMarketplacePackage",
        description:
          "Adopts a content package into the campaign: an import of its listed version, checked by the worker and confirmed through the campaign's imports. A campaign package is 409 `packageKind`; another open import 409 `importRunning`.",
        security,
        params: RequestMarketplaceCampaignParamsSchema,
        body: AdoptMarketplacePackageSchema,
        response: { 202: ResponseCampaignImportSchema, ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.adoptMarketplacePackageController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/marketplace/library-copies",
    {
      config: { permission: { key: MARKETPLACE_PERMISSIONS.adopt } },
      schema: {
        tags,
        operationId: "copyFromLibrary",
        description:
          "Copies content of the actor's library (`assetIds`, or a library entry's content by `packageId`) into the campaign, linked for updates. `PREPARING` while the library entry holding it is built (ask again once realtime `marketplace` tells it is done), then `STARTED` with the campaign's import (an update when the campaign holds an older version). 409 `rulesetMismatch` with `assetIds` for content naming other rulesets than the campaign's, `contentUnavailable`, `packageKind` (no campaign), `importRunning`.",
        security,
        params: RequestMarketplaceCampaignParamsSchema,
        body: CopyFromLibrarySchema,
        response: { 200: ResponseLibraryCopySchema, ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.copyFromLibraryController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/marketplace/library-saves",
    {
      config: { permission: { key: MARKETPLACE_PERMISSIONS.publish }, whileReadOnly: publishWhileReadOnly },
      schema: {
        tags,
        operationId: "saveToLibrary",
        description:
          "Copies chosen content of the campaign (with what it names) into the actor's library: an import there, checked and confirmed through the library's imports. 404 without a library, 409 `contentUnavailable` with `assetIds`, `importRunning`.",
        security,
        params: RequestMarketplaceCampaignParamsSchema,
        body: SaveToLibrarySchema,
        response: { 202: ResponseCampaignImportSchema, ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.saveToLibraryController.handle(request)),
  );
}
