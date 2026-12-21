import type { IconName } from "@/components/base/iconNames";

import type { MarketplaceSort, PackageKind, PackageLanguage, ReportReason } from "./api";

/** The kinds of package: chosen content of a campaign, or a whole campaign without the game's state. */
export const PACKAGE_KINDS: readonly { kind: PackageKind; icon: IconName }[] = [
  { kind: "CONTENT", icon: "nav-inhalte" },
  { kind: "CAMPAIGN", icon: "nav-kampagne" },
];

export const PACKAGE_LANGUAGES: readonly PackageLanguage[] = ["de", "en"];

export const MARKETPLACE_SORTS: readonly MarketplaceSort[] = ["popular", "updated", "name"];

/** The editions a package may be made for; a package without one fits every edition. */
export const PACKAGE_EDITIONS: readonly number[] = [2014, 2024];

export const REPORT_REASONS: readonly ReportReason[] = ["COPYRIGHT", "OFFENSIVE", "SPAM", "BROKEN", "OTHER"];

export function packageKindIcon(kind: PackageKind): IconName {
  return PACKAGE_KINDS.find((entry) => entry.kind === kind)?.icon ?? "nav-marketplace";
}

const FILE_ICONS: Readonly<Record<string, IconName>> = {
  locations: "nav-orte",
  npcs: "nav-personen",
  factions: "nav-fraktionen",
  monsters: "nav-monster",
  quests: "nav-quests",
  encounters: "nav-encounter",
  storylines: "nav-storylines",
  "storyline-sections": "nav-storylines",
  playlists: "nav-musik-sounds",
  sounds: "nav-musik-sounds",
  items: "nav-gegenstaende",
  spells: "nav-zauber",
  "spell-lists": "nav-zauber",
  feats: "nav-talente",
  backgrounds: "nav-hintergruende",
  classes: "nav-klassen",
  subclasses: "nav-klassen",
  features: "nav-kompendium",
  species: "nav-spezies",
  "species-variants": "nav-spezies",
  notes: "nav-notizen",
  characters: "nav-charaktere",
  sessions: "nav-sessions",
};

/** The sign of a kind of content a package holds (named like the export's data file). */
export function contentFileIcon(file: string): IconName {
  return FILE_ICONS[file] ?? "nav-inhalte";
}
