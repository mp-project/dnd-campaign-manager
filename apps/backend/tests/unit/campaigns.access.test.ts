import type { AppDatabase } from "#core/db/pool";
import type { CampaignsRepository } from "#src/modules/campaigns/domain/repository/CampaignsRepository";
import { CampaignAccess } from "#src/modules/campaigns/service/CampaignAccess";

const OWNER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PLAYER_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CAMPAIGN_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const RULESET_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

const db = {} as AppDatabase;

function createAccess(membershipRole: "EDITOR" | "PLAYER" | null = null) {
  const repository = {
    findMembershipCampaign: jest.fn(async (_db: AppDatabase, campaignId: string) =>
      campaignId === CAMPAIGN_ID
        ? { id: CAMPAIGN_ID, ownerUserId: OWNER_ID, rulesetId: RULESET_ID, name: "North Reach" }
        : null,
    ),
    // The repository only returns active memberships.
    findMembership: jest.fn(async () => (membershipRole ? { role: membershipRole } : null)),
    listRulesetIds: jest.fn(async (_db: AppDatabase, campaignIds: readonly string[]) =>
      new Map(campaignIds.filter((id) => id === CAMPAIGN_ID).map((id) => [id, RULESET_ID])),
    ),
  };

  return { access: new CampaignAccess(repository as unknown as CampaignsRepository), repository };
}

describe("CampaignAccess", () => {
  it("reports the owner as editor with isOwner, without looking up a membership", async () => {
    const { access, repository } = createAccess();

    await expect(access.findCampaignRole(CAMPAIGN_ID, OWNER_ID, db)).resolves.toEqual({
      campaignId: CAMPAIGN_ID,
      rulesetId: RULESET_ID,
      role: "EDITOR",
      isOwner: true,
    });
    expect(repository.findMembership).not.toHaveBeenCalled();
  });

  it("reports the role of an active membership", async () => {
    const { access } = createAccess("PLAYER");

    await expect(access.findCampaignRole(CAMPAIGN_ID, PLAYER_ID, db)).resolves.toEqual({
      campaignId: CAMPAIGN_ID,
      rulesetId: RULESET_ID,
      role: "PLAYER",
      isOwner: false,
    });
  });

  it("reports no role without an active membership", async () => {
    const { access } = createAccess(null);

    await expect(access.findCampaignRole(CAMPAIGN_ID, PLAYER_ID, db)).resolves.toMatchObject({
      role: null,
      isOwner: false,
    });
  });

  it("answers null for an unknown or deleted campaign", async () => {
    const { access } = createAccess("PLAYER");
    const unknown = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

    await expect(access.findCampaignRole(unknown, PLAYER_ID, db)).resolves.toBeNull();
    await expect(access.findRulesetId(unknown, db)).resolves.toBeNull();
    await expect(access.findRulesetIds([CAMPAIGN_ID, unknown], db)).resolves.toEqual(
      new Map([[CAMPAIGN_ID, RULESET_ID]]),
    );
  });

  it("reads on the handle it is given", async () => {
    const { access, repository } = createAccess("PLAYER");
    const tx = {} as AppDatabase;

    await access.findCampaignRole(CAMPAIGN_ID, PLAYER_ID, tx);
    await access.findRulesetId(CAMPAIGN_ID, tx);

    expect(repository.findMembershipCampaign).toHaveBeenNthCalledWith(1, tx, CAMPAIGN_ID);
    expect(repository.findMembership).toHaveBeenCalledWith(tx, CAMPAIGN_ID, PLAYER_ID);
    expect(repository.findMembershipCampaign).toHaveBeenNthCalledWith(2, tx, CAMPAIGN_ID);
  });
});
