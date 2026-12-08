<script setup lang="ts">
import ValueEditor from "@/components/base/ValueEditor.vue";
import ExternalLinkDialog from "@/components/content/ExternalLinkDialog.vue";
import ToastHost from "@/components/content/ToastHost.vue";

import ContentPeekHost from "./app/contentWindows/ContentPeekHost.vue";
</script>

<template>
  <RouterView />
  <ValueEditor />
  <ExternalLinkDialog />
  <ContentPeekHost />
  <ToastHost />
</template>
