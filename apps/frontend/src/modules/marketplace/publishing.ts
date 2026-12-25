import { type LicenseCode, needsAttribution } from "@/core/content/license";
import type { Campaign } from "@/core/campaign/campaign";
import type { SearchAssetType } from "@/core/search/useSearch";

import type { OwnPackage, PackageKind, PackageLanguage, SubmitPackageBody } from "./api";

/** The kinds of content a content package may hold (the backend's `PACKAGE_CONTENT_FILES`). */
export const PACKAGE_ASSET_TYPES: readonly SearchAssetType[] = [
  "LOCATION",
  "NPC",
  "FACTION",
  "MONSTER",
  "QUEST",
  "ENCOUNTER",
  "PLAYLIST",
  "SOUND",
  "ITEM",
  "SPELL",
  "SPELL_LIST",
  "FEAT",
  "BACKGROUND",
  "CLASS",
  "SUBCLASS",
  "SPECIES",
  "SPECIES_VARIANT",
  "FEATURE",
];

export const PUBLISH_STEPS = ["contents", "details", "review"] as const;
export type PublishStep = (typeof PUBLISH_STEPS)[number];

/** `keep`: a new version keeps the cover of the one before; `none`: no cover; else a picture of the campaign. */
export type CoverChoice = "keep" | "none" | string;

/** Title, summary and page text of a package in a further language. */
export type PublishTranslation = { title: string; summary: string; description: string };

export type PublishForm = {
  campaignId: string;
  kind: PackageKind;
  assetIds: string[];
  title: string;
  summary: string;
  description: string;
  language: PackageLanguage;
  /** The texts in further languages; the package is found under each of them. */
  translations: Partial<Record<PackageLanguage, PublishTranslation>>;
  /** Comma separated, as typed. */
  tags: string;
  label: string;
  changelog: string;
  cover: CoverChoice;
  /** The author's licence for their own part, left open by a new public package until chosen. */
  license: LicenseCode | "";
  attribution: string;
  /** Content whose pictures come first on the package's page, in this order; empty: by kind and name. */
  pictures: string[];
  /** The author confirmed holding the rights and keeping to the terms of use (needed to publish, asked anew each time). */
  rightsConfirmed: boolean;
};

/** A field of a translation, as errors and `FormField`s name it (`translations.en.title`). */
type TranslationField = `translations.${PackageLanguage}.${keyof PublishTranslation}`;
type PublishField = keyof PublishForm | TranslationField;

export type PublishErrors = Partial<Record<PublishField, string>>;

/** Error keys of the checks, the same limits as the API's. */
export type PublishProblem =
  | "rightsMissing"
  | "campaignMissing"
  | "contentMissing"
  | "titleMissing"
  | "titleTooLong"
  | "summaryMissing"
  | "summaryTooLong"
  | "descriptionTooLong"
  | "tagsTooMany"
  | "tagTooLong"
  | "labelMissing"
  | "labelTooLong"
  | "changelogTooLong"
  | "licenseMissing"
  | "attributionMissing";

export function blankForm(language: PackageLanguage): PublishForm {
  return {
    campaignId: "",
    kind: "CONTENT",
    assetIds: [],
    title: "",
    summary: "",
    description: "",
    language,
    translations: {},
    tags: "",
    label: "1.0",
    changelog: "",
    cover: "none",
    license: "",
    attribution: "",
    pictures: [],
    rightsConfirmed: false,
  };
}

const TITLE_MAX = 120;
const SUMMARY_MAX = 200;

/** Cut at a word so it fits, with an ellipsis. */
function shortened(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(" ");

  return `${cut.slice(0, space > 0 ? space : max - 1).replace(/[\s.,;:–-]+$/, "")}…`;
}

/**
 * Title and short description a new package takes from its campaign: the name and the description
 * as plain text, cut to the limits. Libraries and workbenches have no texts of their own.
 */
export function textsOfCampaign(campaign: Pick<Campaign, "kind" | "name" | "descriptionHtml">): Pick<PublishForm, "title" | "summary"> {
  if (campaign.kind === "LIBRARY" || campaign.kind === "WORKBENCH") return { title: "", summary: "" };
  const blocks = new DOMParser().parseFromString(campaign.descriptionHtml ?? "", "text/html").body.children;
  const description = [...blocks].map((block) => block.textContent ?? "").join(" ").replace(/\s+/g, " ").trim();

  return { title: shortened(campaign.name, TITLE_MAX), summary: shortened(description, SUMMARY_MAX) };
}

