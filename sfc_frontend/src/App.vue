<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { CheckCircle2 } from 'lucide-vue-next'
import { useSfcStore } from '@/stores/sfcStore'

const store = useSfcStore()
const route = useRoute()
const hasBottomNav = computed(() => route.name === 'student-dashboard')
</script>

<template>
  <div class="min-h-screen bg-[#FDFCF9] text-[#0B162C]">
    <RouterView v-slot="{ Component }">
      <Transition name="page-fade" mode="out-in">
        <component :is="Component" />
      </Transition>
    </RouterView>

    <!-- Subtle Feedback Toast -->
    <Transition
      enter-active-class="transition duration-250 ease-out"
      enter-from-class="opacity-0 translate-y-3"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition duration-200 ease-in"
      leave-from-class="opacity-100 translate-y-0"
      leave-to-class="opacity-0 translate-y-3"
    >
      <div
        v-if="store.toastMessage"
        role="status"
        class="fixed right-4 z-50 flex max-w-sm items-center gap-3 border border-[#C8A24E] bg-[#0B162C] px-5 py-3.5 text-sm text-[#FAF7F0] shadow-xl sm:right-6"
        :class="hasBottomNav ? 'bottom-20 sm:bottom-24' : 'bottom-6'"
      >
        <CheckCircle2 class="h-4 w-4 shrink-0 text-[#E4C982]" />
        <span>{{ store.toastMessage }}</span>
      </div>
    </Transition>
  </div>
</template>
