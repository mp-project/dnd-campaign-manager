import type { AppDatabase } from "#core/db/pool";

/** Work after the erasure committed (objects in storage); best effort, a failure is reported. */
export type AccountErasureAfterCommit = () => Promise<void>;

type AccountErasureStep = {
  /** The module the rows belong to, named in errors. */
  module: string;
  /**
   * Deletes or clears the module's rows of the account outside its own campaigns (those are deleted
   * for good before), inside the erasure's transaction (only queries on `tx`). Returns what has to
   * happen once it committed.
   */
  erase(tx: AppDatabase, accountId: string): Promise<AccountErasureAfterCommit | void>;
};

type AssetRemoval = {
  module: string;
  /** Deletes the module's rows hanging off these assets, before the assets themselves go. */
  remove(tx: AppDatabase, assetIds: readonly string[]): Promise<void>;
};

/**
 * What deleting an account removes outside its own campaigns: every module with rows of an
 * account registers a step in its `Setup.ts` (code in its `erase/` folder). Like `CampaignPurge`,
 * steps run in reverse registration order, so a module's rows go before those of the modules it
 * builds on. Content of the account in other campaigns (characters, notes) is deleted with
 * `removeAssets`: the modules with rows hanging off assets register an `AssetRemoval`, the assets
 * module last of all removes the assets with their history.
 * `tests/integration/account-deletion.http.test.ts` checks every table.
 */
export class AccountErasure {
  private readonly steps: AccountErasureStep[] = [];
  private readonly removals: AssetRemoval[] = [];

  register(step: AccountErasureStep): void {
    if (this.steps.some((existing) => existing.module === step.module)) {
      throw new Error(`Account erasure step of "${step.module}" is already registered`);
    }

    this.steps.push(step);
  }

  registerAssetRemoval(removal: AssetRemoval): void {
    if (this.removals.some((existing) => existing.module === removal.module)) {
      throw new Error(`Asset removal of "${removal.module}" is already registered`);
    }

    this.removals.push(removal);
  }

  async run(tx: AppDatabase, accountId: string): Promise<AccountErasureAfterCommit[]> {
    const afterCommit: AccountErasureAfterCommit[] = [];

    for (const step of [...this.steps].reverse()) {
      const work = await step.erase(tx, accountId);

      if (work) afterCommit.push(work);
    }

    return afterCommit;
  }

  /** Deletes assets of a campaign for good with everything hanging off them and their history. */
  async removeAssets(tx: AppDatabase, assetIds: readonly string[]): Promise<void> {
    if (assetIds.length === 0) return;

    for (const removal of [...this.removals].reverse()) {
      await removal.remove(tx, assetIds);
    }
  }
}
