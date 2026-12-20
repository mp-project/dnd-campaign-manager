import type { IconName } from "@/components/base/iconNames";
import type { MessageKey } from "@/core/i18n/keys";

import type { FullCharacter } from "./api";
import type { SheetTab } from "./routes";

const TABS: readonly { id: SheetTab; label: MessageKey; fanIcon: IconName }[] = [
  { id: "inventory", label: "characters.tabs.inventory", fanIcon: "orig-truhe" },
  { id: "spells", label: "characters.tabs.spells", fanIcon: "nav-zauber" },
  { id: "values", label: "characters.tabs.values", fanIcon: "ui-shield" },
  { id: "features", label: "characters.tabs.features", fanIcon: "ui-sparkle" },
  { id: "description", label: "characters.tabs.description", fanIcon: "orig-beschreibung" },
];

/** The sheet's tabs in their order; spells only for whoever has any. */
export function sheetTabs(character: FullCharacter | null) {
  const computed = character?.computed;
  const casts = !!computed && (computed.spellcasting.length > 0 || computed.spells.length > 0 || computed.itemSpells.length > 0);
  return TABS.filter((tab) => tab.id !== "spells" || casts);
}
