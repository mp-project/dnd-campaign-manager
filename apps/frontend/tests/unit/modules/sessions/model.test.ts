import { describe, expect, it } from "vitest";

import { answerCounts, canAnswer, instantOfZonedInput, sessionAt, zonedInputOf } from "@/modules/sessions/model";
import { blankSessionForm, changesOf, checkSession, movesSchedule } from "@/modules/sessions/sessionEditing";

describe("session times in the account's time zone", () => {
  it("shows an instant as the wall clock of the zone", () => {
    expect(zonedInputOf("2026-12-18T18:00:00.000Z", "Europe/Berlin")).toBe("2026-12-18T19:00");
    expect(zonedInputOf("2026-07-03T17:30:00.000Z", "Europe/Berlin")).toBe("2026-07-03T19:30");
    expect(zonedInputOf(null, "Europe/Berlin")).toBe("");
  });

  it("reads a wall clock back as the instant, also around a clock change", () => {
    expect(instantOfZonedInput("2026-12-18T19:00", "Europe/Berlin")).toBe("2026-12-18T18:00:00.000Z");
    expect(instantOfZonedInput("2026-03-29T03:30", "Europe/Berlin")).toBe("2026-03-29T01:30:00.000Z");
    expect(instantOfZonedInput("2026-10-25T01:30", "Europe/Berlin")).toBe("2026-10-24T23:30:00.000Z");
    expect(instantOfZonedInput("2026-12-18T19:00", "America/New_York")).toBe("2026-12-19T00:00:00.000Z");
    expect(instantOfZonedInput("not a time", "Europe/Berlin")).toBeNull();
  });
});

describe("answers", () => {
  const session = {
    participantIds: ["a", "b", "c", "d"],
    answers: [
      { userId: "a", response: "YES" as const, respondedAt: "2026-12-01T10:00:00.000Z" },
      { userId: "b", response: "NO" as const, respondedAt: "2026-12-01T10:00:00.000Z" },
      // An answer of somebody no longer invited doesn't count.
      { userId: "x", response: "YES" as const, respondedAt: "2026-12-01T10:00:00.000Z" },
    ],
  };

  it("counts every participant once, open where there is no answer", () => {
    expect(answerCounts(session)).toEqual({ YES: 1, MAYBE: 0, NO: 1, OPEN: 2 });
  });

  it("lets only invited participants answer before the start", () => {
    const future = { ...session, state: "INVITED" as const, startsAt: new Date(Date.now() + 3600_000).toISOString() };
    expect(canAnswer(future, "a")).toBe(true);
    expect(canAnswer(future, "x")).toBe(false);
    expect(canAnswer(future, "a", true)).toBe(false);
    expect(canAnswer({ ...future, state: "DRAFT" }, "a")).toBe(false);
    expect(canAnswer({ ...future, startsAt: new Date(Date.now() - 3600_000).toISOString() }, "a")).toBe(false);
  });
});

describe("the session of an instant", () => {
  const evening = { id: "a", state: "PLAYED" as const, startsAt: "2026-12-10T18:00:00Z", endsAt: "2026-12-10T22:00:00Z" };
  const open = { id: "b", state: "INVITED" as const, startsAt: "2026-12-12T18:00:00Z", endsAt: null };
  const off = { id: "c", state: "CANCELLED" as const, startsAt: "2026-12-14T18:00:00Z", endsAt: null };

  it("takes the session from an hour before its start to two hours after its end", () => {
    expect(sessionAt([evening, open], "2026-12-10T17:00:00Z")?.id).toBe("a");
    expect(sessionAt([evening, open], "2026-12-11T00:00:00Z")?.id).toBe("a");
    expect(sessionAt([evening, open], "2026-12-11T00:01:00Z")).toBeNull();
  });

  it("counts four hours without an end, never a called-off session", () => {
    expect(sessionAt([open], "2026-12-13T00:00:00Z")?.id).toBe("b");
    expect(sessionAt([off], "2026-12-14T18:00:00Z")).toBeNull();
  });
});

describe("session editing", () => {
  const zone = "Europe/Berlin";

  it("checks the times like the API", () => {
    const form = { ...blankSessionForm(zone), name: "Test", startsAt: "2026-12-18T19:00", endsAt: "2026-12-18T18:00", replyBy: "2026-12-19T10:00" };
    const issues = checkSession(form, zone);
    expect(issues.get("endsAt")?.key).toBe("endBeforeStart");
    expect(issues.get("replyBy")?.key).toBe("replyAfterStart");
    expect(checkSession({ ...form, name: "" }, zone).get("name")?.key).toBe("nameRequired");
  });

  it("sends only changed fields and knows when the schedule moves", () => {
    const base = { ...blankSessionForm(zone), name: "Test", startsAt: "2026-12-18T19:00" };
    expect(changesOf({ ...base, agenda: "Plan" }, base, zone)).toEqual({ agenda: "Plan" });
    expect(movesSchedule(changesOf({ ...base, agenda: "Plan" }, base, zone))).toBe(false);
    const moved = changesOf({ ...base, startsAt: "2026-12-18T20:00" }, base, zone);
    expect(moved).toEqual({ startsAt: "2026-12-18T19:00:00.000Z" });
    expect(movesSchedule(moved)).toBe(true);
  });
});
