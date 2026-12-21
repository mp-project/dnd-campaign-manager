<script setup lang="ts">
/**
 * The shell of the game table: the whole screen for the running session, without the app's sidebar
 * and bars. The page brings its own head (named view `head`) and fills the surface below it, where it
 * scrolls itself; pinned windows, drawers and the modules' surfaces in the same places as in the AppShell.
 */
import ShellParts from "@/components/layout/ShellParts.vue";
import PinnedWindowsHost from "@/app/contentWindows/PinnedWindowsHost.vue";
import { usePinnedContent } from "@/core/content/pinnedContent";

const pins = usePinnedContent();
</script>

<template>
  <div class="flex h-dvh flex-col overflow-hidden bg-navy-950">
    <RouterView name="head" />
    <!-- --pinned-room: room for pinned windows on the right (desktop); the work surface gives way. -->
    <div
      class="relative min-h-0 flex-1"
      :style="{ '--pinned-room': `${pins.reserved}px` }"
    >
      <main
        id="main"
        class="absolute inset-0 overflow-hidden bg-backdrop md:right-(--pinned-room)"
      >
        <RouterView />
      </main>
      <ShellParts place="surface" />
      <PinnedWindowsHost own-button />
      <div
        id="overlay-host"
        class="pointer-events-none absolute inset-0 z-45 overflow-hidden *:pointer-events-auto"
      />
    </div>
  </div>
</template>
