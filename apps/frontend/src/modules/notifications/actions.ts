import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { ref } from "vue";

import { errorMessageKey } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";
import { logger } from "@/core/log/logger";

import { archiveLetter, deleteLetter, type Letter, readAllLetters, readLetter, restoreLetter } from "./api";
import { reloadLetters } from "./queries";

/**
 * What can be done with a letter, in the dialog and the inbox alike. Each action loads the letters
 * again and tells whether it worked; `failure` holds the translated error, `busy` the letter it runs for.
 */
export function useLetterActions() {
  const { t } = useAppI18n();
  const queryClient = useQueryClient();
  const busy = ref<string | null>(null);
  const failure = ref("");
  const readMutation = useMutation({ mutationFn: readLetter });
  const readAllMutation = useMutation({ mutationFn: readAllLetters });
  const archiveMutation = useMutation({ mutationFn: archiveLetter });
  const restoreMutation = useMutation({ mutationFn: restoreLetter });
  const deleteMutation = useMutation({ mutationFn: deleteLetter });

  async function run(key: string, work: () => Promise<unknown>): Promise<boolean> {
    busy.value = key;
    failure.value = "";
    try {
      await work();
      await reloadLetters(queryClient);
      return true;
    } catch (error) {
      failure.value = t(errorMessageKey(error));
      return false;
    } finally {
      busy.value = null;
    }
  }

  /** Reading is only a mark: a failure is noted, and the next opening tries again. */
  async function markRead(letter: Letter): Promise<void> {
    if (letter.readAt) return;
    try {
      await readMutation.mutateAsync(letter.id);
      await reloadLetters(queryClient);
    } catch (error) {
      logger.warn("Letter could not be marked read", { error });
    }
  }

  return {
    busy,
    failure,
    markRead,
    readAll: () => run("all", () => readAllMutation.mutateAsync()),
    archive: (letter: Letter) => run(letter.id, () => archiveMutation.mutateAsync(letter.id)),
    restore: (letter: Letter) => run(letter.id, () => restoreMutation.mutateAsync(letter.id)),
    remove: (letter: Letter) => run(letter.id, () => deleteMutation.mutateAsync(letter.id)),
  };
}
