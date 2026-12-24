import type { RouteOptions } from "fastify";

import { assertRouteDeclaresAccess } from "#core/http/authorization";
import type { CampaignContext, CampaignRole } from "#core/http/requestContext";
import {
  CAMPAIGN_EDITOR_ROLES,
  PermissionService,
} from "#core/permissions/service";
import { buildTestApp } from "#test/helpers/buildTestApp";

/**
 * Every API route that anybody may call without a permission. A new entry needs a reason in its
 * route config (`config.public`) and a deliberate change here.
 */
const PUBLIC_API_ROUTES = [
  "GET /api/v1",
  "GET /api/v1/contact/challenge",
  "GET /api/v1/media/links/:token",
  "GET /api/v1/marketplace/covers/:token",
  "GET /api/v1/ping",
  "GET /api/v1/seasonal-theme",
  "POST /api/v1/contact",
  "POST /api/v1/invitations/preview",
  "POST /api/v1/webhooks/clerk",
];

/**
 * Writing campaign routes that run while the campaign is read-only (archived or over its owner's
 * plan); every other writing `:campaignId` route is refused then. A new entry needs a reason in its
 * route config (`config.whileReadOnly`) and a deliberate change here.
 */
const WHILE_READ_ONLY_ROUTES = [
  "DELETE /api/v1/campaigns/:campaignId",
  "DELETE /api/v1/campaigns/:campaignId/exports/:exportId",
  "DELETE /api/v1/campaigns/:campaignId/imports/:importId",
  "POST /api/v1/campaigns/:campaignId/imports/:importId/resume",
  "DELETE /api/v1/campaigns/:campaignId/invitations/:invitationId",
  "DELETE /api/v1/campaigns/:campaignId/media/uploads/:uploadId",
  "DELETE /api/v1/campaigns/:campaignId/members/:memberId",
  "DELETE /api/v1/campaigns/:campaignId/shares/:shareId",
  "POST /api/v1/campaigns/:campaignId/assets/covers",
  "POST /api/v1/campaigns/:campaignId/assets/pictures",
  "POST /api/v1/campaigns/:campaignId/assets/lookup",
  "POST /api/v1/campaigns/:campaignId/backgrounds/:backgroundId/validate",
  "POST /api/v1/campaigns/:campaignId/catalog/backgrounds/:backgroundId/feat-options",
  "POST /api/v1/campaigns/:campaignId/characters/preview",
  "POST /api/v1/campaigns/:campaignId/exports",
  "POST /api/v1/campaigns/:campaignId/marketplace/library-saves",
  "POST /api/v1/campaigns/:campaignId/marketplace/packages",
  "POST /api/v1/campaigns/:campaignId/marketplace/selection",
  "POST /api/v1/campaigns/:campaignId/content-origins",
  "POST /api/v1/campaigns/:campaignId/catalog/backgrounds/:backgroundId/resolve",
  "POST /api/v1/campaigns/:campaignId/catalog/feats/:featId/eligibility-check",
  "POST /api/v1/campaigns/:campaignId/catalog/feats/:featId/resolve",
  "POST /api/v1/campaigns/:campaignId/catalog/features/:featureId/resolve",
  "POST /api/v1/campaigns/:campaignId/catalog/items/:itemId/resolve",
  "POST /api/v1/campaigns/:campaignId/catalog/species/:speciesId/resolve",
  "POST /api/v1/campaigns/:campaignId/catalog/spells/:spellId/resolve",
  "POST /api/v1/campaigns/:campaignId/catalog/subclasses/:subclassId/selection-check",
  "POST /api/v1/campaigns/:campaignId/classes/:classId/validate",
  "POST /api/v1/campaigns/:campaignId/feats/:featId/validate",
  "POST /api/v1/campaigns/:campaignId/features/:featureId/validate",
  "POST /api/v1/campaigns/:campaignId/item-instances/:instanceId/resolve",
  "POST /api/v1/campaigns/:campaignId/items/:itemId/validate",
  "POST /api/v1/campaigns/:campaignId/media/links",
  "POST /api/v1/campaigns/:campaignId/purge",
  "POST /api/v1/campaigns/:campaignId/restore",
  "POST /api/v1/campaigns/:campaignId/species/:speciesId/validate",
  "POST /api/v1/campaigns/:campaignId/species/:speciesId/variants/:variantId/validate",
  "POST /api/v1/campaigns/:campaignId/spell-lists/:spellListId/validate",
  "POST /api/v1/campaigns/:campaignId/spells/:spellId/validate",
  "POST /api/v1/campaigns/:campaignId/subclasses/:subclassId/validate",
];

