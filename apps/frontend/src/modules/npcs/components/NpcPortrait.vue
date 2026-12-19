<script setup lang="ts">
/**
 * A person's picture: its cover in a square frame, else its initials in the colour of its role.
 * The picture is decorative next to the name, unless `alt` names it (the dialog).
 */
import Avatar from "@/components/base/Avatar.vue";
import { initialsOf } from "@/core/ui/initials";
import ContentPicture from "@/modules/media/components/ContentPicture.vue";
import type { AssetCover } from "@/modules/media/api";

import type { NpcRole } from "../api";
import { NPC_ROLE_LOOK } from "../model";

withDefaults(
  defineProps<{
    campaignId: string;
    name: string;
    role: NpcRole;
    cover: AssetCover | null | undefined;
    /** Side in pixels (like `Avatar`, so persons with and without a picture stay the same size). */
    size?: number;
    variant?: "thumbnail" | "display";
    alt?: string;
    zoomable?: boolean;
  }>(),
  { size: 44, variant: "thumbnail", alt: "" },
);
</script>

<template>
  <ContentPicture
    :campaign-id="campaignId"
    :cover="cover"
    :size="size"
    :variant="variant"
    :alt="alt"
    :zoomable="zoomable"
  >
    <Avatar
      :initials="initialsOf(name)"
      :tone="NPC_ROLE_LOOK[role].avatar"
      :size="size"
      class="rounded-control!"
    />
  </ContentPicture>
</template>
