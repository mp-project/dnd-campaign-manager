import { ForbiddenError, NotFoundError, UnauthenticatedError } from "#core/error/http/index";
import type { CampaignContext, SystemRole } from "#core/http/requestContext";
import { createPermissionService } from "#core/permissions/service";

function contextOf(systemRole: SystemRole, actorId: string | null = "actor-1"): CampaignContext {
  return {
    actorId,
    systemRole,
    campaignId: "campaign-alpha",
    rulesetId: "ruleset-a",
    campaignMemberId: null,
    permissions: [],
  };
}

describe("permission service", () => {
  const service = createPermissionService();

  service.registerDefinitions("test", [
    { key: "notes.read", description: "Read notes" },
    { key: "users.update", description: "Update users as administrator" },
    { key: "reports.read", description: "Read reports", allowedSystemRoles: ["ADMIN"] },
  ]);
  service.registerSystemRolePermissions({
    USER: ["notes.read"],
    ADMIN: ["notes.read", "users.update"],
  });

  it("grants what the system role holds and nothing else", () => {
    expect(service.can("notes.read", contextOf("USER"))).toBe(true);
    expect(service.can("users.update", contextOf("USER"))).toBe(false);
    expect(service.can("users.update", contextOf("ADMIN"))).toBe(true);
  });

  it("lets a definition name further system roles", () => {
    expect(service.can("reports.read", contextOf("ADMIN"))).toBe(true);
    expect(service.can("reports.read", contextOf("USER"))).toBe(false);
  });

  it("refuses unknown keys, even for elevated roles", () => {
    expect(service.can("unknown.key", contextOf("SYSTEM"))).toBe(false);
  });

  it("ignores permissions the client claims in its context", () => {
    expect(service.can("users.update", { ...contextOf("USER"), permissions: ["users.update"] })).toBe(false);
  });

  it("answers 401 without actor, 403 when refused, and 404 for players when asked to hide", () => {
    expect(() => service.require("notes.read", contextOf("USER", null))).toThrow(UnauthenticatedError);
    expect(() => service.require("users.update", contextOf("USER"))).toThrow(ForbiddenError);
    expect(() =>
      service.require("users.update", contextOf("USER"), { hideAsNotFoundForPlayers: true }),
    ).toThrow(NotFoundError);
    expect(() => service.require("users.update", contextOf("ADMIN"), { hideAsNotFoundForPlayers: true })).not.toThrow();
  });

  it("lists the effective permissions of a context", () => {
    expect(service.listEffectivePermissions(contextOf("USER"))).toEqual(["notes.read"]);
  });
});
