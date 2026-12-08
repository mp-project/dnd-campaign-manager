import type { PublicService } from "#core/app/publicService";
import type { AppDatabase } from "#core/db/pool";
import { ConflictError, NotFoundError } from "#core/error/http/index";
import { withBaseGroup } from "#core/history/baseGroup";
import type { ActionScope, TrackedEntity } from "#core/history/types";
import type { AssetRow } from "#src/modules/assets/domain/repository/AssetsRepository";
import { RuleContentRules, UniqueSystemCodes } from "#src/modules/assets/kit/RuleContentRules";
import type { AssetsService } from "#src/modules/assets/service/AssetsService";
import type { ContentAccess } from "#src/modules/assets/service/ContentAccess";

const db = {} as AppDatabase;
const CAMPAIGN_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const RULESET_2014 = "11111111-1111-4111-8111-111111111111";
const RULESET_2024 = "22222222-2222-4222-8222-222222222222";

type Row = { id: string; assetId: string; campaignId: string | null; code: string };
type Found = { thing: Row; asset: AssetRow };

function asset(id: string, overrides: Partial<AssetRow> = {}): AssetRow {
  return { id, status: "ACTIVE", rulesetPolicy: "RESTRICTED", ...overrides } as AssetRow;
}

function found(id: string, campaignId: string | null, overrides: Partial<AssetRow> = {}): Found {
  return { thing: { id, assetId: `asset-${id}`, campaignId, code: "fighter" }, asset: asset(`asset-${id}`, overrides) };
}

function assetsWith(rulesets: Record<string, string[] | null>): PublicService<AssetsService> {
  return {
    listRulesetIds: async (_db: AppDatabase, ids: readonly string[]) =>
      new Map(ids.map((id) => [id, rulesets[id] ?? []])),
    ownRulesets: async (_db: AppDatabase, id: string) => rulesets[id] ?? null,
  } as unknown as PublicService<AssetsService>;
}

describe("RuleContentRules", () => {
  const global = found("g", null);
  const custom = found("c", CAMPAIGN_ID);
  const rows = new Map([
    ["g", global],
    ["c", custom],
  ]);
  const rules = new RuleContentRules<Found, Row>({
    label: "Thing",
    routeSegment: "things",
    rowOf: (item) => item.thing,
    repository: {
      findById: async (_db, id) => rows.get(id) ?? null,
      findByAssetIds: async (_db, ids) =>
        new Map([...rows.values()].filter((item) => ids.includes(item.asset.id)).map((item) => [item.asset.id, item])),
    },
    assets: assetsWith({ "asset-g": [RULESET_2014] }),
  });

  it("finds content only where the route says it is", async () => {
    await expect(rules.requireIn(db, null, "g")).resolves.toBe(global);
    await expect(rules.requireIn(db, CAMPAIGN_ID, "c")).resolves.toBe(custom);
    await expect(rules.requireIn(db, CAMPAIGN_ID, "g")).rejects.toThrow(new NotFoundError("Thing not found"));
    await expect(rules.requireIn(db, null, "c")).rejects.toThrow(NotFoundError);
    await expect(rules.require(db, "missing")).rejects.toThrow("Thing not found");
  });

  it("asks the access session with the kind's 404", async () => {
    const require = jest.fn(async () => global.asset);
    const access = { require } as unknown as ContentAccess;

    await rules.requireReadable(access, "g", "CATALOG", db);

    expect(require).toHaveBeenCalledWith("CATALOG", global.asset, "Thing not found", db);
  });

  it("adds the rulesets of each asset", async () => {
    await expect(rules.loadRecords(db, [global, custom])).resolves.toEqual([
      { ...global, rulesetIds: [RULESET_2014] },
      { ...custom, rulesetIds: [] },
    ]);
  });

  it("names edit routes of the scope's own content only", async () => {
    await expect(
      rules.findEditRoutes({ campaignId: CAMPAIGN_ID, assetIds: ["asset-g", "asset-c"] }, db),
    ).resolves.toEqual(new Map([["asset-c", `/campaigns/${CAMPAIGN_ID}/things/c`]]));
    await expect(rules.findEditRoutes({ campaignId: null, assetIds: ["asset-g"] }, db)).resolves.toEqual(
      new Map([["asset-g", "/things/g"]]),
    );
  });
});

