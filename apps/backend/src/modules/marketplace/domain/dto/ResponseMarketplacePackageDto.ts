import { z } from "zod";

import { ContentLicenseCountSchema } from "#core/content/license";
import { isoDateTimeDto, jsonValueDto, standardListResponseDto, uuidDto } from "#core/http/dto";
import { renderSafeMarkdown } from "#core/text/safeMarkdown";
import { MarketplacePackageBaseSchema, PACKAGE_LANGUAGES } from "#src/modules/marketplace/domain/dto/BaseMarketplacePackageDto";
import type {
  MarketplacePackageRow,
  MarketplacePackageVersionRow,
  PackagePicture,
  PackageTranslations,
} from "#src/modules/marketplace/domain/entities/MarketplaceTables";
import type { ListedPackage } from "#src/modules/marketplace/domain/repository/MarketplaceRepository";
import type { CoverLink } from "#src/modules/marketplace/service/MarketplaceService";
import type { PackageSelection } from "#src/modules/import-export/index";

const base = MarketplacePackageBaseSchema.shape;

/** Something by the further languages it is translated into; a language missing shows the original. */
const byLanguage = <T extends z.ZodType>(schema: T) => z.partialRecord(z.enum(PACKAGE_LANGUAGES), schema);

/** A piece of content's names in further languages, in the order of `names` (untranslated ones as they are). */
const NamesTranslationsSchema = byLanguage(z.strictObject({ names: z.array(z.string()) }));

const ContentsSchema = z.array(
  z.strictObject({
    /** The kind, named like the export's data file. */
    file: z.string(),
    assetType: z.string(),
    count: z.number().int().min(0),
    /** Names, by name, at most 100 per kind. */
    names: z.array(z.string()),
    translations: NamesTranslationsSchema,
  }),
);

/**
 * One piece of content as the page shows it before taking it over: its values per kind (codes and
 * numbers, worded by the page), its description; game master notes and secrets stay out.
 */
const EntrySchema = z.strictObject({
  name: z.string(),
  summary: z.string().nullable(),
  facts: z.record(z.string(), jsonValueDto),
  descriptionHtml: z.string().nullable(),
  /** It holds a secret the page doesn't tell. */
  secret: z.boolean(),
  /** Name, summary and description where the content is translated; missing ones are the original's. */
  translations: byLanguage(
    z.strictObject({ name: z.string().nullable(), summary: z.string().nullable(), descriptionHtml: z.string().nullable() }),
  ),
});

/** The kinds with the first of each by name as previews (none in versions built before them). */
const DetailContentsSchema = z.array(
  z.strictObject({
    file: z.string(),
    assetType: z.string(),
    count: z.number().int().min(0),
    names: z.array(z.string()),
    translations: NamesTranslationsSchema,
    entries: z.array(EntrySchema),
  }),
);

/** What a campaign's content adds up to; null in versions built before it. */
const OverviewSchema = z
  .strictObject({
    challenge: z.strictObject({ min: z.string(), max: z.string() }).nullable(),
    levels: z.strictObject({ min: z.number().int(), max: z.number().int() }).nullable(),
    quests: z.record(z.string(), z.number().int()),
    encounters: z.number().int(),
    storylines: z.number().int(),
    acts: z.number().int(),
    scenes: z.number().int(),
    endings: z.number().int(),
  })
  .nullable();

/** A cover the browser loads by itself (signed link), valid for at least `expiresInSeconds`. */
const CoverSchema = z.strictObject({ url: z.string(), expiresInSeconds: z.number().int().min(0) }).nullable();

/** The viewer's campaigns (led or edited) that took the package over already. */
const UsedInSchema = z.array(z.strictObject({ id: uuidDto, slug: z.string(), name: z.string() }));

/** A picture of content the version holds (its cover, frozen when built), in the author's order. */
const PictureSchema = z.strictObject({
  /** The kind, named like the export's data file. */
  file: z.string(),
  name: z.string(),
  /** Its name in further languages. */
  translations: byLanguage(z.string()),
  url: z.string(),
  expiresInSeconds: z.number().int().min(0),
});

