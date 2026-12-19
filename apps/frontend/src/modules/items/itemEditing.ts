import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { reactive, type Ref, watch } from "vue";

import { errorMessageKey, isApiError } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { useVersionedForm } from "@/core/ui/versionedForm";

import { type BaseItemChoice, createItem, type CreateItemBody, type FullItem, type ItemCategory, updateItem, type UpdateItemBody } from "./api";
import { blankParts, checkParts, type ItemPartsForm, numberOf, partsOf, partValuesOf } from "./itemParts";
import { editableItemQuery } from "./queries";

const NAME_MAX = 160;
const SUMMARY_MAX = 500;
const MAGIC_BONUS_MIN = -5;
const MAGIC_BONUS_MAX = 10;
const CHARGES_MAX = 1000;

type Full = FullItem;
type DamageMode = "DICE" | "FIXED" | "NONE";

/**
 * The editor's form: one flat object for every category, numbers as typed text. What is sent is
 * derived from it (`valuesOf`): the fields of the chosen category, empty ones of the others, and
 * the magic fields only for magical items, so changing the category or switching magic off empties
 * what no longer applies, as the API asks.
 */
export type ItemForm = ItemPartsForm & {
  name: string;
  summary: string;
  status: "DRAFT" | "ACTIVE";
  category: ItemCategory;
  releasedToPlayers: boolean;
  /** The rulesets the item is for (library only); none: it fits every ruleset. */
  rulesetIds: string[];
  costAmount: string;
  costCurrency: NonNullable<Full["costCurrency"]>;
  weight: string;
  isStackable: boolean;
  consumedOnUse: boolean;
  weaponCategory: Full["weaponCategory"];
  weaponCombatType: Full["weaponCombatType"];
  damageMode: DamageMode;
  damageDiceCount: string;
  damageDiceFaces: string;
  damageFixed: string;
  damageType: Full["damageType"];
  versatileDiceFaces: string;
  weaponProperties: Full["weaponProperties"];
  rangeNormal: string;
  rangeLong: string;
  masteryProperty: Full["masteryProperty"];
  armorCategory: Exclude<Full["armorCategory"], "SHIELD">;
  baseArmorClass: string;
  dexterityMode: Full["dexterityMode"];
  dexterityCap: string;
  strengthRequirement: string;
  stealthDisadvantage: boolean;
  toolCategory: Full["toolCategory"];
  toolAbility: Full["toolAbility"];
  toolUses: string;
  capacityValue: string;
  capacityUnit: Full["capacityUnit"];
  capacityWeight: string;
  isMagical: boolean;
  magicItemType: Full["magicItemType"];
  rarity: Full["rarity"];
  magicBonus: string;
  /** Magic items only: what each piece can be made of; null: the item says it itself. */
  baseItem: BaseItemChoice | null;
  attunementMode: Full["attunementMode"];
  attunementPrerequisite: string;
  chargesMaximum: string;
  description: string;
  gmNotes: string;
};

const text = (value: number | null) => (value === null ? "" : String(value));

/**
 * Whether an amount has at most two decimals (the API's `multipleOf(0.01)`). With a tolerance:
 * `2.3 * 100` is 229.99999999999997 in floating point, which is still 2.30.
 */
export const inCents = (value: number): boolean => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;

