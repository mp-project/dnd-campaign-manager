import { defineFrontendModule } from "@/core/modules";

/**
 * Links between content (`LinkedContent`): what a content links to, picked with the `LinkPicker`
 * from the campaign search. No pages of its own; the content modules show it in their editors and
 * readers.
 */
export const assetLinksModule = defineFrontendModule({ name: "asset-links" });
