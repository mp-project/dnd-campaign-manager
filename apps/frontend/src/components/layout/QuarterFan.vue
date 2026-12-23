<script setup lang="ts">
/**
 * Entries fanned out over a quarter circle around a button at the bottom right (phones): five per
 * page, spread over the whole arc and the larger the fewer they are; with more pages a switch on the
 * inner circle leafs on. Lies over everything with a backdrop; the centre closes it, as do Escape and
 * a tap beside. The names (at most two lines) stand left of the buttons, the topmost one's above it.
 * With `menuLabel` a button straight above the fan opens the navigation (`menu`). `anchor` is the
 * button it comes out of.
 */
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";

import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";
import MotionPresence from "@/core/motion/MotionPresence.vue";
import { useOverlay } from "@/core/ui/overlayStack";

import { type FanItem, fanButtonSize, fanPlace } from "./quarterFan";

const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{ pages: FanItem[][]; anchor: HTMLElement | null; label: string; menuLabel?: string }>();
const emit = defineEmits<{ pick: [item: FanItem]; menu: [] }>();
const { t } = useAppI18n();

const root = ref<HTMLElement>();
const page = ref(0);
const centre = ref({ right: 0, bottom: 0, width: 0 });

function place(): void {
  const box = props.anchor?.getBoundingClientRect();
  if (!box) return;
  centre.value = {
    right: window.innerWidth - box.left - box.width / 2,
    bottom: window.innerHeight - box.top - box.height / 2,
    width: window.innerWidth,
  };
}

const radius = computed(() => Math.min(184, centre.value.width * 0.47));
const rem = (px: number) => `${px / 16}rem`;
const size = computed(() => fanButtonSize(props.pages[page.value]?.length ?? 0));
const shown = computed(() => {
  const items = props.pages[page.value] ?? [];
  return items.map((item, index) => {
    const { x, y } = fanPlace(index, items.length, radius.value);
    const above = items.length > 1 && index === items.length - 1;
    const room = above ? centre.value.width * 0.7 : centre.value.width - centre.value.right + x - size.value.button / 2 - 10;
    return {
      item,
      above,
      raised: items.length >= 5 && index === items.length - 2,
      room,
      style: { "--fan-x": `${x}px`, "--fan-y": `${y}px` },
    };
  });
});
/** Above the topmost entry and its name (two lines at most). */
const menuStyle = computed(() => ({ "--fan-x": "0px", "--fan-y": `${-(radius.value + size.value.button / 2 + 76)}px` }));

const TONES: Record<FanItem["tone"], string> = {
  action: "border-gold bg-primary text-parchment-card",
  section: "border-gold bg-parchment-card text-brand",
  page: "border-gold bg-navy-800 text-gold-light",
  window: "border-gold bg-parchment-card text-ink",
};

function close(): void {
  open.value = false;
}

function pick(item: FanItem): void {
  close();
  emit("pick", item);
}

function openMenu(): void {
  close();
  emit("menu");
}

function focusFirst(): void {
  root.value?.querySelector<HTMLElement>("[data-fan-item]")?.focus({ preventScroll: true });
}

async function turn(): Promise<void> {
  page.value = (page.value + 1) % props.pages.length;
  await nextTick();
  focusFirst();
}

watch(
  open,
  async (isOpen) => {
    if (!isOpen) {
      if (root.value?.contains(document.activeElement)) props.anchor?.focus({ preventScroll: true });
      return;
    }
    page.value = 0;
    place();
    await nextTick();
    focusFirst();
  },
  { immediate: true, flush: "post" },
);
watch(
  () => props.pages.length,
  (count) => {
    if (count === 0) close();
    else if (page.value >= count) page.value = count - 1;
  },
);

const wide = window.matchMedia("(min-width: 768px)");
const onWide = (event: MediaQueryListEvent) => event.matches && close();
window.addEventListener("resize", place);
wide.addEventListener("change", onWide);
onBeforeUnmount(() => {
  window.removeEventListener("resize", place);
  wide.removeEventListener("change", onWide);
});
useOverlay({ element: () => root.value, onEscape: close, open: () => open.value });
</script>

