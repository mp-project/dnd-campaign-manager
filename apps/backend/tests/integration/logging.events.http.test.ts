import { writeFileSync } from "node:fs";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { rulesets, users } from "#core/db/schema";
import { buildTestApp } from "#test/helpers/buildTestApp";
import { captureLogs } from "#test/helpers/logCapture";

const TEST_DB_URL = process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:55433/dnd_campaign_manager_test";
const OWNER = { actorId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", systemRole: "USER" as const };
const PLAYER = { actorId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", systemRole: "USER" as const };

describe("event log of a campaign's first steps", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  afterAll(async () => pool.end());

  it("logs creating a campaign, inviting and accepting as events, without addresses", async () => {
    const logs = captureLogs();
    const session = buildTestApp({ logger: logs.logger });
    await db.insert(rulesets).values({ id: "11111111-1111-4111-8111-111111111111", code: "DEMO", name: "D&D", status: "ACTIVE", editionYear: 2024, sourceReference: {}, licenseCode: "T" });
    await db.insert(users).values([
      { id: OWNER.actorId, email: "lea@example.test", displayName: "Lea", systemRole: "USER", status: "ACTIVE", emailVerifiedAt: new Date() },
      { id: PLAYER.actorId, email: "jonas@example.test", displayName: "Jonas", systemRole: "USER", status: "ACTIVE", emailVerifiedAt: new Date() },
    ]);

    const campaign = (await session.injectAs(OWNER, { method: "POST", url: "/api/v1/campaigns", payload: { name: "Die Schatten von Elaria", slug: "elaria", rulesetId: "11111111-1111-4111-8111-111111111111" } })).json();
    const invite = await session.injectAs(OWNER, { method: "POST", url: `/api/v1/campaigns/${campaign.id}/invitations`, payload: { email: "jonas@example.test", role: "PLAYER" } });
    const mine = await session.injectAs(PLAYER, { method: "GET", url: "/api/v1/me/invitations" });
    const invitationId = mine.json().data[0]?.invitationId;
    const accepted = await session.injectAs(PLAYER, { method: "POST", url: `/api/v1/me/invitations/${invitationId}/accept`, payload: {} });

    if (process.env.LOG_DEMO_OUT) {
      writeFileSync(process.env.LOG_DEMO_OUT, logs.lines().map((line) => JSON.stringify(line)).join("\n"));
    }
    expect([invite.statusCode, accepted.statusCode]).toEqual([201, 200]);

    // Only what changed; reading the own invitations writes nothing. Every line is an event.
    expect(logs.lines().every((line) => typeof line.event === "string")).toBe(true);
    // A fresh app rebuilds the reference index once at start (`system.contentReindexed`).
    expect(logs.lines().map((line) => line.event).filter((type) => type !== "email.skipped" && !type?.startsWith("system."))).toEqual([
      "account.signedIn",
      "campaign.created",
      "campaignInvitation.created",
      "account.signedIn",
      "campaignMembership.joined",
      "campaignInvitation.accepted",
    ]);

    expect(logs.find("campaignInvitation.created")[0]).toMatchObject({
      actor: { id: OWNER.actorId },
      campaignInvitation: { id: invitationId, role: "PLAYER", via: "EMAIL", targetUserId: null },
      campaign: campaign.id,
    });
    // Joining is a membership change kept as long as the security events, with the account and role.
    expect(logs.find("campaignMembership.joined")[0]).toMatchObject({
      actor: { id: PLAYER.actorId },
      campaignMembership: { userId: PLAYER.actorId, to: "PLAYER" },
      campaign: campaign.id,
      security: true,
    });
    expect(logs.find("campaignInvitation.accepted")[0]).toMatchObject({ actor: { id: PLAYER.actorId }, campaignInvitation: { id: invitationId } });
    expect(JSON.stringify(logs.lines())).not.toContain("jonas@example.test");
    await session.app.close();
  });
});
