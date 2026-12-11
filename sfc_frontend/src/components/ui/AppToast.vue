<script setup lang="ts">
import { AlertCircle, CheckCircle2, X } from 'lucide-vue-next'

interface Props {
  message: string | null
  variant?: 'error' | 'info'
}

withDefaults(defineProps<Props>(), {
  variant: 'error',
})

const emit = defineEmits<{
  (e: 'close'): void
}>()
</script>

<template>
  <Transition
    enter-active-class="transition duration-200 ease-out"
    enter-from-class="opacity-0 translate-y-2"
    enter-to-class="opacity-100 translate-y-0"
    leave-active-class="transition duration-150 ease-in"
    leave-from-class="opacity-100 translate-y-0"
    leave-to-class="opacity-0 translate-y-2"
  >
    <div
      v-if="message"
      :role="variant === 'error' ? 'alert' : 'status'"
      class="fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium text-white shadow-xl"
      :class="variant === 'error' ? 'bg-danger' : 'bg-navy'"
    >
      <AlertCircle v-if="variant === 'error'" :size="18" :stroke-width="2" class="shrink-0" aria-hidden="true" />
      <CheckCircle2 v-else :size="18" :stroke-width="2" class="shrink-0 text-gold" aria-hidden="true" />
      <span class="min-w-0 flex-1">{{ message }}</span>
      <button
        type="button"
        aria-label="Dismiss notification"
        class="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl text-white/80 transition-colors hover:bg-white/10 hover:text-white"
        @click="emit('close')"
      >
        <X :size="16" :stroke-width="2" aria-hidden="true" />
      </button>
    </div>
  </Transition>
</template>
