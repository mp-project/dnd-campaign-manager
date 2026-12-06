import { useQuery } from "@tanstack/vue-query";
import { type Component, computed, defineComponent, h, type PropType, shallowReactive, watch } from "vue";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

/**
 * Referenced content opens over what is open (decision of 06.12.): a dialog on top of the dialog
 * or page, closing leads back. Every kind of content names its dialog for this as `peek` in its
 * `content` entry (`definePeek`); `ContentPeekHost` (in `App.vue`) shows the stack. Going to
 * another page closes them all.
 */
export type PeekEntry = { key: number; campaignId: string; assetId: string; assetType: string; facet?: string | null };

const stack = shallowReactive<PeekEntry[]>([]);
let next = 0;

export const contentPeeks: readonly PeekEntry[] = stack;

export function openContentPeek(entry: Omit<PeekEntry, "key">): void {
  stack.push({ ...entry, key: next++ });
}

export function closeContentPeek(key: number): void {
  const index = stack.findIndex((entry) => entry.key === key);
  // Closing one also closes what was opened from it.
  if (index >= 0) stack.splice(index);
}

export function closeAllContentPeeks(): void {
  stack.splice(0);
}

/**
 * The peek of a kind: finds the content of an asset among what the campaign may use (the module's
 * catalog, keyed below `campaignKey(…, resource)` so realtime refreshes it) and shows the module's
 * dialog for it. Content that can't be found closes the peek again (`onMissing` says why).
 */
export function definePeek(options: {
  resource: string;
  find: (campaignId: string, assetId: string) => Promise<{ id: string } | null | undefined>;
  dialog: Component;
  /** The dialog's prop naming the content (`spellId`, `itemId` …). */
  idProp: string;
}): Component {
  return defineComponent({
    name: "ContentPeek",
    props: {
      campaignId: { type: String, required: true },
      assetId: { type: String, required: true },
      modelValue: { type: Boolean, required: true },
      onMissing: { type: Function as PropType<() => void>, default: undefined },
    },
    emits: ["update:modelValue"],
    setup(props, { emit }) {
      const found = useQuery(
        computed(() => ({
          queryKey: campaignKey(props.campaignId, options.resource, "of-asset", props.assetId),
          queryFn: async () => (await options.find(props.campaignId, props.assetId)) ?? null,
          ...cachePolicy("content"),
        })),
      );
      watch(
        () => found.data.value === null || found.isError.value,
        (missing) => {
          if (!missing) return;
          props.onMissing?.();
          emit("update:modelValue", false);
        },
        { immediate: true },
      );
      return () =>
        found.data.value
          ? h(options.dialog, {
              campaignId: props.campaignId,
              [options.idProp]: found.data.value.id,
              modelValue: props.modelValue,
              "onUpdate:modelValue": (value: boolean) => emit("update:modelValue", value),
            })
          : null;
    },
  });
}
