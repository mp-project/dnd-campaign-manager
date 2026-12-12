<script setup lang="ts">
/**
 * The routes of a storyline: story paths (the honest way, the betrayal) with a name, a colour the
 * canvas draws their ways in and a description. Moved up and down (the legend's order); a route a way
 * of the form is marked with can't go until no way uses it.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useAppI18n } from "@/core/i18n";

import { LIMITS, moved } from "../editorShared";
import { ROUTE_COLOR_DOT } from "../model";
import { blankRoute, ROUTE_COLORS, type RouteColor, type StorylineForm } from "../storylineEditing";

const form = defineModel<StorylineForm>("form", { required: true });
const props = defineProps<{ errors: Record<string, string> }>();

const { t } = useAppI18n();
const error = (path: string) => props.errors[path] ?? "";
// i18n-dynamic: storylines.routeColors.*
const colorName = (color: RouteColor) => t(`storylines.routeColors.${color}`);

/** Ways of the form per route key. */
const waysOn = computed(() => {
  const counts = new Map<string, number>();
  for (const connection of form.value.connections) {
    if (connection.routeKey) counts.set(connection.routeKey, (counts.get(connection.routeKey) ?? 0) + 1);
  }
  return counts;
});
</script>

<template>
  <fieldset class="flex min-w-0 flex-col gap-3">
    <legend class="text-sm font-semibold text-ink">
      {{ t("storylines.editor.routes") }}
    </legend>
    <p class="meta">
      {{ t("storylines.editor.routesHint") }}
    </p>
    <p
      v-if="error('routes')"
      class="text-danger"
      role="alert"
    >
      {{ error("routes") }}
    </p>
    <p
      v-if="!form.routes.length"
      class="text-ink-2"
    >
      {{ t("storylines.editor.noRoutes") }}
    </p>
    <div
      v-for="(route, index) in form.routes"
      :key="route.key"
      class="card-sunk flex flex-col gap-3 p-3"
    >
      <div class="flex items-start gap-2">
        <FormField
          v-slot="f"
          :label="t('storylines.editor.route', { n: index + 1 })"
          name="routes"
          required
          :error="error(`routes.${route.key}.name`)"
          class="min-w-0 flex-1"
        >
          <TextInput
            :id="f.id"
            v-model="route.name"
            :placeholder="t('storylines.editor.routePlaceholder')"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
            :aria-required="f.required || undefined"
          />
        </FormField>
        <div class="mt-7 flex shrink-0">
          <IconButton
            icon="ui-chevron-up"
            size="sm"
            :label="t('storylines.editor.moveUp', { n: index + 1 })"
            :disabled="index === 0"
            @click="form.routes = moved(form.routes, index, -1)"
          />
          <IconButton
            icon="ui-chevron-down"
            size="sm"
            :label="t('storylines.editor.moveDown', { n: index + 1 })"
            :disabled="index === form.routes.length - 1"
            @click="form.routes = moved(form.routes, index, 1)"
          />
          <IconButton
            icon="aktion-loeschen"
            size="sm"
            :label="t('storylines.editor.removeRoute', { n: index + 1 })"
            :disabled="!!waysOn.get(route.key)"
            @click="form.routes = form.routes.filter((entry) => entry.key !== route.key)"
          />
        </div>
      </div>
      <div
        role="radiogroup"
        class="flex flex-wrap items-center gap-2"
        :aria-label="t('storylines.editor.routeColor', { n: index + 1 })"
      >
        <span
          class="meta mr-1"
          aria-hidden="true"
        >{{ t("storylines.editor.routeColorLabel") }}</span>
        <label
          v-for="color in ROUTE_COLORS"
          :key="color"
          class="route-swatch"
          :title="colorName(color)"
        >
          <input
            v-model="route.color"
            type="radio"
            class="sr-only"
            :name="`route-color-${route.key}`"
            :value="color"
            :aria-label="colorName(color)"
          >
          <span
            class="block size-5 rounded-full"
            :class="ROUTE_COLOR_DOT[color]"
          />
        </label>
      </div>
      <FormField
        v-slot="f"
        :label="t('storylines.editor.routeDescription')"
        name="routes"
        :hint="t('storylines.editor.routeDescriptionHint', { max: LIMITS.routeDescription })"
        :error="error(`routes.${route.key}.description`)"
      >
        <TextInput
          :id="f.id"
          v-model="route.description"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <p
        v-if="waysOn.get(route.key)"
        class="meta"
      >
        {{ t("storylines.editor.routeInUse", waysOn.get(route.key) ?? 0, { count: waysOn.get(route.key) ?? 0 }) }}
      </p>
    </div>
    <BaseButton
      v-if="form.routes.length < LIMITS.routes"
      icon="aktion-hinzufuegen"
      size="sm"
      class="self-start"
      @click="form.routes = [...form.routes, blankRoute(form.routes)]"
    >
      {{ t("storylines.editor.addRoute") }}
    </BaseButton>
  </fieldset>
</template>

<style scoped>
.route-swatch {
  display: inline-flex;
  padding: 0.25rem;
  border: 2px solid transparent;
  border-radius: 9999px;
  cursor: pointer;
}
.route-swatch:has(input:checked) {
  border-color: var(--color-ink);
}
.route-swatch:has(input:focus-visible) {
  outline: 2px solid var(--color-gold);
  outline-offset: 2px;
}
</style>
