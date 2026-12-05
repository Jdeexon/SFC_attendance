<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import axios from 'axios'
import { LogOut, UserPlus } from 'lucide-vue-next'
import SfcEmblem from '@/components/SfcEmblem.vue'
import { useSfcStore } from '@/stores/sfcStore'

const store = useSfcStore()
const router = useRouter()
const fullName = ref('')
const email = ref('')
const password = ref('')
const busy = ref(false)
const error = ref('')
const success = ref('')

async function createOfficer() {
  error.value = ''
  success.value = ''
  busy.value = true
  try {
    await store.createOfficerAccount({ fullName: fullName.value.trim(), email: email.value.trim(), password: password.value })
    success.value = 'SFC Officer account created. Share the initial password securely.'
    fullName.value = ''
    email.value = ''
    password.value = ''
  } catch (cause) {
    error.value = axios.isAxiosError(cause) && typeof cause.response?.data?.error === 'string'
      ? cause.response.data.error : 'Could not create the SFC Officer account.'
  } finally {
    busy.value = false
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
        <div class="flex items-center gap-3"><SfcEmblem variant="dark" size="sm" /><div><p class="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9F7C30]">System Admin</p><p class="font-semibold">{{ store.accountName }}</p></div></div>
        <button type="button" class="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#E7DECB] px-3 text-xs font-bold uppercase tracking-wider text-[#3A465E]" @click="signOut"><LogOut class="h-4 w-4" aria-hidden="true" /> Sign out</button>
      </div>
    </header>
    <main class="mx-auto max-w-6xl px-5 py-9 sm:px-8 sm:py-12">
      <p class="text-xs font-bold uppercase tracking-[0.2em] text-[#9F7C30]">Account management</p>
      <h1 class="mt-2 font-serif text-3xl font-semibold sm:text-4xl">SFC Officer accounts</h1>
      <p class="mt-2 max-w-2xl text-sm text-[#647087]">System Admin can create Officer accounts. Officers use the shared sign-in page and can record attendance by QR scan or Student ID.</p>
      <section class="mt-8 grid gap-8 rounded-xl border border-[#E7DECB] bg-white p-5 shadow-sm lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] sm:p-7">
        <div>
          <h2 class="font-serif text-2xl font-semibold">Create an Officer</h2>
          <form class="mt-5 space-y-4" @submit.prevent="createOfficer">
            <div><label for="officer-name" class="block text-xs font-bold uppercase tracking-wider">Full name</label><input id="officer-name" v-model="fullName" required minlength="2" maxlength="120" autocomplete="name" class="mt-2 w-full rounded-lg border border-[#E7DECB] px-4 py-3 text-sm focus:border-[#C8A24E] focus:outline-none" /></div>
            <div><label for="officer-email" class="block text-xs font-bold uppercase tracking-wider">Email</label><input id="officer-email" v-model="email" required type="email" maxlength="254" autocomplete="email" class="mt-2 w-full rounded-lg border border-[#E7DECB] px-4 py-3 text-sm focus:border-[#C8A24E] focus:outline-none" /></div>
            <div><label for="officer-password" class="block text-xs font-bold uppercase tracking-wider">Initial password</label><input id="officer-password" v-model="password" required type="password" minlength="8" autocomplete="new-password" class="mt-2 w-full rounded-lg border border-[#E7DECB] px-4 py-3 text-sm focus:border-[#C8A24E] focus:outline-none" /><p class="mt-1 text-xs text-[#647087]">At least 8 characters. Give it to the Officer securely.</p></div>
            <p v-if="error" role="alert" class="rounded-lg bg-red-50 px-4 py-3 text-sm text-[#8A3030]">{{ error }}</p>
            <p v-if="success" role="status" class="rounded-lg bg-green-50 px-4 py-3 text-sm text-[#245F45]">{{ success }}</p>
            <button type="submit" :disabled="busy" class="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#0B162C] px-5 text-xs font-bold uppercase tracking-wider text-white disabled:opacity-60"><UserPlus class="h-4 w-4" aria-hidden="true" />{{ busy ? 'Creating…' : 'Create Officer account' }}</button>
          </form>
        </div>
        <div>
          <h2 class="font-semibold">Officer accounts <span class="text-sm font-normal text-[#647087]">({{ store.officerAccounts.length }})</span></h2>
          <ul v-if="store.officerAccounts.length" class="mt-3 divide-y divide-[#E7DECB]">
            <li v-for="account in store.officerAccounts" :key="account.id" class="flex items-start justify-between gap-3 py-3"><div class="min-w-0"><p class="truncate text-sm font-semibold">{{ account.fullName }}</p><p class="truncate text-xs text-[#647087]">{{ account.email }}</p></div><span class="shrink-0 rounded-full bg-[#287A55]/10 px-2.5 py-1 text-[10px] font-bold uppercase text-[#245F45]">{{ account.accountStatus }}</span></li>
          </ul>
          <p v-else class="mt-3 rounded-lg bg-[#FAF7F0] px-4 py-5 text-sm text-[#647087]">No SFC Officer accounts created yet.</p>
        </div>
      </section>
    </main>
  </div>
</template>
