import { AsyncLocalStorage } from "node:async_hooks";

import type { FastifyInstance } from "fastify";

import { type ContentLanguage, ContentLanguageSchema } from "#core/content/language";

/**
 * `x-content-language`: the language a reader wants content in, where it is translated; `original`
 * for the texts as their author wrote them (editors). Without it a campaign's own language applies.
 */
const CONTENT_LANGUAGE_HEADER = "x-content-language";

/** `undefined`: nothing asked for (yet); `null`: the original texts. */
type ShownLanguage = {
  language: ContentLanguage | null | undefined;
  /** The language the request asked for; a write reads the original texts but may answer in it. */
  asked: ContentLanguage | null | undefined;
};

const storage = new AsyncLocalStorage<ShownLanguage>();

/** Where a campaign's content language comes from; the campaign settings provide it. */
export type ContentLanguagePort = {
  /** The language content of the campaign is shown and written in by default; null when there is none. */
  startLanguageOf(campaignId: string): Promise<ContentLanguage | null>;
};

/** The language texts are read in here; null for the original ones (every write, job and script). */
export function shownLanguage(): ContentLanguage | null {
  return storage.getStore()?.language ?? null;
}

export function withShownLanguage<T>(language: ContentLanguage | null, work: () => T): T {
  return storage.run({ language, asked: storage.getStore()?.asked }, work);
}

/** For a write's answer showing other content than it wrote: reads that in the language the request asked for. */
export function withAskedLanguage<T>(work: () => T): T {
  return withShownLanguage(storage.getStore()?.asked ?? null, work);
}

/** Takes the campaign's language for a reading request that named none. */
export async function useStartLanguage(load: () => Promise<ContentLanguage | null>): Promise<void> {
  const shown = storage.getStore();

  if (!shown || (shown.language !== undefined && shown.asked !== undefined)) return;
  const start = await load();

  shown.language = shown.language === undefined ? start : shown.language;
  shown.asked = shown.asked === undefined ? start : shown.asked;
}

/** Only reading requests show translations; writes always see and answer the original texts. */
export function registerShownLanguage(app: FastifyInstance): void {
  app.addHook("onRequest", (request, _reply, done) => {
    const named = request.headers[CONTENT_LANGUAGE_HEADER];
    const reads = request.method === "GET" || request.method === "HEAD" || request.routeOptions.config?.readsContent === true;
    const asked = named === "original" ? null : ContentLanguageSchema.safeParse(named).data;

    storage.run({ language: reads ? asked : null, asked }, done);
  });
}
