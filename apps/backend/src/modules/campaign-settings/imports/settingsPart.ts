import { z } from "zod";

import { CampaignSettingsBaseSchema } from "#src/modules/campaign-settings/domain/dto/BaseCampaignSettingsDto";
import type { RequestContext } from "#core/http/requestContext";
import { warnFallback } from "#core/log/warnFallback";
import type { ResponseCampaignSettingsDto } from "#src/modules/campaign-settings/domain/dto/ResponseCampaignSettingsDto";
import type { ImportExportModuleDependencies } from "#src/modules/import-export/index";

type SectionUseCase = {
  execute(context: RequestContext, input: { campaignId: string; changes: Record<string, unknown> & { expectedVersion: number } }): Promise<ResponseCampaignSettingsDto>;
};

/** The settings sections of `settings.json`, each through its own use case (and rules). */
const SECTIONS = ["tableRules", "playerRights", "units", "contentFilter", "reputation", "party", "progression", "gameTable"] as const;

/** The one record of the file: each section optional, and each setting within it. */
const SettingsRecordSchema = z.strictObject({
  tableRules: CampaignSettingsBaseSchema.shape.tableRules.partial().optional(),
  playerRights: CampaignSettingsBaseSchema.shape.playerRights.partial().optional(),
  units: CampaignSettingsBaseSchema.shape.units.partial().optional(),
  contentFilter: CampaignSettingsBaseSchema.shape.contentFilter.partial().optional(),
  reputation: CampaignSettingsBaseSchema.shape.reputation.partial().optional(),
  party: CampaignSettingsBaseSchema.shape.party.partial().optional(),
  progression: CampaignSettingsBaseSchema.shape.progression.partial().optional(),
  gameTable: CampaignSettingsBaseSchema.shape.gameTable.partial().optional(),
});

/**
 * The settings of `settings.json` as part of a whole campaign, before the content they shape (the
 * reputation that must be switched on, the units). A section its rules refuse keeps the defaults.
 */
export function registerSettingsPart(
  importExport: ImportExportModuleDependencies,
  useCases: Record<(typeof SECTIONS)[number], SectionUseCase>,
): void {
  importExport.imports.registerCampaignPart({
    module: "campaign-settings",
    file: "settings",
    schema: SettingsRecordSchema,
    references: [],
    async write(writer, records) {
      const record = records[0];
      if (!record) return { written: 0, failed: 0 };
      let version = 0;
      let refused = 0;

      for (const section of SECTIONS) {
        const values = record[section];
        if (typeof values !== "object" || values === null || Object.keys(values).length === 0) continue;
        try {
          const saved = await useCases[section].execute(writer.context, {
            campaignId: writer.campaignId,
            changes: { ...values, expectedVersion: version },
          });

          version = saved.version;
        } catch (error) {
          // This section keeps its defaults; the game master sets it again.
          warnFallback(error, "A settings section of a campaign import was refused", { campaignId: writer.campaignId, section });
          refused += 1;
        }
      }

      return refused === 0 ? { written: 1, failed: 0 } : { written: 0, failed: 1 };
    },
  });
}
