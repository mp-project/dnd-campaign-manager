import { users } from "#core/db/schema";
import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { AppError } from "#core/error/AppError";
import { runWithLogContext } from "#core/log/logContext";
import { appContainerOf } from "#src/app";
import {
  SEASONAL_THEMES_MODULE_DEPENDENCIES,
  type SeasonalThemesModuleDependencies,
} from "#src/modules/seasonal-themes/index";
import { buildTestApp } from "#test/helpers/buildTestApp";
import { captureLogs } from "#test/helpers/logCapture";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

const ADMIN_ID = "a0000000-0000-4000-8000-000000006001";
const HOUR = 60 * 60 * 1000;

describe("seasonal themes over HTTP", () => {
  const pool = createPgPool(TEST_DB_URL);
  const db = createDrizzleDb(pool);
  const logs = captureLogs();
  const { app } = buildTestApp({ logger: logs.logger });
  const service = () =>
    appContainerOf(app).dependencies.require<SeasonalThemesModuleDependencies>(SEASONAL_THEMES_MODULE_DEPENDENCIES)
      .service;
  const shown = async () => {
    const response = await app.inject({ method: "GET", url: "/api/v1/seasonal-theme" });

    expect(response.statusCode).toBe(200);

    return response.json().theme as string | null;
  };

  beforeAll(async () => {
    await app.ready();
  });

  beforeEach(async () => {
    logs.clear();
    await db.insert(users).values({
      id: ADMIN_ID,
      email: "admin@example.test",
      displayName: "Admin",
      userTag: "admin#000001",
      status: "ACTIVE",
      systemRole: "ADMIN",
    });
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it("shows nothing before anyone set a theme, without signing in, asked again every time", async () => {
    const response = await app.inject({ method: "GET", url: "/api/v1/seasonal-theme" });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ theme: null });
    expect(response.headers["cache-control"]).toBe("private, no-cache");
    expect(await service().findSetting()).toBeNull();
  });

  it("follows the mode the admin website sets, at once", async () => {
    const asAdmin = { userId: ADMIN_ID, systemRole: "ADMIN", logger: logs.logger };

    await runWithLogContext(asAdmin, () =>
      service().setTheme({ theme: "WINTER", mode: "ON", startsAt: null, endsAt: null }, ADMIN_ID),
    );
    expect(await shown()).toBe("WINTER");

    await runWithLogContext(asAdmin, () =>
      service().setTheme({ theme: "WINTER", mode: "OFF", startsAt: null, endsAt: null }, ADMIN_ID),
    );
    expect(await shown()).toBeNull();
    expect(await service().findSetting()).toMatchObject({ theme: "WINTER", mode: "OFF", updatedBy: ADMIN_ID });
    expect(logs.find("seasonalTheme.changed").map((line) => line.seasonalTheme)).toEqual([
      { theme: "WINTER", mode: "ON", startsAt: null, endsAt: null },
      { theme: "WINTER", mode: "OFF", startsAt: null, endsAt: null },
    ]);
  });

  it("shows a window's theme only between its start and end", async () => {
    const now = Date.now();

    await service().setTheme(
      { theme: "WINTER", mode: "WINDOW", startsAt: new Date(now - HOUR), endsAt: new Date(now + HOUR) },
      ADMIN_ID,
    );
    expect(await shown()).toBe("WINTER");

    await service().setTheme(
      { theme: "WINTER", mode: "WINDOW", startsAt: new Date(now + HOUR), endsAt: new Date(now + 2 * HOUR) },
      ADMIN_ID,
    );
    expect(await shown()).toBeNull();

    await service().setTheme(
      { theme: "WINTER", mode: "WINDOW", startsAt: new Date(now - 2 * HOUR), endsAt: new Date(now - HOUR) },
      ADMIN_ID,
    );
    expect(await shown()).toBeNull();
  });

  it("refuses a window without both ends in order, and dates outside a window", async () => {
    const now = Date.now();
    const refused = [
      { theme: "WINTER", mode: "WINDOW", startsAt: null, endsAt: new Date(now + HOUR) },
      { theme: "WINTER", mode: "WINDOW", startsAt: new Date(now + HOUR), endsAt: new Date(now) },
      { theme: "WINTER", mode: "ON", startsAt: new Date(now), endsAt: null },
    ] as const;

    for (const input of refused) {
      const refusal = service().setTheme(input, ADMIN_ID);

      await expect(refusal).rejects.toBeInstanceOf(AppError);
      await expect(refusal).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    }

    expect(await service().findSetting()).toBeNull();
  });
});
