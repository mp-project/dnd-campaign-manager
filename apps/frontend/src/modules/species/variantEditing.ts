import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { reactive, type Ref, watch } from "vue";

import { errorMessageKey } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { numberOf } from "@/core/ui/formRows";
import { useVersionedForm } from "@/core/ui/versionedForm";
import { checkGrant, grantOf, grantRowOf, plainBindingOf } from "@/modules/features/grants";

import {
  createSpeciesVariant,
  type CreateVariantBody,
  type FullSpecies,
  type FullVariant,
  updateSpeciesVariant,
  type UpdateVariantBody,
} from "./api";
import { useSpeciesI18n } from "./i18n";
import { editableVariantQuery } from "./queries";
import { type Issue, refusalOf, ruleText, type SpeciesGrantRow, type VariantBinding } from "./speciesEditing";

const NAME_MAX = 160;
const SUMMARY_MAX = 500;
const TEXT_MAX = 50_000;
const PART_MAX = 50;
const LEVEL_MAX = 20;

type Grant = FullVariant["featureGrants"][number];

/**
 * The variant editor's form. `releasedToPlayers` says whether the variant goes to the players with
 * its species (decision of 06.12.); off keeps it to the game master ("Nur SL").
 */
export type VariantForm = {
  name: string;
  summary: string;
  status: "DRAFT" | "ACTIVE";
  releasedToPlayers: boolean;
  variantGroupCode: string;
  featureGrants: SpeciesGrantRow[];
  description: string;
};

const byOrder = <T extends { displayOrder: number }>(entries: readonly T[]) => [...entries].sort((a, b) => a.displayOrder - b.displayOrder);

function formOf(variant: FullVariant): VariantForm {
  return {
    name: variant.name,
    summary: variant.summary ?? "",
    status: variant.status === "DRAFT" ? "DRAFT" : "ACTIVE",
    releasedToPlayers: variant.releasedToPlayers,
    variantGroupCode: variant.variantGroupCode,
    featureGrants: byOrder(variant.featureGrants).map((grant) => ({ ...grantRowOf(grant), level: String(grant.minimumCharacterLevel) })),
    description: variant.description ?? "",
  };
}

/** A new variant of a group (the first one without a group given), going with its species. */
export function blankVariantForm(group = ""): VariantForm {
  return { name: "", summary: "", status: "ACTIVE", releasedToPlayers: true, variantGroupCode: group, featureGrants: [], description: "" };
}

/** What the form stands for, as the API's fields. */
function valuesOf(form: VariantForm) {
  return {
    name: form.name.trim(),
    summary: form.summary.trim() || null,
    status: form.status,
    releasedToPlayers: form.releasedToPlayers,
    variantGroupCode: form.variantGroupCode,
    featureGrants: form.featureGrants.map(
      (row, index): Grant => ({
        ...grantOf(row, index),
        minimumCharacterLevel: numberOf(row.level) ?? 1,
        bindings: row.bindings.map((binding) => plainBindingOf(binding) as Grant["bindings"][number]),
      }),
    ),
    description: form.description.trim() || null,
  };
}
type Values = ReturnType<typeof valuesOf>;

/** The keys of the form whose errors the editor shows, and the section each one is in. */
export const VARIANT_FIELD_SECTIONS = {
  name: "basics",
  summary: "basics",
  variantGroupCode: "basics",
  featureGrants: "features",
  description: "text",
} as const;
export type VariantErrorField = keyof typeof VARIANT_FIELD_SECTIONS;
export type VariantSection = (typeof VARIANT_FIELD_SECTIONS)[VariantErrorField] | "picture" | "links" | "history";
const FIELDS = Object.keys(VARIANT_FIELD_SECTIONS) as VariantErrorField[];

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The fields an update sends: those whose value differs from what the form started from. */
export function variantChangesOf(form: VariantForm, base: VariantForm): Partial<Values> {
  const next = valuesOf(form);
  const before = valuesOf(base);
  return Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(value, before[key as keyof Values]))) as Partial<Values>;
}

