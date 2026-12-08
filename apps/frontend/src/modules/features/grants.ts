import { ABILITIES } from "@/core/rules/vocabulary";
import { freeKey, numberOf } from "@/core/ui/formRows";

/**
 * Features granted by other content (items, feats, later species, backgrounds, classes) as the
 * editors' forms hold them: the feature, whether it is granted, upgrades or replaces another one,
 * and how its parameters get their values: fixed, from the character, or (feats) from the answer to
 * one of the content's choices. Each module adds what only it has (an item's activation).
 */

export const GRANT_OPERATIONS = ["GRANT", "UPGRADE", "REPLACE"] as const;
type GrantOperation = (typeof GRANT_OPERATIONS)[number];

/** Values of the character a parameter may take, as the API allows them for grants. */
export const BINDING_CONTEXT_KEYS = [
  "level.character",
  "proficiencyBonus",
  ...ABILITIES.flatMap((ability) => [`ability.${ability}`, `ability.${ability}.modifier`]),
] as const;

/**
 * A binding as the API stores it; `choiceKey` only where the content has choices (feats, classes),
 * `trackKey` only where it has a table of values per level (classes).
 */
export type StoredBinding = {
  parameterKey: string;
  bindingSource: "STATIC" | "CONTEXT" | "FEAT_CHOICE" | "CLASS_CHOICE" | "PROGRESSION_TRACK";
  staticValue?: unknown;
  contextKey: string | null;
  choiceKey?: string | null;
  trackKey?: string | null;
};

export type BindingRow = {
  parameterKey: string;
  source: "STATIC" | "CONTEXT" | "CHOICE" | "TRACK";
  /** How the static value is typed: a number, a switch, text, or a value kept as stored. */
  kind: "NUMBER" | "BOOLEAN" | "TEXT" | "RAW";
  text: string;
  flag: boolean;
  raw: unknown;
  contextKey: string;
  choiceKey: string;
  trackKey: string;
};

export type GrantRow = {
  key: string;
  featureAssetId: string | null;
  operation: GrantOperation;
  targetFeatureAssetId: string | null;
  bindings: BindingRow[];
};

function bindingRowOf(binding: StoredBinding): BindingRow {
  const value = binding.staticValue;
  return {
    parameterKey: binding.parameterKey,
    source:
      binding.bindingSource === "FEAT_CHOICE" || binding.bindingSource === "CLASS_CHOICE"
        ? "CHOICE"
        : binding.bindingSource === "PROGRESSION_TRACK"
          ? "TRACK"
          : binding.bindingSource,
    kind: typeof value === "number" ? "NUMBER" : typeof value === "boolean" ? "BOOLEAN" : typeof value === "string" ? "TEXT" : "RAW",
    text: typeof value === "number" || typeof value === "string" ? String(value) : "",
    flag: value === true,
    raw: value,
    contextKey: binding.contextKey ?? "",
    choiceKey: binding.choiceKey ?? "",
    trackKey: binding.trackKey ?? "",
  };
}

/** A new grant with a key none of `keys` has (grant keys of the content, of every kind). */
export const blankGrant = (keys: readonly { key: string }[]): GrantRow => ({
  key: freeKey("feature", keys),
  featureAssetId: null,
  operation: "GRANT",
  targetFeatureAssetId: null,
  bindings: [],
});

/** The common part of a stored grant, as a row. */
export function grantRowOf(grant: {
  key: string;
  featureAssetId: string;
  operation: GrantOperation;
  targetFeatureAssetId: string | null;
  bindings: readonly StoredBinding[];
}): GrantRow {
  return {
    key: grant.key,
    featureAssetId: grant.featureAssetId,
    operation: grant.operation,
    targetFeatureAssetId: grant.targetFeatureAssetId,
    bindings: grant.bindings.map(bindingRowOf),
  };
}

/** The fixed value a binding row stands for. */
function staticValueOf(row: BindingRow): unknown {
  const value =
    row.kind === "RAW" ? row.raw : row.kind === "BOOLEAN" ? row.flag : row.kind === "NUMBER" ? numberOf(row.text) : row.text.trim();
  return value ?? null;
}

