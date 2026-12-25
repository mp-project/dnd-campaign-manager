import { api, type ApiData, unwrap } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";
import type { ContentLanguage } from "@/core/content/language";
import type { ContentLicense } from "@/core/content/license";
import { logger } from "@/core/log";

/** An export of the campaign: under way, ready to download (for a week) or failed. */
export type CampaignExport = ApiData<"listCampaignExports">["data"][number];

/** What an export would hold now: records per data file, media files and their size. */
export type CampaignExportPreview = ApiData<"previewCampaignExport">;

/** The exports under way, failed or still downloadable, newest first (game master and editors). */
export async function listCampaignExports(campaignId: string): Promise<CampaignExport[]> {
  return (await unwrap(api.GET("/api/v1/campaigns/{campaignId}/exports", { params: { path: { campaignId } } }))).data;
}

export function previewCampaignExport(campaignId: string): Promise<CampaignExportPreview> {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/exports/preview", { params: { path: { campaignId } } }));
}

/** Asks for an export; the worker builds it. Another one under way is 409 `exportRunning`. */
export function createCampaignExport(campaignId: string, includeMedia: boolean): Promise<CampaignExport> {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/exports", { params: { path: { campaignId } }, body: { includeMedia } }),
  );
}

/** Deletes a finished or failed export with its file; one under way is 409 `exportRunning`. */
export async function deleteCampaignExport(campaignId: string, exportId: string): Promise<void> {
  await unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/exports/{exportId}", { params: { path: { campaignId, exportId } } }),
  );
}

/**
 * Downloads a finished export: through its signed storage link where storage gives one, else the
 * file through the API with the reader's token.
 */
export async function downloadCampaignExport(campaignId: string, row: Pick<CampaignExport, "id" | "fileName">): Promise<void> {
  const params = { path: { campaignId, exportId: row.id } };
  const link = await unwrap(api.GET("/api/v1/campaigns/{campaignId}/exports/{exportId}/link", { params }));

  if (link.url) {
    save(link.url, row.fileName);
    return;
  }

  const blob = await unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/exports/{exportId}/file", { params, parseAs: "blob" }) as Promise<{
      data?: Blob;
      error?: unknown;
      response: Response;
    }>,
  );
  const url = URL.createObjectURL(blob);

  save(url, row.fileName);
  // Firefox and Safari read the address only after the click returned: it goes a moment later.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function save(url: string, fileName: string): void {
  const link = document.createElement("a");

  link.href = url;
  link.download = fileName;
  link.click();
}

/** An import of one kind of content: uploading, checked (with a preview), written or failed. */
export type CampaignImport = ApiData<"getCampaignImport">;
export type ImportPreviewEntry = NonNullable<CampaignImport["preview"]>["entries"][number];
export type ImportResultEntry = NonNullable<CampaignImport["result"]>["entries"][number];
export type ImportStrategy = NonNullable<CampaignImport["options"]>["strategy"];
/** What a dataset into official content does (check) or did (write). */
export type DatasetSummary = NonNullable<NonNullable<CampaignImport["preview"]>["dataset"]>;
export type ImportEntryAction = NonNullable<CampaignImport["options"]>["actions"][string];

/** The campaign's imports of the last week, newest first. */
export async function listCampaignImports(campaignId: string): Promise<CampaignImport[]> {
  return (await unwrap(api.GET("/api/v1/campaigns/{campaignId}/imports", { params: { path: { campaignId } } }))).data;
}

export function getCampaignImport(campaignId: string, importId: string): Promise<CampaignImport> {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/imports/{importId}", { params: { path: { campaignId, importId } } }));
}

/**
 * Uploads a file for an import of one kind: announce (kind, type and size are checked before any
 * byte is sent), the parts in the announced size, then complete; the worker checks it. A failure
 * drops the import again and is thrown as it came.
 */
export async function uploadCampaignImport(
  campaignId: string,
  contentType: string,
  file: File,
  onProgress?: (sentBytes: number, totalBytes: number) => void,
): Promise<CampaignImport> {
  const mimeType = file.type === "application/json" || file.name.toLowerCase().endsWith(".json") ? "application/json" : "application/zip";
  const created = await unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/imports", {
      params: { path: { campaignId } },
      body: { contentType, fileName: file.name, mimeType, sizeBytes: file.size },
    }),
  );

  try {
    const parts = Math.max(1, Math.ceil(file.size / created.partSizeBytes));

    for (let part = 1; part <= parts; part += 1) {
      const start = (part - 1) * created.partSizeBytes;
      const end = Math.min(start + created.partSizeBytes, file.size);

      await unwrap(
        api.PUT("/api/v1/campaigns/{campaignId}/imports/{importId}/parts/{partNumber}", {
          params: { path: { campaignId, importId: created.id, partNumber: part } },
          // The route takes the bytes as they are; the document describes no body for it.
          body: file.slice(start, end) as never,
          bodySerializer: (body: unknown) => body as Blob,
          headers: { "Content-Type": "application/octet-stream" },
        }),
      );
      onProgress?.(end, file.size);
    }
    return await unwrap(
      api.POST("/api/v1/campaigns/{campaignId}/imports/{importId}/complete", { params: { path: { campaignId, importId: created.id } } }),
    );
  } catch (error) {
    // Best effort: an import left open is dropped after a day; the original failure is what counts.
    await deleteCampaignImport(campaignId, created.id).catch((deleteError: unknown) => {
      logger.warn("import.uploadAbortFailed", { error: deleteError });
    });
    throw error;
  }
}

