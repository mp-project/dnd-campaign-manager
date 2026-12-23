<script setup lang="ts">
/**
 * Create and edit. The editor is a child route of its list (`…/neu`, `…/:id/bearbeiten`).
 * - Desktop: parchment drawer on the right over the dimmed list, section navigation on the left,
 *   head and action footer always in reach (discard left, the object-specific save right).
 * - Mobile: full-width editor page with section tabs in one scrolling line and the actions at
 *   the bottom.
 * `v-model` is the active section; the default slot gets `{ section }`. Saving is the page's:
 * `save` is emitted, the page sends the request (`busy` meanwhile) and closes on success,
 *   a content window stays open.
 * Discard, the close button, Esc and a click beside it close (`closeTo`, else back); with
 * `unsaved` input they ask first (`useLeaveGuard`, also for browser back and closing the tab).
 * `window`: the content window beside a list (`@/core/ui/contentWindow`), wide and without dimming. On
 * a desktop the list stays usable: a click beside it closes nothing, another entry exchanges the
 * contents. `viewTo` (an editor) and `editTo` (an overview) are the other tab; discarding in an
 * editor leads to the overview. The section last open stays for the next entry.
 * It joins the overlay stack (`useOverlay`): Esc that a popup inside used (mention suggestions,
 * a picker, a dropdown) leaves the drawer open, Tab stays inside, the page behind is inert.
 * An editor that isn't a route (the feature editor, opened over whatever is open) passes
 * `closeWith` and `layer="top"`: closing calls it (asking first with unsaved input), and the drawer
 * lies above dialogs and peeks.
 * It slides in when it opens and out when it closes, also when it goes with its route (`farewell`). While it is open,
 * the mobile shell hides its top bar and the bottom bar (`shell.editorOpen`), and with little height
 * (keyboard open) the head goes too, so there is room to write.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, watch } from "vue";
import { type RouteLocationRaw, useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import CloseButton from "@/components/base/CloseButton.vue";
import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";
import StatusBadge from "@/components/base/StatusBadge.vue";
import UnsavedChangesDialog from "@/components/content/UnsavedChangesDialog.vue";
import WingSeal from "@/components/layout/WingSeal.vue";
import ParchmentFrame from "@/components/layout/ParchmentFrame.vue";
import { useAppI18n } from "@/core/i18n";
import GlideMarker from "@/core/motion/GlideMarker.vue";
import MotionPresence from "@/core/motion/MotionPresence.vue";
import { announceSaved, flowFor, useFlow } from "@/core/motion/effects";
import { useContentWindow } from "@/core/ui/contentWindow";
import { EDITOR_FIELD_FOCUS, takeRequestedFieldFocus } from "@/core/ui/editorFocus";
import { useLeaveGuard } from "@/core/ui/leaveGuard";
import { useOverlay } from "@/core/ui/overlayStack";
import { useShellStore } from "@/core/ui/shell";

type EditorSection = { id: string; label: string; mobileLabel?: string; icon?: IconName; description?: string };

const active = defineModel<string>();
const props = withDefaults(
  defineProps<{
    title: string;
    /** The content's short description, one line below its name. */
    summary?: string | null | undefined;
    sections: EditorSection[];
    status?: string;
    icon?: IconName;
    saveLabel?: string;
    closeTo?: RouteLocationRaw;
    quote?: string;
    width?: string;
    busy?: boolean;
    /** Input that isn't saved yet: closing (any way, also browser back) asks first. */
    unsaved?: boolean;
    /**
     * Whether there is something to save: false while what the form edits is still loading (or
     * failed, or the campaign is read-only), so a click can't send an empty form as a new entry.
     */
    ready?: boolean;
    /** Closes an editor that isn't a route (instead of leaving it). */
    closeWith?: () => void;
    /** `top`: among dialogs and peeks (same layer, opened later so above the one it came from), else over the work surface. */
    layer?: "page" | "top";
    /** The content window beside a list instead of a dialog over it. */
    window?: boolean;
    /** Where the overview of the edited content is (its tab beside the editor). */
    viewTo?: RouteLocationRaw;
    /** Name of the overview's tab where it belongs to the content above (a variant's species). */
    viewLabel?: string;
    /** In an overview: where its editor is, for those who may change it. */
    editTo?: RouteLocationRaw;
  }>(),
  {
    status: undefined,
    icon: undefined,
    saveLabel: undefined,
    closeTo: undefined,
    quote: undefined,
    width: "780px",
    ready: true,
    closeWith: undefined,
    layer: "page",
    viewTo: undefined,
    viewLabel: undefined,
    editTo: undefined,
  },
);
/** At least as wide as a dialog, and where there is room the names of the list stay readable. */
const WINDOW_WIDTH = "min(100%, max(780px, min(1320px, 100% - 24rem)))";
const emit = defineEmits<{ save: [] }>();
const slots = defineSlots<{
  default(props: { section: string | undefined }): unknown;
  /** Further buttons of the head; `confirm` runs what would replace the edited content, asking first with unsaved input. */
  actions?(props: { confirm: (action: () => void) => void }): unknown;
  /** The content's picture in the head, in place of the icon. */
  picture?(): unknown;
  /** What matters most about the content, below its name. */
  facts?(): unknown;
  "footer-extra"?(): unknown;
  /** Own actions instead of discard and save (a drawer that is no form, like the import's steps). */
  footer?(props: { close: () => void }): unknown;
}>();
const { t } = useAppI18n();
const router = useRouter();
const shell = useShellStore();

