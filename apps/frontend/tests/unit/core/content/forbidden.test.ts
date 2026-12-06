import { describe, expect, it } from "vitest";

import { forbiddenRuleOf } from "@/core/content/forbidden";

describe("forbiddenRuleOf", () => {
  it("groups the API's property codes into the rules editors name", () => {
    expect(forbiddenRuleOf("USES_CLASS_LEVEL")).toBe("USES_CLASS_LEVEL");
    expect(forbiddenRuleOf("RAISES_ABILITY_SCORE")).toBe("RAISES_ABILITY_SCORE");
    expect(forbiddenRuleOf("FEAT_CATEGORY_GENERAL")).toBe("FEAT_CATEGORY");
    expect(forbiddenRuleOf("ITEM_CATEGORY_WEAPON")).toBe("ITEM_CATEGORY");
    expect(forbiddenRuleOf("TOOL_CATEGORY_ARTISAN")).toBe("TOOL_CATEGORY");
  });

  it("knows nothing of other codes", () => {
    expect(forbiddenRuleOf("FEAT_CATEGORYX")).toBeNull();
    expect(forbiddenRuleOf("SOMETHING_NEW")).toBeNull();
    expect(forbiddenRuleOf(undefined)).toBeNull();
    expect(forbiddenRuleOf(3)).toBeNull();
  });
});
