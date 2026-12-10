<script setup lang="ts">
import type { Component } from 'vue'
import AppIconChip, { type IconChipTone } from './AppIconChip.vue'

interface Props {
  icon: Component
  tone?: IconChipTone
  value: string | number
  label: string
}

withDefaults(defineProps<Props>(), {
  tone: 'neutral',
})
</script>

<template>
  <div class="rounded-[22px] bg-white p-[18px] shadow-[0_1px_3px_rgba(11,18,32,0.04)]">
    <AppIconChip :icon="icon" :tone="tone" />
    <p class="mt-3 text-[26px] font-extrabold leading-tight tracking-tight text-navy">
      {{ value }}
    </p>
    <p class="mt-0.5 text-xs font-medium text-muted">
      {{ label }}
    </p>
  </div>
</template>