describe("UniqueSystemCodes", () => {
  function codes(others: Found[], rulesets: Record<string, string[] | null>) {
    const lockSystemCode = jest.fn(async () => undefined);
    const listSystemByCode = jest.fn(async () => others);

    return {
      lockSystemCode,
      listSystemByCode,
      codes: new UniqueSystemCodes<Found>({
        conflictMessage: "Thing code is already used for one of these rulesets",
        repository: { lockSystemCode, listSystemByCode },
        assets: assetsWith(rulesets),
      }),
    };
  }
  const own = { id: "own", assetId: "asset-own", campaignId: null, code: "fighter" };

  it("leaves custom content alone", async () => {
    const { codes: check, lockSystemCode } = codes([found("x", null)], {});

    await check.assertFree(db, { ...own, campaignId: CAMPAIGN_ID });

    expect(lockSystemCode).not.toHaveBeenCalled();
  });

  it("refuses a code taken for an overlapping ruleset, naming the other asset", async () => {
    const { codes: check } = codes([found("x", null)], { "asset-own": [RULESET_2014], "asset-x": [RULESET_2014] });

    await expect(check.assertFree(db, own)).rejects.toThrow(
      new ConflictError("Thing code is already used for one of these rulesets"),
    );
  });

  it("allows the same code for another ruleset, and ignores archived content", async () => {
    const { codes: check } = codes([found("x", null), found("y", null, { status: "ARCHIVED" })], {
      "asset-own": [RULESET_2024],
      "asset-x": [RULESET_2014],
      "asset-y": [RULESET_2024],
    });

    await expect(check.assertFree(db, own)).resolves.toBeUndefined();
  });

  it("counts neutral content as overlapping with every ruleset", async () => {
    const { codes: check } = codes([found("x", null, { rulesetPolicy: "NEUTRAL" })], { "asset-own": [RULESET_2024] });

    await expect(check.assertFree(db, own)).rejects.toThrow(ConflictError);
  });

  it("locks the code unless the caller holds the lock, and leaves the row itself out", async () => {
    const { codes: check, lockSystemCode, listSystemByCode } = codes([], {});

    await check.assertFree(db, own);
    await check.assertFree(db, { ...own, id: null }, { lock: false });

    expect(lockSystemCode).toHaveBeenCalledTimes(1);
    expect(listSystemByCode).toHaveBeenNthCalledWith(1, db, { code: "fighter", exceptId: "own" });
    expect(listSystemByCode).toHaveBeenNthCalledWith(2, db, {
      code: "fighter",
      exceptId: "00000000-0000-0000-0000-000000000000",
    });
  });
});

describe("withBaseGroup", () => {
  const entity = {} as TrackedEntity;
  const stored: Record<string, unknown> = { traits: "base traits", levels: "base levels" };
  const scope = {
    valueAt: jest.fn(async (_entity: unknown, _id: string, field: string) =>
      field in stored ? { known: true, value: stored[field] } : { known: false },
    ),
  } as unknown as ActionScope;
  const current = { id: "row", version: 5 };
  const group = ["traits", "levels", "choices"];

  it("fills unsent parts of the group from the base version", async () => {
    await expect(withBaseGroup(scope, entity, current, group, { traits: "mine", name: "x" }, 3)).resolves.toEqual({
      traits: "mine",
      levels: "base levels",
      name: "x",
    });
  });

  it("leaves the change as it is for the current version or without a part of the group", async () => {
    const set = { traits: "mine" };

    await expect(withBaseGroup(scope, entity, current, group, set, 5)).resolves.toBe(set);
    await expect(withBaseGroup(scope, entity, current, group, { name: "x" }, 3)).resolves.toEqual({ name: "x" });
  });
});
