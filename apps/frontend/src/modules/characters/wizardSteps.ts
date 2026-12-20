import type { CharacterChoice } from "./api";

/** The steps of creating a character, in their order; feats and spells only where the build has any. */
export const WIZARD_STEPS = ["species", "classes", "background", "abilities", "feats", "spells", "equipment", "details", "summary"] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];

/** From this level on classes give feats, so the step appears. */
export const FEATS_FROM_LEVEL = 4;

/** What a step still lacks: a `required` part stops the way on, the rest may be chosen later. `anchor` is its element. */
export type Missing = { anchor: string; label: string; required: boolean };

/** `done`: nothing missing; `open`: left with something missing; `ahead`: not reached yet. */
type StepState = "current" | "done" | "open" | "ahead";
export type ShownStep = { id: WizardStep; label: string; state: StepState; reachable: boolean };

export const isWizardStep = (value: unknown): value is WizardStep => (WIZARD_STEPS as readonly unknown[]).includes(value);

export const choiceAnchor = (choice: Pick<CharacterChoice, "id">) => `choice-${choice.id}`;

/** The step a choice is answered in: the part of the build its answer goes into. */
export const stepOfChoice = (choice: Pick<CharacterChoice, "path">) => choice.path[0] as "species" | "classes" | "background" | "feats";

/**
 * How the steps stand: reachable is every step visited before, as long as no step ahead of it lacks
 * something required.
 */
export function stepStates(
  steps: readonly { id: WizardStep; label: string }[],
  current: WizardStep,
  visited: readonly WizardStep[],
  missing: Readonly<Record<WizardStep, readonly Missing[]>>,
): ShownStep[] {
  let blocked = false;
  return steps.map(({ id, label }) => {
    const seen = visited.includes(id);
    const reachable = seen && !blocked;
    if (missing[id].some((entry) => entry.required)) blocked = true;
    const state = id === current ? "current" : !seen ? "ahead" : missing[id].length ? "open" : "done";
    return { id, label, state, reachable };
  });
}
