import type { AppDatabase } from "#core/db/pool";

/** Work after the deletion committed (objects in storage); best effort, a failure is reported. */
export type CampaignPurgeAfterCommit = () => Promise<void>;

export type CampaignPurgeStep = {
  /** The module the rows belong to, named in errors. */
  module: string;
  /**
   * Deletes every row of the module that belongs to the campaign, inside the deletion's
   * transaction (only queries on `tx`). Returns what has to happen once it committed.
   */
  purge(tx: AppDatabase, campaignId: string): Promise<CampaignPurgeAfterCommit | void>;
};

/**
 * The steps that delete a campaign for good. Every module with rows of a campaign registers one
 * in its `Setup.ts`. Modules register in dependency order, and the foreign keys point from a
 * module to the ones it depends on, so the steps run the other way round: the last registered
 * first, the campaign's own rows at the end. A module that forgets its step makes the deletion
 * fail on a foreign key (`tests/integration/campaigns.purge.http.test.ts` checks every table).
 */
export class CampaignPurge {
  private readonly steps: CampaignPurgeStep[] = [];

  register(step: CampaignPurgeStep): void {
    if (this.steps.some((existing) => existing.module === step.module)) {
      throw new Error(`Campaign purge step of "${step.module}" is already registered`);
    }

    this.steps.push(step);
  }

  async run(tx: AppDatabase, campaignId: string): Promise<CampaignPurgeAfterCommit[]> {
    const afterCommit: CampaignPurgeAfterCommit[] = [];

    for (const step of [...this.steps].reverse()) {
      const work = await step.purge(tx, campaignId);

      if (work) afterCommit.push(work);
    }

    return afterCommit;
  }
}
