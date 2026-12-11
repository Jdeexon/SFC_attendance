<script setup lang="ts">
interface Props {
  rows?: number
  dark?: boolean
}

withDefaults(defineProps<Props>(), {
  rows: 3,
  dark: false,
})
</script>

<template>
  <div class="space-y-3" role="status" aria-label="Loading">
    <div
      v-for="index in rows"
      :key="index"
      class="h-16 animate-pulse rounded-[22px]"
      :class="dark ? 'bg-navy-card' : 'bg-white'"
    />
  </div>
</template>