function formOf(item: Full): ItemForm {
  return {
    name: item.name,
    summary: item.summary ?? "",
    status: item.status === "DRAFT" ? "DRAFT" : "ACTIVE",
    category: item.category,
    releasedToPlayers: item.releasedToPlayers,
    rulesetIds: item.rulesetPolicy === "NEUTRAL" ? [] : [...item.rulesetIds].sort(),
    costAmount: text(item.costAmount),
    costCurrency: item.costCurrency ?? "GP",
    weight: text(item.weight),
    isStackable: item.isStackable,
    consumedOnUse: item.consumedOnUse,
    weaponCategory: item.weaponCategory,
    weaponCombatType: item.weaponCombatType,
    damageMode: item.damageDiceCount !== null ? "DICE" : item.damageFixed !== null ? "FIXED" : "NONE",
    damageDiceCount: text(item.damageDiceCount),
    damageDiceFaces: text(item.damageDiceFaces),
    damageFixed: text(item.damageFixed),
    damageType: item.damageType,
    versatileDiceFaces: text(item.versatileDiceFaces),
    weaponProperties: [...item.weaponProperties],
    rangeNormal: text(item.rangeNormal),
    rangeLong: text(item.rangeLong),
    masteryProperty: item.masteryProperty,
    armorCategory: item.armorCategory === "SHIELD" ? null : item.armorCategory,
    baseArmorClass: text(item.baseArmorClass),
    dexterityMode: item.dexterityMode,
    dexterityCap: text(item.dexterityCap),
    strengthRequirement: text(item.strengthRequirement),
    stealthDisadvantage: item.stealthDisadvantage,
    toolCategory: item.toolCategory,
    toolAbility: item.toolAbility,
    toolUses: item.toolUses ?? "",
    capacityValue: text(item.capacityValue),
    capacityUnit: item.capacityUnit,
    capacityWeight: text(item.capacityWeight),
    isMagical: item.isMagical,
    magicItemType: item.magicItemType,
    rarity: item.rarity,
    magicBonus: String(item.magicBonus),
    baseItem: item.baseItem,
    attunementMode: item.attunementMode,
    attunementPrerequisite: item.attunementPrerequisite ?? "",
    chargesMaximum: text(item.chargesMaximum),
    description: item.description ?? "",
    gmNotes: item.gmNotes ?? "",
    ...partsOf(item),
  };
}

export function blankForm(): ItemForm {
  return {
    name: "",
    summary: "",
    status: "ACTIVE",
    category: "ADVENTURING_GEAR",
    releasedToPlayers: false,
    rulesetIds: [],
    costAmount: "",
    costCurrency: "GP",
    weight: "",
    isStackable: false,
    consumedOnUse: false,
    weaponCategory: null,
    weaponCombatType: null,
    damageMode: "DICE",
    damageDiceCount: "1",
    damageDiceFaces: "",
    damageFixed: "",
    damageType: null,
    versatileDiceFaces: "",
    weaponProperties: [],
    rangeNormal: "",
    rangeLong: "",
    masteryProperty: null,
    armorCategory: null,
    baseArmorClass: "",
    dexterityMode: null,
    dexterityCap: "",
    strengthRequirement: "",
    stealthDisadvantage: false,
    toolCategory: null,
    toolAbility: null,
    toolUses: "",
    capacityValue: "",
    capacityUnit: null,
    capacityWeight: "",
    isMagical: false,
    magicItemType: null,
    rarity: null,
    magicBonus: "0",
    baseItem: null,
    attunementMode: "NONE",
    attunementPrerequisite: "",
    chargesMaximum: "",
    description: "",
    gmNotes: "",
    ...blankParts(),
  };
}


const MAGIC_BONUS_CATEGORIES = new Set<ItemCategory>(["WEAPON", "ARMOR", "SHIELD"]);
const ARMORED = new Set<ItemCategory>(["ARMOR", "SHIELD"]);

/** Whether the form describes a magical item (magic items always are). */
export const magicalOf = (form: ItemForm) => form.category === "MAGIC_ITEM" || form.isMagical;
/** Whether the item can have a magic bonus: weapons, armor, shields and magic items made of one. */
export const bonusOf = (form: ItemForm) => MAGIC_BONUS_CATEGORIES.has(form.category) || (form.category === "MAGIC_ITEM" && form.baseItem !== null);
/** Whether the weapon has a range (ranged or thrown). */
export const rangedOf = (form: ItemForm) => form.weaponCombatType === "RANGED" || form.weaponProperties.includes("THROWN");

