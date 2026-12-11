<script setup lang="ts">
import type { Component } from 'vue'

export type IconChipTone = 'success' | 'warn' | 'info' | 'gold' | 'neutral'

interface Props {
  icon: Component
  tone?: IconChipTone
}

withDefaults(defineProps<Props>(), {
  tone: 'neutral',
})

const TONE_CLASSES: Record<IconChipTone, string> = {
  success: 'bg-success-tint text-success',
  warn: 'bg-warn-tint text-warn',
  info: 'bg-info-tint text-info',
  gold: 'bg-gold/20 text-gold-text',
  neutral: 'bg-cream text-muted',
}
</script>

<template>
  <div
    class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
    :class="TONE_CLASSES[tone]"
    aria-hidden="true"
  >
    <component :is="icon" :size="20" :stroke-width="2" />
  </div>
</template>
