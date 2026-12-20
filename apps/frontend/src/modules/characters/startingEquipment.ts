import type { ClassDetail } from "@/modules/classes/api";
import type { BackgroundDetail } from "@/modules/backgrounds/api";

type ClassOption = ClassDetail["startingEquipment"][number];
type BackgroundOption = BackgroundDetail["equipmentOptions"][number];

/** The starting equipment taken: an option of the starting class and one of the background, with the picks they ask for. */
export type StartingChoice = {
  class: { optionCode: string; alternatives: Record<string, number>; picks: Record<string, string[]> } | null;
  background: { optionCode: string; itemChoices: Record<string, string> } | null;
};

/** Groups of alternatives of an option (a group of one entry is no choice). */
export function alternativeGroups(option: ClassOption | null) {
  const found = new Map<string, { index: number; entry: ClassOption["entries"][number] }[]>();
  option?.entries.forEach((entry, index) => {
    if (entry.choiceGroup) found.set(entry.choiceGroup, [...(found.get(entry.choiceGroup) ?? []), { index, entry }]);
  });
  return [...found].filter(([, members]) => members.length > 1).map(([group, members]) => ({ group, members }));
}

/** The entries of an option that let choose an item and are taken with these alternatives. */
export function pickEntriesOf(option: ClassOption | null, alternatives: Record<string, number>) {
  const groups = new Set(alternativeGroups(option).map((row) => row.group));
  return (option?.entries ?? []).flatMap((entry, index) => {
    const taken = !entry.choiceGroup || !groups.has(entry.choiceGroup) || alternatives[entry.choiceGroup] === index;
    return entry.entryType !== "FIXED_ITEM" && taken ? [{ index, entry }] : [];
  });
}

export type EquipmentPart = "none" | "nothing" | "incomplete" | "complete";

/** How the class's equipment stands: none offered, nothing taken, an option with gaps (the server refuses it), or complete. */
export function classEquipment(options: readonly ClassOption[], taken: StartingChoice["class"]): EquipmentPart {
  if (!options.length) return "none";
  const option = options.find((entry) => entry.code === taken?.optionCode);
  if (!taken || !option) return "nothing";
  const decided = alternativeGroups(option).every((row) => taken.alternatives[row.group] !== undefined);
  const picked = pickEntriesOf(option, taken.alternatives).every(
    ({ index, entry }) => (taken.picks[String(index)] ?? []).filter(Boolean).length >= (entry.choiceCount ?? 1),
  );
  return decided && picked ? "complete" : "incomplete";
}

/** The same for the background's equipment. */
export function backgroundEquipment(options: readonly BackgroundOption[], taken: StartingChoice["background"]): EquipmentPart {
  if (!options.length) return "none";
  const option = options.find((entry) => entry.code === taken?.optionCode);
  if (!taken || !option) return "nothing";
  return option.entries.every((entry) => entry.itemAssetId || taken.itemChoices[entry.key]) ? "complete" : "incomplete";
}

/** The answer as the API takes it: fields left empty are left out. */
export function startingEquipmentBody(choice: StartingChoice) {
  const { class: fromClass, background } = choice;
  if (!fromClass && !background) return null;
  return {
    class: fromClass && {
      ...fromClass,
      picks: Object.fromEntries(Object.entries(fromClass.picks).map(([index, ids]) => [index, ids.filter(Boolean)])),
    },
    background,
  };
}
