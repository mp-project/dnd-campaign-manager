import { logger } from "@/core/log";

import type { CarriedSheet } from "./carriedSheet";
import type { BuildState } from "./characterBuild";
import type { StartingChoice } from "./startingEquipment";
import { isWizardStep, type WizardStep } from "./wizardSteps";

/** A character begun in the wizard, kept in this browser until it is created or begun anew. */
export type CharacterDraft = BuildState & {
  equipment: StartingChoice;
  name: string;
  summary: string;
  playerId: string;
  step: WizardStep;
  visited: WizardStep[];
  /** Begun from a filled PDF sheet: what it brings beside the build. */
  carried?: CarriedSheet | null;
  savedAt: string;
};

/** Raised when the shape changes; a draft of another version is dropped. */
const VERSION = 1;
const keyOf = (accountId: string, campaignId: string) => `questaria.characterDraft.${accountId}.${campaignId}`;

/** The draft of this account in the campaign; none when there is none, or it can't be read. */
export function readDraft(accountId: string, campaignId: string): CharacterDraft | null {
  try {
    const stored = JSON.parse(localStorage.getItem(keyOf(accountId, campaignId)) ?? "null") as ({ version: number } & CharacterDraft) | null;
    if (stored?.version !== VERSION || !stored.build || !Array.isArray(stored.visited) || !isWizardStep(stored.step)) return null;
    return { ...stored, visited: stored.visited.filter(isWizardStep) };
  } catch (error) {
    logger.warn("The character begun could not be read", { error });
    return null;
  }
}

/** Keeps the draft; false when the browser refuses, so the page can ask before it is lost. */
export function writeDraft(accountId: string, campaignId: string, draft: CharacterDraft): boolean {
  try {
    localStorage.setItem(keyOf(accountId, campaignId), JSON.stringify({ ...draft, version: VERSION }));
    return true;
  } catch (error) {
    logger.warn("The character begun could not be kept", { error });
    return false;
  }
}

export function dropDraft(accountId: string, campaignId: string): void {
  try {
    localStorage.removeItem(keyOf(accountId, campaignId));
  } catch (error) {
    logger.warn("The character begun could not be removed", { error });
  }
}
