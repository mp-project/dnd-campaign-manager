import type { IconName } from "@/components/base/iconNames";
import type { MessageKey } from "@/core/i18n/keys";

import type { TemplateId } from "../templates/catalog";

/** The public tools, in the order the overview and the related links show them. */
export const TOOLS = [
  { id: "encounter", route: "guides-encounter", icon: "nav-encounter" },
  { id: "xp", route: "guides-xp", icon: "ui-trophy" },
  { id: "pointBuy", route: "guides-point-buy", icon: "ui-scale" },
  { id: "dice", route: "guides-dice", icon: "orig-wuerfel" },
  { id: "names", route: "guides-names", icon: "orig-person" },
] as const satisfies readonly { id: string; route: string; icon: IconName }[];

export type ToolId = (typeof TOOLS)[number]["id"];

/** The other tools a tool page links to. */
export const RELATED: Record<ToolId, readonly ToolId[]> = {
  encounter: ["xp", "dice"],
  xp: ["encounter", "pointBuy"],
  pointBuy: ["dice", "names"],
  dice: ["pointBuy", "names"],
  names: ["dice", "encounter"],
};

/** The templates a tool page links to. */
export const RELATED_TEMPLATES: Record<ToolId, readonly TemplateId[]> = {
  encounter: ["encounter", "dmScreen"],
  xp: ["sessionNotes", "characterSheet"],
  pointBuy: ["characterSheet", "backstory"],
  dice: ["dmScreen", "characterSheet"],
  names: ["npc", "campaign"],
};

// i18n-dynamic: guides.tools.*
export const toolKey = (id: ToolId, rest: string) => `guides.tools.${id}.${rest}` as MessageKey;
