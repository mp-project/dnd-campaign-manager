<script setup lang="ts">
/**
 * A person's picture: its cover as a round portrait, else its initials in the colour of its role.
 * The picture is decorative next to the name, unless `alt` names it (the dialog).
 */
import Avatar from "@/components/base/Avatar.vue";
import { initialsOf } from "@/core/ui/initials";
import MediaImage from "@/modules/media/components/MediaImage.vue";
import type { AssetCover } from "@/modules/media/api";

import type { NpcRole } from "../api";
import { NPC_ROLE_LOOK } from "../model";

const props = withDefaults(
  defineProps<{
    campaignId: string;
    name: string;
    role: NpcRole;
    cover: AssetCover | null | undefined;
    /** Side in pixels (like `Avatar`, so persons with and without a picture stay the same size). */
    size?: number;
    variant?: "thumbnail" | "display";
    alt?: string;
  }>(),
  { size: 44, variant: "thumbnail", alt: "" },
);
</script>

<template>
  <MediaImage
    v-if="props.cover"
    :campaign-id="campaignId"
    :media-id="props.cover.mediaId"
    :alt="alt"
    :variant="variant"
    class="shrink-0 rounded-full border border-gold/60"
    :style="{ width: `${size}px`, height: `${size}px` }"
  />
  <Avatar
    v-else
    :initials="initialsOf(name)"
    :tone="NPC_ROLE_LOOK[role].avatar"
    :size="size"
    class="shrink-0"
  />
</template>
