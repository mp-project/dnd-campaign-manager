import type { AppDatabase } from "#core/db/pool";

/** Edition years of rulesets; the ruleset module implements it (`RulesetService`). */
export interface RulesetEditionPort {
  /** Edition year per ruleset in one query; unknown rulesets are missing. */
  listEditionYears(rulesetIds: readonly string[], db: AppDatabase): Promise<Map<string, number>>;
}
