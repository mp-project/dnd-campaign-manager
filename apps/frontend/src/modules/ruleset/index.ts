import { defineFrontendModule, type SearchEntry } from "@/core/modules";
import { CONDITIONS } from "@/core/rules/vocabulary";

import { chapterOf, chapterOfEntry, SECTION_IDS } from "./rulebook";

const rulebook = () => import("./views/RulebookView.vue");

/** Every section and condition as a hit of the search palette, leading to its place in the rules. */
const ruleEntries = (area: "campaign" | "player"): SearchEntry[] => [
  ...Object.values(SECTION_IDS)
    .flat()
    .map((id): SearchEntry => ({
      id: `${area}-rule-${id}`,
      kind: "page",
      // i18n-dynamic: ruleset.sections.*
      label: `ruleset.sections.${id}.title` as SearchEntry["label"],
      keywords: "ruleset.search.ruleKeywords",
      icon: chapterOfEntry(id)!.icon,
      route: `${area}-rulebook`,
      query: { kapitel: chapterOfEntry(id)!.slug, abschnitt: id },
      area,
    })),
  ...CONDITIONS.map(
    (condition): SearchEntry => ({
      id: `${area}-condition-${condition}`,
      kind: "page",
      // i18n-dynamic: common.rules.conditions.*
      label: `common.rules.conditions.${condition}` as SearchEntry["label"],
      keywords: "ruleset.search.conditionKeywords",
      icon: chapterOf("conditions").icon,
      route: `${area}-rulebook`,
      query: { kapitel: chapterOf("conditions").slug, abschnitt: condition },
      area,
    }),
  ),
];

/**
 * Looking up the rules of the campaign's edition: chapters in short, the conditions, and the
 * campaign's table rules (`RulebookView`). Game master and editors: `/k/<campaign>/regelwerk`
 * (section "Spiel"); players: `/k/<campaign>/spiel/regelwerk`. The texts are messages of this
 * module, worded per edition; nothing comes from the API but the table rules.
 */
export const rulesetModule = defineFrontendModule({
  name: "ruleset",
  routes: {
    campaign: [{ path: "regelwerk", name: "campaign-rulebook", component: rulebook, meta: { nav: "campaign-rulebook" } }],
    player: [{ path: "regelwerk", name: "player-rulebook", component: rulebook, meta: { nav: "player-rulebook" } }],
  },
  nav: [
    { id: "campaign-rulebook", area: "campaign", section: "play", label: "ruleset.nav.rulebook", icon: "nav-regelwerk", route: "campaign-rulebook", order: 45 },
    { id: "player-rulebook", area: "player", section: "play", label: "ruleset.nav.rulebook", icon: "nav-regelwerk", route: "player-rulebook", order: 80 },
  ],
  search: [
    { id: "campaign-rulebook", kind: "page", label: "ruleset.search.page", keywords: "ruleset.search.pageKeywords", icon: "nav-regelwerk", route: "campaign-rulebook", area: "campaign" },
    { id: "player-rulebook", kind: "page", label: "ruleset.search.page", keywords: "ruleset.search.pageKeywords", icon: "nav-regelwerk", route: "player-rulebook", area: "player" },
    ...ruleEntries("campaign"),
    ...ruleEntries("player"),
  ],
});
