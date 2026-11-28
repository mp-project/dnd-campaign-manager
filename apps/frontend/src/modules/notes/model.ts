import type { IconName } from "@/components/base/iconNames";
import type { Visibility } from "@/core/ui/visibility";

import type { NoteCategory, NoteVisibility } from "./api";

/** Order of the categories in filters and the editor. Labels: `notes.categories.<CODE>`. */
export const NOTE_CATEGORIES: NoteCategory[] = ["NOTE", "HANDOUT", "LORE", "CLUE", "JOURNAL"];

export const CATEGORY_ICON: Record<NoteCategory, IconName> = {
  NOTE: "orig-notiz",
  HANDOUT: "ui-scroll",
  LORE: "orig-buch",
  CLUE: "ui-target",
  JOURNAL: "orig-buch-oben",
};

/** The API's visibility in the one visibility mapping of the app (`@/core/ui/visibility`). */
export const VISIBILITY_OF: Record<NoteVisibility, Visibility> = {
  PRIVATE: "private",
  GM_ONLY: "gm",
  SELECTED: "selected",
  ALL: "all",
};

/** Order in the editor: from narrow to wide. */
export const NOTE_VISIBILITIES: NoteVisibility[] = ["PRIVATE", "GM_ONLY", "SELECTED", "ALL"];

/** Visibilities that open a note to other players, which players need the right `shareNotes` for. */
export const SHARING: ReadonlySet<NoteVisibility> = new Set(["SELECTED", "ALL"]);