/** A new package published from an entry of the library: its newest version's content and texts, as version 1.0. */
export function formFromLibrary(entry: OwnPackage): PublishForm {
  return { ...formForNewVersion(entry), label: "1.0", changelog: "", cover: "none" };
}

/** A new version of an own package starts from its newest version, with the next label. */
export function formForNewVersion(entry: OwnPackage): PublishForm {
  const newest = entry.versions[0];

  return {
    campaignId: newest?.sourceCampaignId ?? entry.sourceCampaignId ?? "",
    kind: entry.kind,
    assetIds: [...(newest?.assetIds ?? [])],
    title: newest?.title ?? entry.title,
    summary: newest?.summary ?? entry.summary,
    description: newest?.description ?? "",
    language: newest?.language ?? entry.language,
    translations: Object.fromEntries(
      Object.entries(newest?.translations ?? {}).flatMap(([code, translation]) =>
        translation ? [[code, { title: translation.title, summary: translation.summary, description: translation.description }]] : [],
      ),
    ),
    tags: (newest?.tags ?? []).join(", "),
    label: nextLabel(entry.versions.map((version) => version.label)),
    changelog: "",
    cover: entry.versions.some((version) => version.cover) ? "keep" : "none",
    license: newest?.license?.code ?? "",
    attribution: newest?.license?.attribution ?? "",
    pictures: [],
    rightsConfirmed: false,
  };
}

/** An own package holding what is being published: how much of the chosen content, and whether its next version has to wait. */
export type PublishedBefore = { entry: OwnPackage; shared: number; pending: boolean };

/** Own packages of the same shelf (marketplace or library) whose newest version holds the campaign or chosen content, most in common first. */
export function publishedBefore(packages: readonly OwnPackage[], form: PublishForm, library: boolean): PublishedBefore[] {
  if (!form.campaignId) return [];
  const chosen = new Set(form.assetIds);

  return packages
    .filter((entry) => entry.kind === form.kind && (entry.visibility === "PRIVATE") === library)
    .filter((entry) => (entry.versions[0]?.sourceCampaignId ?? entry.sourceCampaignId) === form.campaignId)
    .map((entry) => ({
      entry,
      shared: (entry.versions[0]?.assetIds ?? []).filter((assetId) => chosen.has(assetId)).length,
      pending: entry.versions.some((version) => version.status === "BUILDING" || version.status === "IN_REVIEW"),
    }))
    .filter((match) => form.kind === "CAMPAIGN" || match.shared > 0)
    .sort((first, second) => second.shared - first.shared);
}

/** A package begun as a new one goes on as a new version of `entry`: its content with the chosen added, its texts unless the author wrote some (`filledIn`: what the campaign had filled in). */
export function formAsNewVersion(entry: OwnPackage, form: PublishForm, filledIn: Pick<PublishForm, "title" | "summary">): PublishForm {
  const version = formForNewVersion(entry);

  return {
    ...version,
    assetIds: [...new Set([...version.assetIds, ...form.assetIds])],
    title: form.title.trim() && form.title !== filledIn.title ? form.title : version.title,
    summary: form.summary.trim() && form.summary !== filledIn.summary ? form.summary : version.summary,
    description: form.description.trim() ? form.description : version.description,
    translations: Object.keys(form.translations).length > 0 ? form.translations : version.translations,
  };
}

/** The next free label: the last number of the newest one raised (`1.0` → `1.1`), else `<label>-2`. */
function nextLabel(labels: readonly string[]): string {
  const taken = new Set(labels.map((label) => label.toLowerCase()));
  const newest = labels[0] ?? "1.0";
  const match = /^(.*?)(\d+)$/.exec(newest);
  let candidate = match ? `${match[1]}${Number(match[2]) + 1}` : `${newest}-2`;

  while (taken.has(candidate.toLowerCase())) {
    const again = /^(.*?)(\d+)$/.exec(candidate);
    candidate = again ? `${again[1]}${Number(again[2]) + 1}` : `${candidate}-2`;
  }
  return candidate.slice(0, 20);
}

export function tagsOf(text: string): string[] {
  return [...new Set(text.split(",").map((tag) => tag.trim()).filter(Boolean))];
}

