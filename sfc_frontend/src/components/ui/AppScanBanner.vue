<script setup lang="ts">
import { AlertCircle, Check, XCircle } from 'lucide-vue-next'

export type ScanBannerType = 'success' | 'duplicate' | 'invalid'

interface Props {
  type: ScanBannerType | null
  name?: string
  studentId?: string
  time?: string
  message?: string
}

defineProps<Props>()
</script>

<template>
  <Transition
    enter-active-class="transition duration-200 ease-out"
    enter-from-class="opacity-0 -translate-y-2 scale-[0.98]"
    enter-to-class="opacity-100 translate-y-0 scale-100"
    leave-active-class="transition duration-150 ease-in"
    leave-from-class="opacity-100 translate-y-0 scale-100"
    leave-to-class="opacity-0 -translate-y-2 scale-[0.98]"
  >
    <div
      v-if="type === 'success'"
      role="status"
      aria-live="polite"
      class="flex items-center gap-3 rounded-2xl bg-success px-4 py-3.5 text-white shadow-lg"
    >
      <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-success">
        <Check :size="18" :stroke-width="2.5" aria-hidden="true" />
      </span>
      <div class="min-w-0 flex-1">
        <p class="text-sm font-bold leading-tight">Checked in</p>
        <p class="mt-0.5 truncate text-xs text-white/90">
          {{ name }}
          <span v-if="studentId" class="font-mono"> · {{ studentId }}</span>
          <span v-if="time"> · {{ time }}</span>
        </p>
      </div>
    </div>

    <div
      v-else-if="type === 'duplicate'"
      role="status"
      aria-live="polite"
      class="flex items-center gap-3 rounded-2xl bg-warn px-4 py-3.5 text-white shadow-lg"
    >
      <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-warn-soft/20 text-warn-soft">
        <AlertCircle :size="20" :stroke-width="2" aria-hidden="true" />
      </span>
      <div class="min-w-0 flex-1">
        <p class="text-sm font-bold leading-tight">Already checked in</p>
        <p v-if="name || studentId || time" class="mt-0.5 truncate text-xs text-white/90">
          {{ name }}
          <span v-if="studentId" class="font-mono"> · {{ studentId }}</span>
          <span v-if="time"> · {{ time }}</span>
        </p>
      </div>
    </div>

    <div
      v-else-if="type === 'invalid'"
      role="alert"
      class="flex items-center gap-3 rounded-2xl bg-danger px-4 py-3.5 text-white shadow-lg"
    >
      <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-white">
        <XCircle :size="20" :stroke-width="2" aria-hidden="true" />
      </span>
      <div class="min-w-0 flex-1">
        <p class="text-sm font-bold leading-tight">Invalid pass</p>
        <p v-if="message" class="mt-0.5 truncate text-xs text-white/90">{{ message }}</p>
      </div>
    </div>
  </Transition>
</template>
