import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import type { LetterSubject } from "@/core/letters";

import { ownPackagesQuery } from "./queries";

/** The author's package a letter is about, with the version it names; null once the package is gone. */
export function useLetterPackage(letter: () => LetterSubject) {
  const packages = useQuery(ownPackagesQuery);
  const entry = computed(() => packages.data.value?.data.find((candidate) => candidate.id === letter().subjectId) ?? null);
  const version = computed(() => entry.value?.versions.find((candidate) => candidate.label === letter().params.versionLabel) ?? null);

  return { entry, version, loading: packages.isPending };
}
