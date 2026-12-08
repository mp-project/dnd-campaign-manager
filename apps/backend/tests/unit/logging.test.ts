import { randomUUID } from "node:crypto";

import type { AppModule } from "#core/app/moduleSystem";
import { ConflictError, ForbiddenError, NotFoundError } from "#core/error/http/index";
import type { HistoryEvent } from "#core/history/types";
import { logAction, UnknownActionError } from "#core/log/actionLog";
import { runWithLogContext } from "#core/log/logContext";
import type { ErrorReporter } from "#core/log/errorReporter";
import { requestLogLevel } from "#core/log/requestLog";
import { reportError } from "#core/log/reportError";
import { buildTestApp } from "#test/helpers/buildTestApp";
import { captureLogs, LOG_LEVEL_VALUES } from "#test/helpers/logCapture";

let slowDelayMs = 0;

const loggingModule: AppModule = {
  name: "logging-tests",
  dependencies: [],
  register: async (app) => {
    app.get("/logging/ok", { config: { public: "test probe" } }, async (request) => {
      request.log.info({ step: "inside" }, "handler line");

      return { ok: true };
    });
    app.get("/logging/slow", { config: { public: "test probe" } }, async () => {
      await new Promise((resolve) => setTimeout(resolve, slowDelayMs));

      return { ok: true };
    });
    app.get("/logging/missing/:id", { config: { public: "test probe" } }, async () => {
      throw new NotFoundError("Nothing here");
    });
    app.get("/logging/conflict", { config: { public: "test probe" } }, async () => {
      throw new ConflictError("Taken", null, { cause: new Error("unique violation") });
    });
    app.get("/logging/forbidden", { config: { public: "test probe" } }, async () => {
      throw new ForbiddenError("Not yours", { reason: "notAuthor" });
    });
    app.get("/logging/admin", { config: { permission: { key: "system.manage" } } }, async () => ({ ok: true }));
    app.get("/logging/broken", { config: { public: "test probe" } }, async () => {
      throw new Error("Sensitive stack details", { cause: new Error("root cause") });
    });
  },
};

function createReporter() {
  const capture = jest.fn<void, Parameters<ErrorReporter["capture"]>>();
  const reporter: ErrorReporter = { capture, flush: async () => true };

  return { capture, reporter };
}

function buildLoggingApp(nodeEnv: "test" | "production" = "test", logRequests = false) {
  const logs = captureLogs();
  const { capture, reporter } = createReporter();
  const session = buildTestApp({
    env: { NODE_ENV: nodeEnv, LOG_REQUESTS: logRequests },
    modules: [loggingModule],
    publicPorts: { errorReporter: reporter },
    logger: logs.logger,
  });

  return { ...session, logs, capture };
}

const ACTOR = { actorId: randomUUID(), systemRole: "USER" as const };