function route(config: Record<string, unknown>): RouteOptions {
  return {
    method: "GET",
    url: "/api/v1/example",
    handler: async () => null,
    config,
  } as RouteOptions;
}

describe("route access declarations", () => {
  it("refuses API routes without permission or public reason, and with both", () => {
    expect(() => assertRouteDeclaresAccess(route({}), "/api/v1")).toThrow("must set exactly one");
    expect(() => assertRouteDeclaresAccess(route({ public: " " }), "/api/v1")).toThrow();
    expect(() =>
      assertRouteDeclaresAccess(
        route({ public: "sign-in", permission: { key: "notes.read" } }),
        "/api/v1",
      ),
    ).toThrow();
    expect(() =>
      assertRouteDeclaresAccess(route({ permission: { key: "notes.read" } }), "/api/v1"),
    ).not.toThrow();
    expect(() =>
      assertRouteDeclaresAccess({ ...route({}), url: "/health" }, "/api/v1"),
    ).not.toThrow();
  });

  it("opens only the listed API routes to everybody", async () => {
    const { app } = buildTestApp();
    const publicRoutes = new Set<string>();

    app.addHook("onRoute", (options) => {
      const methods = Array.isArray(options.method) ? options.method : [options.method];
      const config = options.config as { public?: string } | undefined;

      if (options.url.startsWith("/api/v1") && config?.public) {
        for (const method of methods.filter((value) => value !== "HEAD")) {
          publicRoutes.add(`${method} ${options.url}`);
        }
      }
    });

    await app.ready();
    await app.close();

    expect(Array.from(publicRoutes).sort()).toEqual([...PUBLIC_API_ROUTES].sort());
  });

  it("lets only the listed writing campaign routes run while the campaign is read-only", async () => {
    const { app } = buildTestApp();
    const allowed = new Set<string>();

    app.addHook("onRoute", (options) => {
      const methods = Array.isArray(options.method) ? options.method : [options.method];
      const config = options.config as { whileReadOnly?: string } | undefined;

      // Shared route specs also mark the global variant, which has no campaign to be read-only.
      if (config?.whileReadOnly !== undefined && options.url.includes(":campaignId")) {
        expect(config.whileReadOnly.trim()).not.toBe("");

        for (const method of methods) {
          allowed.add(`${method} ${options.url}`);
        }
      }
    });

    await app.ready();
    await app.close();

    expect(Array.from(allowed).sort()).toEqual([...WHILE_READ_ONLY_ROUTES].sort());
  });
});

describe("campaign roles of permission keys", () => {
  const service = new PermissionService();

  service.registerDefinitions("test", [
    { key: "notes.create", description: "", campaignRoles: CAMPAIGN_EDITOR_ROLES },
    {
      key: "campaigns.update",
      description: "",
      campaignRoles: ["OWNER"],
      campaignRoleDenial: "notFound",
    },
    { key: "users.read", description: "" },
  ]);
  service.registerSystemRolePermissions({
    USER: ["notes.create", "campaigns.update", "users.read"],
  });

  function context(campaignRole: CampaignRole | null, systemRole: "USER" | "ADMIN" = "USER") {
    return {
      actorId: "actor",
      systemRole,
      campaignId: "c1",
      rulesetId: "r1",
      campaignMemberId: campaignRole ? "m1" : null,
      campaignRole,
      permissions: [],
    } satisfies CampaignContext;
  }

  it("hides the campaign from non-members", () => {
    expect(() => service.requireCampaignRole("notes.create", context(null))).toThrow(
      "Campaign not found",
    );
  });

  it("refuses a member whose role is not listed, with the key's denial", () => {
    expect(() => service.requireCampaignRole("notes.create", context("PLAYER"))).toThrow(
      "Insufficient permissions",
    );
    expect(() => service.requireCampaignRole("campaigns.update", context("EDITOR"))).toThrow(
      "Resource not found",
    );
  });

  it("lets listed roles, system admins and keys without campaign roles through", () => {
    expect(() => service.requireCampaignRole("notes.create", context("EDITOR"))).not.toThrow();
    expect(() => service.requireCampaignRole("campaigns.update", context(null, "ADMIN"))).not.toThrow();
    expect(() => service.requireCampaignRole("users.read", context(null))).not.toThrow();
  });

  it("lists only the keys the campaign role may use", () => {
    expect(service.listEffectivePermissions(context("PLAYER"))).toEqual(["users.read"]);
    expect(service.listEffectivePermissions(context("OWNER"))).toEqual([
      "campaigns.update",
      "notes.create",
      "users.read",
    ]);
  });
});