/** What the form stands for, as the API's columns: the category's own fields, the rest empty. */
function valuesOf(form: ItemForm) {
  const weapon = form.category === "WEAPON";
  const armored = ARMORED.has(form.category);
  const shield = form.category === "SHIELD";
  const magical = magicalOf(form);
  const dice = weapon && form.damageMode === "DICE";
  const fixed = weapon && form.damageMode === "FIXED";
  const versatile = weapon && form.weaponProperties.includes("VERSATILE");
  const ranged = weapon && rangedOf(form);
  const costAmount = numberOf(form.costAmount);
  const chargesMaximum = magical ? numberOf(form.chargesMaximum) : null;

  return {
    name: form.name.trim(),
    summary: form.summary.trim() || null,
    status: form.status,
    category: form.category,
    releasedToPlayers: form.releasedToPlayers,
    rulesetPolicy: form.rulesetIds.length ? ("RESTRICTED" as const) : ("NEUTRAL" as const),
    rulesetIds: [...form.rulesetIds].sort(),
    costAmount,
    costCurrency: costAmount === null ? null : form.costCurrency,
    weight: numberOf(form.weight),
    isStackable: form.isStackable,
    consumedOnUse: form.consumedOnUse,
    weaponCategory: weapon ? form.weaponCategory : null,
    weaponCombatType: weapon ? form.weaponCombatType : null,
    damageDiceCount: dice ? numberOf(form.damageDiceCount) : null,
    damageDiceFaces: dice ? numberOf(form.damageDiceFaces) : null,
    damageFixed: fixed ? numberOf(form.damageFixed) : null,
    damageType: dice || fixed ? form.damageType : null,
    versatileDiceFaces: versatile && dice ? numberOf(form.versatileDiceFaces) : null,
    weaponProperties: weapon ? [...form.weaponProperties] : [],
    rangeNormal: ranged ? numberOf(form.rangeNormal) : null,
    rangeLong: ranged ? numberOf(form.rangeLong) : null,
    masteryProperty: weapon ? form.masteryProperty : null,
    armorCategory: shield ? "SHIELD" : armored ? form.armorCategory : null,
    baseArmorClass: armored ? numberOf(form.baseArmorClass) : null,
    dexterityMode: shield ? "NONE" : armored ? form.dexterityMode : null,
    dexterityCap: !shield && armored && form.dexterityMode === "CAPPED" ? numberOf(form.dexterityCap) : null,
    strengthRequirement: !shield && armored ? numberOf(form.strengthRequirement) : null,
    stealthDisadvantage: !shield && armored ? form.stealthDisadvantage : false,
    toolCategory: form.category === "TOOL" ? form.toolCategory : null,
    toolAbility: form.category === "TOOL" ? form.toolAbility : null,
    toolUses: form.category === "TOOL" ? form.toolUses.trim() || null : null,
    capacityValue: form.category === "CONTAINER" ? numberOf(form.capacityValue) : null,
    capacityUnit: form.category === "CONTAINER" && form.capacityValue.trim() ? form.capacityUnit : null,
    capacityWeight: form.category === "CONTAINER" ? numberOf(form.capacityWeight) : null,
    isMagical: magical,
    magicItemType: magical ? form.magicItemType : null,
    rarity: magical ? form.rarity : null,
    magicBonus: magical && bonusOf(form) ? (numberOf(form.magicBonus) ?? 0) : 0,
    baseItem: form.category === "MAGIC_ITEM" ? form.baseItem : null,
    attunementMode: magical ? form.attunementMode : "NONE",
    attunementPrerequisite: magical && form.attunementMode !== "NONE" ? form.attunementPrerequisite.trim() || null : null,
    chargesMaximum,
    description: form.description.trim() || null,
    gmNotes: form.gmNotes.trim() || null,
    ...partValuesOf(form, { magical, charged: chargesMaximum !== null }),
  };
}
type Values = ReturnType<typeof valuesOf>;

/** Fields a create request of every category takes; the rest belong to their category. */
const COMMON_KEYS = [
  "name",
  "summary",
  "status",
  "category",
  "releasedToPlayers",
  "costAmount",
  "costCurrency",
  "weight",
  "isStackable",
  "consumedOnUse",
  "isMagical",
  "magicItemType",
  "rarity",
  "attunementMode",
  "attunementPrerequisite",
  "chargesMaximum",
  "description",
  "gmNotes",
  "effects",
  "featureGrants",
  "spells",
  "recharge",
  "sentience",
] as const satisfies readonly (keyof Values)[];
const CATEGORY_KEYS: Partial<Record<ItemCategory, readonly (keyof Values)[]>> = {
  WEAPON: [
    "magicBonus",
    "weaponCategory",
    "weaponCombatType",
    "damageDiceCount",
    "damageDiceFaces",
    "damageFixed",
    "damageType",
    "versatileDiceFaces",
    "weaponProperties",
    "rangeNormal",
    "rangeLong",
    "masteryProperty",
  ],
  ARMOR: ["magicBonus", "armorCategory", "baseArmorClass", "dexterityMode", "dexterityCap", "strengthRequirement", "stealthDisadvantage"],
  SHIELD: ["magicBonus", "armorCategory", "baseArmorClass", "dexterityMode"],
  TOOL: ["toolCategory", "toolAbility", "toolUses"],
  CONTAINER: ["capacityValue", "capacityUnit", "capacityWeight"],
  MAGIC_ITEM: ["magicBonus", "baseItem"],
};

