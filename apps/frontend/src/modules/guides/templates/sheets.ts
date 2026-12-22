import type { TemplateId } from "./catalog";

/**
 * What each template's sheet holds. The PDF (`scripts/template-pdfs.ts`) and the page's outline are
 * both made from it. Texts are `guides.templates.<template>.sheet.<section>.title` and
 * `….fields.<field>`; a form field of the PDF is called `<section>.<field>` or, in a table,
 * `<section>.<row>.<column>`. **These names are what a later import reads: never rename one, raise
 * `SHEET_VERSION` when a field's meaning changes.**
 */
export const SHEET_VERSION = 1;

export type SheetField = {
  id: string;
  /** Width in twelfths of the section. */
  span: number;
  /** Lines to write on; more than one makes a multi-line field. */
  lines?: number;
  /** A row of boxes to tick instead of text. */
  checks?: number;
  /** A choice instead of text; the field's value is the ability's code, or the weight unit as written. */
  options?: "abilities" | "weightUnits";
  /** A picture the reader lets choose, where it can (Adobe Reader). */
  picture?: true;
};

type SheetColumn = {
  id: string;
  /** Share of the table's width. */
  width: number;
  check?: true;
};

export type SheetSection = {
  id: string;
  /** Takes the room the page has left. */
  grow?: true;
} & (
  | { kind: "fields"; fields: readonly SheetField[] }
  | { kind: "table"; columns: readonly SheetColumn[]; rows: number; lines?: number }
  | { kind: "table"; columns: readonly SheetColumn[]; rows: readonly string[]; names: "abilities" | "skills" | "levels"; lines?: number }
  | { kind: "spells"; columns: readonly { id: string }[]; levels: readonly { level: number; slots: number; spells: number }[] }
  | { kind: "rules"; entries: readonly string[] }
  | { kind: "conditions"; entries: readonly string[] }
);

/** Sections below each other, or columns of them side by side (`span` in twelfths of the page). */
type SheetBlock = SheetSection | { columns: readonly { span: number; sections: readonly SheetSection[] }[] };

/** How each sheet looks is up to its layout (`scripts/template-sheets.ts`); the pages list what they hold. */
export type Sheet = { landscape?: true; pages: readonly (readonly SheetBlock[])[] };

// i18n-dynamic: guides.templatePage.*
const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"] as const;
const SKILLS = [
  "acrobatics",
  "animal-handling",
  "arcana",
  "athletics",
  "deception",
  "history",
  "insight",
  "intimidation",
  "investigation",
  "medicine",
  "nature",
  "perception",
  "performance",
  "persuasion",
  "religion",
  "sleight-of-hand",
  "stealth",
  "survival",
] as const;

const area = (id: string, lines: number, span = 12): SheetField => ({ id, span, lines });
const line = (id: string, span: number): SheetField => ({ id, span });