<template>
  <Teleport to="body">
    <MotionPresence effect="backdrop">
      <div
        v-if="open"
        class="fixed inset-0 z-66 bg-navy-950/60"
        data-overlay-backdrop
      />
    </MotionPresence>
    <Transition
      name="fan"
      :duration="{ enter: 0, leave: 160 }"
    >
      <div
        v-if="open"
        ref="root"
        role="dialog"
        aria-modal="true"
        :aria-label="label"
        tabindex="-1"
        class="fixed inset-0 z-67"
        @click.self="close"
      >
        <div
          class="absolute size-0"
          :style="{ right: `${centre.right}px`, bottom: `${centre.bottom}px` }"
        >
          <ul :key="page">
            <li
              v-for="{ item, above, raised, room, style } in shown"
              :key="item.id"
              class="fan-place"
              :style="style"
            >
              <button
                type="button"
                data-fan-item
                class="relative flex items-center justify-center rounded-full border-2 text-[1.125rem] font-semibold shadow-drawer"
                :class="item.active ? 'border-parchment-card bg-gold-light text-navy-950' : TONES[item.tone]"
                :style="{ width: rem(size.button), height: rem(size.button) }"
                :aria-current="item.active ? 'page' : undefined"
                :data-track="`fan.${item.tone}`"
                @click="pick(item)"
              >
                <Icon
                  v-if="item.icon"
                  :name="item.icon"
                  :size="size.icon"
                />
                <span
                  v-else
                  aria-hidden="true"
                >{{ item.label.charAt(0).toUpperCase() }}</span>
                <span
                  class="fan-name"
                  :class="[above ? 'fan-name-above' : 'fan-name-left', raised && 'fan-name-raised', item.active && 'text-gold-light!']"
                  :style="{ maxWidth: `${room}px` }"
                >{{ item.label }}</span>
              </button>
            </li>
          </ul>
          <div
            v-if="menuLabel"
            class="fan-place"
            :style="menuStyle"
          >
            <button
              type="button"
              class="flex size-12 items-center justify-center rounded-full border-2 border-gold bg-navy-800 text-gold-light shadow-drawer"
              :aria-label="menuLabel"
              :title="menuLabel"
              data-track="fan.menu"
              @click="openMenu"
            >
              <Icon
                name="aktion-menue"
                :size="24"
              />
            </button>
          </div>
          <button
            v-if="pages.length > 1"
            type="button"
            class="fan-centre flex size-11 flex-col items-center justify-center rounded-full border border-gold bg-navy-800 text-gold-light"
            :style="{ transform: 'translate(calc(-50% - 54px), calc(-50% - 54px))' }"
            :aria-label="t('common.fan.next', { page: page + 1, pages: pages.length })"
            data-track="fan.next"
            @click="turn"
          >
            <Icon
              name="ui-refresh"
              :size="16"
            />
            <span class="text-[0.6875rem] leading-none tabular-nums">{{ page + 1 }}/{{ pages.length }}</span>
          </button>
          <button
            type="button"
            class="fan-centre flex size-14 items-center justify-center rounded-full border-2 border-gold bg-navy-800 text-gold-light shadow-drawer"
            :style="{ transform: 'translate(-50%, -50%)' }"
            :aria-label="t('common.fan.close')"
            data-track="fan.close"
            @click="close"
          >
            <Icon
              name="aktion-schliessen"
              :size="24"
            />
          </button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.fan-place,
.fan-centre {
  position: absolute;
  top: 0;
  left: 0;
}
.fan-place {
  transform: translate(calc(-50% + var(--fan-x)), calc(-50% + var(--fan-y)));
  animation: fan-spread 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
.fan-leave-active .fan-place {
  transition:
    transform 160ms ease-in,
    opacity 160ms ease-in;
}
.fan-leave-active {
  pointer-events: none;
}
.fan-leave-to .fan-place {
  transform: translate(-50%, -50%);
  opacity: 0;
}
.fan-leave-to .fan-centre {
  opacity: 0;
}
@keyframes fan-spread {
  from {
    transform: translate(-50%, -50%);
    opacity: 0;
  }
}
.fan-name {
  position: absolute;
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  width: max-content;
  padding: 2px 8px;
  text-align: right;
  border-radius: var(--radius-control);
  background: var(--color-navy-950);
  color: var(--color-parchment-card);
  font-size: 0.875rem;
  font-weight: 400;
  line-height: 1.3;
}
.fan-name-left {
  right: calc(100% + 6px);
  top: 50%;
  transform: translateY(-50%);
}
.fan-name-raised {
  transform: translateY(-90%);
}
.fan-name-above {
  bottom: calc(100% + 6px);
  right: 0;
}
:root[data-reduced-motion] .fan-place {
  animation: none;
  transition: none;
}
</style>
