<script setup lang="ts">
/** A slim golden rule with three diamonds, setting a special row (a slider of screens) apart from the next. */
</script>

<template>
  <div
    class="row-divider mx-auto flex max-w-[40rem] items-center gap-3 px-6"
    aria-hidden="true"
  >
    <span class="row-divider-line" />
    <span class="row-divider-diamond size-1.5" />
    <span class="row-divider-diamond size-2.5 bg-gold" />
    <span class="row-divider-diamond size-1.5" />
    <span class="row-divider-line is-end" />
  </div>
</template>

<style scoped>
.row-divider-line {
  height: 1px;
  flex: 1;
  background: linear-gradient(to right, transparent, var(--color-gold));
}
.row-divider-line.is-end {
  background: linear-gradient(to left, transparent, var(--color-gold));
}
.row-divider-diamond {
  flex: none;
  transform: rotate(45deg);
  border: 1px solid var(--color-gold);
}
</style>
