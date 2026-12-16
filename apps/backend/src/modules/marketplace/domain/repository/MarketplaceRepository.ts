import { and, asc, count, desc, eq, inArray, isNotNull, isNull, or, type SQL, sql } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { escapeLike } from "#core/db/escapeLike";
import type { MarketplaceSort } from "#src/modules/marketplace/domain/dto/RequestMarketplacePackageDto";
import {
  marketplaceAdoptions,
  marketplacePackages,
  marketplacePackageVersions,
  marketplaceReports,
  type MarketplacePackageRow,
  type MarketplacePackageVersionRow,
  type MarketplaceReportRow,
} from "#src/modules/marketplace/domain/entities/MarketplaceTables";
import { users } from "#src/modules/users/domain/entities/UsersTable";

export type ListedPackage = MarketplacePackageRow & { authorName: string; versionLabel: string; coverKey: string | null };

type PackageListFilter = {
  q?: string | undefined;
  kinds?: readonly string[] | undefined;
  languages?: readonly string[] | undefined;
  editionYear?: number[] | undefined;
  tag?: string | undefined;
  sort: MarketplaceSort;
  after?: { value: string | number; id: string } | undefined;
  limit: number;
};

/** Versions not decided yet: one per package at a time. */
const OPEN_STATUSES = ["BUILDING", "IN_REVIEW"] as const;

export class MarketplaceRepository {
  /** What others may see: an approved version, neither locked nor withdrawn, by an active author. */
  private listedWhere(): SQL {
    return and(
      isNotNull(marketplacePackages.listedVersionId),
      isNull(marketplacePackages.lockedAt),
      isNull(marketplacePackages.withdrawnAt),
      eq(users.status, "ACTIVE"),
    ) as SQL;
  }

  private listedColumns() {
    return {
      row: marketplacePackages,
      authorName: users.displayName,
      versionLabel: marketplacePackageVersions.label,
      coverKey: marketplacePackageVersions.coverKey,
    };
  }

  async createPackage(db: AppDatabase, values: typeof marketplacePackages.$inferInsert): Promise<MarketplacePackageRow> {
    const [row] = await db.insert(marketplacePackages).values(values).returning();

    return row as MarketplacePackageRow;
  }

  async updatePackage(
    db: AppDatabase,
    id: string,
    values: Partial<typeof marketplacePackages.$inferInsert>,
  ): Promise<MarketplacePackageRow | null> {
    const [row] = await db.update(marketplacePackages).set(values).where(eq(marketplacePackages.id, id)).returning();

    return row ?? null;
  }

  async findPackage(db: AppDatabase, id: string, lock = false): Promise<MarketplacePackageRow | null> {
    const query = db.select().from(marketplacePackages).where(eq(marketplacePackages.id, id));
    const [row] = lock ? await query.for("update") : await query;

    return row ?? null;
  }

  /** A listed package the viewer may see: public ones, and private ones only for their author. */
  async findListed(db: AppDatabase, id: string, viewerId: string): Promise<ListedPackage | null> {
    const [row] = await db
      .select(this.listedColumns())
      .from(marketplacePackages)
      .innerJoin(users, eq(users.id, marketplacePackages.authorId))
      .innerJoin(marketplacePackageVersions, eq(marketplacePackageVersions.id, marketplacePackages.listedVersionId))
      .where(
        and(
          eq(marketplacePackages.id, id),
          this.listedWhere(),
          or(eq(marketplacePackages.visibility, "PUBLIC"), eq(marketplacePackages.authorId, viewerId)),
        ),
      );

    return row ? { ...row.row, authorName: row.authorName, versionLabel: row.versionLabel, coverKey: row.coverKey } : null;
  }

