import type { ApiData } from "@/core/api/client";

/** The licence of a piece of content (`null`: none stated); the backend's `core/content/license.ts`. */
export type ContentLicense = NonNullable<ApiData<"getAssetLicense">["license"]>;
export type LicenseCode = ContentLicense["code"];

export const LICENSE_CODES: readonly LicenseCode[] = ["SRD_5_1", "SRD_5_2_1", "CC_BY_4_0", "CC_BY_SA_4_0", "CC0_1_0", "QUESTARIA", "OTHER"];

const PRESCRIBED: ReadonlySet<LicenseCode> = new Set(["SRD_5_1", "SRD_5_2_1"]);
const NAMES_AUTHOR: ReadonlySet<LicenseCode> = new Set(["CC_BY_4_0", "CC_BY_SA_4_0", "OTHER"]);

/** What authors choose for their own work: the SRD is never their own. */
export const OWN_LICENSE_CODES: readonly LicenseCode[] = LICENSE_CODES.filter((code) => !PRESCRIBED.has(code));

/** The SRD's attribution is fixed word for word by Wizards of the Coast; nobody types it. */
export function isSrdLicense(code: LicenseCode): boolean {
  return PRESCRIBED.has(code);
}

export function needsAttribution(code: LicenseCode): boolean {
  return NAMES_AUTHOR.has(code);
}

/** The SRD an edition's content comes from; null for editions without one. */
export function srdLicenseOf(editionYear: number | null | undefined): LicenseCode | null {
  if (editionYear === 2014) return "SRD_5_1";
  return editionYear === 2024 ? "SRD_5_2_1" : null;
}

const DEEDS: Partial<Record<LicenseCode, string>> = {
  CC_BY_4_0: "https://creativecommons.org/licenses/by/4.0/",
  CC_BY_SA_4_0: "https://creativecommons.org/licenses/by-sa/4.0/",
  CC0_1_0: "https://creativecommons.org/publicdomain/zero/1.0/",
};

/** Where the licence's text is; the SRD's attribution names its own addresses. */
export function licenseAddress(code: LicenseCode): string | null {
  return DEEDS[code] ?? null;
}

export type TextPart = { text: string; href: string | null };

/** Splits plain text at its web addresses, so they can be links (a full stop after one isn't part of it). */
export function partsWithLinks(text: string): TextPart[] {
  return text
    .split(/(https?:\/\/[^\s)]*[^\s).,;])/)
    .filter(Boolean)
    .map((part) => ({ text: part, href: /^https?:\/\//.test(part) ? part : null }));
}
