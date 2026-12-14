import { api, type ApiData, unwrap } from "@/core/api/client";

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