/** An overview has no sections and nothing to save. */
const overview = computed(() => props.window && props.sections.length === 0);
const tabs = computed(() => {
  if (props.viewTo) {
    return [
      { id: "view", label: props.viewLabel ?? t("common.editor.overview"), icon: "ui-eye" as const, to: props.viewTo },
      { id: "edit", label: t("common.editor.edit"), icon: "aktion-bearbeiten" as const, to: undefined },
    ];
  }
  if (!props.editTo) return [];
  return [
    { id: "view", label: t("common.editor.overview"), icon: "ui-eye" as const, to: undefined },
    { id: "edit", label: t("common.editor.edit"), icon: "aktion-bearbeiten" as const, to: props.editTo },
  ];
});

const here = router.currentRoute.value;
const shown = props.window
  ? useContentWindow({
      content: props.viewTo ? router.resolve(props.viewTo).path : here.path,
      list: here.matched.at(-2)?.path ?? "",
      stored: () => !props.viewTo && !overview.value && storedJustNow(),
    })
  : null;

if (!active.value && props.sections.length > 0) active.value = props.sections[0]!.id;
const current = computed(() => props.sections.find((section) => section.id === active.value));

const dialog = ref<{ $el: HTMLElement }>();
const body = ref<HTMLElement>();
const strip = ref<HTMLElement>();
let returnFocus: HTMLElement | null = null;

watch(active, async (section, before) => {
  if (section) shown?.rememberSection(section);
  if (body.value) body.value.scrollTop = 0;
  await nextTick();
  const at = (id: string | undefined) => props.sections.findIndex((entry) => entry.id === id);
  if (body.value && before) flowFor("section")?.section(body.value, at(section) > at(before) ? 1 : -1);
  strip.value?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ inline: "center", block: "nearest" });
});

/**
 * Closing returns to the list without a new history entry: back when the list is the previous entry
 * (the usual way in), else the list replaces the editor (opened by link or reload). So browser back
 * after closing never reopens the editor.
 */
function close(): void {
  if (props.closeWith) {
    leaveGuard.confirm(props.closeWith);
    return;
  }
  const back = (window.history.state as { back?: unknown } | null)?.back;
  if (!props.closeTo) {
    if (typeof back === "string") router.back();
    return;
  }
  if (back === router.resolve(props.closeTo).fullPath) router.back();
  else void router.replace(props.closeTo);
}

const dragging = useFlow(() => "drag");
/** Where a finger types, slides a value or scrolls sideways, it doesn't pull the drawer. */
const NO_PULL = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="slider"], canvas';

function scrollsSideways(from: HTMLElement, panel: HTMLElement): boolean {
  for (let element: HTMLElement | null = from; element && element !== panel; element = element.parentElement) {
    if (element.scrollWidth > element.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(element).overflowX)) return true;
  }
  return false;
}

/** Phones: the drawer can be pulled away to the right; with unsaved input closing asks first. */
function pull(event: PointerEvent): void {
  const panel = dialog.value?.$el;
  if (!dragging.value || !panel || props.busy || window.innerWidth >= 768) return;
  const target = event.target as HTMLElement;
  if (target.closest(NO_PULL) || scrollsSideways(target, panel)) return;
  dragging.value.drag(event, { panel, axis: "x", toward: 1, onDismiss: close });
}

function discard(): void {
  if (props.window && props.viewTo) void router.replace(props.viewTo);
  else close();
}

