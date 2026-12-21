import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { useDistance } from "@/modules/campaign-settings/distance";

import type { StatBlock, StatBlockTrait } from "./model";

type Attack = NonNullable<StatBlockTrait["attack"]>;
type Damage = Attack["damage"][number];

/** The average of dice with a bonus, rounded down as stat blocks print it (`1W6 + 2` → 5). */
export function averageDamage(damage: Pick<Damage, "dice" | "faces" | "bonus">): number {
  const dice = damage.dice !== null && damage.faces !== null ? damage.dice * ((damage.faces + 1) / 2) : 0;
  return Math.max(damage.dice === null ? damage.bonus : 1, Math.floor(dice + damage.bonus));
}

/** Texts of a stat block's values in the reader's language and the campaign's unit of distance. */
export function useStatBlockFormat() {
  const { t } = useAppI18n();
  const format = useFormat();
  const rules = useRuleLabels();
  const distance = useDistance();

  /** A bonus with its sign (`+2`, `−1`, `+0`). */
  const signed = (value: number) => format.number(value, { signDisplay: "always" });

  /** Size, type with subtype and alignment in one line ("Klein · Humanoid (Goblinoid) · Neutral böse"). */
  function typeLine(block: { size: string; creatureType: string; creatureSubtype: string | null; alignment: string | null }): string {
    const type = block.creatureSubtype
      ? t("actors.format.typeWithSubtype", { type: rules.creatureType(block.creatureType), subtype: block.creatureSubtype })
      : rules.creatureType(block.creatureType);
    return [rules.size(block.size), type, block.alignment ? rules.alignment(block.alignment) : ""].filter(Boolean).join(" · ");
  }

  /** Walking first, then the other modes with their name ("9 m, Fliegen 18 m (schwebend)"). */
  function speeds(list: StatBlock["speeds"]): string {
    const ordered = [...list].sort((left, right) => Number(right.mode === "WALK") - Number(left.mode === "WALK"));
    return format.list(
      ordered.map((speed) => {
        const value = distance.format(speed.feet);
        const named = speed.mode === "WALK" ? value : t("actors.format.speed", { mode: rules.movementMode(speed.mode), value });
        return speed.hover ? t("actors.format.hover", { speed: named }) : named;
      }),
    );
  }

  /** The speeds as one figure with the rest as its hint: walking, or all of them below the first without it. */
  function speedFigure(list: StatBlock["speeds"]): { value: string; hint: string | undefined } {
    const walk = list.find((speed) => speed.mode === "WALK");
    const main = walk ?? list[0];
    const others = list.filter((speed) => speed !== walk);

    return { value: main ? distance.format(main.feet) : "–", hint: others.length ? speeds(others) : undefined };
  }

  /** Senses with their range, and the passive perception when given. */
  function senses(list: StatBlock["senses"], passivePerception?: number): string {
    const parts = list.map((sense) => {
      const text = t("actors.format.sense", { sense: rules.sense(sense.type), value: distance.format(sense.feet) });
      return sense.note ? t("actors.format.withNote", { text, note: sense.note }) : text;
    });
    if (passivePerception !== undefined) parts.push(t("actors.format.passivePerception", { value: passivePerception }));
    // Separate values, as a stat block lists them: commas, no "and".
    return parts.join(", ");
  }

  /** Languages (understood only marked), telepathy and the note; "–" when there is none. */
  function languages(value: StatBlock["languages"]): string {
    const parts = value.entries.map((entry) =>
      entry.understandsOnly ? t("actors.format.understandsOnly", { language: rules.language(entry.code) }) : rules.language(entry.code),
    );
    if (value.telepathyFeet !== null) parts.push(t("actors.format.telepathy", { value: distance.format(value.telepathyFeet) }));
    const text = format.list(parts);
    if (value.note) return text ? t("actors.format.withNote", { text, note: value.note }) : value.note;
    return text || "–";
  }

  /** Defenses grouped by kind, each as one line of names. */
  function defenses(list: StatBlock["defenses"]): { type: StatBlock["defenses"][number]["type"]; text: string }[] {
    const types = ["VULNERABILITY", "RESISTANCE", "IMMUNITY", "CONDITION_IMMUNITY"] as const;
    return types.flatMap((type) => {
      const entries = list.filter((entry) => entry.type === type);
      if (!entries.length) return [];
      const names = entries.map((entry) => {
        const name = type === "CONDITION_IMMUNITY" ? rules.condition(entry.target) : rules.damageType(entry.target);
        return entry.note ? t("actors.format.withNote", { text: name, note: entry.note }) : name;
      });
      return [{ type, text: format.list(names) }];
    });
  }

  /** Damage as the stat block prints it ("5 (1W6 + 2) Hiebschaden"). */
  function damage(value: Damage): string {
    const dice = value.dice !== null && value.faces !== null ? rules.dice(value.dice, value.faces) : "";
    const formula = dice && value.bonus ? `${dice} ${value.bonus < 0 ? "−" : "+"} ${Math.abs(value.bonus)}` : dice;
    return t("actors.format.damage", {
      average: averageDamage(value),
      formula: formula ? ` (${formula})` : "",
      type: rules.damageType(value.damageType),
    });
  }

  // i18n-dynamic: actors.attackTypes.*
  /** An attack in one sentence ("Nahkampf-Waffenangriff: +4 zum Treffen, Reichweite 1,5 m. Treffer: 5 (1W6 + 2) Hiebschaden."). */
  function attack(value: Attack): string {
    const range =
      value.reachFeet !== null
        ? t("actors.format.reach", { value: distance.format(value.reachFeet) })
        : value.rangeFeet !== null
          ? value.longRangeFeet !== null
            ? t("actors.format.rangeLong", { value: distance.format(value.rangeFeet), long: distance.format(value.longRangeFeet) })
            : t("actors.format.range", { value: distance.format(value.rangeFeet) })
          : "";
    return t("actors.format.attack", {
      type: t(`actors.attackTypes.${value.type}`),
      toHit: signed(value.toHit),
      range,
      damage: format.list(value.damage.map(damage), "conjunction"),
    });
  }

  /** What limits a trait's use, for its heading ("Aufladung 5–6", "2/Tag", "kostet 2 Aktionen"). */
  function usage(trait: Pick<StatBlockTrait, "recharge" | "usesPerDay" | "legendaryCost">): string {
    const parts: string[] = [];
    if (trait.recharge) parts.push(t("actors.format.recharge", { value: trait.recharge.replace("-", "–") }));
    if (trait.usesPerDay !== null) parts.push(t("actors.format.perDay", { count: trait.usesPerDay }));
    if (trait.legendaryCost !== null && trait.legendaryCost > 1) parts.push(t("actors.format.legendaryCost", { count: trait.legendaryCost }));
    return parts.join(", ");
  }


  return { signed, typeLine, speedFigure, senses, languages, defenses, damage, attack, usage };
}