/** The keys of the form whose errors the editor shows, and the section each one is in. */
export const FIELD_SECTIONS = {
  name: "basics",
  summary: "basics",
  costAmount: "basics",
  weight: "basics",
  weaponCategory: "properties",
  weaponCombatType: "properties",
  damageDiceCount: "properties",
  damageDiceFaces: "properties",
  damageFixed: "properties",
  damageType: "properties",
  versatileDiceFaces: "properties",
  weaponProperties: "properties",
  rangeNormal: "properties",
  rangeLong: "properties",
  armorCategory: "properties",
  baseArmorClass: "properties",
  dexterityMode: "properties",
  dexterityCap: "properties",
  strengthRequirement: "properties",
  toolCategory: "properties",
  capacityValue: "properties",
  capacityUnit: "properties",
  capacityWeight: "properties",
  magicItemType: "properties",
  rarity: "properties",
  magicBonus: "properties",
  baseItem: "properties",
  attunementMode: "properties",
  chargesMaximum: "properties",
  recharge: "properties",
  sentience: "properties",
  effects: "effects",
  featureGrants: "effects",
  spells: "effects",
} as const;
export type ItemErrorField = keyof typeof FIELD_SECTIONS;
export type ItemErrors = Record<ItemErrorField, string>;
const FIELDS = Object.keys(FIELD_SECTIONS) as ItemErrorField[];
/** The parts whose rows carry their own errors (`partErrors`, by path such as `effects.0.amount`). */
const PART_FIELDS = ["effects", "featureGrants", "spells", "recharge", "sentience"] as const;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * A create request: the fields every category takes plus the chosen category's, without empty ones.
 * Only a library's items name their rulesets; a campaign's always use the campaign's.
 */
export function createBodyOf(form: ItemForm, library = false): Record<string, unknown> {
  const values = valuesOf(form);
  const keys = [...COMMON_KEYS, ...(library ? (["rulesetPolicy", "rulesetIds"] as const) : []), ...(CATEGORY_KEYS[values.category] ?? [])];
  return Object.fromEntries(keys.map((key) => [key, values[key]]).filter(([, value]) => value !== null));
}

/**
 * The fields an update sends: those whose value differs from what the form started from. Values of
 * a category left behind, or of magic switched off, count as changed to empty.
 */
export function changesOf(form: ItemForm, base: ItemForm): Partial<Values> {
  const next = valuesOf(form);
  const before = valuesOf(base);
  return Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(value, before[key as keyof Values])));
}

/**
 * The editing of one item in the game master's drawer: the form, the checks before sending (the
 * same rules the API checks, with texts at the field), and saving (create, or only the changed
 * fields with both versions). Built on `useVersionedForm`: changes somebody else saves meanwhile
 * only fill untouched fields, and a 412 keeps the input and offers reload or keep.
 */
