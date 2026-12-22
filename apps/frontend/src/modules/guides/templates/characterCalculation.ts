import { SKILL_ABILITIES } from "../../../core/rules/vocabulary.ts";

import { fieldNamesOf, SHEETS } from "./sheets.ts";

/** Helpers of every script. An empty or unreadable value counts as missing, so an empty sheet stays empty. */
const PRELUDE = `
  function num(name) {
    var found = /^\\s*[+-]?\\d+/.exec(String(doc.getField(name).value).replace(/\\u2212/g, "-"));
    return found ? parseInt(found[0], 10) : null;
  }
  function on(name) {
    var value = doc.getField(name).value;
    return !!value && value !== "Off";
  }
  function show(value) {
    event.value = value === null ? "" : String(value);
  }
  function signed(value) {
    show(value === null || value < 0 ? value : "+" + value);
  }
  function bonus(modifier, times, extra) {
    var base = num(modifier);
    var proficiency = times ? num("combat.proficiencyBonus") : 0;
    return base === null || proficiency === null ? null : base + times * proficiency + (num(extra) || 0);
  }
  function casting() {
    var ability = doc.getField("spellcasting.ability").value;
    return /^(str|dex|con|int|wis|cha)$/.test(ability) ? "abilities." + ability + ".modifier" : null;
  }`;

/** Adds up count × weight of every item of the tables; no count means one. */
const load = (tables: { section: string; rows: number }[], decimalSign: string) => `
  var total = 0, found = false;
  function add(section, rows) {
    for (var row = 1; row <= rows; row++) {
      var weight = parseFloat(String(doc.getField(section + "." + row + ".weight").value).replace(",", "."));
      if (isNaN(weight)) continue;
      var count = num(section + "." + row + ".count");
      found = true;
      total += weight * (count === null ? 1 : count);
    }
  }
  ${tables.map(({ section, rows }) => `add("${section}", ${rows});`).join(" ")}
  show(found ? String(Math.round(total * 100) / 100).replace(".", "${decimalSign}") : null);`;

const script = (body: string) => `(function (doc) {${PRELUDE}
  ${body}
})(this);`;

/**
 * The scripts that calculate the character sheet's fields inside the PDF, in the order they have to
 * run; decimals are read with either sign and shown with `decimalSign`. Each stands on its own and is ES5, the least every PDF reader with scripts understands.
 */
export function characterCalculations(decimalSign: "," | "."): { field: string; script: string }[] {
  const names = fieldNamesOf(SHEETS.characterSheet);
  const rowsOf = (section: string, column: string) =>
    names.map((name) => name.split(".")).filter(([at, , last]) => at === section && last === column).map(([, row]) => row!);
  const weighed = (...sections: string[]) => script(load(sections.map((section) => ({ section, rows: rowsOf(section, "weight").length })), decimalSign));

  return [
    {
      field: "combat.proficiencyBonus",
      script: script('var level = num("basics.level"); signed(level === null || level < 1 ? null : 2 + Math.floor((Math.min(level, 20) - 1) / 4));'),
    },
    ...rowsOf("abilities", "modifier").map((ability) => ({
      field: `abilities.${ability}.modifier`,
      script: script(`var score = num("abilities.${ability}.score"); signed(score === null ? null : Math.floor((score - 10) / 2));`),
    })),
    ...rowsOf("saves", "bonus").map((ability) => ({
      field: `saves.${ability}.bonus`,
      script: script(`signed(bonus("abilities.${ability}.modifier", on("saves.${ability}.proficient") ? 1 : 0, "saves.${ability}.extra"));`),
    })),
    ...rowsOf("skills", "bonus").map((skill) => ({
      field: `skills.${skill}.bonus`,
      script: script(
        `signed(bonus("abilities.${SKILL_ABILITIES[skill as keyof typeof SKILL_ABILITIES]}.modifier", on("skills.${skill}.expertise") ? 2 : on("skills.${skill}.proficient") ? 1 : 0, "skills.${skill}.extra"));`,
      ),
    })),
    { field: "combat.initiative", script: script('signed(bonus("abilities.dex.modifier", 0, "combat.initiativeExtra"));') },
    {
      field: "combat.passivePerception",
      script: script('var perception = num("skills.perception.bonus"); show(perception === null ? null : 10 + perception + (num("combat.passivePerceptionExtra") || 0));'),
    },
    {
      field: "spellcasting.saveDc",
      script: script('var by = casting(); var total = by ? bonus(by, 1, "spellcasting.saveDcExtra") : null; show(total === null ? null : 8 + total);'),
    },
    { field: "spellcasting.attackBonus", script: script('var by = casting(); signed(by ? bonus(by, 1, "spellcasting.attackBonusExtra") : null);') },
    { field: "load.equipment", script: weighed("equipment") },
    { field: "load.total", script: weighed("equipment", "quickAccess", "inventory") },
  ];
}
