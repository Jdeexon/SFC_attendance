<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { LogIn, Menu, UserPlus, X } from 'lucide-vue-next'
import SfcEmblem from './SfcEmblem.vue'
import { useSfcStore } from '@/stores/sfcStore'

const store = useSfcStore()
const route = useRoute()

const isScrolled = ref(false)
const activeSection = ref('home')

const navLinks = [
  { label: 'Home', hash: '#home', id: 'home' },
  { label: 'About', hash: '#about', id: 'about' },
  { label: 'Motto', hash: '#motto', id: 'motto' },
  { label: 'Vision', hash: '#vision', id: 'vision' },
  { label: 'Mission', hash: '#mission', id: 'mission' },
  { label: 'Location', hash: '#location', id: 'location' },
]

const isHomePage = computed(() => route.name === 'home')
const useSolidHeader = computed(() => !isHomePage.value || isScrolled.value)

function handleScroll() {
  isScrolled.value = window.scrollY > 36

  if (!isHomePage.value) return
  const scrollPos = window.scrollY + 140
  for (let i = navLinks.length - 1; i >= 0; i--) {
    const el = document.getElementById(navLinks[i].id)
    if (el && el.offsetTop <= scrollPos) {
      activeSection.value = navLinks[i].id
      break
    }
  }
}

function closeMobileMenu() {
  store.isMobileMenuOpen = false
}

onMounted(() => {
  window.addEventListener('scroll', handleScroll, { passive: true })
  handleScroll()
})

onUnmounted(() => {
  window.removeEventListener('scroll', handleScroll)
})
</script>

<template>
  <header
    class="fixed inset-x-0 top-0 z-40 transition-all duration-300"
    :class="
      useSolidHeader
        ? 'border-b border-[#E7DECB] bg-[#FDFCF9]/95 py-3.5 shadow-[0_8px_30px_rgba(11,22,44,0.05)] backdrop-blur-md'
        : 'bg-gradient-to-b from-[#070F1F]/80 via-[#070F1F]/35 to-transparent py-5'
    "
  >
    <div class="mx-auto flex max-w-7xl items-center justify-between px-6 lg:px-10">
      <!-- Brand -->
      <RouterLink
        :to="{ name: 'home', hash: '#home' }"
        class="group flex items-center gap-3 focus:outline-none"
        aria-label="Students for Christ Home"
      >
        <SfcEmblem :variant="useSolidHeader ? 'dark' : 'light'" size="md" />
        <div class="flex flex-col leading-none">
          <span
            class="font-serif text-lg font-semibold tracking-tight transition-colors duration-300 sm:text-xl"
            :class="useSolidHeader ? 'text-[#0B162C]' : 'text-[#FAF7F0]'"
          >
            Students for Christ
          </span>
          <span
            class="mt-1 text-[10px] font-semibold uppercase tracking-[0.22em] transition-colors duration-300"
            :class="useSolidHeader ? 'text-[#9F7C30]' : 'text-[#E4C982]'"
          >
            Christian Student Organization
          </span>
        </div>
      </RouterLink>

      <!-- Desktop Navigation -->
      <nav class="hidden items-center gap-7 lg:flex" aria-label="Primary Navigation">
        <RouterLink
          v-for="item in navLinks"
          :key="item.id"
          :to="{ name: 'home', hash: item.hash }"
          class="relative text-[13px] font-medium tracking-wide transition-colors duration-200 after:absolute after:-bottom-1.5 after:left-0 after:h-[1.5px] after:bg-[#C8A24E] after:transition-all after:duration-300"
          :class="[
            useSolidHeader
              ? 'text-[#0B162C]/80 hover:text-[#0B162C]'
              : 'text-[#FAF7F0]/85 hover:text-white',
            isHomePage && activeSection === item.id ? 'after:w-full' : 'after:w-0 hover:after:w-full',
          ]"
        >
          {{ item.label }}
        </RouterLink>
      </nav>

      <!-- Desktop Member Actions -->
      <div class="hidden items-center gap-4 lg:flex">
        <RouterLink
          :to="{ name: 'register' }"
          class="text-xs font-bold uppercase tracking-[0.14em] transition-colors"
          :class="useSolidHeader ? 'text-[#9F7C30] hover:text-[#0B162C]' : 'text-[#E4C982] hover:text-white'"
        >
          Register
        </RouterLink>
        <RouterLink
          :to="{ name: 'signin' }"
          class="inline-flex items-center gap-2 border px-4.5 py-2.5 text-xs font-bold uppercase tracking-[0.16em] transition-all duration-200"
          :class="
            useSolidHeader
              ? 'border-[#0B162C] bg-[#0B162C] text-[#FAF7F0] hover:border-[#C8A24E] hover:bg-[#112240]'
              : 'border-[#E4C982]/75 bg-[#0B162C]/50 text-[#FAF7F0] backdrop-blur-sm hover:border-[#E4C982] hover:bg-[#C8A24E] hover:text-[#0B162C]'
          "
        >
          <LogIn class="h-3.5 w-3.5" />
          <span>Sign In</span>
        </RouterLink>
      </div>

      <!-- Mobile Menu Toggle -->
      <button
        type="button"
        @click="store.isMobileMenuOpen = !store.isMobileMenuOpen"
        class="inline-flex cursor-pointer items-center justify-center p-2 transition-colors lg:hidden"
        :class="useSolidHeader ? 'text-[#0B162C]' : 'text-[#FAF7F0]'"
        :aria-expanded="store.isMobileMenuOpen"
        aria-label="Toggle navigation menu"
      >
        <X v-if="store.isMobileMenuOpen" class="h-6 w-6" />
        <Menu v-else class="h-6 w-6" />
      </button>
    </div>

    <!-- Mobile Drawer -->
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0 -translate-y-2"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100 translate-y-0"
      leave-to-class="opacity-0 -translate-y-2"
    >
      <div
        v-if="store.isMobileMenuOpen"
        class="border-b border-[#E7DECB] bg-[#FDFCF9] px-6 pb-6 pt-4 shadow-xl lg:hidden"
      >
        <nav class="flex flex-col space-y-3" aria-label="Mobile Navigation">
          <RouterLink
            v-for="item in navLinks"
            :key="item.id"
            :to="{ name: 'home', hash: item.hash }"
            @click="closeMobileMenu"
            class="border-b border-[#E7DECB]/70 pb-3 text-base font-medium text-[#0B162C] transition-colors hover:text-[#9F7C30]"
          >
            {{ item.label }}
          </RouterLink>
          <div class="pt-2">
            <RouterLink
              :to="{ name: 'register' }"
              @click="closeMobileMenu"
              class="mb-3 inline-flex min-h-11 w-full items-center justify-center gap-2 border border-[#C8A24E] px-5 py-3 text-xs font-bold uppercase tracking-[0.16em] text-[#0B162C]"
            >
              <UserPlus class="h-4 w-4" />
              <span>Register</span>
            </RouterLink>
            <RouterLink
              :to="{ name: 'signin' }"
              @click="closeMobileMenu"
              class="inline-flex w-full items-center justify-center gap-2 bg-[#0B162C] px-5 py-3.5 text-xs font-bold uppercase tracking-[0.16em] text-[#FAF7F0] transition-colors hover:bg-[#112240]"
            >
              <LogIn class="h-4 w-4 text-[#E4C982]" />
              <span>Sign In</span>
            </RouterLink>
          </div>
        </nav>
      </div>
    </Transition>
  </header>
</template>
