<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import axios from 'axios'
import { ArrowLeft, KeyRound } from 'lucide-vue-next'
import SfcEmblem from '@/components/SfcEmblem.vue'
import { sfcApi } from '@/services/api'

const router = useRouter()
const accessToken = ref('')
const password = ref('')
const confirmPassword = ref('')
const loading = ref(false)
const errorMessage = ref<string | null>(null)
const success = ref(false)
const linkValid = ref(false)

onMounted(() => {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  accessToken.value = params.get('access_token') ?? ''
  linkValid.value = params.get('type') === 'recovery' && Boolean(accessToken.value)
  window.history.replaceState({}, document.title, `${window.location.pathname}${window.location.search}`)
  if (!linkValid.value) {
    errorMessage.value = 'This reset link is missing or has expired. Request a new one from the sign-in page.'
  }
})

async function updatePassword() {
  errorMessage.value = null
  if (password.value.length < 8 || password.value.length > 128) {
    errorMessage.value = 'Password must be between 8 and 128 characters.'
    return
  }
  if (password.value !== confirmPassword.value) {
    errorMessage.value = 'The passwords do not match.'
    return
  }

  loading.value = true
  try {
    await sfcApi.completePasswordReset(accessToken.value, password.value)
    localStorage.removeItem('sfc_access_token')
    success.value = true
    window.setTimeout(() => { void router.replace({ name: 'signin' }) }, 1800)
  } catch (error) {
    if (axios.isAxiosError(error)) {
      errorMessage.value = 'This reset link may have expired or already been used. Request a new link and try again.'
    } else {
      errorMessage.value = error instanceof Error ? error.message : 'Could not update your password.'
    }
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="flex min-h-screen items-center justify-center bg-[#FDFCF9] px-5 py-10 text-[#0B162C]">
    <section class="w-full max-w-md border border-[#E7DECB] bg-white p-7 shadow-sm sm:p-10">
      <RouterLink :to="{ name: 'signin' }" class="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.15em] text-[#3A465E] hover:text-[#0B162C]">
        <ArrowLeft class="h-4 w-4" /> Back to sign in
      </RouterLink>
      <div class="mt-8 flex items-center gap-3">
        <SfcEmblem variant="dark" size="sm" />
        <span class="font-serif text-lg font-semibold">Students for Christ</span>
      </div>

      <h1 class="mt-8 font-serif text-3xl font-semibold">Set a new password</h1>
      <p class="mt-3 text-sm leading-relaxed text-[#3A465E]">Choose a new password for your SFC account.</p>

      <form v-if="linkValid && !success" class="mt-7 space-y-4" @submit.prevent="updatePassword">
        <div>
          <label for="new-password" class="block text-xs font-bold uppercase tracking-[0.14em]">New password</label>
          <input id="new-password" v-model="password" type="password" autocomplete="new-password" minlength="8" maxlength="128" required class="mt-2 w-full border border-[#E7DECB] px-4 py-3 text-sm outline-none focus:border-[#C8A24E]" />
        </div>
        <div>
          <label for="confirm-password" class="block text-xs font-bold uppercase tracking-[0.14em]">Confirm new password</label>
          <input id="confirm-password" v-model="confirmPassword" type="password" autocomplete="new-password" minlength="8" maxlength="128" required class="mt-2 w-full border border-[#E7DECB] px-4 py-3 text-sm outline-none focus:border-[#C8A24E]" />
        </div>
        <p v-if="errorMessage" role="alert" class="border-l-2 border-red-600 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">{{ errorMessage }}</p>
        <p v-if="success" role="status" class="border-l-2 border-emerald-700 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">Password updated. Returning to sign in…</p>
        <button type="submit" :disabled="loading" class="inline-flex w-full items-center justify-center gap-2 bg-[#0B162C] px-5 py-3.5 text-xs font-bold uppercase tracking-[0.16em] text-white hover:bg-[#112240] disabled:opacity-60">
          <KeyRound class="h-4 w-4 text-[#E4C982]" />
          {{ loading ? 'Updating...' : 'Update password' }}
        </button>
      </form>
      <p v-else-if="success" role="status" class="mt-5 border-l-2 border-emerald-700 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-900">Password updated. Returning to sign in…</p>
      <p v-else-if="errorMessage" role="alert" class="mt-5 border-l-2 border-red-600 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">{{ errorMessage }}</p>
    </section>
  </main>
</template>
