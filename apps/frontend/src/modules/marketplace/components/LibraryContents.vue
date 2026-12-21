<script setup lang="ts">
/**
 * „Eigene Inhalte“ of the library page: the kinds of content the account writes outside any
 * campaign, each a link to its list in the library (`/bibliothek/<kind>`; the library is set up on
 * the first visit). Only the owner and administrators see the library's content; copies taken into
 * a campaign follow that campaign's rights. Names and icons are those of the kinds' navigation.
 */
import { computed, inject } from "vue";

import Icon from "@/components/base/Icon.vue";
import { LIBRARY_KINDS, LIBRARY_SEGMENT } from "@/core/campaign/library";
import { useAppI18n } from "@/core/i18n";
import { NAV_ITEMS } from "@/core/navigation/navigation";

const { t } = useAppI18n();
const navItems = inject(NAV_ITEMS, []);

const kinds = computed(() =>
  LIBRARY_KINDS.flatMap((kind) => {
    const item = navItems.find((entry) => entry.id === kind.nav);
    return item ? [{ slug: kind.slug, path: kind.path, label: t(item.label), icon: item.icon }] : [];
  }),
);
</script>

<template>
  <section
    class="grid gap-4"
    aria-labelledby="library-contents"
  >
    <div>
      <h2
        id="library-contents"
        class="section-title"
      >
        {{ t("marketplace.library.contents.title") }}
      </h2>
      <p class="mt-1 text-ink-2">
        {{ t("marketplace.library.contents.subtitle") }}
      </p>
    </div>
    <ul class="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
      <li
        v-for="kind in kinds"
        :key="kind.slug"
      >
        <RouterLink
          :to="`/k/${LIBRARY_SEGMENT}/${kind.path}`"
          class="card flex h-full items-center gap-2 px-3 py-4 text-ink sm:gap-3 sm:px-4 hover:border-gold"
          :data-track="`marketplace.library.contents.${kind.slug}`"
        >
          <Icon
            :name="kind.icon"
            :size="24"
            class="shrink-0 text-primary"
          />
          <span class="min-w-0 font-semibold hyphens-auto wrap-anywhere">{{ kind.label }}</span>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>
