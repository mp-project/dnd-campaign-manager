/** A starting equipment option of a class, as its definition stores it (`ClassDefinition.startingEquipment`). */
export type ClassEquipmentOption = {
  code: string;
  optionType: string;
  currencyAmount: number | null;
  currencyCode: string | null;
  entries: readonly {
    entryType: string;
    itemAssetId: string | null;
    quantity: number;
    choiceGroup: string | null;
    choiceCount: number | null;
    typedFilter: { categories: readonly string[]; codes: readonly string[] } | null;
  }[];
};

/** What the character takes of its starting class's equipment. */
type ClassEquipmentChoice = {
  optionCode: string;
  /** Per group of alternatives, the index of the entry taken (entries of the option counted from 0). */
  alternatives: Record<string, number>;
  /** Per choice entry (its index), the items picked; as many as the entry lets choose. */
  picks: Record<string, readonly string[]>;
};

/** An item the character gets: fixed by the definition, or picked (then with the filter it must fit). */
type StartingItem = {
  itemAssetId: string;
  quantity: number;
  path: (string | number)[];
  filter: { tool: boolean; categories: readonly string[]; codes: readonly string[] } | null;
};

type Issue = { path: (string | number)[]; code: string; message: string };

/**
 * The items and coins an answer to a class's starting equipment gives, or what is wrong with it:
 * an option of the class, one entry of each group of alternatives, and for each choice entry taken
 * exactly as many items as it lets choose. Whether a picked item fits and may be used is checked
 * by the caller, which reads the items. Paths start below the answer (`picks`, `alternatives`).
 */
export function classStartingEquipment(
  options: readonly ClassEquipmentOption[],
  choice: ClassEquipmentChoice,
): { items: StartingItem[]; coins: Record<string, number>; issues: Issue[] } {
  const issues: Issue[] = [];
  const option = options.find((entry) => entry.code === choice.optionCode);

  if (!option) {
    return { items: [], coins: {}, issues: [{ path: ["optionCode"], code: "EQUIPMENT_OPTION", message: "The class has no such equipment option" }] };
  }

  const groups = new Map<string, number[]>();
  option.entries.forEach((entry, index) => {
    if (entry.choiceGroup) groups.set(entry.choiceGroup, [...(groups.get(entry.choiceGroup) ?? []), index]);
  });

  for (const [group, taken] of Object.entries(choice.alternatives)) {
    if (!groups.get(group)?.includes(taken)) {
      issues.push({ path: ["alternatives", group], code: "EQUIPMENT_ALTERNATIVE", message: "No such alternative of the option" });
    }
  }

  const taken = (index: number) => {
    const group = option.entries[index]?.choiceGroup;
    const members = group ? groups.get(group) : undefined;
    // A group of one entry is no choice; else the answer names the entry taken.
    if (!group || !members || members.length < 2) return true;
    return choice.alternatives[group] === index;
  };

  for (const [group, members] of groups) {
    if (members.length > 1 && choice.alternatives[group] === undefined) {
      issues.push({ path: ["alternatives", group], code: "EQUIPMENT_ALTERNATIVE", message: "Choose one of the alternatives" });
    }
  }

  const items: StartingItem[] = [];

  for (const [key, picked] of Object.entries(choice.picks)) {
    const entry = option.entries[Number(key)];
    if (!entry || entry.entryType === "FIXED_ITEM" || !taken(Number(key))) {
      issues.push({ path: ["picks", key], code: "EQUIPMENT_PICK", message: "This entry has nothing to choose" });
    } else if (picked.length !== (entry.choiceCount ?? 1)) {
      issues.push({ path: ["picks", key], code: "EQUIPMENT_PICK_COUNT", message: `Choose ${entry.choiceCount ?? 1} items` });
    }
  }

  option.entries.forEach((entry, index) => {
    if (!taken(index)) return;

    if (entry.entryType === "FIXED_ITEM") {
      if (entry.itemAssetId) items.push({ itemAssetId: entry.itemAssetId, quantity: entry.quantity, path: ["entries", index], filter: null });
      return;
    }

    const picked = choice.picks[String(index)];
    if (!picked) {
      issues.push({ path: ["picks", String(index)], code: "EQUIPMENT_PICK_COUNT", message: `Choose ${entry.choiceCount ?? 1} items` });
      return;
    }

    for (const itemAssetId of picked) {
      items.push({
        itemAssetId,
        quantity: entry.quantity,
        path: ["picks", String(index)],
        filter: {
          tool: entry.entryType === "TOOL_CHOICE",
          categories: entry.typedFilter?.categories ?? [],
          codes: entry.typedFilter?.codes ?? [],
        },
      });
    }
  });

  const coins = option.currencyAmount !== null && option.currencyCode !== null ? { [option.currencyCode]: option.currencyAmount } : {};

  return { items: issues.length ? [] : items, coins, issues };
}

/** Whether a picked item fits a class's choice entry: a tool for tool choices, of a named category, of a named code. */
export function fitsClassFilter(
  filter: NonNullable<StartingItem["filter"]>,
  item: { category: string; toolCategory: string | null; code: string },
): boolean {
  if (filter.tool && item.category !== "TOOL") return false;
  const categories = filter.categories;
  if (categories.length && !categories.includes(item.category) && !(item.toolCategory && categories.includes(item.toolCategory))) return false;
  return filter.codes.length === 0 || filter.codes.includes(item.code);
}
