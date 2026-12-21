import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { reactive, ref } from "vue";
import { useRouter } from "vue-router";

import { globalKey } from "@/core/api/queryClient";
import { campaignSegment } from "@/core/campaign/campaign";
import { LIBRARY_SEGMENT, libraryQuery } from "@/core/campaign/library";
import { useAppI18n } from "@/core/i18n";
import { useToast } from "@/core/ui/toast";

import { copyFromLibrary, saveToLibrary } from "./api";
import { useMarketplaceErrorText } from "./errors";

/** How often a copy whose library entry is being built asks again, and for how long at most. */
const PREPARING_RETRY_MS = 1500;
const PREPARING_LIMIT_MS = 120_000;

/** The library entry wasn't built in time; the copy can be started again later. */
class LibraryCopyTimeout extends Error {}

type Target = { id: string; slug: string; kind?: "CAMPAIGN" | "WORKBENCH" | "OFFICIAL" | "LIBRARY" };

/**
 * Copies library content into a campaign (`copyFromLibrary`): while the library entry holding it is
 * built, `preparing` is true and the copy asks again, then the campaign's import drawer opens with
 * the import, checked and confirmed there. An error is a toast.
 */
export function useLibraryCopy() {
  const { t } = useAppI18n();
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const errorText = useMarketplaceErrorText();
  const preparing = ref(false);

  const copy = useMutation({
    mutationFn: async (input: { campaign: Target } & ({ assetIds: string[] } | { packageId: string })) => {
      const body = "assetIds" in input ? { assetIds: input.assetIds } : { packageId: input.packageId };
      const until = Date.now() + PREPARING_LIMIT_MS;

      for (;;) {
        const answer = await copyFromLibrary(input.campaign.id, body);

        if (answer.status === "STARTED" && answer.import) return { campaign: input.campaign, importId: answer.import.id };
        if (Date.now() > until) throw new LibraryCopyTimeout();
        preparing.value = true;
        // The worker builds the library entry; asking again is cheaper than waiting for realtime here.
        await new Promise((resolve) => setTimeout(resolve, PREPARING_RETRY_MS));
      }
    },
    onSuccess: ({ campaign, importId }) => {
      void queryClient.invalidateQueries({ queryKey: globalKey("marketplace") });
      void router.push({ name: "campaign-settings-data-import", params: { campaign: campaignSegment(campaign) }, query: { import: importId } });
    },
    onError: (error) =>
      toast.show(error instanceof LibraryCopyTimeout ? t("marketplace.libraryCopy.timeout") : errorText(error), { tone: "danger" }),
    onSettled: () => {
      preparing.value = false;
    },
  });

  return reactive({ copy, preparing });
}

/**
 * Copies content of the open campaign into the account's library (set up on first use): an import
 * there, opened in the library's import drawer to be checked and confirmed.
 */
export function useLibrarySave() {
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const errorText = useMarketplaceErrorText();

  return useMutation({
    mutationFn: async (input: { campaignId: string; assetIds: string[] }) => {
      await queryClient.fetchQuery(libraryQuery);
      return saveToLibrary(input.campaignId, input.assetIds);
    },
    onSuccess: (started) =>
      void router.push({ name: "campaign-settings-data-import", params: { campaign: LIBRARY_SEGMENT }, query: { import: started.id } }),
    onError: (error) => toast.show(errorText(error), { tone: "danger" }),
  });
}
