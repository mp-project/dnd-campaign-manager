import type { QueryClient } from "@tanstack/vue-query";
import type { Component } from "vue";

/** What a letter's kind needs to know about it: what it is about, what it told, and when it was written. */
export type LetterSubject = {
  id: string;
  kind: string;
  campaignId: string | null;
  subjectId: string | null;
  messageKey: string;
  params: Record<string, string | number | boolean | null>;
  createdAt: string;
};

/**
 * One kind of letter, declared by the module whose events send it (`FrontendModule.letters`):
 * - `prepare` loads what the letter is about, fresh. A letter only shows (stack, inbox, count) once
 *   this has finished, so it never shows a state older than itself. Shared queries are fetched once
 *   for all letters that need them.
 * - `component` is shown in the open letter below the text, with the letter as `letter`; it emits
 *   `done` when the letter can close (it led somewhere else).
 * - `picture` fills the square before the letter's title and its row in the inbox (`large` in the
 *   open letter); without one the sign of the kind stands there.
 * - `answer` shows in the inbox's row: what can be answered without opening the letter. It emits
 *   `done` once answered.
 */
export type LetterKind = {
  kind: string;
  prepare?: (letter: LetterSubject, queryClient: QueryClient) => Promise<unknown>;
  component?: Component;
  picture?: Component;
  answer?: Component;
};

let kinds = new Map<string, LetterKind>();

/** Once at start (`main.ts`, the test mount), from the modules' declarations. */
export function installLetterKinds(list: readonly LetterKind[]): void {
  kinds = new Map(list.map((entry) => [entry.kind, entry]));
}

/** The kind of a letter; none for a kind this client doesn't know (a newer server). */
export function letterKind(kind: string): LetterKind | undefined {
  return kinds.get(kind);
}