describe("requests", () => {
  it("writes no line for an ordinary request; lines inside it carry the request and the actor", async () => {
    const { app, injectAs, logs } = buildLoggingApp();

    await app.ready();
    await injectAs(ACTOR, { method: "GET", url: "/api/v1/logging/ok" });
    const response = await injectAs(ACTOR, { method: "GET", url: "/api/v1/logging/ok?secret=1" });

    expect(response.statusCode).toBe(200);
    // Only the session's first request says something: the sign-in.
    expect(logs.lines().map((line) => line.event).filter(Boolean)).toEqual(["account.signedIn"]);
    expect(logs.find("handler line")[0]).toMatchObject({ userId: ACTOR.actorId, step: "inside", requestId: expect.any(String) });

    await app.close();
  });

  it("logs a sign-in once per session, also for parallel first requests", async () => {
    const { app, injectAs, logs } = buildLoggingApp();
    const other = { actorId: randomUUID(), systemRole: "USER" as const };

    await app.ready();
    await Promise.all([1, 2, 3].map(() => injectAs(ACTOR, { method: "GET", url: "/api/v1/logging/ok" })));
    await injectAs(ACTOR, { method: "GET", url: "/api/v1/logging/ok" });
    await injectAs(other, { method: "GET", url: "/api/v1/logging/ok" });

    const signIns = logs.find("account.signedIn");

    expect(signIns).toHaveLength(2);
    expect(signIns[0]).toMatchObject({
      level: LOG_LEVEL_VALUES.info,
      actor: { id: ACTOR.actorId, role: "USER" },
      account: { id: ACTOR.actorId, session: expect.stringMatching(/^[0-9a-f]{16}$/) },
      request: expect.any(String),
      security: true,
    });
    expect(JSON.stringify(signIns)).not.toContain("sess_");
    expect(signIns[1]).toMatchObject({ account: { id: other.actorId } });

    await app.close();
  });

  it("writes every request as request.completed with LOG_REQUESTS, without query values", async () => {
    const { app, injectAs, logs } = buildLoggingApp("test", true);

    await app.ready();
    await injectAs(ACTOR, { method: "GET", url: "/api/v1/logging/ok?secret=1" });
    await app.inject({ method: "GET", url: "/api/v1/logging/conflict" });

    const [ok, conflict] = logs.find("request.completed");

    expect(ok).toMatchObject({
      level: LOG_LEVEL_VALUES.info,
      event: "request.completed",
      actor: { id: ACTOR.actorId, role: "USER" },
      request: { method: "GET", route: "/api/v1/logging/ok", status: 200 },
    });
    expect(Object.keys(ok ?? {}).slice(0, 5)).toEqual(["level", "time", "event", "actor", "eventId"]);
    expect(JSON.stringify(ok)).not.toContain("secret");
    expect(conflict).toMatchObject({ actor: "anonymous", request: { status: 409, code: "CONFLICT" } });

    await app.close();
  });

  it("writes a slow request as request.slow", async () => {
    const { app, logs } = buildLoggingApp();

    slowDelayMs = 1100;
    await app.ready();
    await app.inject({ method: "GET", url: "/api/v1/logging/slow" });
    slowDelayMs = 0;

    expect(logs.find("request.slow")[0]).toMatchObject({
      level: LOG_LEVEL_VALUES.warn,
      request: { route: "/api/v1/logging/slow", status: 200, durationMs: expect.any(Number) },
    });

    await app.close();
  });

  it("logs expected errors not at all and reports nothing", async () => {
    const { app, logs, capture } = buildLoggingApp();

    await app.ready();
    await app.inject({ method: "GET", url: `/api/v1/logging/missing/${randomUUID()}` });
    await app.inject({ method: "GET", url: "/api/v1/logging/conflict" });
    await app.inject({ method: "GET", url: "/api/v1/unknown-route" });

    expect(logs.lines()).toEqual([]);
    expect(capture).not.toHaveBeenCalled();

    await app.close();
  });

  it("logs refused accesses as security events, keeping the answer", async () => {
    const { app, injectAs, logs } = buildLoggingApp();

    await app.ready();
    expect((await injectAs(ACTOR, { method: "GET", url: "/api/v1/logging/forbidden" })).statusCode).toBe(403);
    expect((await injectAs(ACTOR, { method: "GET", url: "/api/v1/logging/admin" })).statusCode).toBe(403);

    const denied = logs.find("security.accessDenied");

    expect(denied).toHaveLength(2);
    expect(denied[0]).toMatchObject({
      level: LOG_LEVEL_VALUES.warn,
      actor: { id: ACTOR.actorId, role: "USER" },
      access: { route: "/api/v1/logging/forbidden", status: 403, hidden: false, reason: "notAuthor", permission: null },
      outcome: "denied",
      security: true,
    });
    expect((denied[0]?.access as { ipHash: string }).ipHash).toMatch(/^[0-9a-f]{16}$/);
    expect(denied[1]).toMatchObject({ access: { route: "/api/v1/logging/admin", permission: "system.manage" } });

    await app.close();
  });

  it("reports unexpected errors with their cause and still masks them in production", async () => {
    const { app, logs, capture } = buildLoggingApp("production");

    await app.ready();
    const response = await app.inject({ method: "GET", url: "/api/v1/logging/broken" });

    expect(response.statusCode).toBe(500);
    expect(response.json()).toMatchObject({
      error: { code: "INTERNAL_ERROR", message: "Internal server error", details: null },
    });
    expect(response.body).not.toContain("Sensitive");

    const [failure] = logs.find("error.unexpected");

    expect(failure).toMatchObject({
      level: LOG_LEVEL_VALUES.error,
      actor: "anonymous",
      context: { message: "Request failed", route: "GET /api/v1/logging/broken", status: 500, errorCode: "INTERNAL_ERROR" },
      error: { message: expect.stringContaining("Sensitive stack details") },
      outcome: "failure",
    });
    expect(Object.keys(failure ?? {})).toEqual(["level", "time", "event", "actor", "eventId", "context", "error", "request", "outcome"]);
    expect(JSON.stringify(failure?.error)).toContain("root cause");
    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture.mock.calls[0]?.[1]).toMatchObject({ route: "GET /api/v1/logging/broken", errorCode: "INTERNAL_ERROR" });

    await app.close();
  });

  it("chooses the level by status", () => {
    expect(requestLogLevel(200)).toBe("info");
    expect(requestLogLevel(404)).toBe("info");
    expect(requestLogLevel(412)).toBe("info");
    expect(requestLogLevel(400)).toBe("warn");
    expect(requestLogLevel(429)).toBe("warn");
    expect(requestLogLevel(500)).toBe("error");
  });
});

