import { z } from "zod";

import { warnFallback } from "#core/log/warnFallback";
import type { ImportExportModuleDependencies } from "#src/modules/import-export/index";
import { ITEM_CONDITIONS, ITEM_MAX_CHARGES, ITEM_MAX_QUANTITY, ITEM_NAME_MAX_LENGTH, ITEM_PLACE_MAX_LENGTH, ITEM_OWNER_TYPES } from "#src/modules/items/domain/entities/ItemsTable";
import type { AttuneItemInstanceUseCase } from "#src/modules/items/useCase/AttuneItemInstanceUseCase";
import type { CreateItemInstanceUseCase } from "#src/modules/items/useCase/CreateItemInstanceUseCase";
import type { EquipItemInstanceUseCase } from "#src/modules/items/useCase/EquipItemInstanceUseCase";
import type { UpdateItemInstanceUseCase } from "#src/modules/items/useCase/UpdateItemInstanceUseCase";

const ItemInstanceRecordSchema = z.strictObject({
  itemAssetId: z.uuid(),
  baseItemAssetId: z.uuid().nullable().optional().describe("The weapon or armour a magic item is made of"),
  quantity: z.number().int().min(1).max(ITEM_MAX_QUANTITY).optional(),
  customName: z.string().max(ITEM_NAME_MAX_LENGTH).nullable().optional(),
  ownerType: z.enum(ITEM_OWNER_TYPES).optional().describe("`ACTOR`: a character or person holds it; `UNASSIGNED`: nobody"),
  ownerAssetId: z.uuid().nullable().optional(),
  condition: z.enum(ITEM_CONDITIONS).optional(),
  currentCharges: z.number().int().min(0).max(ITEM_MAX_CHARGES).nullable().optional(),
  equipped: z.boolean().optional(),
  attuned: z.boolean().optional(),
  quickAccess: z.string().trim().min(1).max(ITEM_PLACE_MAX_LENGTH).nullable().optional().describe("Where its holder has it at hand, e.g. the belt"),
  notes: z.string().nullable().optional(),
});

/**
 * Instances of `item-instances.json` as part of a whole campaign: each through the instance
 * commands (create, then equip, attune and at hand as stored), held by the content built for its owner. An
 * instance whose owner didn't come along lies unassigned; one of an item that is missing is left out.
 */
export function registerItemInstancePart(
  importExport: ImportExportModuleDependencies,
  useCases: { create: CreateItemInstanceUseCase; equip: EquipItemInstanceUseCase; attune: AttuneItemInstanceUseCase; update: UpdateItemInstanceUseCase },
): void {
  importExport.imports.registerCampaignPart({
    module: "items",
    file: "item-instances",
    schema: ItemInstanceRecordSchema,
    references: [{ path: "itemAssetId", names: "ASSET", types: ["ITEM"] }, { path: "baseItemAssetId", names: "ASSET", types: ["ITEM"] }, { path: "ownerAssetId", names: "ASSET", types: ["PLAYER_CHARACTER", "LOCATION", "QUEST"] }],
    async write(writer, records, refs) {
      let written = 0;
      let failed = 0;

      for (const record of records) {
        const itemAssetId = refs.asset(record.itemAssetId);
        if (!itemAssetId) continue;
        const baseItemAssetId = record.baseItemAssetId ? refs.asset(record.baseItemAssetId) : null;
        const ownerAssetId = record.ownerType === "UNASSIGNED" ? null : refs.asset(record.ownerAssetId);
        const ownerType = ownerAssetId && ITEM_OWNER_TYPES.includes(record.ownerType as never) ? (record.ownerType as (typeof ITEM_OWNER_TYPES)[number]) : "UNASSIGNED";

        try {
          const instance = await useCases.create.execute(writer.context, {
            campaignId: writer.campaignId,
            command: {
              itemDefinitionAssetId: itemAssetId,
              baseItemAssetId,
              quantity: typeof record.quantity === "number" ? record.quantity : 1,
              customName: typeof record.customName === "string" ? record.customName : null,
              ownerType,
              ownerAssetId: ownerType === "UNASSIGNED" ? null : ownerAssetId,
              state: {
                condition: ITEM_CONDITIONS.includes(record.condition as never) ? (record.condition as (typeof ITEM_CONDITIONS)[number]) : "PRISTINE",
                ...(typeof record.currentCharges === "number" ? { currentCharges: record.currentCharges } : {}),
                notes: typeof record.notes === "string" ? record.notes : null,
              },
            },
          });
          let version = instance.version;
          const path = { campaignId: writer.campaignId, instanceId: instance.id };

          if (ownerType === "ACTOR" && record.equipped === true) {
            version = (await useCases.equip.execute(writer.context, { ...path, command: { equipped: true, expectedVersion: version } })).version;
          }
          if (ownerType === "ACTOR" && record.attuned === true) {
            version = (await useCases.attune.execute(writer.context, { ...path, command: { attuned: true, expectedVersion: version } })).version;
          }
          if (ownerType === "ACTOR" && typeof record.quickAccess === "string") {
            await useCases.update.execute(writer.context, { ...path, command: { quickAccess: record.quickAccess, expectedVersion: version } });
          }
          await refs.written(record.id);
          written += 1;
        } catch (error) {
          warnFallback(error, "An item instance of a campaign import was refused", { campaignId: writer.campaignId });
          failed += 1;
        }
      }

      return { written, failed };
    },
  });
}
