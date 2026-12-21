import { useCurrentCampaign } from "./campaign";

/**
 * Rulesets of content in the account's library: it names its own (none: it fits every ruleset),
 * a campaign's content always uses the campaign's. Editors keep them as `rulesetIds` in their form;
 * only a library's create requests send them (`createBodyIn`), a campaign's updates never do since
 * the form keeps what was stored.
 */
export function rulesetIdsOf(content: { rulesetPolicy: "NEUTRAL" | "RESTRICTED"; rulesetIds: readonly string[] }): string[] {
  return content.rulesetPolicy === "NEUTRAL" ? [] : [...content.rulesetIds].sort();
}

/** The request's ruleset fields for the form's choice. */
export function rulesetValuesOf(rulesetIds: readonly string[]) {
  return {
    rulesetPolicy: rulesetIds.length ? ("RESTRICTED" as const) : ("NEUTRAL" as const),
    rulesetIds: [...rulesetIds].sort(),
  };
}

/** Whether the open campaign is the account's library, and the rulesets its new content starts with. */
export function useLibraryRulesets() {
  const { campaign } = useCurrentCampaign();
  const inLibrary = () => campaign.value?.kind === "LIBRARY";

  return {
    inLibrary,
    /** The library's own ruleset for a new piece of content; nothing outside the library. */
    defaults: (): string[] => (inLibrary() && campaign.value ? [campaign.value.rulesetId] : []),
    /** A create request: with the ruleset fields in the library, without them in a campaign. */
    createBodyIn: (body: Record<string, unknown>): Record<string, unknown> => {
      if (inLibrary()) return body;
      return Object.fromEntries(Object.entries(body).filter(([key]) => key !== "rulesetPolicy" && key !== "rulesetIds"));
    },
  };
}
