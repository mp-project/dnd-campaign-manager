import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { originalApi } from "@/core/api/client";
import { campaignKey } from "@/core/api/queryClient";

import { getStoryline, getStorylineSection, listStorylines, listStorylineSections, type StorylineSection } from "./api";

/** Every storyline with its scenes (one answer, filtered here); `archived` the archived ones. */
export function storylinesQuery(campaignId: string, archived = false) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "storylines", "list", { archived }),
    queryFn: async () => (await listStorylines(campaignId, archived ? { archived: true } : {})).data,
    ...cachePolicy("content"),
  });
}

export function storylineQuery(campaignId: string, storylineId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "storylines", "detail", storylineId),
    queryFn: () => getStoryline(campaignId, storylineId),
    ...cachePolicy("content"),
  });
}

export function storylineSectionQuery(campaignId: string, storylineId: string, sectionId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "storylines", "section", sectionId),
    // Typed like the lookup by asset, so a view can take either.
    queryFn: (): Promise<StorylineSection | null> => getStorylineSection(campaignId, storylineId, sectionId),
    ...cachePolicy("content"),
  });
}

/** A scene found by its asset (peeks, pinned windows, search hits): its storyline names it. */
export function storylineSectionOfAssetQuery(campaignId: string, assetId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "storylines", "section-of-asset", assetId),
    queryFn: async (): Promise<StorylineSection | null> => {
      const found = (await listStorylineSections(campaignId, { assetId })).data[0];
      return found ? getStorylineSection(campaignId, found.storylineId, found.id) : null;
    },
    ...cachePolicy("content"),
  });
}

/** The scenes a place, person or encounter appears in (their place or a step names it). */
export function involvedSectionsQuery(campaignId: string, assetId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "storylines", "involved", assetId),
    queryFn: async () => (await listStorylineSections(campaignId, { involvedAssetId: assetId })).data,
    ...cachePolicy("content"),
  });
}

/** A storyline as it was written, for what changes it (editor, canvas). */
export function editableStorylineQuery(campaignId: string, storylineId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "storylines", "editable", storylineId),
    queryFn: () => getStoryline(campaignId, storylineId, originalApi),
    ...cachePolicy("private"),
  });
}

/** A scene as it was written, for its editor. */
export function editableStorylineSectionQuery(campaignId: string, storylineId: string, sectionId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "storylines", "editable-section", sectionId),
    queryFn: () => getStorylineSection(campaignId, storylineId, sectionId, originalApi),
    ...cachePolicy("private"),
  });
}