export function useItemEditing(options: {
  campaignId: Ref<string | null>;
  /** The item being edited; null for a new one (or while it loads). */
  item: Ref<Full | null>;
  key: () => unknown;
  /** In the account's library: a new item starts with these rulesets (its default), and names them. */
  library?: () => { rulesetIds: string[] } | null;
}) {
  const { t } = useAppI18n();
  const queryClient = useQueryClient();
  const createMutation = useMutation({ mutationFn: (args: Parameters<typeof createItem>) => createItem(...args) });
  const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateItem>) => updateItem(...args) });

  const editing = useVersionedForm<ItemForm>({
    stored: () => (options.item.value ? formOf(options.item.value) : null),
    blank: () => ({ ...blankForm(), rulesetIds: [...(options.library?.()?.rulesetIds ?? [])] }),
    key: options.key,
    same,
  });
  const form = editing.form as ItemForm;
  const errors = reactive(Object.fromEntries(FIELDS.map((field) => [field, ""])) as ItemErrors);
  /** Errors at the fields of the parts' rows, by path (`effects.0.amount`). */
  const partErrors = reactive<Record<string, string>>({});
  const clearPartErrors = (prefix = "") => {
    for (const path of Object.keys(partErrors)) if (path.startsWith(prefix)) delete partErrors[path];
  };

  // A marked field stops being marked once it is changed; "no damage" (shown at the dice) also
  // once the kind of damage or the properties change. The next save checks everything again.
  for (const field of FIELDS) {
    watch(
      () => form[field],
      () => {
        errors[field] = "";
        if ((PART_FIELDS as readonly string[]).includes(field)) clearPartErrors(`${field}.`);
      },
      { deep: true },
    );
  }
  watch(
    () => [form.damageMode, form.weaponProperties.length],
    () => {
      errors.damageDiceCount = "";
    },
  );

  function clearErrors(): void {
    for (const field of FIELDS) errors[field] = "";
    clearPartErrors();
  }

  function reset(): void {
    editing.discard();
    clearErrors();
  }

  /** The rules of the API, checked before sending; returns whether the form may be sent. */
  function check(): boolean {
    clearErrors();
    const values = valuesOf(form);
    const required = t("items.editor.errors.required");
    const whole = (value: number | null, min: number, max: number) =>
      value !== null && (!Number.isInteger(value) || value < min || value > max) ? t("items.editor.errors.range", { min, max }) : "";
    const amount = (value: number | null) =>
      value !== null && (Number.isNaN(value) || value < 0 || value > 100_000 || !inCents(value))
        ? t("items.editor.errors.amount")
        : "";
    const set = (field: ItemErrorField, message: string) => {
      if (message && !errors[field]) errors[field] = message;
    };

    set("name", !values.name ? t("items.editor.errors.nameRequired") : values.name.length > NAME_MAX ? t("items.editor.errors.tooLong", { max: NAME_MAX }) : "");
    set("summary", (values.summary ?? "").length > SUMMARY_MAX ? t("items.editor.errors.tooLong", { max: SUMMARY_MAX }) : "");
    set("costAmount", whole(values.costAmount, 0, 100_000_000));
    set("weight", amount(values.weight));

    if (form.category === "WEAPON") {
      set("weaponCategory", values.weaponCategory ? "" : required);
      set("weaponCombatType", values.weaponCombatType ? "" : required);
      const properties = new Set(values.weaponProperties);
      if (form.damageMode === "DICE") {
        set("damageDiceCount", values.damageDiceCount === null ? required : whole(values.damageDiceCount, 1, 20));
        set("damageDiceFaces", values.damageDiceFaces === null ? required : "");
      }
      if (form.damageMode === "FIXED") set("damageFixed", values.damageFixed === null ? required : whole(values.damageFixed, 1, 100));
      if (form.damageMode !== "NONE") set("damageType", values.damageType ? "" : required);
      if (form.damageMode === "NONE" && !properties.has("SPECIAL")) set("damageDiceCount", t("items.editor.errors.noDamage"));
      if (properties.has("VERSATILE")) {
        set("versatileDiceFaces", form.damageMode !== "DICE" ? t("items.editor.errors.versatileDice") : values.versatileDiceFaces === null ? required : "");
      }
      if (rangedOf(form)) {
        set("rangeNormal", values.rangeNormal === null ? required : whole(values.rangeNormal, 1, 10_000));
        set("rangeLong", values.rangeLong === null ? required : whole(values.rangeLong, 1, 10_000));
        if (values.rangeNormal !== null && values.rangeLong !== null && values.rangeLong < values.rangeNormal) {
          set("rangeLong", t("items.editor.errors.rangeLong"));
        }
      }
      const ranged = values.weaponCombatType === "RANGED";
      const clash =
        (properties.has("AMMUNITION") && !ranged) ||
        (properties.has("LOADING") && !ranged) ||
        (properties.has("REACH") && ranged) ||
        (properties.has("LIGHT") && properties.has("HEAVY")) ||
        (properties.has("TWO_HANDED") && properties.has("VERSATILE"));
      set("weaponProperties", clash ? t("items.editor.errors.properties") : "");
    }

    if (form.category === "ARMOR") {
      set("armorCategory", values.armorCategory ? "" : required);
      set("dexterityMode", values.dexterityMode ? "" : required);
      if (form.dexterityMode === "CAPPED") set("dexterityCap", values.dexterityCap === null ? required : whole(values.dexterityCap, 0, 10));
      set("strengthRequirement", whole(values.strengthRequirement, 1, 30));
    }
    if (ARMORED.has(form.category)) {
      set("baseArmorClass", values.baseArmorClass === null ? required : whole(values.baseArmorClass, 0, 30));
    }
    if (form.category === "TOOL") set("toolCategory", values.toolCategory ? "" : required);
    if (form.category === "CONTAINER") {
      set("capacityValue", amount(values.capacityValue) || (values.capacityValue === 0 ? t("items.editor.errors.positive") : ""));
      set("capacityUnit", values.capacityValue !== null && !values.capacityUnit ? required : "");
      set("capacityWeight", amount(values.capacityWeight) || (values.capacityWeight === 0 ? t("items.editor.errors.positive") : ""));
    }

    if (values.isMagical) {
      set("magicItemType", values.magicItemType ? "" : required);
      set("rarity", values.rarity ? "" : required);
      if (bonusOf(form)) set("magicBonus", whole(numberOf(form.magicBonus), MAGIC_BONUS_MIN, MAGIC_BONUS_MAX));
      set("chargesMaximum", whole(values.chargesMaximum, 1, CHARGES_MAX));
    }

    const charges = values.chargesMaximum;
    const issues = checkParts(form, {
      attunable: values.attunementMode !== "NONE",
      chargesMaximum: charges !== null && Number.isInteger(charges) && charges >= 1 ? charges : null,
      magical: values.isMagical,
    });
    for (const [path, issue] of issues) {
      // i18n-dynamic: items.editor.errors.*
      partErrors[path] = t(`items.editor.errors.${issue.key}`, issue.params ?? {});
      set(path.split(".")[0] as ItemErrorField, t("items.editor.errors.rows"));
    }
    return FIELDS.every((field) => !errors[field]);
  }

  /** Marks the fields the API names (a rule the form doesn't know yet), else says it in general. */
  function messageOf(error: unknown): string {
    if (!isApiError(error)) return t(errorMessageKey(error));
    const reason = (error.details as { reason?: unknown } | null | undefined)?.reason;
    if (error.status === 409 && reason === "codeTaken") {
      errors.name = t("items.editor.errors.codeTaken");
      return t("items.editor.errors.codeTaken");
    }
    if (error.status === 400 && Array.isArray(error.details)) {
      for (const issue of error.details as Array<{ instancePath?: unknown; path?: unknown }>) {
        const path =
          typeof issue.instancePath === "string" ? issue.instancePath.split("/").slice(1) : Array.isArray(issue.path) ? issue.path.map(String) : [];
        const first = path[0];
        if (typeof first === "string" && first in FIELD_SECTIONS && !errors[first as ItemErrorField]) {
          errors[first as ItemErrorField] = t("items.editor.errors.rule");
        }
        // A row's field the API names (a feature parameter left unbound, a spell cast too low …).
        if (path.length > 1 && (PART_FIELDS as readonly string[]).includes(first ?? "")) {
          partErrors[path.join(".")] = t("items.editor.errors.rule");
        }
      }
      return t("items.editor.errors.refused");
    }
    return t(errorMessageKey(error));
  }

  /** Saves and returns the stored item, or null when nothing was sent or the API refused it. */
  async function save(): Promise<Full | null> {
    const campaignId = options.campaignId.value;
    editing.saved.value = false;
    editing.failure.value = "";
    if (!campaignId || !check()) return null;

    const current = options.item.value;
    let changes: Partial<Values> = {};
    if (current) {
      // Against what the form was filled with: after a 412 that is the newest version.
      changes = changesOf(form, editing.base());
      if (Object.keys(changes).length === 0) {
        editing.saved.value = true;
        editing.conflict.value = false;
        editing.conflictFields.value = [];
        return current;
      }
    }

    const stored = await editing.submit(
      async () => {
        if (current) {
          return (await updateMutation.mutateAsync([
            campaignId,
            current.id,
            { ...changes, expectedVersion: current.version, expectedAssetVersion: current.assetVersion } as UpdateItemBody,
          ])) as unknown as Full;
        }
        return (await createMutation.mutateAsync([campaignId, createBodyOf(form, !!options.library?.()) as unknown as CreateItemBody])) as Full;
      },
      {
        messageOf,
        reload: () =>
          current ? queryClient.invalidateQueries({ queryKey: editableItemQuery(campaignId, current.id).queryKey }) : Promise.resolve(),
      },
    );
    if (!stored) return null;
    queryClient.setQueryData(editableItemQuery(campaignId, stored.id).queryKey, stored);
    await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "items") });
    return stored;
  }

  return {
    form,
    errors,
    partErrors,
    failure: editing.failure,
    conflict: editing.conflict,
    asked: editing.asked,
    keep: editing.keep,
    busy: editing.busy,
    dirty: editing.dirty,
    unsaved: editing.unsaved,
    reset,
    save,
  };
}
