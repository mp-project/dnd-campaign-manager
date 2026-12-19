import { z } from "zod";

import { SessionBaseSchema } from "#src/modules/sessions/domain/dto/BaseSessionDto";
import { warnFallback } from "#core/log/warnFallback";
import {
  assetFieldsOf,
  type ImportExportModuleDependencies,
  type ImportRecord,
  type ImportWriter,
  textOf,
} from "#src/modules/import-export/index";
import { type CreateSessionDto, CreateSessionSchema } from "#src/modules/sessions/domain/dto/CreateSessionDto";
import type { SessionsService } from "#src/modules/sessions/service/SessionsService";
import type { CancelSessionUseCase } from "#src/modules/sessions/useCase/CancelSessionUseCase";
import type { CloseSessionUseCase } from "#src/modules/sessions/useCase/CloseSessionUseCase";
import type { CreateSessionUseCase } from "#src/modules/sessions/useCase/CreateSessionUseCase";
import type { UpdateSessionUseCase } from "#src/modules/sessions/useCase/UpdateSessionUseCase";

const PREPARED_TYPES = ["LOCATION", "NPC", "FACTION", "MONSTER", "QUEST", "ENCOUNTER", "STORYLINE", "STORYLINE_SECTION", "NOTE", "ITEM"] as const;

/**
 * Sessions of `sessions.json`, only as part of a whole campaign and without participants. A played
 * or called-off session keeps that state (closed or cancelled right after it is created, so nobody
 * is told); one that was planned or invited comes back as a draft for the new group.
 */
export function registerSessionImport(
  importExport: ImportExportModuleDependencies,
  service: SessionsService,
  useCases: { create: CreateSessionUseCase; update: UpdateSessionUseCase; close: CloseSessionUseCase; cancel: CancelSessionUseCase },
): void {
  importExport.imports.registerType<CreateSessionDto>({
    module: "sessions",
    file: "sessions",
    assetType: "SESSION",
    schema: CreateSessionSchema,
    campaignOnly: true,
    recordSchema: z
      .strictObject({
        ...CreateSessionSchema.shape,
        state: SessionBaseSchema.shape.state.optional(),
        playedMinutes: SessionBaseSchema.shape.playedMinutes.optional(),
        recap: SessionBaseSchema.shape.recap.optional(),
        protocol: SessionBaseSchema.shape.protocol.optional(),
        protocolShared: SessionBaseSchema.shape.protocolShared.optional(),
      })
      .omit({ participantIds: true }),
    toCommand: (record, refs) => {
      const { name, summary } = assetFieldsOf(record);

      return {
        name,
        summary,
        startsAt: record.startsAt,
        endsAt: record.endsAt ?? null,
        mode: record.mode ?? undefined,
        place: textOf(record.place) ?? null,
        announcement: textOf(record.announcement) ?? "",
        agenda: textOf(record.agenda) ?? "",
        startSectionAssetId: refs.asset("startSectionAssetId", record.startSectionAssetId, ["STORYLINE_SECTION"]),
        preparedAssetIds: refs.assets("preparedAssetIds", record.preparedAssetIds, PREPARED_TYPES),
        replyBy: record.replyBy ?? null,
        invitationMessage: textOf(record.invitationMessage) ?? null,
      };
    },
    example: { asset: { title: "Session 1" }, startsAt: "2026-01-10T18:00:00.000Z", mode: "ONLINE", state: "PLAYED", recap: "Die Gruppe erreicht den Hafen." },
    async create(writer, command, record) {
      const created = await useCases.create.execute(writer.context, { campaignId: writer.campaignId, command });

      try {
        await endAsExported(writer, created.id, record);
      } catch (error) {
        // The session stays a draft; only its outcome is missing.
        warnFallback(error, "A played or cancelled session of a campaign import stayed a draft", { campaignId: writer.campaignId });
      }

      return { assetId: created.assetId, id: created.id };
    },
    async update(writer, assetId, command) {
      const found = (await service.repository.findByAssetIds(writer.db, [assetId])).get(assetId);
      if (!found) return;
      await useCases.update.execute(writer.context, {
        campaignId: writer.campaignId,
        sessionId: found.session.id,
        command: { ...command, expectedVersion: found.session.version, expectedAssetVersion: found.asset.version },
      });
    },
    rowIdsOf: (db, assetIds) => service.repository.findIdsByAssetIds(db, assetIds),
  });

  async function endAsExported(writer: ImportWriter, sessionId: string, record: ImportRecord): Promise<void> {
    if (record.state !== "PLAYED" && record.state !== "CANCELLED") return;
    const found = await service.repository.findById(writer.db, sessionId);
    if (!found) return;
    const path = { campaignId: writer.campaignId, sessionId };

    if (record.state === "CANCELLED") {
      await useCases.cancel.execute(writer.context, { ...path, command: { expectedVersion: found.session.version } });
      return;
    }
    await useCases.close.execute(writer.context, {
      ...path,
      command: {
        expectedVersion: found.session.version,
        playedMinutes: typeof record.playedMinutes === "number" ? record.playedMinutes : null,
        attendeeIds: [],
        recap: textOf(record.recap) ?? "",
        protocol: textOf(record.protocol) ?? "",
        protocolShared: record.protocolShared === true,
      },
    });
  }
}
