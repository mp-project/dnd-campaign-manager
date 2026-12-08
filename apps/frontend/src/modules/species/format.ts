import { useFormat } from "@/core/i18n/format";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { useDistance } from "@/modules/campaign-settings/distance";

import type { SpeciesDetail } from "./api";
import { useSpeciesI18n } from "./i18n";

export const SPECIES_SIZES = ["TINY", "SMALL", "MEDIUM", "LARGE"] as const;
export const CREATURE_TYPES = [
  "ABERRATION",
  "BEAST",
  "CELESTIAL",
  "CONSTRUCT",
  "DRAGON",
  "ELEMENTAL",
  "FEY",
  "FIEND",
  "GIANT",
  "HUMANOID",
  "MONSTROSITY",
  "OOZE",
  "PLANT",
  "UNDEAD",
] as const;

type SizeOption = SpeciesDetail["sizeOptions"][number];
type MovementMode = SpeciesDetail["movementModes"][number];
type AgeProfile = NonNullable<SpeciesDetail["ageProfile"]>;
type Grant = { featureAssetId: string; targetFeatureAssetId: string | null };

/** Every feature a species and its variants grant or change, to look up their names. */
export function speciesAssets(species: { featureGrants: readonly Grant[] }, variants: readonly { featureGrants: readonly Grant[] }[] = []): string[] {
  return [species, ...variants].flatMap((owner) =>
    owner.featureGrants.flatMap((grant) => [grant.featureAssetId, ...(grant.targetFeatureAssetId ? [grant.targetFeatureAssetId] : [])]),
  );
}

/** Texts of a species' values shared by list and dialog (and later the character sheet). */
export function useSpeciesFormat() {
  const { t } = useSpeciesI18n();
  const { number, list } = useFormat();
  const rules = useRuleLabels();

  // i18n-dynamic: species.sizes.*, species.creatureTypes.*
  const size = (value: string) => ((SPECIES_SIZES as readonly string[]).includes(value) ? t(`species.sizes.${value as SizeOption["size"]}`) : value);
  const creatureType = (value: string) =>
    (CREATURE_TYPES as readonly string[]).includes(value) ? t(`species.creatureTypes.${value as SpeciesDetail["creatureType"]}`) : value;
  const distance = useDistance();
  const feet = (value: number) => distance.format(value);
  const ordered = <T extends { displayOrder: number }>(items: readonly T[]) => [...items].sort((a, b) => a.displayOrder - b.displayOrder);

  return {
    size,
    creatureType,
    /** A distance stored in feet, in the campaign's unit (`30 Fuß`, `9 m`). */
    feet,
    /** The sizes to choose from (`Mittelgroß oder Klein`), the default one first. */
    sizes: (options: readonly Pick<SizeOption, "size" | "isDefault" | "displayOrder">[]) => {
      const sorted = ordered(options).sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
      return list(sorted.map((option) => size(option.size)), "disjunction");
    },
    /** The base walking speed (`30 Fuß`), or nothing. */
    speed: (modes: readonly MovementMode[]) => {
      const base = modes.find((mode) => mode.isBase) ?? modes.find((mode) => mode.mode === "WALK");
      return base?.distanceFeet ? feet(base.distanceFeet) : "";
    },
    /** Other ways to move (`Klettern 30 Fuß, Schwimmen wie Gehen`). */
    otherMovement: (modes: readonly MovementMode[]) =>
      list(
        modes
          .filter((mode) => !mode.isBase)
          .map((mode) =>
            t("species.format.movement", {
              mode: rules.movementMode(mode.mode),
              distance: mode.distanceFeet === null ? t("species.format.likeWalking") : feet(mode.distanceFeet),
            }),
          ),
      ),
    /** Adulthood and lifespan as one sentence, notes left out. */
    age: (profile: AgeProfile) =>
      list(
        [
          profile.adulthoodAge !== null ? t("species.format.adulthood", profile.adulthoodAge, { count: number(profile.adulthoodAge) }) : "",
          profile.typicalLifespan !== null ? t("species.format.lifespan", profile.typicalLifespan, { count: number(profile.typicalLifespan) }) : "",
          profile.maximumLifespan !== null ? t("species.format.maximum", profile.maximumLifespan, { count: number(profile.maximumLifespan) }) : "",
        ].filter(Boolean),
      ),
    /** How many variants of a group a character picks (`Wähle eine`, `Wähle bis zu zwei`). */
    groupChoice: (group: { minimumSelections: number; maximumSelections: number; required: boolean }) => {
      if (!group.required) return t("species.format.chooseUpTo", group.maximumSelections, { count: number(group.maximumSelections) });
      if (group.minimumSelections === group.maximumSelections) return t("species.format.chooseExactly", group.maximumSelections, { count: number(group.maximumSelections) });
      return t("species.format.chooseBetween", { minimum: number(group.minimumSelections), maximum: number(group.maximumSelections) });
    },
    /** From which character level a granted feature applies; nothing for level 1. */
    level: (minimumCharacterLevel: number) => (minimumCharacterLevel > 1 ? t("species.format.fromLevel", { level: number(minimumCharacterLevel) }) : ""),
  };
}
