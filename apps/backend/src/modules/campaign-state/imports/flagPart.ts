import { z } from "zod";

import { CreateCampaignFlagSchema } from "#src/modules/campaign-state/domain/dto/CreateCampaignFlagDto";
import { warnFallback } from "#core/log/warnFallback";
import type { ImportExportModuleDependencies } from "#src/modules/import-export/index";
import type { CreateCampaignFlagUseCase } from "#src/modules/campaign-state/useCase/CreateCampaignFlagUseCase";

/**
 * Story flags of `flags.json`, as part of a whole campaign (before the storylines whose conditions
 * and effects name them): set or not as they were, each its own action.
 */
export function registerFlagPart(importExport: ImportExportModuleDependencies, create: CreateCampaignFlagUseCase): void {
  importExport.imports.registerCampaignPart({
    module: "campaign-state",
    file: "flags",
    schema: CreateCampaignFlagSchema.extend({ id: z.string() }),
    references: [],
    async write(writer, records, refs) {
      let written = 0;
      let failed = 0;

      for (const record of records) {
        try {
          const flag = await create.execute(writer.context, {
            campaignId: writer.campaignId,
            command: {
              name: String(record.name ?? ""),
              description: typeof record.description === "string" ? record.description : undefined,
              isSet: record.isSet === true,
            },
          });

          await refs.remember("flags", record.id, flag.id);
          written += 1;
        } catch (error) {
          // A flag its rules refuse stays out; storylines naming it lose that test or effect.
          warnFallback(error, "A story flag of a campaign import was refused", { campaignId: writer.campaignId });
          failed += 1;
        }
      }

      return { written, failed };
    },
  });
}
