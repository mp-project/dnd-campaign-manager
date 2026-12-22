import type { Locale } from "@dnd/i18n";

import { type ArticleText, parseArticle } from "./articleText";
import type { ArticleId } from "./catalog";

/*
 * The guides' texts are Markdown files per language, each a chunk of its own, not messages: all
 * messages of a language load at the start of every page, and these are long.
 */
const files = import.meta.glob<string>("./*/*.md", { query: "?raw", import: "default" });
const pictures = import.meta.glob<string>("./pictures/*.webp", { query: "?url", import: "default", eager: true });
const previews = import.meta.glob<string>("./pictures/og/*.jpg", { query: "?url", import: "default", eager: true });
const loaded = new Map<string, ArticleText>();

const pathOf = (id: ArticleId, locale: Locale) => `./${locale}/${id}.md`;

/** Loads a guide's text; its route waits for it, so the page shows (and prerenders) at once. */
export async function loadArticle(id: ArticleId, locale: Locale): Promise<void> {
  const path = pathOf(id, locale);
  if (!loaded.has(path)) loaded.set(path, parseArticle(await files[path]!()));
}

/** The text of a guide `loadArticle` has loaded. */
export const loadedArticle = (id: ArticleId, locale: Locale): ArticleText => loaded.get(pathOf(id, locale))!;

/** Address of a guide's picture, if the file is there. */
export const articlePicture = (name: string): string | undefined => pictures[`./pictures/${name}.webp`];

/** Address of the link preview (1200 × 630) cut from a guide's title picture, if the file is there. */
export const articlePreview = (name: string): string | undefined => previews[`./pictures/og/${name}.jpg`];