/** A create request, without empty values. */
export function variantCreateBodyOf(form: VariantForm): Record<string, unknown> {
  return Object.fromEntries(Object.entries(valuesOf(form)).filter(([, value]) => value !== null));
}

/**
 * The API's rules for a variant, as issues by path (`name`, `featureGrants.0.level` …). `species`
 * is the variant's species: its groups are what may be chosen and its grants may be upgraded or
 * replaced; `others` are the species' other variants, whose grant keys are taken.
 */
export function checkVariant(
  form: VariantForm,
  species: Pick<FullSpecies, "variantGroups" | "featureGrants">,
  others: readonly VariantBinding[] = [],
): Map<string, Issue> {
  const issues = new Map<string, Issue>();
  const add = (path: string, issue: Issue | null) => {
    if (issue && !issues.has(path)) issues.set(path, issue);
  };
  const whole = (value: string, min: number, max: number): Issue | null => {
    const number = numberOf(value);
    if (number === null) return { key: "required" };
    if (!Number.isInteger(number)) return { key: "wholeNumber" };
    return number < min || number > max ? { key: "range", params: { min, max } } : null;
  };

  const name = form.name.trim();
  add("name", !name ? { key: "variantNameRequired" } : name.length > NAME_MAX ? { key: "tooLong", params: { max: NAME_MAX } } : null);
  if (form.summary.trim().length > SUMMARY_MAX) add("summary", { key: "tooLong", params: { max: SUMMARY_MAX } });
  if (!species.variantGroups.some((group) => group.code === form.variantGroupCode)) add("variantGroupCode", { key: "variantGroupRequired" });

  if (form.featureGrants.length > PART_MAX) add("featureGrants", { key: "rowsMax", params: { max: PART_MAX } });
  const taken = new Set([...species.featureGrants, ...others.flatMap((variant) => variant.featureGrants)].map((grant) => grant.key));
  const keys = new Set<string>();
  form.featureGrants.forEach((row, index) => {
    const at = (field: string) => `featureGrants.${index}.${field}`;
    // A stored clash (written before the check, or a variant added meanwhile) shows at the row's feature: the key itself isn't shown.
    if (keys.has(row.key) || taken.has(row.key)) add(at("featureAssetId"), { key: "grantKeyTaken" });
    keys.add(row.key);
    add(at("level"), whole(row.level, 1, LEVEL_MAX));
    checkGrant(row, at, add);
    // An upgrade or replacement changes a feature the species or this variant grants, at the same level or earlier.
    if (row.operation !== "GRANT" && row.targetFeatureAssetId && row.targetFeatureAssetId !== row.featureAssetId) {
      const level = numberOf(row.level) ?? 1;
      const levels = [
        ...species.featureGrants.filter((grant) => grant.featureAssetId === row.targetFeatureAssetId).map((grant) => grant.minimumCharacterLevel),
        ...form.featureGrants.filter((other) => other !== row && other.featureAssetId === row.targetFeatureAssetId).map((other) => numberOf(other.level) ?? 1),
      ];
      if (!levels.length) add(at("targetFeatureAssetId"), { key: "targetNotGrantedVariant" });
      else if (levels.every((target) => target > level)) add(at("level"), { key: "beforeTarget" });
    }
  });
  if (form.description.trim().length > TEXT_MAX) add("description", { key: "tooLong", params: { max: TEXT_MAX } });
  return issues;
}

const fieldOf = (path: string): VariantErrorField | null => {
  const first = path.split(".")[0] ?? "";
  return first in VARIANT_FIELD_SECTIONS ? (first as VariantErrorField) : null;
};

/**
 * The editing of one variant in the game master's drawer: form, checks before sending (the API's
 * rules at the field) and saving (create, or only the changed fields with both versions), on
 * `useVersionedForm` like the species editor.
 */