/** Writes a checked import: a strategy for duplicates and a choice per entry. */
export function confirmCampaignImport(
  campaignId: string,
  importId: string,
  options: { strategy: ImportStrategy; actions: Record<string, ImportEntryAction> },
): Promise<CampaignImport> {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/imports/{importId}/confirm", {
      params: { path: { campaignId, importId } },
      body: options,
    }),
  );
}

/** Drops an import that isn't being checked or written (409 `importRunning` then). */
export async function deleteCampaignImport(campaignId: string, importId: string): Promise<void> {
  await unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/imports/{importId}", { params: { path: { campaignId, importId } } }),
  );
}

/** An import of a whole campaign into a new one of the account: checked, being built, done or failed. */
export type OwnCampaignImport = ApiData<"getOwnCampaignImport">;

/** The account's imports of whole campaigns of the last week, newest first. */
export async function listOwnCampaignImports(): Promise<OwnCampaignImport[]> {
  return (await unwrap(api.GET("/api/v1/me/campaign-imports"))).data;
}

export function getOwnCampaignImport(importId: string): Promise<OwnCampaignImport> {
  return unwrap(api.GET("/api/v1/me/campaign-imports/{importId}", { params: { path: { importId } } }));
}

/**
 * Uploads an export's ZIP to build a new campaign from: announce, the parts, complete; the worker
 * checks what it holds. A failure drops the import again and is thrown as it came.
 */
export async function uploadOwnCampaignImport(file: File, onProgress?: (sentBytes: number, totalBytes: number) => void): Promise<OwnCampaignImport> {
  const created = await unwrap(
    api.POST("/api/v1/me/campaign-imports", { body: { fileName: file.name, mimeType: "application/zip", sizeBytes: file.size } }),
  );

  try {
    const parts = Math.max(1, Math.ceil(file.size / created.partSizeBytes));

    for (let part = 1; part <= parts; part += 1) {
      const start = (part - 1) * created.partSizeBytes;
      const end = Math.min(start + created.partSizeBytes, file.size);

      await unwrap(
        api.PUT("/api/v1/me/campaign-imports/{importId}/parts/{partNumber}", {
          params: { path: { importId: created.id, partNumber: part } },
          // The route takes the bytes as they are; the document describes no body for it.
          body: file.slice(start, end) as never,
          bodySerializer: (body: unknown) => body as Blob,
          headers: { "Content-Type": "application/octet-stream" },
        }),
      );
      onProgress?.(end, file.size);
    }
    return await unwrap(api.POST("/api/v1/me/campaign-imports/{importId}/complete", { params: { path: { importId: created.id } } }));
  } catch (error) {
    // Best effort: an import left open is dropped after a day; the original failure is what counts.
    await deleteOwnCampaignImport(created.id).catch((deleteError: unknown) => {
      logger.warn("import.uploadAbortFailed", { error: deleteError });
    });
    throw error;
  }
}

/** Goes on with a paused import from where its write stopped. */
export function resumeCampaignImport(campaignId: string, importId: string): Promise<CampaignImport> {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/imports/{importId}/resume", { params: { path: { campaignId, importId } } }));
}

/** Goes on building the campaign of a paused import from where it stopped. */
export function resumeOwnCampaignImport(importId: string): Promise<OwnCampaignImport> {
  return unwrap(api.POST("/api/v1/me/campaign-imports/{importId}/resume", { params: { path: { importId } } }));
}

/** Creates the campaign (read-only while it is built) and hands the checked file to the worker. */
export function confirmOwnCampaignImport(importId: string, body: { name: string; rulesetId: string }): Promise<OwnCampaignImport> {
  return unwrap(api.POST("/api/v1/me/campaign-imports/{importId}/confirm", { params: { path: { importId } }, body }));
}

/** Drops an import of a whole campaign that isn't being checked or built. */
export async function deleteOwnCampaignImport(importId: string): Promise<void> {
  await unwrap(api.DELETE("/api/v1/me/campaign-imports/{importId}", { params: { path: { importId } } }));
}

export type ContentInstall = ApiData<"listContentUpdates">["data"][number];

