import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";

import { usePinAction } from "@/core/content/pinAction";
import { usePinnedContent } from "@/core/content/pinnedContent";

import { mountWithApp } from "../../helpers/mount";

async function actionFor(assetType: string) {
  let action: ReturnType<typeof usePinAction> | undefined;
  const Host = defineComponent({ setup: () => { action = usePinAction(assetType); return () => h("div"); } });
  await mountWithApp(Host);
  return action!;
}

describe("pin action", () => {
  beforeEach(() => {
    sessionStorage.clear();
    setActivePinia(createPinia());
  });

  it("offers nothing outside a campaign", async () => {
    const action = await actionFor("SPELL");
    expect(action.menuItems({ assetId: "a" })).toEqual([]);
  });

  it("pins from a menu and then offers to show the window", async () => {
    const action = await actionFor("SPELL");
    const pins = usePinnedContent();
    pins.showCampaign("c1");
    const [entry] = action.menuItems({ assetId: "a" }) as [{ label: string; action: () => void }];
    entry.action();
    expect(pins.windows.map((window) => [window.assetId, window.assetType])).toEqual([["a", "SPELL"]]);
    const [again] = action.menuItems({ assetId: "a" }) as [{ label: string }];
    expect(again.label).not.toBe(entry.label);
  });
});
