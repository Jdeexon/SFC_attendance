<script setup lang="ts">
import { Bell, ClipboardCheck, QrCode, User } from 'lucide-vue-next'
import type { StudentDashboardTab } from '@/types/sfc'

interface Props {
  activeTab: StudentDashboardTab
  notificationCount?: number
}

const props = withDefaults(defineProps<Props>(), { notificationCount: 0 })

const emit = defineEmits<{
  (e: 'update:activeTab', tab: StudentDashboardTab): void
}>()

const navItems: {
  id: StudentDashboardTab
  label: string
  icon: typeof QrCode
}[] = [
  { id: 'qr', label: 'My QR', icon: QrCode },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'history', label: 'History', icon: ClipboardCheck },
  { id: 'profile', label: 'Profile', icon: User },
]
</script>

<template>
  <nav
    aria-label="Student Dashboard Navigation"
    class="fixed inset-x-0 bottom-0 z-40 border-t border-[#E7DECB] bg-white/95 shadow-[0_-6px_24px_rgba(11,22,44,0.06)] backdrop-blur-md"
  >
    <div class="mx-auto grid max-w-2xl grid-cols-4 px-2 pb-[env(safe-area-inset-bottom)]">
      <button
        v-for="item in navItems"
        :key="item.id"
        type="button"
        @click="emit('update:activeTab', item.id)"
        :aria-current="activeTab === item.id ? 'page' : undefined"
        :aria-label="item.id === 'notifications' ? `Notifications, ${props.notificationCount} published events` : item.label"
        class="relative flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1 px-2 py-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#C8A24E]"
        :class="
          activeTab === item.id
            ? 'bg-[#FAF7F0] text-[#0B162C]'
            : 'text-[#647087] hover:bg-[#FDFCF9] hover:text-[#0B162C]'
        "
      >
        <span
          v-if="activeTab === item.id"
          class="absolute inset-x-4 top-0 h-[2.5px] bg-[#C8A24E]"
          aria-hidden="true"
        />
        <span v-if="item.id === 'notifications' && props.notificationCount > 0" class="absolute right-1/4 top-2 min-w-4 rounded-full bg-[#8A3030] px-1 text-[9px] font-bold leading-4 text-white" aria-hidden="true">{{ props.notificationCount > 99 ? '99+' : props.notificationCount }}</span>
        <component
          :is="item.icon"
          class="h-5 w-5 transition-colors"
          :class="activeTab === item.id ? 'text-[#9F7C30]' : 'text-[#647087]'"
          aria-hidden="true"
        />
        <span class="text-[11px] font-bold tracking-wide">
          {{ item.label }}
        </span>
      </button>
    </div>
  </nav>
</template>
