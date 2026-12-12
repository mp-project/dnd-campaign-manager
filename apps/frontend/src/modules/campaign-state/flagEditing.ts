import type { CampaignFlag, CreateCampaignFlagBody, UpdateCampaignFlagBody } from "./api";

/** The API's limits (`campaign_flags`). */
export const FLAG_NAME_MAX = 120;
export const FLAG_DESCRIPTION_MAX = 500;

/** What the flag dialog edits: its name and what it stands for (being set changes on the page). */
export type FlagForm = { name: string; description: string };
export type FlagErrors = Partial<Record<keyof FlagForm, "required" | "tooLong" | "taken">>;

export const blankFlagForm = (): FlagForm => ({ name: "", description: "" });
export const flagFormOf = (flag: Pick<CampaignFlag, "name" | "description">): FlagForm => ({
  name: flag.name,
  description: flag.description ?? "",
});

/** The same rules as the API, at the field; `others` are the names of the campaign's other flags. */
export function checkFlag(form: FlagForm, others: readonly string[] = []): FlagErrors {
  const errors: FlagErrors = {};
  const name = form.name.trim();
  if (!name) errors.name = "required";
  else if (name.length > FLAG_NAME_MAX) errors.name = "tooLong";
  else if (others.some((other) => other.toLocaleLowerCase() === name.toLocaleLowerCase())) errors.name = "taken";
  if (form.description.trim().length > FLAG_DESCRIPTION_MAX) errors.description = "tooLong";
  return errors;
}

export function createFlagBodyOf(form: FlagForm): CreateCampaignFlagBody {
  const description = form.description.trim();
  return { name: form.name.trim(), ...(description ? { description } : {}) };
}

/** Only what changed, with the flag's version; null when nothing did. */
export function flagChangesOf(form: FlagForm, stored: FlagForm, version: number): UpdateCampaignFlagBody | null {
  const body: UpdateCampaignFlagBody = { expectedVersion: version };
  const name = form.name.trim();
  const description = form.description.trim();
  if (name !== stored.name) body.name = name;
  if (description !== stored.description.trim()) body.description = description || null;
  return Object.keys(body).length > 1 ? body : null;
}

/** The storylines naming a flag, from the API's 409 `flagInUse`. */
export type FlagUsage = { id: string; name: string; assetId: string };
export function flagUsagesOf(error: unknown): FlagUsage[] | null {
  const details = (error as { details?: { reason?: unknown; usages?: unknown } } | null)?.details;
  if (details?.reason !== "flagInUse" || !Array.isArray(details.usages)) return null;
  return details.usages.filter(
    (usage): usage is FlagUsage =>
      !!usage && typeof usage === "object" && typeof (usage as FlagUsage).id === "string" && typeof (usage as FlagUsage).name === "string",
  );
}

/** Whether an error is the API's 409 `nameTaken`. */
export const isNameTaken = (error: unknown) =>
  (error as { details?: { reason?: unknown } } | null)?.details?.reason === "nameTaken";