/** A package as others find it in the marketplace. */
const ResponseMarketplacePackageListItemSchema = z.strictObject({
  id: base.id,
  kind: base.kind,
  title: base.title,
  summary: base.summary,
  language: base.language,
  /** Title and summary in further languages. */
  translations: byLanguage(z.strictObject({ title: base.title, summary: base.summary })),
  tags: base.tags,
  editionYear: base.editionYear,
  adoptionCount: base.adoptionCount,
  /** Marked as official by the administrators. */
  official: z.boolean(),
  /** An official content package new campaigns may take along. */
  offeredOnCreate: z.boolean(),
  author: z.strictObject({ id: uuidDto, displayName: z.string() }),
  /** The listed version's label. */
  versionLabel: base.label,
  /** How many pieces of content the listed version holds. */
  contentCount: z.number().int().min(0),
  /** When its listed version was approved. */
  updatedAt: isoDateTimeDto,
  /** Its own cover, else the first picture of its content. */
  cover: CoverSchema,
  usedIn: UsedInSchema,
});

export const ResponseMarketplacePackageListSchema = standardListResponseDto(ResponseMarketplacePackageListItemSchema);

/** A package's page: the listing with its text and the listed version's contents. */
export const ResponseMarketplacePackageSchema = ResponseMarketplacePackageListItemSchema.extend({
  /** `PRIVATE`: an entry of the viewer's own library. */
  visibility: base.visibility,
  description: base.description,
  descriptionHtml: z.string(),
  /** Title, summary and description in further languages. */
  translations: byLanguage(z.strictObject({ title: base.title, summary: base.summary, description: base.description, descriptionHtml: z.string() })),
  pictures: z.array(PictureSchema),
  version: z.strictObject({
    id: uuidDto,
    label: base.label,
    changelog: base.changelog,
    rulesetCode: z.string().nullable(),
    editionYear: base.editionYear,
    sizeBytes: z.number().int().min(0),
    contents: DetailContentsSchema,
    overview: OverviewSchema,
    /** The licences its content is under, most used first; null in versions built before licences. */
    licenses: z.array(ContentLicenseCountSchema).nullable(),
    approvedAt: isoDateTimeDto,
  }),
  /** The approved versions, newest first, each with who published it. */
  versions: z.array(
    z.strictObject({
      id: uuidDto,
      label: base.label,
      changelog: base.changelog,
      approvedAt: isoDateTimeDto,
      publishedBy: z.string().nullable(),
    }),
  ),
  /** The viewer's own package. */
  own: z.boolean(),
  /** The viewer adopted it before (any version). */
  adopted: z.boolean(),
  /** The viewer reported it. */
  reported: z.boolean(),
});

/** One version of an own package, with how its review went. */
const OwnVersionSchema = z.strictObject({
  id: uuidDto,
  label: base.label,
  changelog: base.changelog,
  status: base.status,
  title: base.title,
  summary: base.summary,
  description: base.description,
  language: base.language,
  translations: base.translations,
  tags: base.tags,
  /** The author's licence for what states none of its own. */
  license: base.license,
  /** The content chosen for a content package. */
  assetIds: base.assetIds,
  sourceCampaignId: uuidDto.nullable(),
  editionYear: base.editionYear,
  sizeBytes: z.number().int().min(0).nullable(),
  contents: ContentsSchema.nullable(),
  cover: CoverSchema,
  /** Why building failed (`campaignGone`, `storage`, `unexpected`). */
  failure: z.string().nullable(),
  /** The reviewer's reason for a rejection or a revoked approval. */
  reviewReason: z.string().nullable(),
  submittedAt: isoDateTimeDto,
  reviewedAt: isoDateTimeDto.nullable(),
});

/** A package of the account with every version, whether others see it or not. */
export const ResponseOwnMarketplacePackageSchema = z.strictObject({
  id: base.id,
  kind: base.kind,
  /** `PRIVATE`: an entry of the author's library (no review, nobody else sees it). */
  visibility: base.visibility,
  title: base.title,
  summary: base.summary,
  language: base.language,
  sourceCampaignId: uuidDto.nullable(),
  listedVersionId: uuidDto.nullable(),
  /** It can be adopted (approved version, not locked or withdrawn); others find it only when public. */
  listed: z.boolean(),
  lockedAt: isoDateTimeDto.nullable(),
  lockReason: z.string().nullable(),
  withdrawnAt: isoDateTimeDto.nullable(),
  adoptionCount: base.adoptionCount,
  official: z.boolean(),
  /** An official content package new campaigns may take along. */
  offeredOnCreate: z.boolean(),
  /** Built from an official workbench or campaign: kept by every administrator, without review. */
  fromWorkbench: z.boolean(),
  createdAt: base.createdAt,
  versions: z.array(OwnVersionSchema),
});

