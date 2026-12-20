import { describe, expect, it } from "vitest";

import type { TableCharacter, TableVisit } from "@/modules/game-table/api";
import {
  charactersAtTable,
  checkedLines,
  clockText,
  elapsedMs,
  groupByPlace,
  mainSceneBefore,
  startsSoon,
  suggestionsOf,
  wayGroups,
} from "@/modules/game-table/model";

const at = (iso: string) => new Date(iso).getTime();

describe("the session's clock", () => {
  const session = { startedAt: "2026-12-20T18:00:00Z", pausedAt: null, pausedMs: 60_000 };

  it("leaves pauses out and stands while paused", () => {
    expect(elapsedMs(session, at("2026-12-20T18:11:00Z"))).toBe(600_000);
    expect(elapsedMs({ ...session, pausedAt: "2026-12-20T18:06:00Z" }, at("2026-12-20T19:00:00Z"))).toBe(300_000);
  });

  it("never runs backwards when the device's clock is behind", () => {
    expect(elapsedMs(session, at("2026-12-20T17:59:00Z"))).toBe(0);
  });

  it("shows hours, minutes and seconds", () => {
    expect(clockText(7_509_000)).toBe("2:05:09");
  });

  it("offers the start on the evening itself", () => {
    expect(startsSoon({ startsAt: "2026-12-20T19:00:00Z" }, at("2026-12-20T10:00:00Z"))).toBe(true);
    expect(startsSoon({ startsAt: "2026-12-22T19:00:00Z" }, at("2026-12-20T10:00:00Z"))).toBe(false);
  });
});

describe("the group", () => {
  const character = (assetId: string, locationAssetId: string | null, present = true): TableCharacter => ({
    id: assetId,
    assetId,
    name: assetId,
    playerId: null,
    present,
    locationAssetId,
  });

  it("stands by place, the biggest part first and those nowhere last", () => {
    const parts = groupByPlace([character("a", null), character("b", null), character("c", "x"), character("d", "y"), character("e", "y")]);
    expect(parts.map((part) => part.locationAssetId)).toEqual(["y", "x", null]);
  });

  it("is everybody while nobody is noted as there", () => {
    expect(charactersAtTable([character("a", null, false), character("b", null, false)])).toHaveLength(2);
    expect(charactersAtTable([character("a", null, true), character("b", null, false)])).toHaveLength(1);
  });
});

describe("the ways on", () => {
  const links = [
    { key: "gate", outcomeKeys: ["bribe"] },
    { key: "jail", outcomeKeys: ["fight"] },
    { key: "wait", outcomeKeys: [] },
  ];
  const outcomes = [
    { key: "bribe", label: "Bestochen" },
    { key: "fight", label: "Gekämpft" },
  ];

  it("stand under each outcome until one is noted", () => {
    const groups = wayGroups(links, [], outcomes, null);
    expect(groups.map((group) => [group.outcomeKey, group.ways.map(({ link }) => link.key)])).toEqual([
      ["bribe", ["gate"]],
      ["fight", ["jail"]],
      [null, ["wait"]],
    ]);
  });

  it("are those of the outcome and of every one afterwards", () => {
    const groups = wayGroups(links, [{ key: "gate", check: { result: "MET", facts: [] } }], outcomes, "bribe");
    expect(groups).toHaveLength(1);
    expect(groups[0]?.ways.map(({ link }) => link.key)).toEqual(["gate", "wait"]);
    expect(groups[0]?.ways[0]?.check?.result).toBe("MET");
  });
});

describe("a checked condition", () => {
  it("finds each test's fact by its path and turns a negated one round", () => {
    const flag = { type: "FLAG" as const, flagId: "11111111-1111-4111-8111-111111111111" };
    const lines = checkedLines(
      { type: "ANY", conditions: [flag, { type: "NOT", condition: flag }] },
      {
        result: "MET",
        facts: [
          { path: "conditions.0", result: "UNMET", actual: null },
          { path: "conditions.1.condition", result: "UNMET", actual: null },
        ],
      },
    );
    expect(lines.map((line) => [line.depth, line.result])).toEqual([
      [0, null],
      [1, "UNMET"],
      [1, "MET"],
    ]);
  });
});

describe("suggestions", () => {
  const effects = [
    { key: "always", outcomeKey: null },
    { key: "bribe", outcomeKey: "bribe" },
    { key: "fight", outcomeKey: "fight" },
  ];

  it("wait for the outcome they depend on", () => {
    const { items, waiting } = suggestionsOf(effects, { outcomeKey: null, appliedEffectKeys: [] });
    expect(items.map(({ effect }) => effect.key)).toEqual(["always"]);
    expect(waiting).toBe(2);
  });

  it("keep showing what was taken over with another outcome", () => {
    const { items } = suggestionsOf(effects, { outcomeKey: "fight", appliedEffectKeys: ["bribe"] });
    expect(items.map(({ effect, applied, stale }) => [effect.key, applied, stale])).toEqual([
      ["always", false, false],
      ["bribe", true, true],
      ["fight", false, false],
    ]);
  });
});

describe("going back from a side scene", () => {
  const visit = (id: string, sectionId: string) => ({ id, sectionId, sectionName: sectionId }) as TableVisit;

  it("leads to the last main scene before it", () => {
    const visits = [visit("1", "gate"), visit("2", "tavern"), visit("3", "market")];
    expect(mainSceneBefore(visits, "3", new Set(["tavern", "market"]))?.sectionId).toBe("gate");
    expect(mainSceneBefore(visits, "1", new Set())).toBeNull();
  });
});