/** The packages the campaign took over (official per ruleset, marketplace per package) with the version held and the newest. */
export async function listContentUpdates(campaignId: string): Promise<ContentInstall[]> {
  return (await unwrap(api.GET("/api/v1/campaigns/{campaignId}/content-updates", { params: { path: { campaignId } } }))).data;
}

/** Starts the import of an install's newest version; it is checked like a file and confirmed in the drawer. */
export function startContentUpdate(campaignId: string, installId: string): Promise<CampaignImport> {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/content-updates/{installId}", { params: { path: { campaignId, installId } } }));
}

/** Starts taking over the newest official version of the campaign's ruleset (a campaign created without it); checked and confirmed in the drawer. */
/** Kinds of a ruleset's official content a campaign can take over on their own. */
export type OfficialContentKind = NonNullable<
  NonNullable<NonNullable<operations["startOfficialContent"]["requestBody"]>["content"]["application/json"]>["kind"]
>;

/** Takes the official content over: all of it, one kind, or chosen pieces (official ids), each with what it names. */
export function startOfficialContent(campaignId: string, choice: { kind?: OfficialContentKind; assetIds?: string[] } = {}): Promise<CampaignImport> {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/official-content", { params: { path: { campaignId } }, body: choice }));
}


/** One kind of the official content by name, with whether the campaign holds a copy already. */
export function listOfficialEntries(campaignId: string, kind: OfficialContentKind) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/official-content", { params: { path: { campaignId }, query: { kind } } }));
}

export type ContentOrigin = ApiData<"listContentOrigins">["data"][number];

/** Where readable content came from (at most 100 ids); content of the campaign's own has no entry. */
export async function listContentOrigins(campaignId: string, assetIds: string[]): Promise<ContentOrigin[]> {
  return (await unwrap(api.POST("/api/v1/campaigns/{campaignId}/content-origins", { params: { path: { campaignId } }, body: { assetIds } }))).data;
}

/** The licence and language stated for a piece of content (`null`: none) and whether the reader may state them. */
export type ContentLicenseStatement = ApiData<"getAssetLicense">;

/** States the licence, `null` takes it back; `expectedVersion` is the asset's (412 once it changed). */
export function updateContentLicense(
  campaignId: string,
  assetId: string,
  body: { license: ContentLicense | null; expectedVersion: number },
): Promise<ContentLicenseStatement> {
  return unwrap(api.PUT("/api/v1/campaigns/{campaignId}/assets/{assetId}/license", { params: { path: { campaignId, assetId } }, body }));
}

/** States the language the content is in, `null` takes it back; `expectedVersion` is the asset's. */
export function updateContentLanguage(
  campaignId: string,
  assetId: string,
  body: { language: ContentLanguage | null; expectedVersion: number },
): Promise<ContentLicenseStatement> {
  return unwrap(api.PUT("/api/v1/campaigns/{campaignId}/assets/{assetId}/language", { params: { path: { campaignId, assetId } }, body }));
}

/** Every text of a piece of content, original next to translation. */
export type ContentTranslation = ApiData<"getAssetTranslation">;

export function getContentTranslation(campaignId: string, assetId: string, language: ContentLanguage): Promise<ContentTranslation> {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/assets/{assetId}/translations/{language}", { params: { path: { campaignId, assetId, language } } }),
  );
}

/** Stores the whole translation by text path; without any text it is removed. `expectedVersion`: the translation's, `null` while there is none. */
export function updateContentTranslation(
  campaignId: string,
  assetId: string,
  language: ContentLanguage,
  body: { texts: Record<string, string>; expectedVersion: number | null },
): Promise<ContentTranslation> {
  return unwrap(
    api.PUT("/api/v1/campaigns/{campaignId}/assets/{assetId}/translations/{language}", {
      params: { path: { campaignId, assetId, language } },
      body,
    }),
  );
}

/** One page of the campaign's content with its texts in a language, for a translation file. */
export type ContentTranslationsPage = ApiData<"listAssetTranslations">;
export type TranslatableAssetType = ContentTranslation["assetType"];

export function listContentTranslations(
  campaignId: string,
  language: ContentLanguage,
  query: { assetType?: TranslatableAssetType; after?: string; limit: number },
): Promise<ContentTranslationsPage> {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/translations/{language}", { params: { path: { campaignId, language }, query } }));
}

type ImportTranslationsBody = operations["importAssetTranslations"]["requestBody"]["content"]["application/json"];
export type ImportedTranslation = ImportTranslationsBody["entries"][number];
export type ImportedTranslationResult = ApiData<"importAssetTranslations">["entries"][number];

/** Adds translated texts to content the campaign holds; without `apply` it only tells what would change. */
export function importContentTranslations(
  campaignId: string,
  language: ContentLanguage,
  body: ImportTranslationsBody,
): Promise<ApiData<"importAssetTranslations">> {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/translations/{language}/import", { params: { path: { campaignId, language } }, body }),
  );
}
