import { and, asc, count, desc, eq, inArray, isNotNull, isNull, or, type SQL, sql } from "drizzle-orm";

import type { ContentLicense } from "#core/content/license";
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
  type PackagePicture,
  type PackageTranslations,
} from "#src/modules/marketplace/domain/entities/MarketplaceTables";
import { users } from "#src/modules/users/domain/entities/UsersTable";

export type ListedPackage = MarketplacePackageRow & {
  /** The listed version's texts in further languages. */
  translations: PackageTranslations;
  authorName: string;
  versionLabel: string;
  coverKey: string | null;
  /** The first picture of the listed version's content: its cover when it has none of its own. */
  firstPicture: PackagePicture | null;
  /** How many pieces of content the listed version holds. */
  contentCount: number;
};

type PackageListFilter = {
  q?: string | undefined;
  kinds?: readonly string[] | undefined;
  languages?: readonly string[] | undefined;
  editionYear?: number[] | undefined;
  tag?: string | undefined;
  official?: boolean | undefined;
  offered?: boolean | undefined;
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
      translations: marketplacePackageVersions.translations,
      coverKey: marketplacePackageVersions.coverKey,
      firstPicture: sql<PackagePicture | null>`${marketplacePackageVersions.pictures} -> 0`,
      contentCount: sql<number>`coalesce((select sum((part ->> 'count')::int) from jsonb_array_elements(coalesce(${marketplacePackageVersions.contents}, '[]'::jsonb)) part), 0)::int`,
    };
  }

  /** Display names of accounts (who submitted versions), by id. */
  async listDisplayNames(db: AppDatabase, ids: readonly string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const rows = await db.select({ id: users.id, name: users.displayName }).from(users).where(inArray(users.id, [...new Set(ids)]));

    return new Map(rows.map((row) => [row.id, row.name]));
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

    return row ? this.toListed(row) : null;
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
          sql`exists (select 1 from jsonb_each(${marketplacePackageVersions.translations}) as translated where translated.value ->> 'title' ilike ${pattern} or translated.value ->> 'summary' ilike ${pattern})`,
        ),
      );
    }
    if (filter.kinds?.length) conditions.push(inArray(marketplacePackages.kind, filter.kinds as ("CONTENT" | "CAMPAIGN")[]));
    if (filter.languages?.length) {
      const languages = sql.join(
        filter.languages.map((language) => sql`${language}`),
        sql`, `,
      );

      conditions.push(
        or(
          inArray(marketplacePackages.language, [...filter.languages]),
          sql`jsonb_exists_any(${marketplacePackageVersions.translations}, array[${languages}]::text[])`,
        ),
      );
    }
    if (filter.editionYear?.length) {
      conditions.push(or(inArray(marketplacePackages.editionYear, filter.editionYear), isNull(marketplacePackages.editionYear)) as SQL);
    }
    if (filter.official) conditions.push(eq(marketplacePackages.official, true));
    if (filter.offered) {
      conditions.push(eq(marketplacePackages.offeredOnCreate, true), eq(marketplacePackages.official, true), eq(marketplacePackages.kind, "CONTENT"));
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

    return rows.map((row) => this.toListed(row));
  }

  private toListed({ row, ...listing }: { row: MarketplacePackageRow } & Omit<ListedPackage, keyof MarketplacePackageRow>): ListedPackage {
    return { ...row, ...listing };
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
  /** The author's packages; for administrators also every package of an official workbench. */
  async listOwn(db: AppDatabase, authorId: string, withWorkbenches = false): Promise<MarketplacePackageRow[]> {
    return db
      .select()
      .from(marketplacePackages)
      .where(
        withWorkbenches
          ? or(eq(marketplacePackages.authorId, authorId), eq(marketplacePackages.fromWorkbench, true))
          : eq(marketplacePackages.authorId, authorId),
      )
      .orderBy(desc(marketplacePackages.createdAt), desc(marketplacePackages.id));
  }

  /**
   * Packages that count towards the author's limit: published ones (library entries count towards
   * the account's storage instead), not withdrawn, official ones left out.
   */
  async countPublished(db: AppDatabase, authorId: string): Promise<number> {
    const [row] = await db
      .select({ value: count() })
      .from(marketplacePackages)
      .where(
        and(
          eq(marketplacePackages.authorId, authorId),
          eq(marketplacePackages.visibility, "PUBLIC"),
          isNull(marketplacePackages.withdrawnAt),
          eq(marketplacePackages.official, false),
        ),
      );

    return row?.value ?? 0;
  }

  /** The bytes of every built version of the author's library entries (their share of the account's storage). */
  async sumLibraryBytes(db: AppDatabase, authorId: string): Promise<number> {
    const [row] = await db
      .select({ total: sql<string>`coalesce(sum(${marketplacePackageVersions.sizeBytes}), 0)::text` })
      .from(marketplacePackageVersions)
      .innerJoin(marketplacePackages, eq(marketplacePackages.id, marketplacePackageVersions.packageId))
      .where(
        and(
          eq(marketplacePackages.authorId, authorId),
          eq(marketplacePackages.visibility, "PRIVATE"),
          isNull(marketplacePackages.withdrawnAt),
        ),
      );

    return Number(row?.total ?? 0);
  }

  /** Deletes a package for good; its versions, reports and adoptions go with it (foreign keys). */
  async deletePackage(db: AppDatabase, id: string): Promise<void> {
    await db.delete(marketplacePackages).where(eq(marketplacePackages.id, id));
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
  ): Promise<
    { version: MarketplacePackageVersionRow; visibility: MarketplacePackageRow["visibility"]; official: boolean }[]
  > {
    if (packageIds.length === 0) return [];

    return db
      .select({ version: marketplacePackageVersions, visibility: marketplacePackages.visibility, official: marketplacePackages.official })
      .from(marketplacePackages)
      .innerJoin(users, eq(users.id, marketplacePackages.authorId))
      .innerJoin(marketplacePackageVersions, eq(marketplacePackageVersions.id, marketplacePackages.listedVersionId))
      .where(and(inArray(marketplacePackages.id, [...packageIds]), this.listedWhere()));
  }

  /**
   * Of these packages, the listed official content packages offered to new campaigns that fit an
   * edition (neutral ones fit every edition), with the version others see.
   */
  async listOffered(
    db: AppDatabase,
    ids: readonly string[],
    editionYear: number,
  ): Promise<{ row: MarketplacePackageRow; version: MarketplacePackageVersionRow }[]> {
    if (ids.length === 0) return [];
    return db
      .select({ row: marketplacePackages, version: marketplacePackageVersions })
      .from(marketplacePackages)
      .innerJoin(users, eq(users.id, marketplacePackages.authorId))
      .innerJoin(marketplacePackageVersions, eq(marketplacePackageVersions.id, marketplacePackages.listedVersionId))
      .where(
        and(
          inArray(marketplacePackages.id, [...ids]),
          this.listedWhere(),
          eq(marketplacePackages.visibility, "PUBLIC"),
          eq(marketplacePackages.kind, "CONTENT"),
          eq(marketplacePackages.official, true),
          eq(marketplacePackages.offeredOnCreate, true),
          or(eq(marketplacePackages.editionYear, editionYear), isNull(marketplacePackages.editionYear)),
        ),
      );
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

  /** The licence the author chose for the newest version that states one. */
  async findNewestLicense(db: AppDatabase, packageId: string): Promise<ContentLicense | null> {
    const [row] = await db
      .select({ license: marketplacePackageVersions.license })
      .from(marketplacePackageVersions)
      .where(and(eq(marketplacePackageVersions.packageId, packageId), isNotNull(marketplacePackageVersions.license)))
      .orderBy(desc(marketplacePackageVersions.submittedAt))
      .limit(1);

    return row?.license ?? null;
  }

  /** The translations of the package's newest version. */
  async findNewestTranslations(db: AppDatabase, packageId: string): Promise<PackageTranslations> {
    const [row] = await db
      .select({ translations: marketplacePackageVersions.translations })
      .from(marketplacePackageVersions)
      .where(eq(marketplacePackageVersions.packageId, packageId))
      .orderBy(desc(marketplacePackageVersions.submittedAt))
      .limit(1);

    return row?.translations ?? {};
  }

  /**
   * The official content packages kept from a workbench or the official library, not withdrawn,
   * each with its newest version, oldest first.
   */
  async listOfficialOf(db: AppDatabase, campaignId: string): Promise<{ package: MarketplacePackageRow; newest: MarketplacePackageVersionRow }[]> {
    const rows = await db
      .select()
      .from(marketplacePackages)
      .where(
        and(
          eq(marketplacePackages.sourceCampaignId, campaignId),
          eq(marketplacePackages.fromWorkbench, true),
          eq(marketplacePackages.kind, "CONTENT"),
          isNull(marketplacePackages.withdrawnAt),
        ),
      )
      .orderBy(asc(marketplacePackages.createdAt), asc(marketplacePackages.id));
    const newest = new Map<string, MarketplacePackageVersionRow>();

    for (const version of await this.listVersions(db, rows.map((row) => row.id))) {
      const known = newest.get(version.packageId);
      if (!known || known.submittedAt < version.submittedAt) newest.set(version.packageId, version);
    }
    return rows.flatMap((row) => {
      const version = newest.get(row.id);
      return version ? [{ package: row, newest: version }] : [];
    });
  }

  async findLabel(db: AppDatabase, packageId: string, label: string): Promise<boolean> {
    const [row] = await db
      .select({ id: marketplacePackageVersions.id })
      .from(marketplacePackageVersions)
      .where(and(eq(marketplacePackageVersions.packageId, packageId), sql`lower(${marketplacePackageVersions.label}) = lower(${label})`));

    return Boolean(row);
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

  async findReport(db: AppDatabase, reportId: string): Promise<MarketplaceReportRow | null> {
    const [row] = await db.select().from(marketplaceReports).where(eq(marketplaceReports.id, reportId));

    return row ?? null;
  }

  /**
   * Deletes decided reports past their retention: one year after a decision without a measure
   * (older ones without a decision count so), to the end of the third year after one with a measure.
   */
  async deleteExpiredReports(db: AppDatabase, now: Date): Promise<number> {
    const deleted = await db
      .delete(marketplaceReports)
      .where(
        and(
          isNotNull(marketplaceReports.resolvedAt),
          sql`case when ${marketplaceReports.decision} = 'ACTION_TAKEN'
            then date_trunc('year', ${marketplaceReports.resolvedAt} at time zone 'Europe/Berlin') + interval '4 years' <= ${now} at time zone 'Europe/Berlin'
            else ${marketplaceReports.resolvedAt} + interval '1 year' <= ${now} end`,
        ),
      )
      .returning({ id: marketplaceReports.id });

    return deleted.length;
  }

  async hasReported(db: AppDatabase, packageId: string, userId: string): Promise<boolean> {
    const [row] = await db
      .select({ id: marketplaceReports.id })
      .from(marketplaceReports)
      .where(and(eq(marketplaceReports.packageId, packageId), eq(marketplaceReports.reporterId, userId)));

    return Boolean(row);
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