/** Beside the window the list stays usable; where the window covers it, it is like a dialog. */
function coversList(): boolean {
  const panel = dialog.value?.$el;
  return !panel || panel.offsetWidth >= (root.value?.offsetWidth ?? 0);
}

// Every way of closing leaves the route, so one guard covers them all.
const leaveGuard = useLeaveGuard(() => !!props.unsaved);

useOverlay({
  element: () => dialog.value?.$el,
  get modal() {
    return !props.window || coversList();
  },
  onEscape: () => {
    if (!props.busy) close();
  },
  // Like a dialog: a click beside the drawer (backdrop, sidebar, top bar) closes it.
  onOutsideClick: props.window
    ? undefined
    : () => {
        if (!props.busy) close();
      },
});

/** When the last save ended; a drawer closing right then closes because of it. */
let storedAt = 0;
const STORED_MS = 400;
const storedJustNow = () => props.busy || (storedAt > 0 && performance.now() - storedAt < STORED_MS);
const root = ref<HTMLElement>();
watch(
  () => props.busy,
  (busy) => {
    announceSaved();
    if (!busy) storedAt = performance.now();
  },
);
onBeforeUnmount(() => {
  if (storedJustNow()) {
    announceSaved();
    root.value?.setAttribute("data-motion-saved", "");
  }
});

/** A field the navigation asked to focus (`focusFieldState`), until its `FormField` appears. */
let requestedField = takeRequestedFieldFocus();
const before = shown?.sectionBefore();
if (before && props.viewTo && !requestedField && active.value === props.sections[0]?.id && props.sections.some((section) => section.id === before)) {
  active.value = before;
}
let opened = false;
let requestedInput: (() => HTMLElement | null) | null = null;

function focusInput(input: () => HTMLElement | null): boolean {
  const element = input();
  if (!element) return false;
  // While it slides in, the drawer is still outside the screen: focusing must not scroll the shell.
  element.focus({ preventScroll: true });
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) element.select();
  requestedField = null;
  return true;
}

provide(EDITOR_FIELD_FOCUS, (name, input) => {
  if (name !== requestedField) return;
  if (!opened) requestedInput = input;
  else void nextTick(() => focusInput(input));
});

onMounted(async () => {
  shell.editorOpened();
  returnFocus = document.activeElement as HTMLElement | null;
  await nextTick();
  opened = true;
  if (shown?.arrival && root.value) flowFor("drawer")?.arrive(root.value, shown.arrival);
  if (requestedInput && focusInput(requestedInput)) return;
  // Chosen from the list: the focus stays there, for the next entry.
  if (shown?.arrival && returnFocus && returnFocus !== document.body) return;
  // While it slides in, the drawer is still outside the screen: focusing it must not scroll the
  // shell sideways to bring it into view.
  dialog.value?.$el.focus({ preventScroll: true });
});
onBeforeUnmount(() => {
  shell.editorClosed();
  if (!props.window || root.value?.contains(document.activeElement)) returnFocus?.focus?.();
});
</script>

