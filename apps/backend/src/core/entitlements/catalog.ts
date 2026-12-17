/**
 * The one place that says what a subscription plan allows. Modules never ask for the plan: they ask
 * for an entitlement (`EntitlementsPort.forAccount`) and get its value for the account. A plan is
 * only data here, so new plans, changed values or grants by hand change no module.
 *
 * Limits are numbers; 0 means "not allowed" (a feature that is either on or off is a limit of 1 or
 * 0). An entry is added once a module checks it, not in advance.
 */

const MIB = 1024 * 1024;
const GIB = 1024 * MIB;

export const PLANS = ["FREE", "PLUS", "PRO"] as const;

export type Plan = (typeof PLANS)[number];

/** Every account without another plan. */
export const DEFAULT_PLAN: Plan = "FREE";

type EntitlementDefinition = {
  unit: "bytes" | "count";
  /** Value per plan. */
  values: Record<Plan, number>;
  /** A technical bound (the scanner, uploads at once): accounts without limits get the highest plan's value. */
  bounded?: true;
};

// The virus scanner checks streams up to ~110 MB, so no plan allows larger files yet; once large
// files can be scanned: audio 250 MiB (Plus, Pro), video 500 MiB (Plus) and 2 GiB (Pro).
const LARGEST_SCANNED_FILE = 100 * MIB;

export const ENTITLEMENTS = {
  /**
   * Campaigns the account owns that aren't archived. Restoring one needs a free place; after a
   * downgrade the surplus ones are read-only (the owner picks which stay writable).
   */
  "campaigns.active": { unit: "count", values: { FREE: 1, PLUS: 3, PRO: 6 } },
  /** Largest single file per media category. */
  "media.fileBytes.image": { unit: "bytes", values: { FREE: 50 * MIB, PLUS: 100 * MIB, PRO: 100 * MIB }, bounded: true },
  "media.fileBytes.document": { unit: "bytes", values: { FREE: 50 * MIB, PLUS: 100 * MIB, PRO: 100 * MIB }, bounded: true },
  "media.fileBytes.audio": {
    unit: "bytes",
    values: { FREE: 100 * MIB, PLUS: LARGEST_SCANNED_FILE, PRO: LARGEST_SCANNED_FILE },
    bounded: true,
  },
  "media.fileBytes.video": {
    unit: "bytes",
    values: { FREE: 100 * MIB, PLUS: LARGEST_SCANNED_FILE, PRO: LARGEST_SCANNED_FILE },
    bounded: true,
  },
  "media.fileBytes.text": { unit: "bytes", values: { FREE: 5 * MIB, PLUS: 10 * MIB, PRO: 10 * MIB }, bounded: true },
  /** Files of one campaign, running uploads included. */
  "media.campaignBytes": { unit: "bytes", values: { FREE: 5 * GIB, PLUS: 15 * GIB, PRO: 25 * GIB } },
  /** Files of every campaign the account owns, archived ones included. */
  "media.accountBytes": { unit: "bytes", values: { FREE: 10 * GIB, PLUS: 30 * GIB, PRO: 75 * GIB } },
  /** Uploads the account has open at the same time, in any campaign. */
  "media.openUploads": { unit: "count", values: { FREE: 5, PLUS: 5, PRO: 10 }, bounded: true },
  /** Marketplace packages the account publishes (not withdrawn); new versions and adopting are free. */
  "marketplace.packages": { unit: "count", values: { FREE: 1, PLUS: 10, PRO: 50 } },
} as const satisfies Record<string, EntitlementDefinition>;

export type EntitlementKey = keyof typeof ENTITLEMENTS;

export type Entitlements = Record<EntitlementKey, number>;

export function entitlementsOf(plan: Plan): Entitlements {
  return Object.fromEntries(
    Object.entries(ENTITLEMENTS).map(([key, definition]) => [key, definition.values[plan]]),
  ) as Entitlements;
}

/**
 * What an account without limits may do (the system account, which owns the official workbenches):
 * everything a plan counts is unbounded, technical bounds stay at the highest plan's value.
 */
export function unlimitedEntitlements(): Entitlements {
  return Object.fromEntries(
    Object.entries(ENTITLEMENTS).map(([key, definition]: [string, EntitlementDefinition]) => [
      key,
      definition.bounded ? Math.max(...Object.values(definition.values)) : Number.MAX_SAFE_INTEGER,
    ]),
  ) as Entitlements;
}
