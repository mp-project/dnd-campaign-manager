import { z } from "zod";

/**
 * Licences content may carry. The SRD ones stand for CC-BY-4.0 with the attribution Wizards of the
 * Coast prescribes word for word (the app shows it, nobody types it); `QUESTARIA` allows the use
 * within the app only, everything else stays with the author.
 */
const CONTENT_LICENSE_CODES = [
  "SRD_5_1",
  "SRD_5_2_1",
  "CC_BY_4_0",
  "CC_BY_SA_4_0",
  "CC0_1_0",
  "QUESTARIA",
  "OTHER",
] as const;

const PRESCRIBED: ReadonlySet<string> = new Set(["SRD_5_1", "SRD_5_2_1"]);
const NAMES_AUTHOR: ReadonlySet<string> = new Set(["CC_BY_4_0", "CC_BY_SA_4_0", "OTHER"]);

/** The licence of a piece of content: its code and whom or what to name. */
export const ContentLicenseSchema = z
  .strictObject({
    code: z.enum(CONTENT_LICENSE_CODES),
    /** Plain text; required where the licence demands a name, never for the SRD (its text is fixed). */
    attribution: z.string().trim().min(1).max(1000).nullable(),
  })
  .superRefine((value, context) => {
    if (PRESCRIBED.has(value.code) && value.attribution !== null) {
      context.addIssue({ code: "custom", path: ["attribution"], message: "The SRD prescribes its attribution" });
    }
    if (NAMES_AUTHOR.has(value.code) && value.attribution === null) {
      context.addIssue({ code: "custom", path: ["attribution"], message: "This licence needs an attribution" });
    }
  });

/** What authors choose for their own work: the SRD is never their own. */
export const OwnContentLicenseSchema = ContentLicenseSchema.refine((value) => !PRESCRIBED.has(value.code), {
  path: ["code"],
  message: "The SRD is not the author's own work",
});

/** A licence with how many pieces of content carry it. */
export const ContentLicenseCountSchema = z.strictObject({
  code: z.enum(CONTENT_LICENSE_CODES),
  attribution: z.string().nullable(),
  count: z.number().int().min(1),
});

export type ContentLicense = z.infer<typeof ContentLicenseSchema>;
export type ContentLicenseCount = z.infer<typeof ContentLicenseCountSchema>;

/** The licences of content with how many pieces carry each, most used first; content without one is left out. */
export function countLicenses(licenses: Iterable<ContentLicense | null>): ContentLicenseCount[] {
  const counts = new Map<string, ContentLicenseCount>();

  for (const license of licenses) {
    if (!license) continue;
    const key = JSON.stringify([license.code, license.attribution]);
    const counted = counts.get(key);

    if (counted) counted.count += 1;
    else counts.set(key, { code: license.code, attribution: license.attribution, count: 1 });
  }

  return [...counts.values()].sort((first, second) => second.count - first.count || first.code.localeCompare(second.code));
}
