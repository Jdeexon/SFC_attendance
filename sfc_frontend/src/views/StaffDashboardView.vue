<script setup lang="ts">
import { useRouter } from 'vue-router'
import { LogOut } from 'lucide-vue-next'
import SfcEmblem from '@/components/SfcEmblem.vue'
import { useSfcStore } from '@/stores/sfcStore'

const store = useSfcStore()
const router = useRouter()

function signOut() {
  store.logoutStudent()
  router.replace({ name: 'signin' })
}
</script>

<template>
  <main class="min-h-screen bg-[#FDFCF9] text-[#0B162C]">
    <header class="border-b border-[#E7DECB] bg-white">
      <div class="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <div class="flex items-center gap-3">
          <SfcEmblem variant="dark" size="sm" />
          <div>
            <p class="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9F7C30]">Attendance Staff</p>
            <p class="font-semibold">{{ store.accountName }}</p>
          </div>
        </div>
        <button type="button" class="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#E7DECB] px-3 text-xs font-bold uppercase tracking-wider text-[#3A465E] hover:border-[#0B162C]" @click="signOut">
          <LogOut class="h-4 w-4" aria-hidden="true" /> Sign out
        </button>
      </div>
    </header>
    <section class="mx-auto max-w-5xl px-5 py-12 sm:px-8">
      <p class="text-xs font-bold uppercase tracking-[0.2em] text-[#9F7C30]">Staff Portal</p>
      <h1 class="mt-2 font-serif text-3xl font-semibold sm:text-4xl">Welcome, {{ store.accountName }}</h1>
      <div class="mt-7 rounded-xl border border-[#E7DECB] bg-white p-6">
        <h2 class="font-semibold">Your staff account is active</h2>
        <p class="mt-2 text-sm leading-relaxed text-[#647087]">
          Attendance scanning and event assignment tools are not available yet. Your system administrator can provide access details when those tools are enabled.
        </p>
      </div>
    </section>
  </main>
</template>
