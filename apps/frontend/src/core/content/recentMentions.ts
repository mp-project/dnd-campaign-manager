import { logger } from "@/core/log";

/**
 * "Zuletzt verwendet" of the mention picker, kept per account and campaign in this browser as
 * references only: names and summaries are looked up again (only what the viewer may still read),
 * so nothing of the content stays on a shared device; a new or ended session forgets all of it
 * (`forgetRecentMentions`, in `main.ts`). Separate from the picker so the start needs nothing else.
 */
const STORAGE_PREFIX = "questaria.mentions.";
const recentKey = (accountId: string, campaignId: string) => `${STORAGE_PREFIX}recent.${accountId}.${campaignId}`;
/** Before references only, the list held names under the campaign alone. */
const legacyKey = (campaignId: string) => `${STORAGE_PREFIX}recent.${campaignId}`;

export type StoredMention = { id: string; type: string };

const isStoredMention = (value: unknown): value is StoredMention =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as StoredMention).id === "string" &&
  typeof (value as StoredMention).type === "string";

export function readRecentMentions(accountId: string | null, campaignId: string | null, max: number): StoredMention[] {
  if (!accountId || !campaignId) return [];
  try {
    localStorage.removeItem(legacyKey(campaignId));
    const stored: unknown = JSON.parse(localStorage.getItem(recentKey(accountId, campaignId)) ?? "[]");
    return Array.isArray(stored)
      ? stored.filter(isStoredMention).map(({ id, type }) => ({ id, type })).slice(0, max)
      : [];
  } catch (error) {
    // A broken entry (another version, a full storage) only loses the list.
    logger.warn("Recent mentions could not be read", { error });
    return [];
  }
}

export function writeRecentMentions(accountId: string | null, campaignId: string | null, mentions: StoredMention[]): void {
  if (!accountId || !campaignId) return;
  try {
    localStorage.setItem(recentKey(accountId, campaignId), JSON.stringify(mentions.map(({ id, type }) => ({ id, type }))));
  } catch (error) {
    // Without storage the list lasts for this page only.
    logger.warn("Recent mentions could not be stored", { error });
  }
}

/** Forgets every account's recently used mentions in this browser. */
export function forgetRecentMentions(): void {
  try {
    const keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index));
    for (const key of keys) {
      if (key?.startsWith(STORAGE_PREFIX)) localStorage.removeItem(key);
    }
  } catch (error) {
    // Storage blocked: then nothing could have been stored either.
    logger.warn("Recent mentions could not be forgotten", { error });
  }
}
