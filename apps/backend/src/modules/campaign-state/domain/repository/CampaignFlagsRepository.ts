import { and, asc, eq, inArray, isNull, ne, sql } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { campaignFlags, type CampaignFlagRow } from "#src/modules/campaign-state/domain/entities/CampaignFlagsTable";

/** Rows only change through the history; reads see the flags that aren't deleted. */
export class CampaignFlagsRepository {
  async findById(db: AppDatabase, flagId: string): Promise<CampaignFlagRow | null> {
    const [row] = await db
      .select()
      .from(campaignFlags)
      .where(and(eq(campaignFlags.id, flagId), isNull(campaignFlags.deletedAt)));

    return row ?? null;
  }

  /** Locks the flag's row, so a change or deletion and the checks before it see one state. */
  async lockFlag(db: AppDatabase, flagId: string): Promise<CampaignFlagRow | null> {
    const [row] = await db
      .select()
      .from(campaignFlags)
      .where(and(eq(campaignFlags.id, flagId), isNull(campaignFlags.deletedAt)))
      .for("update");

    return row ?? null;
  }

  /** The campaign's flags by name. */
  async listByCampaign(db: AppDatabase, campaignId: string): Promise<CampaignFlagRow[]> {
    return db
      .select()
      .from(campaignFlags)
      .where(and(eq(campaignFlags.campaignId, campaignId), isNull(campaignFlags.deletedAt)))
      .orderBy(asc(sql`lower(${campaignFlags.name})`), asc(campaignFlags.id));
  }

  /** Whether another flag of the campaign has the name, regardless of case. */
  async nameTaken(db: AppDatabase, input: { campaignId: string; name: string; exceptId?: string }): Promise<boolean> {
    const [row] = await db
      .select({ id: campaignFlags.id })
      .from(campaignFlags)
      .where(
        and(
          eq(campaignFlags.campaignId, input.campaignId),
          isNull(campaignFlags.deletedAt),
          sql`lower(${campaignFlags.name}) = lower(${input.name})`,
          input.exceptId ? ne(campaignFlags.id, input.exceptId) : undefined,
        ),
      )
      .limit(1);

    return row !== undefined;
  }

  /**
   * The ids among `ids` that are flags of the campaign, share-locked: a flag a write names can't be
   * deleted until that write commits (deleting locks it for update and then looks for its uses).
   */
  async lockFlagIdsAmong(db: AppDatabase, campaignId: string, ids: readonly string[]): Promise<Set<string>> {
    if (ids.length === 0) {
      return new Set();
    }

    const rows = await db
      .select({ id: campaignFlags.id })
      .from(campaignFlags)
      .where(
        and(eq(campaignFlags.campaignId, campaignId), inArray(campaignFlags.id, [...ids]), isNull(campaignFlags.deletedAt)),
      )
      .orderBy(asc(campaignFlags.id))
      .for("share");

    return new Set(rows.map((row) => row.id));
  }
}
