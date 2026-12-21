import { eq } from "drizzle-orm";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { feedbackReports } from "#core/db/schema";
import type { EmailMessage } from "#core/email/port";
import { InMemoryStorage } from "#core/storage/inMemoryStorage";
import { appContainerOf } from "#src/app";
import { buildTestApp, type TestActor } from "#test/helpers/buildTestApp";
import { runDurableHandlers } from "#test/helpers/durableHandlers";
import { FULL_CAMPAIGN_IDS as ID, seedFullCampaign } from "#test/helpers/fullCampaign";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";
const SENDER: TestActor = { actorId: ID.editor, systemRole: "USER" };
const OTHER: TestActor = { actorId: ID.foreignGm, systemRole: "USER" };
const URL = "/api/v1/me/feedback";
const DAY_MS = 24 * 60 * 60 * 1000;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

describe("reports to the team", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  const storage = new InMemoryStorage();
  const sent: EmailMessage[] = [];
  let session: ReturnType<typeof buildTestApp>;

  const report = (values: Record<string, unknown> = {}) => ({
    kind: "BUG",
    message: "Die Karte lädt nicht mehr.",
    campaignId: null,
    page: "/k/abc/orte",
    client: { release: "dev", userAgent: "Testbrowser", viewport: "1280x800", language: "de" },
    log: [{ at: "2026-12-19T10:00:00.000Z", level: "error", message: "GET /api/v1/campaigns → 500" }],
    ...values,
  });
  const send = (values?: Record<string, unknown>, actor = SENDER) =>
    session.injectAs(actor, { method: "POST", url: URL, payload: report(values) });
  const picture = (id: string, payload: Buffer, actor = SENDER) =>
    session.injectAs(actor, { method: "PUT", url: `${URL}/${id}/screenshot`, headers: { "content-type": "application/octet-stream" }, payload });
  const rowOf = async (id: string) => (await db.select().from(feedbackReports).where(eq(feedbackReports.id, id)))[0];

  beforeAll(async () => {
    session = buildTestApp({
      env: { CONTACT_EMAIL_TO: "team@example.test" },
      publicPorts: { storagePort: storage, emailPort: { send: async (message: EmailMessage) => void sent.push(message) } },
    });
    await session.app.ready();
  });

  beforeEach(async () => {
    storage.clear();
    sent.length = 0;
    await seedFullCampaign(db);
  });

  afterAll(async () => {
    await session.app.close();
    await pool.end();
  });

  it("stores a report with its log and mails the team a notice without it", async () => {
    const response = await send({ campaignId: ID.campaign });

    expect(response.statusCode).toBe(201);
    expect(await rowOf(response.json().id)).toMatchObject({
      kind: "BUG",
      status: "OPEN",
      userId: ID.editor,
      campaignId: ID.campaign,
      page: "/k/abc/orte",
      log: [expect.objectContaining({ level: "error" })],
    });

    await runDurableHandlers(session.app, db);
    expect(sent).toEqual([expect.objectContaining({ purpose: "feedback", to: "team@example.test" })]);
    expect(sent[0]?.text).toContain("Die Karte lädt nicht mehr.");
    expect(sent[0]?.text).not.toContain("500");
  });

  it("leaves out a campaign the account isn't in and refuses addresses with a query", async () => {
    const response = await send({ campaignId: ID.foreignCampaign });

    expect((await rowOf(response.json().id))?.campaignId).toBeNull();
    expect((await send({ page: "/einladung?token=geheim" })).statusCode).toBe(400);
    expect((await send({ message: "kurz" })).statusCode).toBe(400);
  });

  it("takes one picture for an own report", async () => {
    const { id } = (await send()).json<{ id: string }>();

    expect((await picture(id, PNG, OTHER)).statusCode).toBe(404);
    expect((await picture(id, Buffer.from("<svg onload='alert(1)'/>"))).statusCode).toBe(400);
    expect((await picture(id, PNG)).statusCode).toBe(204);
    expect((await picture(id, PNG)).statusCode).toBe(409);

    const key = (await rowOf(id))?.screenshotKey ?? "";

    expect(key).toMatch(new RegExp(`^feedback/${id}/.+\\.png$`));
    expect(await storage.exists(key)).toBe(true);
  });

  it("removes log and picture after 90 days, the report after a year", async () => {
    const { id } = (await send()).json<{ id: string }>();
    await picture(id, PNG);
    const key = (await rowOf(id))?.screenshotKey ?? "";
    const cleanup = appContainerOf(session.app).schedules.list().find((task) => task.name === "feedback.cleanup");

    await cleanup?.run(new Date(Date.now() + 89 * DAY_MS));
    expect(await storage.exists(key)).toBe(true);

    await cleanup?.run(new Date(Date.now() + 91 * DAY_MS));
    expect(await rowOf(id)).toMatchObject({ log: null, screenshotKey: null, message: "Die Karte lädt nicht mehr." });
    expect(await storage.exists(key)).toBe(false);

    await cleanup?.run(new Date(Date.now() + 366 * DAY_MS));
    expect(await rowOf(id)).toBeUndefined();
  });

  it("removes the picture of a deleted account's report", async () => {
    const { id } = (await send({}, OTHER)).json<{ id: string }>();
    await picture(id, PNG, OTHER);
    const key = (await rowOf(id))?.screenshotKey ?? "";
    await db.delete(feedbackReports).where(eq(feedbackReports.userId, ID.foreignGm));
    const cleanup = appContainerOf(session.app).schedules.list().find((task) => task.name === "feedback.cleanup");

    await cleanup?.run(new Date(Date.now() + 2 * DAY_MS));
    expect(await storage.exists(key)).toBe(false);
  });
});
