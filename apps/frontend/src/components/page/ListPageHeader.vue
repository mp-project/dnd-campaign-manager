<script setup lang="ts">
/**
 * Head of a content list: PageHeader plus exactly one primary action ("… erstellen") and an
 * optional menu (e.g. "Übernehmen"). On mobile the menu becomes a button with its icon and the
 * primary action a plus button; both stand in the fan of the bottom bar too. The caller decides what the viewer may do: without `createLabel` there is
 * no primary action, without `menuItems` no menu.
 * `createTo` leads to the editor route, otherwise `create` is emitted.
 * Slot `extra-actions`: more desktop actions left of the menu (e.g. a view switch).
 */
import { useTemplateRef } from "vue";
import type { RouteLocationRaw } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import IconButton from "@/components/base/IconButton.vue";
import type { IconName } from "@/components/base/iconNames";
import { useAppI18n } from "@/core/i18n";
import { offerPageOptions } from "@/core/ui/pageOptions";

import type { BreadcrumbItem } from "./AppBreadcrumb.vue";
import PageHeader from "./PageHeader.vue";

const props = defineProps<{
  title: string;
  icon?: IconName;
  subtitle?: string;
  mobileSubtitle?: string;
  breadcrumb?: BreadcrumbItem[];
  createLabel?: string;
  createTo?: RouteLocationRaw;
  menuLabel?: string;
  menuIcon?: IconName;
  menuItems?: DropdownItem[];
}>();
const emit = defineEmits<{ create: [] }>();
defineSlots<{ "extra-actions"?(): unknown }>();
const { t } = useAppI18n();

const mobileMenu = useTemplateRef<InstanceType<typeof DropdownMenu>>("mobileMenu");
offerPageOptions("action", () => [
  ...(props.createLabel
    ? [{ id: "create", label: props.createLabel, icon: "aktion-hinzufuegen" as const, to: props.createTo, action: props.createTo ? undefined : () => emit("create") }]
    : []),
  ...(props.menuItems?.length
    ? [{ id: "menu", label: props.menuLabel ?? t("common.menu.more"), icon: props.menuIcon, action: () => mobileMenu.value?.show() }]
    : []),
]);
</script>

<template>
  <PageHeader
    :title="title"
    :icon="icon"
    :subtitle="subtitle"
    :mobile-subtitle="mobileSubtitle"
    :breadcrumb="breadcrumb"
  >
    <template #actions>
      <slot name="extra-actions" />
      <DropdownMenu
        v-if="menuItems?.length && menuLabel"
        :items="menuItems"
        :label="menuLabel"
      >
        <template #trigger="{ toggle, open }">
          <BaseButton
            :icon="menuIcon"
            icon-right="ui-chevron-down"
            :aria-expanded="open"
            @click="toggle"
          >
            {{ menuLabel }}
          </BaseButton>
        </template>
      </DropdownMenu>
      <template v-if="createLabel">
        <BaseButton
          v-if="createTo"
          variant="primary"
          icon="aktion-hinzufuegen"
          :to="createTo"
        >
          {{ createLabel }}
        </BaseButton>
        <BaseButton
          v-else
          variant="primary"
          icon="aktion-hinzufuegen"
          @click="emit('create')"
        >
          {{ createLabel }}
        </BaseButton>
      </template>
    </template>
    <template
      v-if="menuItems?.length || createLabel"
      #mobile-actions
    >
      <DropdownMenu
        v-if="menuItems?.length"
        ref="mobileMenu"
        :items="menuItems"
        :label="menuLabel ?? t('common.menu.more')"
      >
        <template #trigger="{ toggle, open }">
          <IconButton
            :icon="menuIcon ?? 'aktion-mehr'"
            :label="menuLabel ?? t('common.menu.more')"
            :aria-expanded="open"
            @click="toggle"
          />
        </template>
      </DropdownMenu>
      <template v-if="createLabel">
        <BaseButton
          v-if="createTo"
          variant="primary"
          icon="aktion-hinzufuegen"
          icon-only
          :label="createLabel"
          :to="createTo"
        />
        <BaseButton
          v-else
          variant="primary"
          icon="aktion-hinzufuegen"
          icon-only
          :label="createLabel"
          @click="emit('create')"
        />
      </template>
    </template>
  </PageHeader>
</template>
