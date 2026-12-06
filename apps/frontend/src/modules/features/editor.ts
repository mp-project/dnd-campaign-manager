import { shallowRef } from "vue";

/**
 * Which feature the editor shows. Features have no page of their own: "Bearbeiten" in a feature's
 * view (a peek, a pinned window, a dialog) opens the editor over whatever is open
 * (`FeatureEditorHost` in the shells), closing leads back to it.
 */
export type OpenFeatureEditor = { campaignId: string; featureId: string };

export const featureEditorTarget = shallowRef<OpenFeatureEditor | null>(null);

export function openFeatureEditor(campaignId: string, featureId: string): void {
  featureEditorTarget.value = { campaignId, featureId };
}

export function closeFeatureEditor(): void {
  featureEditorTarget.value = null;
}