export const SHEETS: Record<TemplateId, Sheet> = {
  characterSheet: {
    pages: [
      [
        {
          id: "basics",
          kind: "fields",
          fields: [line("name", 6), line("class", 4), line("subclass", 4), line("level", 2), line("species", 4), line("background", 4), line("alignment", 4), line("player", 6), line("experience", 2)],
        },
        {
          id: "abilities",
          kind: "table",
          names: "abilities",
          rows: ABILITIES,
          columns: [
            { id: "score", width: 1 },
            { id: "modifier", width: 1 },
          ],
        },
        {
          id: "saves",
          kind: "table",
          names: "abilities",
          rows: ABILITIES,
          columns: [
            { id: "proficient", width: 1, check: true },
            { id: "extra", width: 1 },
            { id: "bonus", width: 1 },
          ],
        },
        {
          id: "skills",
          kind: "table",
          names: "skills",
          rows: SKILLS,
          columns: [
            { id: "proficient", width: 1, check: true },
            { id: "expertise", width: 1, check: true },
            { id: "extra", width: 1 },
            { id: "bonus", width: 1 },
          ],
        },
        {
          id: "combat",
          kind: "fields",
          fields: [
            line("armorClass", 4),
            line("initiative", 4),
            line("initiativeExtra", 4),
            line("speed", 4),
            line("proficiencyBonus", 4),
            { id: "inspiration", span: 4, checks: 1 },
            line("passivePerception", 4),
            line("passivePerceptionExtra", 4),
            line("hitPointsMax", 4),
            line("hitPointsCurrent", 4),
            line("hitPointsTemporary", 4),
            line("hitDice", 4),
            line("hitDiceSpent", 4),
            { id: "deathSaveSuccesses", span: 4, checks: 3 },
            { id: "deathSaveFailures", span: 4, checks: 3 },
          ],
        },
        {
          id: "attacks",
          kind: "table",
          rows: 6,
          columns: [
            { id: "name", width: 5 },
            { id: "bonus", width: 2 },
            { id: "damage", width: 5 },
          ],
        },
        { id: "proficiencies", kind: "fields", fields: [area("armorWeapons", 3, 6), area("tools", 3, 6)] },
        { id: "languages", kind: "fields", fields: [area("text", 2)] },
        { id: "features", kind: "fields", fields: [area("text", 8)] },
      ],
      [
        { id: "appearance", kind: "fields", fields: [{ id: "portrait", span: 12, picture: true }, line("age", 4), line("height", 4), line("weight", 4), area("looks", 3)] },
        { id: "personality", kind: "fields", fields: [area("traits", 3, 6), area("ideals", 3, 6), area("bonds", 3, 6), area("flaws", 3, 6)] },
        { id: "backstory", kind: "fields", fields: [area("text", 9)] },
        {
          id: "equipment",
          kind: "table",
          rows: 24,
          columns: [
            { id: "attuned", width: 1, check: true },
            { id: "name", width: 8 },
            { id: "count", width: 2 },
            { id: "weight", width: 2 },
          ],
        },
        { id: "coins", kind: "fields", fields: [line("copper", 2), line("silver", 2), line("electrum", 2), line("gold", 2), line("platinum", 2)] },
      ],
      [
        {
          id: "quickAccess",
          kind: "table",
          rows: 6,
          columns: [
            { id: "name", width: 6 },
            { id: "place", width: 4 },
            { id: "count", width: 2 },
            { id: "weight", width: 2 },
            { id: "note", width: 6 },
          ],
        },
        {
          id: "inventory",
          kind: "table",
          rows: 48,
          columns: [
            { id: "name", width: 8 },
            { id: "count", width: 2 },
            { id: "weight", width: 2 },
          ],
        },
        { id: "load", kind: "fields", fields: [line("equipment", 4), line("total", 4), { id: "unit", span: 4, options: "weightUnits" }] },
      ],
      [
        { id: "spellcasting", kind: "fields", fields: [{ id: "ability", span: 4, options: "abilities" }, line("saveDc", 4), line("saveDcExtra", 4), line("attackBonus", 4), line("attackBonusExtra", 4)] },
        {
          id: "spells",
          kind: "spells",
          columns: [{ id: "total" }, { id: "used" }, { id: "prepared" }, { id: "name" }],
          levels: [
            { level: 0, slots: 0, spells: 8 },
            { level: 1, slots: 4, spells: 12 },
            { level: 2, slots: 4, spells: 11 },
            { level: 3, slots: 4, spells: 11 },
            { level: 4, slots: 4, spells: 10 },
            { level: 5, slots: 4, spells: 10 },
            { level: 6, slots: 2, spells: 8 },
            { level: 7, slots: 2, spells: 8 },
            { level: 8, slots: 1, spells: 6 },
            { level: 9, slots: 1, spells: 6 },
          ],
        },
      ],
    ],
  },

  sessionZero: {
    pages: [
      [
        {
          id: "campaign",
          kind: "fields",
          fields: [line("name", 6), line("gameMaster", 6), area("players", 2), line("rules", 6), line("startLevel", 6), area("premise", 3)],
        },
        {
          id: "tone",
          kind: "fields",
          fields: [line("mood", 12), line("combat", 4), line("exploration", 4), line("roleplay", 4), area("deadliness", 2)],
        },
        { id: "limits", kind: "fields", grow: true, fields: [area("never", 4, 6), area("fade", 4, 6), area("ask", 3, 6), area("pause", 3, 6)] },
      ],
      [
        {
          id: "organisation",
          kind: "fields",
          fields: [line("rhythm", 6), line("duration", 6), line("place", 6), line("minimum", 6), area("cancelling", 2)],
        },
        {
          id: "rules",
          kind: "fields",
          grow: true,
          fields: [line("abilityScores", 6), line("advancement", 6), area("houseRules", 6), area("sources", 2), area("connections", 6), area("open", 4)],
        },
      ],
    ],
  },

  sessionNotes: {
    pages: [
      [
        { id: "session", kind: "fields", fields: [line("number", 3), line("date", 4), line("worldDate", 5), line("present", 12)] },
        {
          id: "story",
          kind: "fields",
          grow: true,
          fields: [area("summary", 4), area("events", 7), area("decisions", 4, 6), area("threads", 4, 6)],
        },
        {
          id: "people",
          kind: "table",
          rows: 4,
          columns: [
            { id: "name", width: 4 },
            { id: "opinion", width: 8 },
          ],
        },
        { id: "rewards", kind: "fields", fields: [area("experience", 2, 4), area("loot", 2, 8)] },
        { id: "next", kind: "fields", fields: [area("lastMoment", 2), area("prepare", 3)] },
      ],
    ],
  },

  npc: {
    pages: [
      [
        {
          id: "person",
          kind: "fields",
          fields: [{ id: "portrait", span: 12, picture: true }, line("name", 6), line("epithet", 6), line("role", 4), line("species", 4), line("place", 4), line("attitude", 12)],
        },
        { id: "core", kind: "fields", grow: true, fields: [area("wants", 3), area("hides", 3)] },
        { id: "portrayal", kind: "fields", grow: true, fields: [area("appearance", 3, 6), area("voice", 3, 6), line("line", 12)] },
        {
          id: "connections",
          kind: "table",
          rows: 4,
          columns: [
            { id: "name", width: 5 },
            { id: "relationship", width: 7 },
          ],
        },
        { id: "play", kind: "fields", grow: true, fields: [area("offers", 3, 6), area("otherwise", 3, 6), area("notes", 4)] },
      ],
    ],
  },

  campaign: {
    pages: [
      [
        { id: "premise", kind: "fields", fields: [line("name", 6), line("tone", 6), area("text", 3)] },
        { id: "villain", kind: "fields", fields: [line("name", 12), area("goal", 3, 4), area("means", 3, 4), area("weakness", 3, 4)] },
        { id: "plan", kind: "fields", grow: true, fields: [area("step1", 2), area("step2", 2), area("step3", 2), area("step4", 2)] },
        { id: "opening", kind: "fields", grow: true, fields: [line("place", 12), area("event", 3), area("choice", 3)] },
      ],
      [
        {
          id: "factions",
          kind: "table",
          rows: 3,
          lines: 3,
          columns: [
            { id: "name", width: 3 },
            { id: "wants", width: 3 },
            { id: "has", width: 3 },
            { id: "fears", width: 3 },
          ],
        },
        {
          columns: [
            {
              span: 6,
              sections: [
                {
                  id: "places",
                  kind: "table",
                  rows: 5,
                  lines: 2,
                  columns: [
                    { id: "name", width: 5 },
                    { id: "reason", width: 7 },
                  ],
                },
              ],
            },
            {
              span: 6,
              sections: [
                {
                  id: "people",
                  kind: "table",
                  rows: 5,
                  lines: 2,
                  columns: [
                    { id: "name", width: 5 },
                    { id: "role", width: 7 },
                  ],
                },
              ],
            },
          ],
        },
        {
          id: "acts",
          kind: "table",
          rows: 3,
          lines: 3,
          columns: [
            { id: "question", width: 6 },
            { id: "turn", width: 6 },
          ],
        },
        { id: "hooks", kind: "fields", grow: true, fields: [area("quests", 4), area("characters", 4)] },
      ],
    ],
  },

  encounter: {
    pages: [
      [
        { id: "encounter", kind: "fields", fields: [line("name", 6), line("place", 6), area("trigger", 2), area("partyWants", 2, 6), area("foesWant", 2, 6)] },
        {
          id: "foes",
          kind: "table",
          rows: 6,
          columns: [
            { id: "name", width: 5 },
            { id: "count", width: 2 },
            { id: "rating", width: 2 },
            { id: "armorClass", width: 2 },
            { id: "hitPoints", width: 2 },
            { id: "experience", width: 2 },
          ],
        },
        { id: "rating", kind: "fields", fields: [line("party", 4), line("experience", 4), line("difficulty", 4)] },
        { id: "terrain", kind: "fields", grow: true, fields: [area("cover", 3, 4), area("danger", 3, 4), area("usable", 3, 4)] },
        { id: "course", kind: "fields", grow: true, fields: [area("tactics", 3), area("retreat", 3, 6), area("twist", 3, 6)] },
      ],
      [
        { id: "aftermath", kind: "fields", fields: [area("reward", 3), area("victory", 4, 4), area("defeat", 4, 4), area("escape", 4, 4)] },
        {
          id: "initiative",
          kind: "table",
          rows: 14,
          grow: true,
          columns: [
            { id: "value", width: 2 },
            { id: "name", width: 5 },
            { id: "hitPoints", width: 3 },
            { id: "conditions", width: 6 },
          ],
        },
      ],
    ],
  },

  backstory: {
    pages: [
      [
        { id: "character", kind: "fields", fields: [{ id: "portrait", span: 12, picture: true }, line("name", 6), line("player", 6), line("species", 4), line("class", 4), line("background", 4)] },
        { id: "origin", kind: "fields", grow: true, fields: [area("home", 2), area("family", 2), area("work", 2), area("training", 2)] },
        { id: "departure", kind: "fields", grow: true, fields: [area("reason", 2), area("goal", 2), area("leftBehind", 2)] },
      ],
      [
        { id: "personality", kind: "fields", grow: true, fields: [area("belief", 2), area("fear", 2), area("weakness", 2), area("mark", 2)] },
        { id: "connections", kind: "fields", grow: true, fields: [area("trusted", 2), area("enemy", 2), area("party", 2), area("secret", 3)] },
      ],
    ],
  },

  dmScreen: {
    landscape: true,
    pages: [
      [
        {
          columns: [
            { span: 4, sections: [{ id: "checks", kind: "rules", entries: ["difficulty", "advantage", "inspiration", "hiding"] }] },
            { span: 4, sections: [{ id: "fight", kind: "rules", entries: ["actions", "cover", "opportunity"] }] },
            { span: 4, sections: [{ id: "danger", kind: "rules", entries: ["initiative", "concentration", "zeroHitPoints"] }] },
          ],
        },
      ],
      [
        {
          columns: [
            { span: 4, sections: [{ id: "conditions1", kind: "conditions", entries: ["BLINDED", "CHARMED", "DEAFENED", "EXHAUSTION", "FRIGHTENED", "GRAPPLED"] }] },
            { span: 4, sections: [{ id: "conditions2", kind: "conditions", entries: ["INCAPACITATED", "INVISIBLE", "PARALYZED", "PETRIFIED", "POISONED"] }] },
            { span: 4, sections: [{ id: "conditions3", kind: "conditions", entries: ["PRONE", "RESTRAINED", "STUNNED", "UNCONSCIOUS"] }] },
          ],
        },
      ],
      [
        {
          columns: [
            { span: 5, sections: [{ id: "rests", kind: "rules", entries: ["shortRest", "longRest", "damage"] }] },
            { span: 7, sections: [{ id: "houseRules", kind: "fields", grow: true, fields: [area("text", 12)] }] },
          ],
        },
      ],
    ],
  },
};