/** The translations the package keeps: those into another language than its own. */
export function translationsOf(form: Pick<PublishForm, "language" | "translations">): [PackageLanguage, PublishTranslation][] {
  return (Object.entries(form.translations) as [PackageLanguage, PublishTranslation | undefined][]).flatMap(([code, translation]) =>
    translation && code !== form.language ? [[code, translation]] : [],
  );
}

/** What is wrong in the fields of a step, as error keys; an entry of the library (`library`) needs no licence. */
export function checkStep(step: PublishStep, form: PublishForm, newVersion: boolean, library = false): Partial<Record<PublishField, PublishProblem>> {
  const problems: Partial<Record<PublishField, PublishProblem>> = {};

  if (step === "contents" || step === "review") {
    if (!form.campaignId) problems.campaignId = "campaignMissing";
    if (form.kind === "CONTENT" && form.assetIds.length === 0) problems.assetIds = "contentMissing";
  }
  if (step === "details" || step === "review") {
    const title = form.title.trim();
    const summary = form.summary.trim();
    const label = form.label.trim();
    const tags = tagsOf(form.tags);

    if (!title) problems.title = "titleMissing";
    else if (title.length > TITLE_MAX) problems.title = "titleTooLong";
    if (!summary) problems.summary = "summaryMissing";
    else if (summary.length > SUMMARY_MAX) problems.summary = "summaryTooLong";
    if (form.description.length > 20000) problems.description = "descriptionTooLong";
    for (const [code, translation] of library ? [] : translationsOf(form)) {
      const translatedTitle = translation.title.trim();
      const translatedSummary = translation.summary.trim();

      if (!translatedTitle) problems[`translations.${code}.title`] = "titleMissing";
      else if (translatedTitle.length > TITLE_MAX) problems[`translations.${code}.title`] = "titleTooLong";
      if (!translatedSummary) problems[`translations.${code}.summary`] = "summaryMissing";
      else if (translatedSummary.length > SUMMARY_MAX) problems[`translations.${code}.summary`] = "summaryTooLong";
      if (translation.description.length > 20000) problems[`translations.${code}.description`] = "descriptionTooLong";
    }
    if (tags.length > 10) problems.tags = "tagsTooMany";
    else if (tags.some((tag) => tag.length > 40)) problems.tags = "tagTooLong";
    if (!label) problems.label = "labelMissing";
    else if (label.length > 20) problems.label = "labelTooLong";
    if (newVersion && form.changelog.trim().length > 4000) problems.changelog = "changelogTooLong";
    if (!library && !form.license) problems.license = "licenseMissing";
    if (!library && form.license && needsAttribution(form.license) && !form.attribution.trim()) problems.attribution = "attributionMissing";
  }
  if (step === "review" && !library && !form.rightsConfirmed) problems.rightsConfirmed = "rightsMissing";
  return problems;
}

/**
 * The request: a campaign package names no content; `keep` leaves the cover out, so the version
 * before's stays. A new entry of the library (`library`) is a private package.
 */
export function bodyOf(form: PublishForm, packageId: string | null, library = false): SubmitPackageBody {
  const changelog = form.changelog.trim();

  return {
    kind: form.kind,
    title: form.title.trim(),
    summary: form.summary.trim(),
    description: form.description,
    language: form.language,
    ...(library
      ? {}
      : {
          translations: Object.fromEntries(
            translationsOf(form).map(([code, translation]) => [
              code,
              { title: translation.title.trim(), summary: translation.summary.trim(), description: translation.description },
            ]),
          ),
        }),
    tags: tagsOf(form.tags),
    label: form.label.trim(),
    assetIds: form.kind === "CONTENT" ? form.assetIds : [],
    ...(packageId ? { packageId } : library ? { visibility: "PRIVATE" as const } : {}),
    ...(library || !form.license ? {} : { license: { code: form.license, attribution: form.attribution.trim() || null } }),
    ...(!library && form.rightsConfirmed ? { rightsConfirmed: true as const } : {}),
    ...(packageId && changelog ? { changelog } : {}),
    ...(form.cover === "keep" ? {} : { coverMediaId: form.cover === "none" ? null : form.cover }),
    ...(form.kind === "CONTENT" && form.pictures.length ? { pictureAssetIds: form.pictures } : {}),
  };
}
