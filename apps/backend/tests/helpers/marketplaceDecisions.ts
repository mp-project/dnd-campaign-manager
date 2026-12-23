import { randomUUID } from "node:crypto";

import { and, desc, eq, ne } from "drizzle-orm";
import type { FastifyInstance } from "fastify";

import type { AppDatabase } from "#core/db/pool";
import { appContainerOf } from "#src/app";
import { CONTENT_VERSION_RELEASED_EVENT } from "#src/modules/import-export/events/CampaignImportEvents";
import {
  marketplacePackages,
  marketplacePackageVersions,
  marketplaceReports,
  type MarketplacePackageVersionRow,
} from "#src/modules/marketplace/domain/entities/MarketplaceTables";
import {
  MARKETPLACE_PACKAGE_DECIDED_EVENT,
  MARKETPLACE_REPORT_DECIDED_EVENT,
  type MarketplacePackageDecidedEvent,
  type MarketplaceReportDecidedEvent,
} from "#src/modules/marketplace/events/MarketplaceEvents";

/**
 * Stands in for the admin website's review: writes a decision the way it does (version, package
 * listing or lock) and records the outbox events this app reacts to, so tests reach the
 * reviewed states and the author's letters without the admin website.
 */
export function marketplaceDecisions(app: FastifyInstance) {
  const container = appContainerOf(app);

  async function decide(packageId: string, versionId: string | null, news: MarketplacePackageDecidedEvent["payload"]["news"], tx: AppDatabase) {
    const event: MarketplacePackageDecidedEvent = {
      id: randomUUID(),
      name: MARKETPLACE_PACKAGE_DECIDED_EVENT,
      occurredAt: new Date(),
      campaignId: null,
      actorId: null,
      payload: { packageId, versionId, news },
    };
    await container.ports.eventBus.record(tx, [event]);
  }

  async function list(tx: AppDatabase, version: MarketplacePackageVersionRow, at: Date) {
    await tx
      .update(marketplacePackages)
      .set({
        listedVersionId: version.id,
        listedAt: at,
        title: version.title,
        summary: version.summary,
        language: version.language,
        tags: version.tags,
        editionYear: version.editionYear,
      })
      .where(eq(marketplacePackages.id, version.packageId));
  }

  async function findVersion(tx: AppDatabase, versionId: string): Promise<MarketplacePackageVersionRow> {
    const [version] = await tx.select().from(marketplacePackageVersions).where(eq(marketplacePackageVersions.id, versionId));
    if (!version) throw new Error(`No version ${versionId}`);
    return version;
  }

  return {
    approve: (versionId: string) =>
      container.transactionManager.inTransaction(async (tx) => {
        const at = new Date();
        const [version] = await tx
          .update(marketplacePackageVersions)
          .set({ status: "APPROVED", reviewedAt: at })
          .where(eq(marketplacePackageVersions.id, versionId))
          .returning();
        if (!version) throw new Error(`No version ${versionId}`);
        await list(tx, version, at);
        await container.ports.eventBus.record(tx, [
          {
            id: randomUUID(),
            name: CONTENT_VERSION_RELEASED_EVENT,
            occurredAt: version.submittedAt,
            campaignId: null,
            actorId: null,
            payload: { sourceKind: "PACKAGE", sourceId: version.packageId, versionId: version.id },
          },
        ]);
        await decide(version.packageId, version.id, "approved", tx);
      }),
    reject: (versionId: string, reason: string) =>
      container.transactionManager.inTransaction(async (tx) => {
        const version = await findVersion(tx, versionId);
        await tx
          .update(marketplacePackageVersions)
          .set({ status: "REJECTED", reviewedAt: new Date(), reviewReason: reason, storageKey: null, coverKey: null, pictures: null })
          .where(eq(marketplacePackageVersions.id, versionId));
        await decide(version.packageId, version.id, "rejected", tx);
      }),
    /** Takes an approval back: the package lists its approved version before, or nothing. */
    revoke: (versionId: string, reason: string) =>
      container.transactionManager.inTransaction(async (tx) => {
        const version = await findVersion(tx, versionId);
        await tx
          .update(marketplacePackageVersions)
          .set({ status: "REJECTED", reviewedAt: new Date(), reviewReason: reason })
          .where(eq(marketplacePackageVersions.id, versionId));
        const [before] = await tx
          .select()
          .from(marketplacePackageVersions)
          .where(
            and(
              eq(marketplacePackageVersions.packageId, version.packageId),
              eq(marketplacePackageVersions.status, "APPROVED"),
              ne(marketplacePackageVersions.id, versionId),
            ),
          )
          .orderBy(desc(marketplacePackageVersions.reviewedAt))
          .limit(1);
        if (before) await list(tx, before, before.reviewedAt ?? new Date());
        else await tx.update(marketplacePackages).set({ listedVersionId: null, listedAt: null }).where(eq(marketplacePackages.id, version.packageId));
        await decide(version.packageId, version.id, "revoked", tx);
      }),
    setLocked: (packageId: string, reason: string | null) =>
      container.transactionManager.inTransaction(async (tx) => {
        await tx
          .update(marketplacePackages)
          .set({ lockedAt: reason === null ? null : new Date(), lockReason: reason })
          .where(eq(marketplacePackages.id, packageId));
        await decide(packageId, null, reason === null ? "unlocked" : "locked", tx);
      }),
    decideReport: (reportId: string, decision: MarketplaceReportDecidedEvent["payload"]["decision"], note: string | null, at = new Date()) =>
      container.transactionManager.inTransaction(async (tx) => {
        await tx.update(marketplaceReports).set({ resolvedAt: at, decision }).where(eq(marketplaceReports.id, reportId));
        const event: MarketplaceReportDecidedEvent = {
          id: randomUUID(),
          name: MARKETPLACE_REPORT_DECIDED_EVENT,
          occurredAt: at,
          campaignId: null,
          actorId: null,
          payload: { reportId, decision, note },
        };
        await container.ports.eventBus.record(tx, [event]);
      }),
  };
}