/** A binding as the API takes it, for content with choices (feats). */
export function bindingOf(row: BindingRow): Omit<Required<StoredBinding>, "trackKey"> {
  const base = { parameterKey: row.parameterKey, staticValue: null, contextKey: null, choiceKey: null };
  if (row.source === "CONTEXT") return { ...base, bindingSource: "CONTEXT", contextKey: row.contextKey || null };
  if (row.source === "CHOICE") return { ...base, bindingSource: "FEAT_CHOICE", choiceKey: row.choiceKey || null };
  return { ...base, bindingSource: "STATIC", staticValue: staticValueOf(row) };
}

/** A binding of a class or subclass: fixed, from the character, a choice of the class, or a column of its table. */
export function classBindingOf(row: BindingRow) {
  const base = { parameterKey: row.parameterKey, staticValue: null as unknown, contextKey: null as string | null, choiceKey: null as string | null, trackKey: null as string | null };
  if (row.source === "CONTEXT") return { ...base, bindingSource: "CONTEXT" as const, contextKey: row.contextKey || null };
  if (row.source === "CHOICE") return { ...base, bindingSource: "CLASS_CHOICE" as const, choiceKey: row.choiceKey || null };
  if (row.source === "TRACK") return { ...base, bindingSource: "PROGRESSION_TRACK" as const, trackKey: row.trackKey || null };
  return { ...base, bindingSource: "STATIC" as const, staticValue: staticValueOf(row) };
}

/** A binding of content without choices (items): fixed or from the character, no `choiceKey`. */
export function plainBindingOf(row: BindingRow): Omit<StoredBinding, "choiceKey"> & { bindingSource: "STATIC" | "CONTEXT" } {
  const { choiceKey, ...binding } = bindingOf(row.source === "CHOICE" || row.source === "TRACK" ? { ...row, source: "STATIC" } : row);
  void choiceKey;
  return binding as Omit<StoredBinding, "choiceKey"> & { bindingSource: "STATIC" | "CONTEXT" };
}

/** The common part of a grant as the API takes it, in the given place of the list. */
export function grantOf(row: GrantRow, displayOrder: number) {
  return {
    key: row.key,
    featureAssetId: row.featureAssetId ?? "",
    operation: row.operation,
    targetFeatureAssetId: row.operation === "GRANT" ? null : row.targetFeatureAssetId,
    displayOrder,
  };
}

/** Message keys of the checks with their parameters, as the editors' issue lists hold them. */
type Issue = { key: string; params?: Record<string, number> };

/**
 * The API's rules for one grant, reported at `at(<field>)`: a feature, a target for upgrades and
 * replacements (not the feature itself), and a value for every binding. Message keys `required`,
 * `selfTarget`, `number`, `tooLong` exist in every editor that uses them.
 */
export function checkGrant(row: GrantRow, at: (field: string) => string, add: (path: string, issue: Issue) => void): void {
  const required: Issue = { key: "required" };
  if (!row.featureAssetId) add(at("featureAssetId"), required);
  if (row.operation !== "GRANT") {
    if (!row.targetFeatureAssetId) add(at("targetFeatureAssetId"), required);
    else if (row.targetFeatureAssetId === row.featureAssetId) add(at("targetFeatureAssetId"), { key: "selfTarget" });
  }
  row.bindings.forEach((binding, index) => {
    const path = at(`bindings.${index}`);
    if (binding.source === "CONTEXT") {
      if (!binding.contextKey) add(path, required);
    } else if (binding.source === "CHOICE") {
      if (!binding.choiceKey) add(path, required);
    } else if (binding.source === "TRACK") {
      if (!binding.trackKey) add(path, required);
    } else if (binding.kind === "NUMBER") {
      const number = numberOf(binding.text);
      if (number === null) add(path, required);
      else if (Number.isNaN(number)) add(path, { key: "number" });
    } else if (binding.kind === "TEXT" && binding.text.trim().length > 200) {
      add(path, { key: "tooLong", params: { max: 200 } });
    }
  });
}
