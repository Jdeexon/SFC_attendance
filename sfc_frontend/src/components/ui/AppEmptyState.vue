<script setup lang="ts">
import type { Component } from 'vue'
import AppIconChip, { type IconChipTone } from './AppIconChip.vue'

interface Props {
  icon: Component
  message: string
  tone?: IconChipTone
  dark?: boolean
}

withDefaults(defineProps<Props>(), {
  tone: 'neutral',
  dark: false,
})
</script>

<template>
  <div
    class="flex flex-col items-center justify-center rounded-[22px] px-5 py-8 text-center"
    :class="dark ? 'bg-navy-card text-muted-dark' : 'bg-white text-muted'"
  >
    <AppIconChip :icon="icon" :tone="tone" />
    <p class="mt-3 text-sm font-medium" :class="dark ? 'text-muted-dark' : 'text-muted'">
      {{ message }}
    </p>
    <div v-if="$slots.action" class="mt-4">
      <slot name="action" />
    </div>
  </div>
</template>
