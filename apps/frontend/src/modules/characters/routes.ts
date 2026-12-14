import { toRefSegment } from "@dnd/contracts";
import type { RouteLocationRaw, RouteRecordRaw } from "vue-router";

/** The sheet's tabs, each with its own address; `build` lies over the values (the wizard). */
export type SheetTab = "values" | "spells" | "inventory" | "features" | "description" | "build";

const TAB_PATHS: Record<SheetTab, string> = {
  values: "",
  spells: "/zauber",
  inventory: "/inventar",
  features: "/merkmale",
  description: "/beschreibung",
  build: "/aufbau",
};

type Area = "campaign" | "player";

export const listRouteName = (area: Area) => `${area}-characters`;
export const newRouteName = (area: Area) => `${area}-characters-new`;
export const inviteRouteName = "campaign-characters-invite";
const sheetRouteName = (area: Area, tab: SheetTab) => (tab === "values" ? `${area}-character` : `${area}-character-${tab}`);

/** The tab a sheet route shows. */
export function tabOfRoute(name: unknown): SheetTab {
  const text = typeof name === "string" ? name : "";
  return (["spells", "inventory", "features", "description", "build"] as const).find((tab) => text.endsWith(`-character-${tab}`)) ?? "values";
}

/** The sheet of a character at one tab, in the area the page is in. */
export function sheetRoute(area: Area, campaign: string, characterId: string, tab: SheetTab = "values", query?: Record<string, string>): RouteLocationRaw {
  return { name: sheetRouteName(area, tab), params: { campaign, character: toRefSegment(characterId) }, ...(query ? { query } : {}) };
}

/** The routes of one area: the list (the wizard over it at `neu`), the sheet with its tabs, a search hit. */
export function areaRoutes(area: Area, base: string, nav: string): RouteRecordRaw[] {
  // Players see the group; game master and editors manage every character.
  const list = area === "player" ? () => import("./views/GroupView.vue") : () => import("./views/CharactersView.vue");
  const sheet = () => import("./views/CharacterSheetView.vue");
  return [
    {
      path: base,
      name: listRouteName(area),
      component: list,
      meta: { nav },
      children: [
        { path: "neu", name: newRouteName(area), component: () => import("./views/CharacterWizardView.vue") },
        // Game master: inviting a player right from the group, also for a prepared character (`?charakter=`).
        ...(area === "campaign"
          ? [{ path: "einladen", name: inviteRouteName, component: () => import("@/modules/campaign-invitations/views/InviteView.vue") }]
          : []),
      ],
    },
    ...(Object.keys(TAB_PATHS) as SheetTab[]).map((tab) => ({
      path: `${base}/:character${TAB_PATHS[tab]}`,
      name: sheetRouteName(area, tab),
      component: sheet,
      meta: { nav },
    })),
    {
      path: `${base}/inhalt/:asset`,
      name: `${area}-characters-asset`,
      component: () => import("./views/CharacterByAssetView.vue"),
      meta: { nav },
    },
  ];
}

/** "Mein Charakter" of the player view: opens the sheet of the own character last opened (or the first). */
export const myCharacterRoute: RouteRecordRaw = {
  path: "charakter",
  name: "player-my-character",
  component: () => import("./views/MyCharacterView.vue"),
  meta: { nav: "player-my-character" },
};
