import { RequestCampaignListQuerySchema } from "#src/modules/campaigns/domain/dto/RequestCampaignDto";
import { RequestRulesetListQuerySchema } from "#src/modules/ruleset/domain/dto/RequestRulesetDto";
import { RequestUsersListQuerySchema } from "#src/modules/users/domain/dto/RequestUsersDto";

/** These lists answer one page only (`nextCursor` is always null), so they take no `cursor`. */
const SINGLE_PAGE_LISTS = [
  ["campaigns", RequestCampaignListQuerySchema],
  ["rulesets", RequestRulesetListQuerySchema],
  ["users", RequestUsersListQuerySchema],
] as const;

describe("single-page lists (BE-02)", () => {
  it.each(SINGLE_PAGE_LISTS)("%s take a limit with its default", (_name, schema) => {
    expect(schema.parse({}).limit).toBe(20);
    expect(schema.parse({ limit: "5" }).limit).toBe(5);
  });

  it.each(SINGLE_PAGE_LISTS)("%s refuse a cursor", (_name, schema) => {
    expect(schema.safeParse({ cursor: "abc" }).success).toBe(false);
  });
});