/** Every section of a sheet in reading order. */
export function sectionsOf(sheet: Sheet): SheetSection[] {
  return sheet.pages.flat().flatMap((block) => ("columns" in block && !("kind" in block) ? block.columns.flatMap((column) => column.sections) : [block as SheetSection]));
}

/** The names of all form fields of a sheet, as its PDF has to carry them. */
export function fieldNamesOf(sheet: Sheet): string[] {
  const numbered = (count: number) => Array.from({ length: count }, (_, index) => index + 1);
  return sectionsOf(sheet).flatMap((section) => {
    switch (section.kind) {
      case "fields":
        return section.fields.flatMap((field) => (field.checks ? numbered(field.checks).map((check) => `${section.id}.${field.id}.${check}`) : [`${section.id}.${field.id}`]));
      case "table":
        return (typeof section.rows === "number" ? numbered(section.rows) : section.rows).flatMap((row) => section.columns.map((column) => `${section.id}.${row}.${column.id}`));
      case "spells":
        return section.levels.flatMap(({ level, slots, spells }) => [
          ...(slots ? [`${section.id}.${level}.total`, ...numbered(slots).map((slot) => `${section.id}.${level}.used.${slot}`)] : []),
          ...numbered(spells).flatMap((spell) => (level ? ["prepared", "name"] : ["name"]).map((column) => `${section.id}.${level}.${spell}.${column}`)),
        ]);
      default:
        return [];
    }
  });
}
