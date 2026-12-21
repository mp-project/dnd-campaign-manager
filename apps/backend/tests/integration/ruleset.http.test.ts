import { eq } from "drizzle-orm";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { rulesets } from "#core/db/schema";
import { buildTestApp } from "#test/helpers/buildTestApp";
import { rulesetWrites } from "#test/helpers/rulesetWrites";

function buildLevelProgressions() {
  return Array.from({ length: 20 }, (_, index) => ({
    characterLevel: index + 1,
    proficiencyBonus: Math.floor(index / 4) + 2,
    experienceThreshold: index * 1000,
  }));
}

function buildSpellSlotProgressions() {
  return [
    { casterLevel: 1, slotLevel: 1, slotCount: 2 },
    { casterLevel: 2, slotLevel: 1, slotCount: 3 },
    { casterLevel: 3, slotLevel: 2, slotCount: 2 },
  ];
}

function buildCreatePayload(code: string) {
  return {
    code,
    name: `Ruleset ${code}`,
    description: `Description for ${code}`,
    editionYear: 2024,
    sourceReference: {
      source: "integration-test",
    },
    licenseCode: "TEST_LICENSE",
    attribution: "Integration Test",
    levelProgressions: buildLevelProgressions(),
    spellSlotProgressions: buildSpellSlotProgressions(),
  };
}

const ADMIN = { actorId: "a0000000-0000-4000-8000-000000000001", systemRole: "ADMIN" } as const;
const USER = { actorId: "a0000000-0000-4000-8000-000000000002", systemRole: "USER" } as const;

describe("rulesets", () => {
  const testDatabaseUrl =
    process.env.TEST_DATABASE_URL ??
    "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

  const pool = createPgPool(testDatabaseUrl);
  const db = createDrizzleDb(pool);
  const { app, injectAs } = buildTestApp();
  const writes = rulesetWrites(app);

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it("returns 401 for unauthenticated list requests", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/ruleset",
    });

    expect(response.statusCode).toBe(401);
  });

  it("lists active rulesets unless archived ones are asked for by status", async () => {
    const created = (await writes.create(ADMIN, buildCreatePayload("DND_5E_ARCHIVE_FILTER"))).json();

    const archived = await writes.update(ADMIN, created.id, { expectedVersion: created.version, status: "ARCHIVED" });
    expect(archived.statusCode).toBe(200);

    const listIds = async (query: string) => {
      const response = await injectAs(USER, { method: "GET", url: `/api/v1/ruleset?limit=20${query}` });
      expect(response.statusCode).toBe(200);

      return response.json().data.map((item: { id: string }) => item.id);
    };

    expect(await listIds("")).not.toContain(created.id);
    expect(await listIds("&status=ACTIVE")).not.toContain(created.id);
    expect(await listIds("&status=ARCHIVED")).toContain(created.id);
  });

  it("creates, reads, updates and soft-deletes a ruleset", async () => {
    const createResponse = await writes.create(ADMIN, buildCreatePayload("DND_5E_IT_01"));

    expect(createResponse.statusCode).toBe(201);
    const created = createResponse.json();

    const getResponse = await injectAs(USER, {
      method: "GET",
      url: `/api/v1/ruleset/${created.id}`,
    });

    expect(getResponse.statusCode).toBe(200);
    expect(getResponse.json()).toMatchObject({
      id: created.id,
      code: "DND_5E_IT_01",
      status: "ACTIVE",
    });

    const updateResponse = await writes.update(ADMIN, created.id, {
      expectedVersion: created.version,
      name: "Updated Name",
    });

    expect(updateResponse.statusCode).toBe(200);
    expect(updateResponse.json()).toMatchObject({
      name: "Updated Name",
      version: created.version + 1,
    });

    const staleVersionResponse = await writes.update(ADMIN, created.id, {
      expectedVersion: created.version,
      name: "stale update",
    });

    expect(staleVersionResponse.statusCode).toBe(412);

    expect((await writes.delete(ADMIN, created.id)).statusCode).toBe(204);

    const listResponse = await injectAs(USER, {
      method: "GET",
      url: "/api/v1/ruleset?limit=20&status=ACTIVE",
    });

    expect(listResponse.statusCode).toBe(200);
    expect(
      listResponse.json().data.some((item: { id: string }) => item.id === created.id),
    ).toBe(false);

    const getDeleted = await injectAs(USER, { method: "GET", url: `/api/v1/ruleset/${created.id}` });
    expect(getDeleted.statusCode).toBe(404);

    const rows = await db
      .select()
      .from(rulesets)
      .where(eq(rulesets.id, created.id));

    expect(rows).toHaveLength(1);
    expect(rows[0]?.deletedAt).not.toBeNull();
  });

  it("refuses invalid commands and actors who aren't administrators", async () => {
    const invalidPayload = buildCreatePayload("DND_5E_IT_02");
    invalidPayload.levelProgressions = invalidPayload.levelProgressions.slice(0, 19);

    expect((await writes.create(ADMIN, invalidPayload)).statusCode).toBe(400);
    expect((await writes.update(ADMIN, "not-a-uuid", { expectedVersion: 1, name: "x" })).statusCode).toBe(400);

    expect((await writes.create(USER, buildCreatePayload("DND_5E_IT_03"))).statusCode).toBe(403);

    const created = (await writes.create(ADMIN, buildCreatePayload("DND_5E_IT_04"))).json();
    expect((await writes.update(USER, created.id, { expectedVersion: created.version, name: "x" })).statusCode).toBe(403);
    expect((await writes.delete(USER, created.id)).statusCode).toBe(403);
  });

  it("enforces active code uniqueness", async () => {
    const payload = buildCreatePayload("DND_5E_IT_UNIQUE");

    expect((await writes.create(ADMIN, payload)).statusCode).toBe(201);
    expect((await writes.create(ADMIN, payload)).statusCode).toBe(409);
  });
});