describe("logger", () => {
  it("never writes credentials", () => {
    const logs = captureLogs();

    logs.logger.info(
      {
        req: { headers: { authorization: "Bearer abc", cookie: "access_token=abc" } },
        body: { password: "hunter2", refreshToken: "r", verificationCode: "123456" },
        secret: "s",
      },
      "sensitive",
    );

    const line = JSON.stringify(logs.find("sensitive")[0]);

    for (const value of ["Bearer abc", "access_token=abc", "hunter2", '"r"', "123456", '"s"']) {
      expect(line).not.toContain(value);
    }
  });

  it("keeps error codes readable and writes no service, pid or hostname", () => {
    const logs = captureLogs();

    logs.logger.warn({ err: new ConflictError("Taken") }, "conflict");

    const [line] = logs.find("conflict");

    expect(line).toMatchObject({ err: { code: "CONFLICT", statusCode: 409 } });
    expect(line).not.toHaveProperty("service");
    expect(line).not.toHaveProperty("pid");
    expect(line?.time).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});

describe("reportError", () => {
  it("logs with stack and passes the context to the reporter", () => {
    const logs = captureLogs();
    const { capture, reporter } = createReporter();
    const error = new Error("worker failed");

    reportError(logs.logger, error, "Job failed", { task: "media.variants", mediaId: "m" }, reporter);

    expect(logs.find("error.unexpected")[0]).toMatchObject({
      level: LOG_LEVEL_VALUES.error,
      context: { message: "Job failed", task: "media.variants", mediaId: "m" },
      error: { message: "worker failed", stack: expect.any(String) },
    });
    expect(capture).toHaveBeenCalledWith(error, { task: "media.variants", mediaId: "m" });
  });

  it("logs fatal errors as fatal", () => {
    const logs = captureLogs();
    const { reporter } = createReporter();

    reportError(logs.logger, new Error("gone"), "Process failed", { fatal: true }, reporter);

    expect(logs.find("error.unexpected")[0]).toMatchObject({ level: LOG_LEVEL_VALUES.fatal, context: { message: "Process failed" } });
  });
});

describe("action lines", () => {
  const base: HistoryEvent = {
    eventId: "e1",
    actionId: "a1",
    action: "campaignMembership.updateRole",
    entityType: "campaignMembership",
    entityId: "m1",
    entityVersion: 3,
    campaignId: "c1",
    actorId: "u1",
    fields: ["role"],
    kind: null,
    change: "updated",
  };

  it("writes one line per action, its id being the action's, with the main row as subject", () => {
    const logs = captureLogs();

    runWithLogContext({ logger: logs.logger, userId: "u1", campaignRole: "OWNER", requestId: "req-1" }, () =>
      logAction({
        action: "campaignMembership.updateRole",
        actionId: "a1",
        actorId: "u1",
        events: [base, { ...base, eventId: "e2", entityType: "tag", entityId: "t1", fields: ["name"] }],
        details: { userId: "u2", from: "PLAYER", to: "EDITOR" },
      }),
    );

    const lines = logs.lines();

    expect(lines).toHaveLength(1);
    expect(lines[0]).toEqual({
      level: LOG_LEVEL_VALUES.info,
      time: expect.any(String),
      event: "campaignMembership.roleChanged",
      actor: { id: "u1", role: "OWNER" },
      eventId: "a1",
      campaignMembership: { id: "m1", version: 3, fields: ["role"], userId: "u2", from: "PLAYER", to: "EDITOR" },
      campaign: "c1",
      request: "req-1",
      security: true,
    });
  });

  it("names created rows without fields, several rows by their ids, and the row itself for undo", () => {
    const logs = captureLogs();

    logAction(
      {
        action: "note.create",
        actionId: "a2",
        actorId: null,
        events: [
          { ...base, action: "note.create", entityType: "asset", entityId: "as1", change: "created" },
          { ...base, action: "note.create", entityType: "note", entityId: "n1", entityVersion: 1, change: "created", fields: ["content"] },
        ],
      },
      logs.logger,
    );
    logAction(
      {
        action: "itemInstance.split",
        actionId: "a3",
        actorId: "u1",
        events: [
          { ...base, entityType: "itemInstance", entityId: "i1" },
          { ...base, entityType: "itemInstance", entityId: "i2", change: "created" },
        ],
      },
      logs.logger,
    );
    logAction(
      { action: "history.revert", actionId: "a4", actorId: "u1", events: [{ ...base, entityType: "campaign", entityId: "c1", change: "reverted", fields: ["name"] }] },
      logs.logger,
    );

    expect(logs.find("note.created")[0]).toMatchObject({ actor: "system", note: { id: "n1", version: 1 } });
    expect(logs.find("note.created")[0]?.note).not.toHaveProperty("fields");
    expect(logs.find("itemInstance.split")[0]).toMatchObject({ itemInstance: { id: "i1", ids: ["i1", "i2"] } });
    expect(logs.find("history.reverted")[0]).toMatchObject({ actor: { id: "u1" }, campaign: { id: "c1", fields: ["name"] } });
  });

  it("writes nothing for an action that changed nothing, and refuses an action the catalog doesn't know", () => {
    const logs = captureLogs();

    logAction({ action: "note.update", actionId: "a5", actorId: "u1", events: [] }, logs.logger);
    expect(logs.lines()).toEqual([]);

    expect(() => logAction({ action: "note.teleport", actionId: "a6", actorId: "u1", events: [base] }, logs.logger)).toThrow(
      UnknownActionError,
    );
  });
});
