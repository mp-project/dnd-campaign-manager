/**
 * The version of Questaria people see under the logo (`AppVersionTag`), kept here by hand: raise
 * `number` with every release to `main` (major for big steps, minor for new features, patch for
 * fixes) and change `stage` when the test phase ends (`null`: no stage shown).
 */
export const APP_VERSION = { stage: "Beta", number: "1.2.0" } as const satisfies { stage: string | null; number: string };

/** While a stage is shown, Questaria is in its test phase: the first sign-in tells so, and plans can't be chosen yet. */
export const inTestPhase = APP_VERSION.stage !== null;

/** "Beta 1.2.0", or the number alone without a stage. */
export const appVersionLabel = [APP_VERSION.stage, APP_VERSION.number].filter(Boolean).join(" ");