export function useVariantEditing(options: {
  campaignId: Ref<string | null>;
  species: Ref<FullSpecies | null>;
  /** The variant being edited; null for a new one (or while it loads). */
  variant: Ref<FullVariant | null>;
  /** The species' other variants (their grant keys are taken). */
  others: Ref<readonly VariantBinding[]>;
  /** The group a new variant starts in. */
  group: () => string;
  key: () => unknown;
}) {
  const { t } = useSpeciesI18n();
  const queryClient = useQueryClient();
  const createMutation = useMutation({ mutationFn: (args: Parameters<typeof createSpeciesVariant>) => createSpeciesVariant(...args) });
  const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateSpeciesVariant>) => updateSpeciesVariant(...args) });

  const editing = useVersionedForm<VariantForm>({
    stored: () => (options.variant.value ? formOf(options.variant.value) : null),
    blank: () => blankVariantForm(options.group()),
    key: options.key,
    same,
  });
  const form = editing.form as VariantForm;
  const errors = reactive(Object.fromEntries(FIELDS.map((field) => [field, ""])) as Record<VariantErrorField, string>);
  const partErrors = reactive<Record<string, string>>({});
  const clearPartErrors = (prefix = "") => {
    for (const path of Object.keys(partErrors)) if (path.startsWith(prefix)) delete partErrors[path];
  };

  for (const field of FIELDS) {
    watch(
      () => form[field],
      () => {
        errors[field] = "";
        clearPartErrors(`${field}.`);
      },
      { deep: true },
    );
  }

  function clearErrors(): void {
    for (const field of FIELDS) errors[field] = "";
    clearPartErrors();
  }

  function check(): boolean {
    clearErrors();
    const species = options.species.value;
    if (!species) return false;
    for (const [path, issue] of checkVariant(form, species, options.others.value)) {
      // i18n-dynamic: species.editor.errors.*
      const message = t(`species.editor.errors.${issue.key}` as never, issue.params ?? {});
      const field = fieldOf(path);
      if (!field) continue;
      if (path.includes(".")) {
        partErrors[path] = message;
        if (!errors[field]) errors[field] = t("species.editor.errors.rows");
      } else if (!errors[field]) errors[field] = message;
    }
    return FIELDS.every((field) => !errors[field]);
  }

  function messageOf(error: unknown): string {
    const refusal = refusalOf(error);
    if (!refusal) return t(errorMessageKey(error));
    if ("codeTaken" in refusal) {
      errors.name = t("species.variants.errors.codeTaken");
      return t("species.variants.errors.codeTaken");
    }
    for (const field of refusal.fields) {
      const own = field in VARIANT_FIELD_SECTIONS ? (field as VariantErrorField) : null;
      if (own && !errors[own]) errors[own] = t("species.editor.errors.rule");
    }
    for (const part of refusal.parts) partErrors[part] = ruleText(t, refusal.forbidden[part]);
    return t("species.variants.errors.refused");
  }

  /** Saves and returns the stored variant, or null when nothing was sent or the API refused it. */
  async function save(): Promise<FullVariant | null> {
    const campaignId = options.campaignId.value;
    const species = options.species.value;
    editing.saved.value = false;
    editing.failure.value = "";
    if (!campaignId || !species || !check()) return null;

    const current = options.variant.value;
    let changes: Partial<Values> = {};
    if (current) {
      changes = variantChangesOf(form, editing.base());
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
            species.id,
            current.id,
            { ...changes, expectedVersion: current.version, expectedAssetVersion: current.assetVersion } as UpdateVariantBody,
          ])) as unknown as FullVariant;
        }
        return (await createMutation.mutateAsync([
          campaignId,
          species.id,
          variantCreateBodyOf(form) as unknown as CreateVariantBody,
        ])) as unknown as FullVariant;
      },
      {
        messageOf,
        reload: () =>
          current
            ? queryClient.invalidateQueries({ queryKey: editableVariantQuery(campaignId, species.id, current.id).queryKey })
            : Promise.resolve(),
      },
    );
    if (!stored) return null;
    queryClient.setQueryData(editableVariantQuery(campaignId, species.id, stored.id).queryKey, stored);
    await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "species") });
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
    unsaved: editing.unsaved,
    reset: () => {
      editing.discard();
      clearErrors();
    },
    save,
  };
}
