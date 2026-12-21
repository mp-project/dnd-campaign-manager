import { sql } from "drizzle-orm";
import { z } from "zod";

import type { AppModule } from "#core/app/moduleSystem";
import type { AppDatabase } from "#core/db/pool";
import { assetReferences, assets } from "#core/db/schema";
import {
  ASSETS_MODULE_DEPENDENCIES,
  type AssetsModuleDependencies,
} from "#src/modules/assets/index";

/**
 * Stands in for content that uses other content (as characters do), with a visibility a test can
 * switch: content of the otherwise unused type `EVENT` that `usesContent`, so what it
 * refers to stays in use while it is not archived; `shownToPlayers` decides whether players may
 * read it (and so see that use). Real characters can't be hidden from players, so they don't fit.
 */
export function createContentUse(db: AppDatabase) {
  let shownToPlayers = true;
  let counter = 0;

  const module: AppModule = {
    name: "test-content-use",
    dependencies: ["assets"],
    register: (_app, container) => {
      const { service } = container.dependencies.require<AssetsModuleDependencies>(
        ASSETS_MODULE_DEPENDENCIES,
      );

      service.registerContentType({
        assetType: "EVENT",
        kind: "STORY",
        editRoutes: () => new Map(),
        usesContent: true,
        playerView: { schema: z.object({}), load: async () => ({}) },
      });
      service.registerVisibilityProvider({
        name: "test-content-use",
        // Asked per request, so a test can switch it between requests.
        visibleIds: ({ campaignId }) =>
          sql`select ${assets.id} as id from ${assets}
            where ${assets.campaignId} = ${campaignId} and ${assets.assetType} = 'EVENT' and ${shownToPlayers}`,
      });
    },
  };

  return {
    module,
    /** An active character of the campaign that uses the asset; returns the character's asset id. */
    async use(campaignId: string, targetAssetId: string): Promise<string> {
      counter += 1;

      const [character] = await db
        .insert(assets)
        .values({
          assetType: "EVENT",
          title: `User ${counter}`,
          slug: `test-user-${counter}`,
          status: "ACTIVE",
          scope: "CAMPAIGN",
          origin: "CUSTOM",
          campaignId,
        })
        .returning({ id: assets.id });

      await db.insert(assetReferences).values({
        sourceAssetId: character!.id,
        targetAssetId,
        path: "uses.0",
        kind: "USES",
        position: 0,
      });

      return character!.id;
    },
    showToPlayers(shown: boolean): void {
      shownToPlayers = shown;
    },
    reset(): void {
      shownToPlayers = true;
    },
  };
}
