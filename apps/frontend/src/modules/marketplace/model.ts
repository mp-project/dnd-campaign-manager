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