export const ResponseOwnMarketplacePackageListSchema = z.strictObject({
  data: z.array(ResponseOwnMarketplacePackageSchema),
  /** Published packages that count against the plan (not withdrawn) and how many the plan allows. */
  usage: z.strictObject({ used: z.number().int().min(0), limit: z.number().int().min(0) }),
  /** The account's storage (`media.accountBytes`): everything it holds, the library's share of it, the plan's size. */
  storage: z.strictObject({
    usedBytes: z.number().int().min(0),
    libraryBytes: z.number().int().min(0),
    limitBytes: z.number().int().min(0),
  }),
});

const SelectionEntrySchema = z.strictObject({
  assetId: uuidDto,
  assetType: z.string(),
  title: z.string(),
  file: z.string(),
});

/** What a content package of the chosen content would hold. */
export const ResponseMarketplaceSelectionSchema = z.strictObject({
  /** The chosen content and everything of the campaign it names. */
  included: z.array(SelectionEntrySchema),
  /** Official content it names: the adopting campaign takes its own copy. */
  official: z.array(SelectionEntrySchema),
  /** Chosen ids that can't go along (not in the campaign, or of a kind packages don't hold). */
  refused: z.array(uuidDto),
  /** Links between content going along and content that doesn't: they stay out. */
  droppedLinks: z.number().int().min(0),
});

type ResponseMarketplacePackageListItemDto = z.infer<typeof ResponseMarketplacePackageListItemSchema>;
export type ResponseMarketplacePackageListDto = z.infer<typeof ResponseMarketplacePackageListSchema>;
export type ResponseMarketplacePackageDto = z.infer<typeof ResponseMarketplacePackageSchema>;
export type ResponseOwnMarketplacePackageDto = z.infer<typeof ResponseOwnMarketplacePackageSchema>;
export type ResponseOwnMarketplacePackageListDto = z.infer<typeof ResponseOwnMarketplacePackageListSchema>;
export type ResponseMarketplaceSelectionDto = z.infer<typeof ResponseMarketplaceSelectionSchema>;

type Language = ResponseMarketplacePackageListItemDto["language"];

type UsedIn = ResponseMarketplacePackageListItemDto["usedIn"];

type Translated<T> = Partial<Record<Language, T>>;

/** Translations as stored, keyed by the languages packages know. */
function translatedBy<T, R>(translations: Partial<Record<string, T>> | undefined, map: (translation: T) => R): Translated<R> {
  return Object.fromEntries(
    Object.entries(translations ?? {}).flatMap(([language, translation]) =>
      translation !== undefined && (PACKAGE_LANGUAGES as readonly string[]).includes(language) ? [[language, map(translation)]] : [],
    ),
  ) as Translated<R>;
}

const listTranslations = (translations: PackageTranslations) => translatedBy(translations, ({ title, summary }) => ({ title, summary }));

/** Stored contents without the asset ids the build keeps for the pictures. */
function contentsOf(contents: MarketplacePackageVersionRow["contents"]) {
  return (
    contents?.map(({ file, assetType, count, names, translations }) => ({
      file,
      assetType,
      count,
      names,
      translations: translatedBy(translations, (translation) => translation),
    })) ?? null
  );
}

const html = (markdown: string | null | undefined) => (markdown ? renderSafeMarkdown("MARKDOWN", markdown) : null);

/** Stored contents with their previews, descriptions rendered. */
function detailContentsOf(contents: MarketplacePackageVersionRow["contents"]) {
  return (contents ?? []).map(({ file, assetType, count, names, translations, entries }) => ({
    file,
    assetType,
    count,
    names,
    translations: translatedBy(translations, (translation) => translation),
    entries: (entries ?? []).map((entry) => ({
      name: entry.name,
      summary: entry.summary,
      facts: entry.facts,
      descriptionHtml: html(entry.description),
      secret: entry.secret,
      translations: translatedBy(entry.translations, (translation) => ({
        name: translation.name,
        summary: translation.summary,
        descriptionHtml: html(translation.description),
      })),
    })),
  }));
}

