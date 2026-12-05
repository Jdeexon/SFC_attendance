<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import axios from 'axios'
import { Check, LogOut, RefreshCw, UserRoundCheck, X } from 'lucide-vue-next'
import SfcEmblem from '@/components/SfcEmblem.vue'
import { useSfcStore } from '@/stores/sfcStore'

const store = useSfcStore()
const router = useRouter()
const busyStudentId = ref<string | null>(null)
const errorMessage = ref('')

async function decide(studentId: string, decision: 'approve' | 'reject', studentName: string) {
  const verb = decision === 'approve' ? 'approve' : 'reject'
  if (!window.confirm(`Are you sure you want to ${verb} ${studentName}'s registration?`)) return
  busyStudentId.value = studentId
  errorMessage.value = ''
  try {
    await store.decideRegistration(studentId, decision)
  } catch (error) {
    errorMessage.value = axios.isAxiosError(error) && typeof error.response?.data?.error === 'string'
      ? error.response.data.error
      : `Could not ${verb} this registration. Please retry.`
  } finally {
    busyStudentId.value = null
  }
}

function signOut() {
  store.logoutStudent()
  router.replace({ name: 'signin' })
}
</script>

<template>
  <div class="min-h-screen bg-[#FDFCF9] text-[#0B162C]">
    <header class="border-b border-[#E7DECB] bg-white">
      <div class="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <div class="flex items-center gap-3">
          <SfcEmblem variant="dark" size="sm" />
          <div>
            <p class="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9F7C30]">System Administrator</p>
            <p class="font-semibold">{{ store.accountName }}</p>
          </div>
        </div>
        <button type="button" class="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#E7DECB] px-3 text-xs font-bold uppercase tracking-wider text-[#3A465E] hover:border-[#0B162C]" @click="signOut">
          <LogOut class="h-4 w-4" aria-hidden="true" /> Sign out
        </button>
      </div>
    </header>

    <main class="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="text-xs font-bold uppercase tracking-[0.2em] text-[#9F7C30]">Membership</p>
          <h1 class="mt-2 font-serif text-3xl font-semibold sm:text-4xl">Pending registrations</h1>
          <p class="mt-2 text-sm text-[#647087]">Review new SFC student registrations. Approving assigns a permanent Student ID and QR pass.</p>
        </div>
        <span class="rounded-full bg-[#FAF7F0] px-3 py-1.5 text-sm font-semibold">{{ store.pendingRegistrations.length }} pending</span>
      </div>

      <p v-if="errorMessage" role="alert" class="mt-6 rounded-lg border-l-2 border-[#B54747] bg-red-50 px-4 py-3 text-sm text-[#8A3030]">{{ errorMessage }}</p>

      <div v-if="store.pendingRegistrations.length" class="mt-7 grid gap-4">
        <article v-for="registration in store.pendingRegistrations" :key="registration.id" class="rounded-xl border border-[#E7DECB] bg-white p-5 shadow-sm sm:flex sm:items-center sm:justify-between sm:gap-6">
          <div class="min-w-0">
            <h2 class="font-serif text-xl font-semibold">{{ registration.fullName }}</h2>
            <p v-if="registration.email" class="mt-1 truncate text-sm text-[#3A465E]">{{ registration.email }}</p>
            <p class="mt-1 text-sm text-[#647087]">
              {{ registration.church?.name ?? 'Branch unavailable' }}
              <span v-if="registration.church?.branch_code" class="font-mono text-xs">({{ registration.church.branch_code }})</span>
              <span class="px-1">&bull;</span>
              Submitted {{ new Date(registration.createdAt).toLocaleDateString() }}
            </p>
          </div>
          <div class="mt-4 flex shrink-0 gap-2 sm:mt-0">
            <button type="button" :disabled="busyStudentId !== null" class="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#B54747]/30 px-3 text-xs font-bold text-[#8A3030] hover:bg-red-50 disabled:opacity-50" @click="decide(registration.id, 'reject', registration.fullName)">
              <X class="h-4 w-4" aria-hidden="true" /> Reject
            </button>
            <button type="button" :disabled="busyStudentId !== null" class="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#0B162C] px-4 text-xs font-bold text-white hover:bg-[#112240] disabled:opacity-50" @click="decide(registration.id, 'approve', registration.fullName)">
              <Check class="h-4 w-4 text-[#E4C982]" aria-hidden="true" />
              {{ busyStudentId === registration.id ? 'Saving…' : 'Approve' }}
            </button>
          </div>
        </article>
      </div>

      <div v-else class="mt-8 rounded-2xl border border-dashed border-[#E7DECB] bg-white px-6 py-14 text-center">
        <UserRoundCheck class="mx-auto h-9 w-9 text-[#9F7C30]" aria-hidden="true" />
        <h2 class="mt-4 font-serif text-xl font-semibold">No registrations to review</h2>
        <p class="mt-1 text-sm text-[#647087]">New student requests will appear here.</p>
        <button type="button" class="mt-5 inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#E7DECB] px-4 text-xs font-bold uppercase tracking-wider hover:border-[#0B162C]" @click="router.go(0)">
          <RefreshCw class="h-4 w-4" aria-hidden="true" /> Refresh
        </button>
      </div>
    </main>
  </div>
</template>
