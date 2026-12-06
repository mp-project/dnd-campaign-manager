/**
 * What a referenced asset is that its place forbids, as the API names it in a refusal's issues
 * (`code`, the content property of the target: `USES_CLASS_LEVEL`, `RAISES_ABILITY_SCORE`,
 * `FEAT_CATEGORY_<category>` …), grouped into the rules editors have a text for. Null for codes
 * the app doesn't know: the editor then says it in general.
 */
const FORBIDDEN_RULES = ["USES_CLASS_LEVEL", "RAISES_ABILITY_SCORE", "FEAT_CATEGORY", "ITEM_CATEGORY", "TOOL_CATEGORY"] as const;
export type ForbiddenRule = (typeof FORBIDDEN_RULES)[number];

export function forbiddenRuleOf(code: unknown): ForbiddenRule | null {
  if (typeof code !== "string") return null;
  return FORBIDDEN_RULES.find((rule) => code === rule || code.startsWith(`${rule}_`)) ?? null;
}
