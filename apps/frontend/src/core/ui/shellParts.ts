import { type Component, inject, type InjectionKey } from "vue";

import type { FrontendModule, ShellSlot } from "@/core/modules";

/** Parts of the modules for the shells (`FrontendModule.shell`), provided once in `main.ts`. */
export const SHELL_PARTS: InjectionKey<Readonly<Record<ShellSlot, readonly Component[]>>> = Symbol("shellParts");

export function shellPartsOf(modules: readonly FrontendModule[]): Record<ShellSlot, Component[]> {
  return {
    header: modules.flatMap((module) => (module.shell?.header ? [module.shell.header] : [])),
    surface: modules.flatMap((module) => (module.shell?.surface ? [module.shell.surface] : [])),
  };
}

/** The parts of one slot; none where nothing was provided (tests, the bare area). */
export function useShellParts(slot: ShellSlot): readonly Component[] {
  return inject(SHELL_PARTS, { header: [], surface: [] })[slot];
}
