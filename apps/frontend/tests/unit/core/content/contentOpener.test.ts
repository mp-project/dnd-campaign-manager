import { describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";

import { frontendModules } from "@/app/modules";
import { useContentOpener } from "@/core/content/contentOpener";
import { SEARCH_CONTENT_KINDS, searchContentKindsOf } from "@/core/search/entries";

import { mountWithApp } from "../../helpers/mount";

const ID = "3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";

async function openerAt(path: string) {
  const empty = defineComponent({ render: () => h("div") });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/k/:campaign/spiel/:rest(.*)*", component: empty, meta: { area: "player" } },
      { path: "/k/:campaign/:rest(.*)*", component: empty, meta: { area: "campaign" } },
    ],
  });
  await router.push(path);
  let opener: ReturnType<typeof useContentOpener> | undefined;
  const Host = defineComponent({ setup: () => { opener = useContentOpener(); return () => h("div"); } });
  const { wrapper } = await mountWithApp(Host, { router, global: { provide: { [SEARCH_CONTENT_KINDS as symbol]: searchContentKindsOf(frontendModules) } } });
  return { opener: opener!, wrapper };
}

describe("content opener", () => {
  it("opens content through its module's route for the view the page is in", async () => {
    const campaign = await openerAt("/k/abc-elaria/kompendium");
    expect(campaign.opener.routeOf({ id: ID, assetType: "SPELL" })).toMatchObject({ name: "campaign-spells-asset", params: { campaign: "abc-elaria" } });
    campaign.wrapper.unmount();

    const player = await openerAt("/k/abc-elaria/spiel/kompendium");
    expect(player.opener.routeOf({ id: ID, assetType: "SPELL" })).toMatchObject({ name: "player-spells-asset" });
    // A kind no page shows yet opens nowhere.
    expect(player.opener.routeOf({ id: ID, assetType: "LOCATION" })).toBeNull();
    player.wrapper.unmount();
  });
});
