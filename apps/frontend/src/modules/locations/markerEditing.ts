/**
 * A numbered marker on a place's map: what the dialog edits and what it sends. The number comes
 * from the server; label is required, the target (any content the writer reads) and the GM note are
 * optional. Players see a marker only with `WITH_LOCATION`, never its note.
 */
import type { CreateLocationMarkerBody, FullLocationMarker, UpdateLocationMarkerBody } from "./api";
import type { Point } from "./mapEditing";

export const MARKER_VISIBILITIES = ["GM_ONLY", "WITH_LOCATION"] as const;
type MarkerVisibility = (typeof MARKER_VISIBILITIES)[number];

/** Limits of the API, checked at the field before sending. */
export const MARKER_LABEL_MAX = 120;
export const MARKER_NOTE_MAX = 2000;

export type MarkerForm = {
  label: string;
  targetAssetId: string | null;
  visibility: MarkerVisibility;
  showLabel: boolean;
  gmNote: string;
};
export type MarkerErrors = Partial<Record<"label" | "gmNote", "required" | "tooLong">>;

export function markerFormOf(marker: FullLocationMarker): MarkerForm {
  return {
    label: marker.label,
    targetAssetId: marker.targetAssetId,
    visibility: marker.visibility,
    showLabel: marker.showLabel,
    gmNote: marker.gmNote ?? "",
  };
}

export function blankMarkerForm(): MarkerForm {
  return { label: "", targetAssetId: null, visibility: "GM_ONLY", showLabel: true, gmNote: "" };
}

export function checkMarker(form: MarkerForm): MarkerErrors {
  const errors: MarkerErrors = {};
  const label = form.label.trim();
  if (!label) errors.label = "required";
  else if (label.length > MARKER_LABEL_MAX) errors.label = "tooLong";
  if (form.gmNote.trim().length > MARKER_NOTE_MAX) errors.gmNote = "tooLong";
  return errors;
}

const noteOf = (form: MarkerForm) => form.gmNote.trim() || null;

export function createMarkerBodyOf(form: MarkerForm, point: Point): CreateLocationMarkerBody {
  return {
    label: form.label.trim(),
    x: point.x,
    y: point.y,
    showLabel: form.showLabel,
    visibility: form.visibility,
    ...(form.targetAssetId ? { targetAssetId: form.targetAssetId } : {}),
    ...(noteOf(form) ? { gmNote: noteOf(form) } : {}),
  };
}

/** Only the fields that differ from the stored marker (another person's change elsewhere stays). */
export function markerChangesOf(form: MarkerForm, stored: MarkerForm, version: number): UpdateLocationMarkerBody | null {
  const body: Omit<UpdateLocationMarkerBody, "expectedVersion"> = {};
  if (form.label.trim() !== stored.label) body.label = form.label.trim();
  if (form.targetAssetId !== stored.targetAssetId) body.targetAssetId = form.targetAssetId;
  if (form.visibility !== stored.visibility) body.visibility = form.visibility;
  if (form.showLabel !== stored.showLabel) body.showLabel = form.showLabel;
  if (noteOf(form) !== (stored.gmNote.trim() || null)) body.gmNote = noteOf(form);
  return Object.keys(body).length === 0 ? null : { ...body, expectedVersion: version };
}
