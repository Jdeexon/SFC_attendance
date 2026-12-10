<script setup lang="ts">
import { Bell, Clock, QrCode, User } from 'lucide-vue-next'
import type { StudentDashboardTab } from '@/types/sfc'

interface Props {
  activeTab: StudentDashboardTab
  unreadCount?: number
}

const props = withDefaults(defineProps<Props>(), {
  unreadCount: 0,
})

const navItems: {
  id: StudentDashboardTab
  label: string
  icon: typeof QrCode
}[] = [
  { id: 'qr', label: 'My QR', icon: QrCode },
  { id: 'notifications', label: 'Alerts', icon: Bell },
  { id: 'history', label: 'History', icon: Clock },
  { id: 'profile', label: 'Profile', icon: User },
]
</script>

<template>
  <nav
    aria-label="Student Dashboard Navigation"
    class="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-4 right-4 z-40 mx-auto flex h-16 max-w-[390px] items-center justify-between gap-1.5 rounded-[22px] bg-navy px-2.5 shadow-[0_12px_32px_rgba(11,18,32,0.28)]"
  >
    <RouterLink
      v-for="item in navItems"
      :key="item.id"
      :to="{ name: 'student-dashboard', query: { tab: item.id } }"
      :aria-label="item.id === 'notifications' ? `Notifications (${props.unreadCount} events)` : item.label"
      :aria-current="activeTab === item.id ? 'page' : undefined"
      class="relative flex h-11 min-w-11 items-center justify-center gap-2 rounded-2xl transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
      :class="
        activeTab === item.id
          ? 'router-link-active bg-gold px-4 font-bold text-navy'
          : 'px-3 text-muted-dark hover:bg-white/5 hover:text-white'
      "
    >
      <component :is="item.icon" :size="20" :stroke-width="2" aria-hidden="true" />
      <span v-if="activeTab === item.id" class="text-xs font-bold tracking-tight whitespace-nowrap">
        {{ item.label }}
      </span>
      <span
        v-if="item.id === 'notifications' && props.unreadCount > 0"
        class="absolute right-2.5 top-2 h-2 w-2 rounded-full bg-danger"
        aria-hidden="true"
      />
    </RouterLink>
  </nav>
</template>
