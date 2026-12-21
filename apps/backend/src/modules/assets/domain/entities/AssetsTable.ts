import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { baseColumns, uniqueActiveIndex } from "../../../../core/db/schemaHelpers.js";
import type { ContentLanguage } from "../../../../core/content/language.js";
import type { ContentLicense } from "../../../../core/content/license.js";
import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";
import { rulesets } from "../../../ruleset/domain/entities/RulesetTable.js";

export const ASSET_TYPES = [
  "NOTE",
  "FEATURE",
  "CLASS",
  "SUBCLASS",
  "SPECIES",
  "SPECIES_VARIANT",
  "FEAT",
  "SPELL",
  "SPELL_LIST",
  "ITEM",
  "BACKGROUND",
  "MONSTER_DEFINITION",
  "PLAYER_CHARACTER",
  "NPC",
  "FACTION",
  "MONSTER",
  "LOCATION",
  "EVENT",
  "INTERACTION",
  "ENCOUNTER",
  "QUEST",
  "STORYLINE",
  "STORYLINE_SECTION",
  "SESSION",
  "PLAYLIST",
  "SOUND",
] as const;

export const ASSET_STATUSES = ["DRAFT", "ACTIVE", "ARCHIVED"] as const;
export const ASSET_SCOPES = ["SYSTEM", "CAMPAIGN"] as const;
export const ASSET_ORIGINS = ["DEFAULT", "CUSTOM"] as const;
export const ASSET_RULESET_POLICIES = ["NEUTRAL", "RESTRICTED"] as const;

export const assetTypeEnum = pgEnum("asset_type", ASSET_TYPES);
export const assetStatusEnum = pgEnum("asset_status", ASSET_STATUSES);
export const assetScopeEnum = pgEnum("asset_scope", ASSET_SCOPES);
export const assetOriginEnum = pgEnum("asset_origin", ASSET_ORIGINS);
export const assetRulesetPolicyEnum = pgEnum("asset_ruleset_policy", ASSET_RULESET_POLICIES);