  /** One page of the listed packages, in the order asked for (keyset over that order and the id). */
  async listListed(db: AppDatabase, filter: PackageListFilter): Promise<ListedPackage[]> {
    const conditions: (SQL | undefined)[] = [this.listedWhere(), eq(marketplacePackages.visibility, "PUBLIC")];

    if (filter.q) {
      const pattern = `%${escapeLike(filter.q)}%`;

      conditions.push(
        or(
          sql`${marketplacePackages.title} ilike ${pattern}`,
          sql`${marketplacePackages.summary} ilike ${pattern}`,
          sql`array_to_string(${marketplacePackages.tags}, ' ') ilike ${pattern}`,
        ),
      );
    }
    if (filter.kinds?.length) conditions.push(inArray(marketplacePackages.kind, filter.kinds as ("CONTENT" | "CAMPAIGN")[]));
    if (filter.languages?.length) conditions.push(inArray(marketplacePackages.language, [...filter.languages]));
    if (filter.editionYear?.length) {
      conditions.push(or(inArray(marketplacePackages.editionYear, filter.editionYear), isNull(marketplacePackages.editionYear)) as SQL);
    }
    if (filter.tag) {
      conditions.push(sql`exists (select 1 from unnest(${marketplacePackages.tags}) as tag where lower(tag) = lower(${filter.tag}))`);
    }

    const { key, order } = this.sortOf(filter.sort);

    if (filter.after) {
      const value = filter.after.value;
      const id = filter.after.id;

      conditions.push(
        filter.sort === "name"
          ? sql`(${key}, ${marketplacePackages.id}) > (${value}, ${id}::uuid)`
          : sql`(${key}, ${marketplacePackages.id}) < (${value}, ${id}::uuid)`,
      );
    }

    const rows = await db
      .select(this.listedColumns())
      .from(marketplacePackages)
      .innerJoin(users, eq(users.id, marketplacePackages.authorId))
      .innerJoin(marketplacePackageVersions, eq(marketplacePackageVersions.id, marketplacePackages.listedVersionId))
      .where(and(...conditions))
      .orderBy(...order)
      .limit(filter.limit);

    return rows.map((row) => ({ ...row.row, authorName: row.authorName, versionLabel: row.versionLabel, coverKey: row.coverKey }));
  }

  /** The value a package sorts by, as its cursor carries it. */
  sortValueOf(row: MarketplacePackageRow, sort: MarketplaceSort): string | number {
    if (sort === "popular") return row.adoptionCount;
    if (sort === "name") return row.title.toLowerCase();
    return (row.listedAt ?? row.createdAt).toISOString();
  }

