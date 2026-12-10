<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import {
  Calendar,
  ChartLine,
  LayoutGrid,
  LogOut,
  Menu,
  SlidersHorizontal,
  User,
  Users,
  X,
} from 'lucide-vue-next'

export type AdminMenuId = 'overview' | 'officers' | 'events' | 'students' | 'reports' | 'settings'

interface Props {
  activeMenu: AdminMenuId
  accountName: string
}

defineProps<Props>()

const emit = defineEmits<{
  (e: 'sign-out'): void
}>()

const route = useRoute()
const drawerOpen = ref(false)

watch(
  () => route.query.menu,
  () => {
    drawerOpen.value = false
  },
)

const navItems: { id: AdminMenuId; label: string; icon: typeof LayoutGrid }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'officers', label: 'Officers', icon: Users },
  { id: 'events', label: 'Events', icon: Calendar },
  { id: 'students', label: 'Students', icon: User },
  { id: 'reports', label: 'Reports', icon: ChartLine },
  { id: 'settings', label: 'Settings', icon: SlidersHorizontal },
]
</script>

<template>
  <div class="min-h-screen bg-cream text-navy md:flex">
    <!-- Mobile Top Bar (< md) -->
    <header class="sticky top-0 z-30 flex h-16 items-center justify-between bg-navy px-4 text-white md:hidden">
      <div class="flex items-center gap-2">
        <span class="text-lg font-extrabold tracking-tight text-white">SFC</span>
        <span class="text-lg font-extrabold tracking-tight text-gold">Attend</span>
      </div>
      <button
        type="button"
        aria-label="Open navigation menu"
        class="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-white hover:bg-white/10"
        @click="drawerOpen = true"
      >
        <Menu :size="22" :stroke-width="2" aria-hidden="true" />
      </button>
    </header>

    <!-- Desktop Sidebar (>= md) -->
    <aside class="hidden w-[230px] shrink-0 flex-col justify-between bg-navy p-4 text-white md:flex">
      <div>
        <div class="px-3 py-3">
          <span class="text-xl font-extrabold tracking-tight text-white">SFC</span>
          <span class="ml-1 text-xl font-extrabold tracking-tight text-gold">Attend</span>
        </div>

        <nav aria-label="System Admin Navigation" class="mt-6 space-y-1">
          <RouterLink
            v-for="item in navItems"
            :key="item.id"
            :to="{ name: 'admin-dashboard', query: { menu: item.id } }"
            class="flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors duration-150"
            :class="
              activeMenu === item.id
                ? 'bg-gold font-bold text-navy'
                : 'text-muted-dark hover:bg-white/5 hover:text-white'
            "
          >
            <component :is="item.icon" :size="18" :stroke-width="2" aria-hidden="true" />
            <span>{{ item.label }}</span>
          </RouterLink>
        </nav>
      </div>

      <div class="pt-4">
        <p class="truncate px-3 pb-2 text-xs text-muted-dark">{{ accountName }}</p>
        <button
          type="button"
          class="flex h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-sm font-semibold text-muted-dark transition-colors duration-150 hover:bg-white/5 hover:text-white"
          @click="emit('sign-out')"
        >
          <LogOut :size="18" :stroke-width="2" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </aside>

    <!-- Mobile Slide-In Drawer (< md) -->
    <Teleport to="body">
      <Transition
        enter-active-class="transition duration-200 ease-out"
        enter-from-class="opacity-0"
        enter-to-class="opacity-100"
        leave-active-class="transition duration-150 ease-in"
        leave-from-class="opacity-100"
        leave-to-class="opacity-0"
      >
        <div
          v-if="drawerOpen"
          class="fixed inset-0 z-50 flex bg-navy/60 backdrop-blur-xs md:hidden"
          @click.self="drawerOpen = false"
        >
          <aside class="flex h-full w-[250px] flex-col justify-between bg-navy p-4 text-white shadow-2xl">
            <div>
              <div class="flex items-center justify-between px-2 py-2">
                <div>
                  <span class="text-xl font-extrabold tracking-tight text-white">SFC</span>
                  <span class="ml-1 text-xl font-extrabold tracking-tight text-gold">Attend</span>
                </div>
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  class="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-muted-dark hover:bg-white/10 hover:text-white"
                  @click="drawerOpen = false"
                >
                  <X :size="20" :stroke-width="2" aria-hidden="true" />
                </button>
              </div>

              <nav aria-label="Mobile Admin Navigation" class="mt-5 space-y-1">
                <RouterLink
                  v-for="item in navItems"
                  :key="item.id"
                  :to="{ name: 'admin-dashboard', query: { menu: item.id } }"
                  class="flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors duration-150"
                  :class="
                    activeMenu === item.id
                      ? 'bg-gold font-bold text-navy'
                      : 'text-muted-dark hover:bg-white/5 hover:text-white'
                  "
                >
                  <component :is="item.icon" :size="18" :stroke-width="2" aria-hidden="true" />
                  <span>{{ item.label }}</span>
                </RouterLink>
              </nav>
            </div>

            <div class="pt-4">
              <p class="truncate px-3 pb-2 text-xs text-muted-dark">{{ accountName }}</p>
              <button
                type="button"
                class="flex h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-sm font-semibold text-muted-dark transition-colors duration-150 hover:bg-white/5 hover:text-white"
                @click="emit('sign-out')"
              >
                <LogOut :size="18" :stroke-width="2" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          </aside>
        </div>
      </Transition>
    </Teleport>

    <!-- Main Content -->
    <main class="min-w-0 flex-1 p-5 sm:p-8">
      <div class="mx-auto max-w-6xl">
        <slot />
      </div>
    </main>
  </div>
</template>
