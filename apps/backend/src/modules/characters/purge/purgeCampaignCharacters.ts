import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { characterStates } from "#src/modules/characters/domain/entities/CharacterStateTable";
import { characters } from "#src/modules/characters/domain/entities/CharactersTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignCharacters(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(characterStates).where(eq(characterStates.campaignId, campaignId));
  await tx.delete(characters).where(eq(characters.campaignId, campaignId));
}