  private sortOf(sort: MarketplaceSort): { key: SQL; order: SQL[] } {
    if (sort === "name") {
      const key = sql`lower(${marketplacePackages.title})`;

      return { key, order: [asc(key), asc(marketplacePackages.id)] };
    }
    if (sort === "updated") {
      const key = sql`to_char(${marketplacePackages.listedAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

      return { key, order: [desc(marketplacePackages.listedAt), desc(marketplacePackages.id)] };
    }
    const key = sql`${marketplacePackages.adoptionCount}`;

    return { key, order: [desc(marketplacePackages.adoptionCount), desc(marketplacePackages.id)] };
  }

  /** The author's packages, newest first. */
  async listOwn(db: AppDatabase, authorId: string): Promise<MarketplacePackageRow[]> {
    return db
      .select()
      .from(marketplacePackages)
      .where(eq(marketplacePackages.authorId, authorId))
      .orderBy(desc(marketplacePackages.createdAt), desc(marketplacePackages.id));
  }

  /** Packages that count towards the author's limit: those not withdrawn. */
  async countPublished(db: AppDatabase, authorId: string): Promise<number> {
    const [row] = await db
      .select({ value: count() })
      .from(marketplacePackages)
      .where(and(eq(marketplacePackages.authorId, authorId), isNull(marketplacePackages.withdrawnAt)));

    return row?.value ?? 0;
  }

  async createVersion(
    db: AppDatabase,
    values: typeof marketplacePackageVersions.$inferInsert,
  ): Promise<MarketplacePackageVersionRow> {
    const [row] = await db.insert(marketplacePackageVersions).values(values).returning();

    return row as MarketplacePackageVersionRow;
  }

  /** Changes a version while it is in `from` (so a decision or a build never applies twice). */
  async updateVersion(
    db: AppDatabase,
    id: string,
    from: MarketplacePackageVersionRow["status"],
    values: Partial<typeof marketplacePackageVersions.$inferInsert>,
  ): Promise<MarketplacePackageVersionRow | null> {
    const [row] = await db
      .update(marketplacePackageVersions)
      .set(values)
      .where(and(eq(marketplacePackageVersions.id, id), eq(marketplacePackageVersions.status, from)))
      .returning();

    return row ?? null;
  }

  /** The listed version of each of these packages (private ones too, for their holders' updates). */
  async listListedVersions(
    db: AppDatabase,
    packageIds: readonly string[],
  ): Promise<{ version: MarketplacePackageVersionRow; visibility: MarketplacePackageRow["visibility"] }[]> {
    if (packageIds.length === 0) return [];

    return db
      .select({ version: marketplacePackageVersions, visibility: marketplacePackages.visibility })
      .from(marketplacePackages)
      .innerJoin(users, eq(users.id, marketplacePackages.authorId))
      .innerJoin(marketplacePackageVersions, eq(marketplacePackageVersions.id, marketplacePackages.listedVersionId))
      .where(and(inArray(marketplacePackages.id, [...packageIds]), this.listedWhere()));
  }

  async findVersion(db: AppDatabase, id: string): Promise<MarketplacePackageVersionRow | null> {
    const [row] = await db.select().from(marketplacePackageVersions).where(eq(marketplacePackageVersions.id, id));

    return row ?? null;
  }

  async findOpenVersion(db: AppDatabase, packageId: string): Promise<MarketplacePackageVersionRow | null> {
    const [row] = await db
      .select()
      .from(marketplacePackageVersions)
      .where(and(eq(marketplacePackageVersions.packageId, packageId), inArray(marketplacePackageVersions.status, [...OPEN_STATUSES])));

    return row ?? null;
  }

  /** The cover of the package's newest version that has one, for a new version keeping it. */
  async findNewestCoverKey(db: AppDatabase, packageId: string): Promise<string | null> {
    const [row] = await db
      .select({ coverKey: marketplacePackageVersions.coverKey })
      .from(marketplacePackageVersions)
      .where(and(eq(marketplacePackageVersions.packageId, packageId), isNotNull(marketplacePackageVersions.coverKey)))
      .orderBy(desc(marketplacePackageVersions.submittedAt))
      .limit(1);

    return row?.coverKey ?? null;
  }

  async findLabel(db: AppDatabase, packageId: string, label: string): Promise<boolean> {
    const [row] = await db
      .select({ id: marketplacePackageVersions.id })
      .from(marketplacePackageVersions)
      .where(and(eq(marketplacePackageVersions.packageId, packageId), sql`lower(${marketplacePackageVersions.label}) = lower(${label})`));

    return Boolean(row);
  }

  /** The newest approved version of a package, but `except`. */
  async findNewestApproved(db: AppDatabase, packageId: string, except: string | null): Promise<MarketplacePackageVersionRow | null> {
    const [row] = await db
      .select()
      .from(marketplacePackageVersions)
      .where(
        and(
          eq(marketplacePackageVersions.packageId, packageId),
          eq(marketplacePackageVersions.status, "APPROVED"),
          except ? sql`${marketplacePackageVersions.id} <> ${except}` : undefined,
        ),
      )
      .orderBy(desc(marketplacePackageVersions.reviewedAt), desc(marketplacePackageVersions.submittedAt))
      .limit(1);

    return row ?? null;
  }

  /** Versions of these packages, newest first. */
  async listVersions(db: AppDatabase, packageIds: readonly string[]): Promise<MarketplacePackageVersionRow[]> {
    if (packageIds.length === 0) return [];

    return db
      .select()
      .from(marketplacePackageVersions)
      .where(inArray(marketplacePackageVersions.packageId, [...packageIds]))
      .orderBy(desc(marketplacePackageVersions.submittedAt), desc(marketplacePackageVersions.id));
  }

  /** Versions waiting for a decision, oldest first, with their package. */
  async listInReview(db: AppDatabase): Promise<{ version: MarketplacePackageVersionRow; package: MarketplacePackageRow }[]> {
    return db
      .select({ version: marketplacePackageVersions, package: marketplacePackages })
      .from(marketplacePackageVersions)
      .innerJoin(marketplacePackages, eq(marketplacePackages.id, marketplacePackageVersions.packageId))
      .where(eq(marketplacePackageVersions.status, "IN_REVIEW"))
      .orderBy(asc(marketplacePackageVersions.submittedAt));
  }

  /** Versions still being built, oldest first (a stopped worker leaves them). */
  async listBuildingBefore(db: AppDatabase, before: Date): Promise<MarketplacePackageVersionRow[]> {
    return db
      .select()
      .from(marketplacePackageVersions)
      .where(and(eq(marketplacePackageVersions.status, "BUILDING"), sql`${marketplacePackageVersions.submittedAt} < ${before}`));
  }

  /** Null when the account reported the package before. */
  async createReport(db: AppDatabase, values: typeof marketplaceReports.$inferInsert): Promise<MarketplaceReportRow | null> {
    const [row] = await db.insert(marketplaceReports).values(values).onConflictDoNothing().returning();

    return row ?? null;
  }

  async hasReported(db: AppDatabase, packageId: string, userId: string): Promise<boolean> {
    const [row] = await db
      .select({ id: marketplaceReports.id })
      .from(marketplaceReports)
      .where(and(eq(marketplaceReports.packageId, packageId), eq(marketplaceReports.reporterId, userId)));

    return Boolean(row);
  }

  /** Reports, open ones only unless `all`, oldest first, with their package's title. */
  async listReports(db: AppDatabase, all: boolean): Promise<(MarketplaceReportRow & { packageTitle: string })[]> {
    const rows = await db
      .select({ report: marketplaceReports, packageTitle: marketplacePackages.title })
      .from(marketplaceReports)
      .innerJoin(marketplacePackages, eq(marketplacePackages.id, marketplaceReports.packageId))
      .where(all ? undefined : isNull(marketplaceReports.resolvedAt))
      .orderBy(asc(marketplaceReports.createdAt));

    return rows.map((row) => ({ ...row.report, packageTitle: row.packageTitle }));
  }

  async resolveReport(db: AppDatabase, id: string, at: Date): Promise<MarketplaceReportRow | null> {
    const [row] = await db
      .update(marketplaceReports)
      .set({ resolvedAt: at })
      .where(and(eq(marketplaceReports.id, id), isNull(marketplaceReports.resolvedAt)))
      .returning();

    return row ?? null;
  }

  /** Notes that the account adopted the package; counts it once per account. */
  async recordAdoption(db: AppDatabase, values: { packageId: string; userId: string; versionId: string }): Promise<void> {
    const [row] = await db.insert(marketplaceAdoptions).values(values).onConflictDoNothing().returning();

    if (row) {
      await db
        .update(marketplacePackages)
        .set({ adoptionCount: sql`${marketplacePackages.adoptionCount} + 1` })
        .where(eq(marketplacePackages.id, values.packageId));
    }
  }

  async hasAdopted(db: AppDatabase, packageId: string, userId: string): Promise<boolean> {
    const [row] = await db
      .select({ packageId: marketplaceAdoptions.packageId })
      .from(marketplaceAdoptions)
      .where(and(eq(marketplaceAdoptions.packageId, packageId), eq(marketplaceAdoptions.userId, userId)));

    return Boolean(row);
  }
}