<template>
  <Teleport
    :to="layer === 'top' ? 'body' : '#overlay-host'"
    defer
  >
    <MotionPresence
      effect="drawer"
      :appear="!shown?.arrival"
      farewell
      :exchange="shown?.departure"
    >
      <div
        ref="root"
        class="inset-0 flex justify-end"
        :class="[layer === 'top' ? 'fixed z-70' : 'absolute z-30', window && 'pointer-events-none! md:right-(--pinned-room)!']"
      >
        <div
          v-if="!window"
          class="absolute inset-0 hidden bg-navy-950/55 md:block"
          aria-hidden="true"
          data-overlay-backdrop
        />
        <ParchmentFrame
          ref="dialog"
          data-motion="panel"
          tag="section"
          role="dialog"
          :aria-modal="window ? undefined : true"
          :aria-label="title"
          tabindex="-1"
          class="pointer-events-auto relative flex h-full w-full flex-col md:shadow-drawer"
          :class="dragging && 'max-md:touch-pan-y'"
          :style="{ maxWidth: window ? WINDOW_WIDTH : `min(100%, ${width})` }"
          @pointerdown="pull"
        >
          <!-- Close to the list, where the pointer is; the labelled button in the head does the same. -->
          <button
            v-if="window"
            type="button"
            tabindex="-1"
            aria-hidden="true"
            :title="t('common.editor.closeWindow')"
            class="window-handle absolute top-1/2 right-full hidden h-24 w-9 -translate-y-1/2 items-center justify-center rounded-l-card bg-primary text-parchment-card shadow-primary hover:brightness-110 lg:flex"
            data-track="editor.handle"
            :disabled="busy"
            @click="close"
          >
            <Icon
              name="ui-chevron-right"
              :size="26"
            />
          </button>
          <!-- Mobile with the keyboard open (little height): no head, the room is for writing; discard and Esc still close. -->
          <header class="mx-4 flex shrink-0 items-center gap-2 border-b border-gold/60 py-0.5 max-md:[@media(max-height:500px)]:hidden md:mx-6 md:gap-4 md:pt-5 md:pb-4">
            <WingSeal
              v-if="!window"
              :size="62"
              tone="parchment"
              class="hidden md:block"
            />
            <slot
              v-if="slots.picture"
              name="picture"
            />
            <Icon
              v-else-if="icon"
              :name="icon"
              :size="window ? 32 : 24"
              class="shrink-0 text-brand"
              :class="window ? 'max-md:size-6' : 'md:hidden'"
            />
            <!-- Mobile: one compact line (title cut short, status beside it), so the keyboard leaves room to write. -->
            <div class="flex min-w-0 flex-1 items-center gap-2 md:flex-wrap md:gap-x-4">
              <h2
                class="page-title min-w-0 truncate text-[1.125rem]! md:overflow-visible md:whitespace-normal"
                :class="window ? 'md:text-[1.75rem]! md:leading-tight!' : 'md:text-[clamp(1.625rem,2.6vw,2.375rem)]!'"
              >
                {{ title }}
              </h2>
              <StatusBadge
                v-if="status"
                :status="status"
                class="shrink-0"
              />
              <!-- What the content is, so one sees at once what is being edited. -->
              <div
                v-if="slots.facts"
                class="hidden w-full flex-wrap items-center gap-x-3 gap-y-1.5 md:flex [@media(max-height:500px)]:hidden"
              >
                <slot name="facts" />
              </div>
              <p
                v-if="summary"
                class="hidden w-full truncate font-heading text-ink-2 italic md:block [@media(max-height:620px)]:hidden"
                :title="summary"
              >
                {{ summary }}
              </p>
            </div>
            <slot
              name="actions"
              :confirm="leaveGuard.confirm"
            />
            <BaseButton
              v-if="window"
              variant="primary"
              icon="aktion-schliessen"
              :icon-size="24"
              class="min-h-12 shrink-0 max-md:min-w-12 max-md:px-0"
              data-track="editor.close"
              :disabled="busy"
              @click="close"
            >
              <span class="max-md:sr-only">{{ t("common.actions.close") }}</span>
            </BaseButton>
            <CloseButton
              v-else
              :icon-size="26"
              :label="t('common.editor.close')"
              class="shrink-0"
              data-track="editor.close"
              :disabled="busy"
              @click="close"
            />
          </header>

          <!-- Overview and editor of the same content -->
          <nav
            v-if="tabs.length > 0"
            :aria-label="t('common.editor.tabs')"
            class="mx-4 flex shrink-0 gap-2 border-b border-line py-2 max-md:[@media(max-height:500px)]:hidden md:mx-6"
          >
            <component
              :is="tab.to ? 'RouterLink' : 'span'"
              v-for="tab in tabs"
              :key="tab.id"
              v-bind="tab.to ? { to: tab.to, replace: true } : { 'aria-current': 'page' }"
              class="inline-flex min-h-11 items-center justify-center gap-2 rounded-control border px-4 font-semibold max-md:flex-1"
              :class="tab.to ? 'border-line-strong bg-parchment-card text-ink hover:bg-parchment-sunk' : 'border-primary bg-primary text-parchment-card shadow-primary'"
              :data-track="`editor.tab.${tab.id}`"
            >
              <Icon
                :name="tab.icon"
                :size="20"
                class="shrink-0"
              />
              <span class="min-w-0 truncate">{{ tab.label }}</span>
            </component>
          </nav>

          <!-- Section tabs (phones and tablets: the fields need the room) -->
          <div
            v-if="sections.length > 1"
            class="mx-4 shrink-0 border-b border-line md:mx-6 lg:hidden"
          >
            <div
              ref="strip"
              role="tablist"
              :aria-label="t('common.editor.sections')"
              class="no-scrollbar relative flex gap-1 overflow-x-auto py-1"
            >
              <GlideMarker
                class="rounded-control bg-primary"
                selector="[aria-selected=&quot;true&quot;]"
                :active="active"
              />
              <button
                v-for="section in sections"
                :key="section.id"
                type="button"
                role="tab"
                :aria-selected="active === section.id"
                data-track="editor.section"
                :data-track-detail="section.id"
                class="section-entry relative min-h-11 shrink-0 rounded-control px-4 whitespace-nowrap"
                :class="active === section.id ? 'bg-primary text-parchment-card' : 'text-ink'"
                @click="active = section.id"
              >
                {{ section.mobileLabel ?? section.label }}
              </button>
            </div>
          </div>

          <div class="flex min-h-0 flex-1">
            <!-- Section navigation (desktop) -->
            <nav
              v-if="sections.length > 1"
              :aria-label="t('common.editor.sections')"
              class="scroll-thin-light hidden w-[220px] shrink-0 flex-col overflow-y-auto border-r border-line py-4 pl-4 lg:flex"
            >
              <ul
                class="relative flex flex-col gap-1 pr-3"
                data-motion="sections"
              >
                <GlideMarker
                  tag="li"
                  class="rounded-control bg-primary shadow-primary"
                  selector="[aria-current=&quot;step&quot;]"
                  :active="active"
                />
                <li
                  v-for="section in sections"
                  :key="section.id"
                >
                  <button
                    type="button"
                    class="section-entry relative flex min-h-11 w-full items-center gap-2.5 rounded-control px-2.5 py-1 text-left text-[0.96875rem] leading-tight"
                    :class="active === section.id ? 'bg-primary text-parchment-card shadow-primary' : 'text-ink hover:bg-parchment-sunk'"
                    :aria-current="active === section.id ? 'step' : undefined"
                    data-track="editor.section"
                    :data-track-detail="section.id"
                    @click="active = section.id"
                  >
                    <Icon
                      :name="section.icon ?? 'ui-file'"
                      :size="22"
                      class="shrink-0"
                    /><span class="min-w-0 break-words hyphens-auto">{{ section.label }}</span>
                  </button>
                </li>
              </ul>
              <!-- Only with enough height; otherwise it would touch the footer. -->
              <div
                v-if="quote"
                class="mt-auto hidden flex-col items-center px-3 pt-6 text-center [@media(min-height:880px)]:flex"
              >
                <p class="font-serif text-[0.9375rem] leading-snug text-ink italic">
                  {{ quote }}
                </p>
                <span class="mt-3 h-px w-10 bg-gold" />
              </div>
            </nav>

            <div
              ref="body"
              data-motion="body"
              class="scroll-thin-light min-w-0 flex-1 overflow-y-auto px-4 py-4 md:px-6 md:py-5"
              :class="dragging && 'max-md:touch-pan-y'"
            >
              <div
                v-if="current && sections.length > 1"
                class="mb-4 hidden lg:block"
              >
                <h3 class="section-title text-[1.625rem]!">
                  {{ current.label }}
                </h3>
                <p
                  v-if="current.description"
                  class="text-ink-2"
                >
                  {{ current.description }}
                </p>
              </div>
              <slot :section="active" />
            </div>
          </div>

          <footer
            v-if="!overview || slots.footer"
            data-editor-footer
            class="mx-4 flex shrink-0 items-stretch justify-between gap-3 border-t border-line py-2 md:mx-6 md:items-center md:py-4"
          >
            <slot
              v-if="slots.footer"
              name="footer"
              :close="close"
            />
            <template v-else>
              <BaseButton
                class="shrink-0 md:min-w-36"
                data-track="editor.discard"
                :disabled="busy"
                @click="discard"
              >
                {{ t("common.actions.discard") }}
              </BaseButton>
              <slot name="footer-extra" />
              <BaseButton
                variant="primary"
                icon="aktion-speichern"
                :icon-size="22"
                class="min-w-0 flex-1 md:flex-none"
                data-track="editor.save"
                data-motion="save"
                :loading="busy"
                :disabled="!ready"
                @click="emit('save')"
              >
                {{ saveLabel ?? t("common.actions.save") }}
              </BaseButton>
            </template>
          </footer>
        </ParchmentFrame>
      </div>
    </MotionPresence>
    <!-- Inside the drawer's teleport, so it is placed after the drawer and lies above it (also on the `top` layer). -->
    <UnsavedChangesDialog :guard="leaveGuard" />
  </Teleport>
</template>
