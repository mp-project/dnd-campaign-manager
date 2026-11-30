import { z } from "zod";

import { actionNames, defineActionEvent, defineLogEvent, logEvent, LogEventContentError } from "#core/log/events/index";
import { runWithLogContext } from "#core/log/logContext";
import { formatLine } from "#core/log/prettyStream";
import { RFC_UUID_PATTERN, timeOrderedUuid } from "#core/uuid";
import { captureLogs } from "#test/helpers/logCapture";

const shareCreated = defineLogEvent({
  type: "testShare.created",
  category: "change",
  subject: "testShare",
  schema: z.object({ id: z.string(), audience: z.string() }),
});

const accessDenied = defineLogEvent({
  type: "testAccess.denied",
  category: "security",
  subject: "access",
  schema: z.object({ permission: z.string() }),
  level: "warn",
});

describe("log events", () => {
  it("reads like a sentence: what, who, the id, what about, then where it belongs", () => {
    const capture = captureLogs();

    const id = runWithLogContext(
      {
        logger: capture.logger,
        requestId: "req-1",
        userId: "7e8c530b-6bb3-49da-9f8e-3b39fc6a8097",
        systemRole: "USER",
        campaignRole: "OWNER",
        campaignId: "c0000000-0000-4000-8000-00000000000a",
        cause: "a0000000-0000-4000-8000-000000000001",
      },
      () => logEvent(shareCreated, { id: "s1", audience: "ALL_PLAYERS" }),
    );

    const [line] = capture.find("testShare.created");

    expect(line).toEqual({
      level: 30,
      time: expect.any(String),
      event: "testShare.created",
      actor: { id: "7e8c530b-6bb3-49da-9f8e-3b39fc6a8097", role: "OWNER" },
      eventId: id,
      testShare: { id: "s1", audience: "ALL_PLAYERS" },
      campaign: "c0000000-0000-4000-8000-00000000000a",
      request: "req-1",
      cause: "a0000000-0000-4000-8000-000000000001",
    });
    expect(Object.keys(line ?? {})).toEqual(["level", "time", "event", "actor", "eventId", "testShare", "campaign", "request", "cause"]);
    expect(id).toMatch(RFC_UUID_PATTERN);
  });

  it("drops what the schema doesn't name and refuses content that doesn't fit (in tests)", () => {
    const capture = captureLogs();

    runWithLogContext({ logger: capture.logger }, () =>
      logEvent(shareCreated, { id: "s1", audience: "ALL", email: "a@b.c" } as never),
    );

    expect(capture.find("testShare.created")[0]!.testShare).toEqual({ id: "s1", audience: "ALL" });
    expect(() => runWithLogContext({ logger: capture.logger }, () => logEvent(shareCreated, {} as never))).toThrow(
      LogEventContentError,
    );
  });

  it("marks security events and failures, names anonymous and system actors, writes the error", () => {
    const capture = captureLogs();

    runWithLogContext({ logger: capture.logger, requestId: "req-2" }, () =>
      logEvent(accessDenied, { permission: "notes.update" }, { outcome: "denied", id: "given-id", error: new Error("no") }),
    );
    runWithLogContext({ logger: capture.logger, task: "media.cleanup" }, () => logEvent(accessDenied, { permission: "x" }));

    const [first, second] = capture.find("testAccess.denied");

    expect(first).toMatchObject({
      level: 40,
      eventId: "given-id",
      actor: "anonymous",
      access: { permission: "notes.update" },
      error: { message: "no", type: "Error" },
      outcome: "denied",
      security: true,
    });
    expect(second).toMatchObject({ actor: "system" });
    expect(second).not.toHaveProperty("outcome");
  });

  it("refuses a type twice or one that doesn't follow the pattern, and an action with two events", () => {
    expect(() => defineLogEvent({ type: "testShare.created", category: "change", subject: "x", schema: z.object({}) })).toThrow(
      "defined twice",
    );
    expect(() => defineLogEvent({ type: "test-shares.share.created", category: "change", subject: "x", schema: z.object({}) })).toThrow(
      "doesn't follow",
    );

    const first = defineActionEvent({ type: "testThing.made", action: "testThing.make", subject: "testThing" });

    expect(() => defineActionEvent({ type: "testThing.madeAgain", action: "testThing.make", subject: "testThing" })).toThrow(
      "two log events",
    );
    expect(actionNames({ make: first })).toEqual({ make: "testThing.make" });
  });

  it("makes time-ordered ids", () => {
    const earlier = timeOrderedUuid(1_700_000_000_000);
    const later = timeOrderedUuid(1_700_000_000_001);

    expect(earlier < later).toBe(true);
    expect(later).toMatch(RFC_UUID_PATTERN);
    expect(later[14]).toBe("7");
  });
});

describe("terminal output", () => {
  it("shows the type first, then actor, event id, subject, error and references, one per line", () => {
    const line = JSON.stringify({
      level: 50,
      time: "2026-11-29T11:24:52.000Z",
      event: "email.failed",
      actor: { id: "7e8c", role: "OWNER" },
      eventId: "01a2",
      email: { purpose: "campaignInvitation", to: "m***@example.org" },
      error: { type: "ServiceUnavailableError", message: "Email could not be sent", stack: "ServiceUnavailableError: x\n    at send (smtp.ts:1)" },
      campaign: "c4d1",
      request: "req-3a",
      outcome: "failure",
    });

    const text = formatLine(line).split("\n");

    expect(text[0]).toMatch(/^\d{2}:\d{2}:\d{2}\.\d{3} ERROR email\.failed$/);
    expect(text.slice(1).map((row) => row.trim().split(/\s+/)[0])).toEqual([
      "actor:",
      "eventId:",
      "email:",
      '"purpose":',
      '"to":',
      "}",
      "error:",
      "at",
      "campaign:",
      "request:",
      "outcome:",
      "",
    ]);
    expect(text[1]).toContain("7e8c (OWNER)");
    expect(text.join("\n")).toContain("ServiceUnavailableError: Email could not be sent");
  });

  it("shows plain lines with their message and marks security events", () => {
    expect(formatLine(JSON.stringify({ level: 40, time: "2026-11-29T11:00:00.000Z", msg: "Database not reachable yet", attempt: 2 }))).toMatch(
      /WARN {2}Database not reachable yet\n {4}attempt: {2}2\n$/,
    );
    expect(formatLine(JSON.stringify({ level: 30, time: "2026-11-29T11:00:00.000Z", event: "user.updated", security: true }))).toContain(
      "[security]",
    );
  });
});