export function toMarketplacePackageListItem(
  row: ListedPackage,
  covers: ReadonlyMap<string, CoverLink>,
  usedIn: ReadonlyMap<string, UsedIn> = new Map(),
): ResponseMarketplacePackageListItemDto {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    summary: row.summary,
    language: row.language as Language,
    translations: listTranslations(row.translations),
    tags: row.tags,
    editionYear: row.editionYear,
    adoptionCount: row.adoptionCount,
    official: row.official,
    offeredOnCreate: row.offeredOnCreate,
    author: { id: row.authorId, displayName: row.authorName },
    versionLabel: row.versionLabel,
    updatedAt: (row.listedAt ?? row.createdAt).toISOString(),
    cover: (row.listedVersionId && covers.get(row.listedVersionId)) || null,
    contentCount: row.contentCount,
    usedIn: usedIn.get(row.id) ?? [],
  };
}

export function toMarketplacePackageResponse(
  row: ListedPackage,
  listed: MarketplacePackageVersionRow,
  approved: readonly MarketplacePackageVersionRow[],
  viewer: { own: boolean; adopted: boolean; reported: boolean },
  covers: ReadonlyMap<string, CoverLink>,
  publishers: ReadonlyMap<string, string>,
  pictures: readonly (PackagePicture & CoverLink)[],
  usedIn: ReadonlyMap<string, UsedIn>,
): ResponseMarketplacePackageDto {
  const approvedAt = (version: MarketplacePackageVersionRow) => (version.reviewedAt ?? version.submittedAt).toISOString();

  return {
    ...toMarketplacePackageListItem(row, covers, usedIn),
    pictures: pictures.map(({ file, name, translations, url, expiresInSeconds }) => ({
      file,
      name,
      translations: translatedBy(translations, (translated) => translated),
      url,
      expiresInSeconds,
    })),
    visibility: row.visibility,
    description: listed.description,
    descriptionHtml: renderSafeMarkdown("MARKDOWN", listed.description),
    translations: translatedBy(listed.translations, (translation) => ({ ...translation, descriptionHtml: renderSafeMarkdown("MARKDOWN", translation.description) })),
    version: {
      id: listed.id,
      label: listed.label,
      changelog: listed.changelog,
      rulesetCode: listed.rulesetCode,
      editionYear: listed.editionYear,
      sizeBytes: listed.sizeBytes ?? 0,
      contents: detailContentsOf(listed.contents),
      overview: listed.overview ?? null,
      licenses: listed.licenses ?? null,
      approvedAt: approvedAt(listed),
    },
    versions: approved.map((version) => ({
      id: version.id,
      label: version.label,
      changelog: version.changelog,
      approvedAt: approvedAt(version),
      publishedBy: (version.submittedBy && publishers.get(version.submittedBy)) || null,
    })),
    ...viewer,
  };
}

export function toOwnMarketplacePackageResponse(
  row: MarketplacePackageRow,
  versions: readonly MarketplacePackageVersionRow[],
  authorActive: boolean,
  covers: ReadonlyMap<string, CoverLink>,
): ResponseOwnMarketplacePackageDto {
  return {
    id: row.id,
    kind: row.kind,
    visibility: row.visibility,
    title: row.title,
    summary: row.summary,
    language: row.language as Language,
    sourceCampaignId: row.sourceCampaignId,
    listedVersionId: row.listedVersionId,
    listed: Boolean(row.listedVersionId) && !row.lockedAt && !row.withdrawnAt && authorActive,
    lockedAt: row.lockedAt?.toISOString() ?? null,
    lockReason: row.lockReason,
    withdrawnAt: row.withdrawnAt?.toISOString() ?? null,
    adoptionCount: row.adoptionCount,
    official: row.official,
    offeredOnCreate: row.offeredOnCreate,
    fromWorkbench: row.fromWorkbench,
    createdAt: row.createdAt.toISOString(),
    versions: versions.map((version) => ({
      id: version.id,
      label: version.label,
      changelog: version.changelog,
      status: version.status,
      title: version.title,
      summary: version.summary,
      description: version.description,
      language: version.language as Language,
      translations: translatedBy(version.translations, (translation) => translation),
      tags: version.tags,
      license: version.license ?? null,
      assetIds: version.assetIds,
      sourceCampaignId: version.sourceCampaignId,
      editionYear: version.editionYear,
      sizeBytes: version.sizeBytes,
      contents: contentsOf(version.contents),
      cover: covers.get(version.id) ?? null,
      failure: version.failure,
      reviewReason: version.reviewReason,
      submittedAt: version.submittedAt.toISOString(),
      reviewedAt: version.reviewedAt?.toISOString() ?? null,
    })),
  };
}

export function toMarketplaceSelectionResponse(selection: PackageSelection): ResponseMarketplaceSelectionDto {
  return selection;
}
