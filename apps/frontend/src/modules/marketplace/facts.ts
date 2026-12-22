import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { useDistance } from "@/modules/campaign-settings/distance";
import { useWeight } from "@/modules/campaign-settings/weight";
import { useSpellFormat } from "@/modules/spells/format";

import type { PackageEntry } from "./api";

type Facts = PackageEntry["facts"];
/** One value of a piece of content as its preview lists it. */
export type FactRow = { label: string; value: string };

const SPELL_LEVEL_MAX = 9;

/**
 * Words for the values a package's preview carries per kind (`facts`: codes and numbers the build
 * took from the content), as one short line under the name and as rows of its own view. Kinds
 * without own values show only their short text.
 */
export function usePackageFacts() {
  // i18n-dynamic: marketplace.facts.*, spells.schools.*, spells.areaShapes.*, spells.areaUnits.*, items.categories.*, items.rarities.*, npcs.roles.*, locations.types.*, factions.types.*, quests.types.*, encounters.types.*, feats.categories.*, classes.casting.*, storylines.structures.*, storylines.kinds.*, storylines.endKinds.*, audio.moods.*, audio.kinds.*, features.types.*, monsters.habitats.*
  const { t } = useAppI18n();
  const format = useFormat();
  const rules = useRuleLabels();
  const distance = useDistance();
  const weight = useWeight();
  const spell = useSpellFormat();

  const str = (facts: Facts, key: string) => (typeof facts[key] === "string" && facts[key] ? (facts[key] as string) : null);
  const num = (facts: Facts, key: string) => (typeof facts[key] === "number" ? (facts[key] as number) : null);
  const strings = (facts: Facts, key: string) => (Array.isArray(facts[key]) ? (facts[key] as unknown[]).filter((value): value is string => typeof value === "string") : []);
  const label = (key: string) => t(`marketplace.facts.${key}` as never);
  const code = (group: string, value: string | null) => (value ? t(`${group}.${value}` as never) : null);

  type Dice = { count: number; faces: number; damageType: string | null };
  const dice = (facts: Facts, key: string) =>
    (Array.isArray(facts[key]) ? (facts[key] as Dice[]) : []).map((roll) =>
      [rules.dice(roll.count, roll.faces), roll.damageType ? rules.damageType(roll.damageType) : ""].filter(Boolean).join(" "),
    );

  function spellArea(facts: Facts): string | null {
    const area = facts.area as { shape: string; size: number | null; unit: string | null } | null;
    if (!area?.shape) return null;
    const size =
      area.size === null ? "" : area.unit === "FEET" || !area.unit ? distance.format(area.size) : t(`spells.areaUnits.${area.unit}` as never, area.size, { count: format.number(area.size) });
    return t(`spells.areaShapes.${area.shape}` as never, { size });
  }

  const spellLike = (facts: Facts) => facts as unknown as Parameters<typeof spell.range>[0];

  /** Every value of a kind, in the order the kind's own view shows them. */
  function rows(file: string, facts: Facts): FactRow[] {
    const list: [string, string | null][] = [];
    const add = (key: string, value: string | null | undefined) => list.push([key, value ?? null]);
    const yes = (key: string) => (facts[key] ? t("marketplace.factValues.yes") : null);

    switch (file) {
      case "spells": {
        const level = num(facts, "level") ?? 0;
        add("level", level <= SPELL_LEVEL_MAX ? spell.level(level) : null);
        add("school", code("spells.schools", str(facts, "school")));
        add("castingTime", spell.castingTime(spellLike(facts)) + (facts.isRitual ? ` (${t("marketplace.factValues.ritual")})` : ""));
        add("range", spell.range(spellLike(facts)));
        add("area", spellArea(facts));
        add("components", spell.components(spellLike(facts)));
        add("duration", spell.fullDuration(spellLike(facts)));
        add("damage", dice(facts, "damage").join(", "));
        add("healing", dice(facts, "healing").join(", "));
        add("resolution", str(facts, "saveAbility")
          ? t("marketplace.factValues.save", { ability: rules.ability(str(facts, "saveAbility") ?? "") })
          : facts.attack ? t("marketplace.factValues.attack") : null);
        add("higherLevels", str(facts, "higherLevels"));
        break;
      }
      case "items": {
        const cost = num(facts, "costAmount");
        const damageCount = num(facts, "damageDiceCount");
        const damageFaces = num(facts, "damageDiceFaces");
        add("category", code("items.categories", str(facts, "category")));
        add("rarity", code("items.rarities", str(facts, "rarity")));
        add("attunement", str(facts, "attunementMode") === "REQUIRED" ? t("items.attunement.required") : null);
        add("damage", damageCount !== null && damageFaces !== null
          ? [rules.dice(damageCount, damageFaces), str(facts, "damageType") ? rules.damageType(str(facts, "damageType") ?? "") : ""].filter(Boolean).join(" ")
          : null);
        add("armorClass", num(facts, "baseArmorClass")?.toString());
        add("magicBonus", num(facts, "magicBonus") ? format.number(num(facts, "magicBonus") ?? 0, { signDisplay: "always" }) : null);
        add("range", num(facts, "rangeNormal") !== null
          ? [num(facts, "rangeNormal"), num(facts, "rangeLong")].filter((value): value is number => value !== null).map((feet) => distance.format(feet)).join(" / ")
          : null);
        add("charges", num(facts, "chargesMaximum")?.toString());
        add("effects", num(facts, "effects") ? format.number(num(facts, "effects") ?? 0) : null);
        add("cost", cost !== null ? `${format.number(cost)} ${str(facts, "costCurrency") ? rules.currency(str(facts, "costCurrency") ?? "") : ""}`.trim() : null);
        add("weight", num(facts, "weight") !== null ? weight.format(num(facts, "weight") ?? 0) : null);
        break;
      }
      case "monsters": {
        const speeds = (Array.isArray(facts.otherSpeeds) ? (facts.otherSpeeds as { mode: string; feet: number }[]) : []).map(
          (speed) => `${rules.movementMode(speed.mode)} ${distance.format(speed.feet)}`,
        );
        add("challenge", str(facts, "challengeRating"));
        add("creature", [str(facts, "size") && rules.size(str(facts, "size") ?? ""), str(facts, "creatureType") && rules.creatureType(str(facts, "creatureType") ?? "")].filter(Boolean).join(" ") || null);
        add("alignment", str(facts, "alignment") ? rules.alignment(str(facts, "alignment") ?? "") : null);
        add("armorClass", num(facts, "armorClass")?.toString());
        add("hitPoints", num(facts, "hitPoints")?.toString() ?? str(facts, "hitPointFormula")?.replace(/(\d+)d(\d+)/g, (_, count: string, faces: string) => rules.dice(count, faces)));
        add("speed", [num(facts, "speed") ? distance.format(num(facts, "speed") ?? 0) : null, ...speeds].filter(Boolean).join(", ") || null);
        add("habitats", strings(facts, "habitats").map((habitat) => t(`monsters.habitats.${habitat}` as never)).join(", "));
        break;
      }
      case "npcs":
        add("role", str(facts, "roleLabel") ?? code("npcs.roles", str(facts, "role")));
        add("species", str(facts, "species"));
        add("place", str(facts, "location"));
        add("appearance", str(facts, "appearance"));
        add("statBlock", facts.statBlock ? t("marketplace.factValues.statBlock", { level: num(facts, "level") ?? 1 }) : null);
        break;
      case "locations":
        add("type", code("locations.types", str(facts, "type")));
        add("parent", str(facts, "parent"));
        break;
      case "factions":
        add("type", code("factions.types", str(facts, "type")));
        add("seat", str(facts, "seat"));
        add("motto", str(facts, "motto"));
        add("members", num(facts, "approxMembers") !== null ? format.number(num(facts, "approxMembers") ?? 0) : null);
        break;
      case "quests":
        add("type", code("quests.types", str(facts, "type")));
        add("giver", str(facts, "giver"));
        add("place", str(facts, "location"));
        add("goals", num(facts, "goals") ? format.number(num(facts, "goals") ?? 0) : null);
        add("minimumLevel", num(facts, "level") !== null ? t("marketplace.factValues.fromLevel", { level: num(facts, "level") ?? 1 }) : null);
        add("experience", num(facts, "experience") ? t("marketplace.factValues.experience", { amount: format.number(num(facts, "experience") ?? 0) }) : null);
        add("repeatable", yes("repeatable"));
        break;
      case "encounters":
        add("type", code("encounters.types", str(facts, "type")));
        add("place", str(facts, "location"));
        add("opponents", num(facts, "opponents") ? format.number(num(facts, "opponents") ?? 0) : null);
        add("phases", num(facts, "phases") ? format.number(num(facts, "phases") ?? 0) : null);
        add("challenges", num(facts, "challenges") ? format.number(num(facts, "challenges") ?? 0) : null);
        break;
      case "feats":
        add("category", code("feats.categories", str(facts, "category")));
        add("minimumLevel", num(facts, "minimumLevel") !== null ? t("marketplace.factValues.fromLevel", { level: num(facts, "minimumLevel") ?? 1 }) : null);
        add("repeatable", yes("repeatable"));
        break;
      case "backgrounds":
        add("abilities", format.list(strings(facts, "abilities").map((ability) => rules.ability(ability))));
        add("skills", format.list(strings(facts, "skills").map((skill) => rules.skill(skill))));
        add("feat", str(facts, "feat"));
        break;
      case "classes":
        add("hitDie", num(facts, "hitDie") !== null ? rules.dice(1, num(facts, "hitDie") ?? 0) : null);
        add("primaryAbilities", format.list(strings(facts, "primaryAbilities").map((ability) => rules.ability(ability))));
        add("spellcasting", str(facts, "castingType") ? code("classes.casting", str(facts, "castingType")) : null);
        add("castingAbility", str(facts, "castingAbility") ? rules.ability(str(facts, "castingAbility") ?? "") : null);
        add("subclassLevel", num(facts, "subclassLevel") !== null ? t("marketplace.factValues.fromLevel", { level: num(facts, "subclassLevel") ?? 1 }) : null);
        add("maximumLevel", num(facts, "maximumLevel")?.toString());
        break;
      case "species":
        add("creature", str(facts, "creatureType") ? rules.creatureType(str(facts, "creatureType") ?? "") : null);
        add("sizes", format.list(strings(facts, "sizes").map((size) => rules.size(size)), "disjunction"));
        add("speed", num(facts, "speed") !== null ? distance.format(num(facts, "speed") ?? 0) : null);
        break;
      case "spell-lists":
        add("spells", format.number(num(facts, "spells") ?? 0));
        break;
      case "storylines":
        add("structure", code("storylines.structures", str(facts, "structure")));
        add("acts", num(facts, "acts") ? format.number(num(facts, "acts") ?? 0) : null);
        break;
      case "storyline-sections":
        add("kind", code("storylines.endKinds", str(facts, "endKind")) ?? code("storylines.kinds", str(facts, "kind")));
        break;
      case "playlists":
        add("mood", code("audio.moods", str(facts, "mood")));
        break;
      case "sounds":
        add("kind", code("audio.kinds", str(facts, "kind")));
        break;
      case "features":
        add("kind", code("features.types", str(facts, "featureType")));
        break;
    }
    return list.flatMap(([key, value]) => (value ? [{ label: label(key), value }] : []));
  }

  /** The values that tell most what it is, for one line under its name. */
  const LINE: Record<string, string[]> = {
    spells: ["level", "school", "range", "damage", "healing"],
    items: ["category", "rarity", "damage", "armorClass"],
    monsters: ["challenge", "creature", "armorClass", "hitPoints"],
    npcs: ["role", "species", "place"],
    locations: ["type", "parent"],
    factions: ["type", "seat"],
    quests: ["type", "minimumLevel", "experience"],
    encounters: ["type", "place", "opponents"],
    feats: ["category", "minimumLevel"],
    backgrounds: ["abilities", "skills"],
    classes: ["hitDie", "spellcasting"],
    species: ["creature", "sizes", "speed"],
    "spell-lists": ["spells"],
    storylines: ["structure", "acts"],
    "storyline-sections": ["kind"],
    playlists: ["mood"],
    sounds: ["kind"],
    features: ["kind"],
  };

  /** A short line: the kind's main values, words where a number alone says nothing. */
  function line(file: string, facts: Facts): string {
    const keys = LINE[file] ?? [];
    const all = rows(file, facts);
    const shown = keys.flatMap((key) => {
      const row = all.find((candidate) => candidate.label === label(key));
      if (!row) return [];
      return [WITH_LABEL.has(key) ? t("marketplace.factValues.labelled", { label: row.label, value: row.value }) : row.value];
    });
    return shown.join(" · ");
  }

  return { rows, line };
}

/** Values the line shows with their label, since the bare number says nothing ("RK 15", "3 Gegner"). */
const WITH_LABEL = new Set(["armorClass", "hitPoints", "acts", "opponents", "spells", "challenge"]);
