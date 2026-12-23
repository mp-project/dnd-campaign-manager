import { type Component, markRaw, onBeforeUnmount, shallowRef } from "vue";

/** A button in the head of a picture shown whole; it gets `campaignId` and `mediaId` as props. */
export type PictureAction = Component;

const actions = shallowRef<readonly PictureAction[]>([]);

/**
 * Buttons a page adds to every picture shown whole while it is open (the game table: showing the
 * picture on the players' board). Call in a component's setup; they go with it.
 */
export function providePictureAction(action: PictureAction): void {
  const raw = markRaw(action);
  actions.value = [...actions.value, raw];
  onBeforeUnmount(() => {
    actions.value = actions.value.filter((other) => other !== raw);
  });
}

/** The buttons for a picture shown whole. */
export function usePictureActions() {
  return actions;
}