export const assetFamilies = pgTable(
  "asset_families",
  {
    ...baseColumns(),
    assetType: assetTypeEnum("asset_type").notNull(),
    code: varchar("code", { length: 100 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
  },
  (table) => [
    uniqueActiveIndex(
      "asset_families_type_code_active_unique_idx",
      [table.assetType, table.code],
      table.deletedAt,
    ),
    unique("asset_families_id_type_unique").on(table.id, table.assetType),
  ],
);

export const assets = pgTable(
  "assets",
  {
    ...baseColumns(),
    assetType: assetTypeEnum("asset_type").notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    slug: varchar("slug", { length: 220 }).notNull(),
    summary: varchar("summary", { length: 500 }),
    status: assetStatusEnum("status").notNull().default("DRAFT"),
    scope: assetScopeEnum("scope").notNull(),
    origin: assetOriginEnum("origin").notNull(),
    campaignId: uuid("campaign_id").references(() => campaigns.id, { onDelete: "restrict" }),
    assetFamilyId: uuid("asset_family_id"),
    rulesetPolicy: assetRulesetPolicyEnum("ruleset_policy").notNull().default("NEUTRAL"),
    sourceReference: jsonb("source_reference"),
    /** The licence its texts are under, travelling with every copy; null where nobody stated one. */
    license: jsonb("license").$type<ContentLicense>(),
    /** The language its texts are in, travelling with every copy; null where nobody stated one. */
    language: varchar("language", { length: 8 }).$type<ContentLanguage>(),
    /**
     * Custom rule content (classes, features, spells …) players of the campaign may see and use.
     * Global content needs no release; story content is revealed through content shares instead.
     */
    releasedToPlayers: boolean("released_to_players").notNull().default(false),
  },
  (table) => [
    foreignKey({
      name: "assets_family_type_fk",
      columns: [table.assetFamilyId, table.assetType],
      foreignColumns: [assetFamilies.id, assetFamilies.assetType],
    }).onDelete("restrict"),
    unique("assets_id_campaign_unique").on(table.id, table.campaignId),
    uniqueIndex("assets_campaign_type_slug_active_unique_idx")
      .on(table.campaignId, table.assetType, table.slug)
      .where(sql`${table.deletedAt} is null and ${table.scope} = 'CAMPAIGN'`),
    uniqueIndex("assets_system_type_slug_active_unique_idx")
      .on(table.assetType, table.slug)
      .where(sql`${table.deletedAt} is null and ${table.scope} = 'SYSTEM'`),
    index("assets_campaign_type_idx").on(table.campaignId, table.assetType),
    index("assets_scope_type_idx").on(table.scope, table.assetType),
    // Search by name: case, accents and typos don't matter (pg_trgm on the unaccented lowercase title).
    index("assets_title_search_idx").using("gin", sql`lower(immutable_unaccent(${table.title})) gin_trgm_ops`),
    index("assets_summary_search_idx").using(
      "gin",
      sql`lower(immutable_unaccent(coalesce(${table.summary}, ''))) gin_trgm_ops`,
    ),
    index("assets_family_idx").on(table.assetFamilyId),
    index("assets_campaign_released_idx")
      .on(table.campaignId)
      .where(sql`${table.releasedToPlayers} and ${table.deletedAt} is null`),
    check(
      "assets_release_scope_check",
      sql`${table.scope} = 'CAMPAIGN' or not ${table.releasedToPlayers}`,
    ),
    check(
      "assets_scope_origin_campaign_check",
      sql`(${table.scope} = 'SYSTEM' and ${table.origin} = 'DEFAULT' and ${table.campaignId} is null)
        or (${table.scope} = 'CAMPAIGN' and ${table.origin} = 'CUSTOM' and ${table.campaignId} is not null)`,
    ),
  ],
);

/**
 * The texts of content in another language than its original one (`assets.language`). Only what
 * differs is stored, everything else is the original's: values, links, status and release always,
 * texts as long as the translation holds none.
 */
export const assetTranslations = pgTable(
  "asset_translations",
  {
    ...baseColumns(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    assetId: uuid("asset_id").notNull(),
    language: varchar("language", { length: 8 }).$type<ContentLanguage>().notNull(),
    title: varchar("title", { length: 200 }),
    summary: varchar("summary", { length: 500 }),
    /** The other texts by where they lie in the content's row (`#core/content/contentTexts`). */
    texts: jsonb("texts").$type<Record<string, string>>().notNull().default(sql`'{}'::jsonb`),
  },
  (table) => [
    foreignKey({
      name: "asset_translations_asset_campaign_fk",
      columns: [table.assetId, table.campaignId],
      foreignColumns: [assets.id, assets.campaignId],
    }).onDelete("restrict"),
    uniqueActiveIndex("asset_translations_asset_language_active_unique_idx", [table.assetId, table.language], table.deletedAt),
    index("asset_translations_campaign_language_idx").on(table.campaignId, table.language),
    index("asset_translations_title_search_idx").using("gin", sql`lower(immutable_unaccent(coalesce(${table.title}, ''))) gin_trgm_ops`),
    check("asset_translations_texts_check", sql`jsonb_typeof(${table.texts}) = 'object'`),
  ],
);

export const assetRulesets = pgTable(
  "asset_rulesets",
  {
    ...baseColumns(),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => assets.id, { onDelete: "restrict" }),
    rulesetId: uuid("ruleset_id")
      .notNull()
      .references(() => rulesets.id, { onDelete: "restrict" }),
  },
  (table) => [
    uniqueActiveIndex(
      "asset_rulesets_asset_ruleset_active_unique_idx",
      [table.assetId, table.rulesetId],
      table.deletedAt,
    ),
    index("asset_rulesets_ruleset_id_idx").on(table.rulesetId),
  ],
);

/**
 * Which assets the stored content of an asset refers to (definitions, grants, bindings), one row
 * per place. Derived: the content kernel replaces the rows of an asset at the end of every action
 * that touched it, and `npm run content:reindex` builds them again from the stored content. Not
 * the truth and not tracked; `asset_links` holds the relations people set themselves.
 */
export const assetReferences = pgTable(
  "asset_references",
  {
    sourceAssetId: uuid("source_asset_id")
      .notNull()
      .references(() => assets.id, { onDelete: "cascade" }),
    /** No foreign key: archived content keeps references nobody checks any more. */
    targetAssetId: uuid("target_asset_id").notNull(),
    /** Where in the source, e.g. `supersedes.0.targetAssetId`. */
    path: varchar("path", { length: 500 }).notNull(),
    /** What kind of reference, e.g. `SUPERSEDES` or `DEFINITION`. */
    kind: varchar("kind", { length: 60 }).notNull(),
    /** Order in which the module reports its references; the first one names a usage. */
    position: integer("position").notNull(),
    /** Properties the target must not have (see `ContentTypeDefinition.properties`). */
    forbids: text("forbids").array().notNull().default(sql`'{}'::text[]`),
    /**
     * The source depends on the target's content (a subclass on its class): when the target's
     * content changes, the source is verified again at the end of the action.
     */
    dependent: boolean("dependent").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ name: "asset_references_pk", columns: [table.sourceAssetId, table.path] }),
    index("asset_references_target_idx").on(table.targetAssetId),
  ],
);
