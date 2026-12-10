<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import axios from 'axios'
import { ArrowLeft, Mail } from 'lucide-vue-next'
import SfcEmblem from '@/components/SfcEmblem.vue'
import { sfcApi } from '@/services/api'

const email = ref('')
const submitting = ref(false)
const sent = ref(false)
const errorMessage = ref<string | null>(null)

async function requestReset() {
  errorMessage.value = null
  if (!email.value.trim()) {
    errorMessage.value = 'Enter the email address used for your SFC account.'
    return
  }

  submitting.value = true
  try {
    await sfcApi.requestPasswordReset(email.value)
    sent.value = true
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const message = error.response?.data?.error
      errorMessage.value = typeof message === 'string'
        ? message
        : 'We could not process the request right now. Please try again later.'
    } else {
      errorMessage.value = error instanceof Error ? error.message : 'We could not process the request right now.'
    }
  } finally {
    submitting.value = false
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

      <template v-if="!sent">
        <h1 class="mt-8 font-serif text-3xl font-semibold">Forgot password?</h1>
        <p class="mt-3 text-sm leading-relaxed text-[#3A465E]">
          Enter the email address linked to your SFC account. Reset emails can be requested once every 30 days.
        </p>

        <form class="mt-7 space-y-4" @submit.prevent="requestReset">
          <div>
            <label for="reset-email" class="block text-xs font-bold uppercase tracking-[0.14em]">Email address</label>
            <input
              id="reset-email"
              v-model="email"
              type="email"
              autocomplete="email"
              required
              maxlength="254"
              class="mt-2 w-full border border-[#E7DECB] px-4 py-3 text-sm outline-none focus:border-[#C8A24E]"
              placeholder="you@example.com"
            />
          </div>
          <p v-if="errorMessage" role="alert" class="border-l-2 border-red-600 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">{{ errorMessage }}</p>
          <button
            type="submit"
            :disabled="submitting"
            class="inline-flex w-full items-center justify-center gap-2 bg-[#0B162C] px-5 py-3.5 text-xs font-bold uppercase tracking-[0.16em] text-white hover:bg-[#112240] disabled:opacity-60"
          >
            <Mail class="h-4 w-4 text-[#E4C982]" />
            {{ submitting ? 'Sending...' : 'Send reset link' }}
          </button>
        </form>
      </template>

      <div v-else aria-live="polite">
        <h1 class="mt-8 font-serif text-3xl font-semibold">Check your email</h1>
        <p class="mt-3 text-sm leading-relaxed text-[#3A465E]">
          If this address belongs to an SFC account eligible for a reset, an email will arrive with next steps. For security, this page does not confirm whether an account exists. A new reset email is available once every 30 days.
        </p>
        <p class="mt-3 text-xs leading-relaxed text-[#647087]">
          Didn&apos;t receive an email or your link expired? Contact your SFC System Administrator for assistance.
        </p>
        <RouterLink :to="{ name: 'signin' }" class="mt-6 inline-flex w-full items-center justify-center bg-[#0B162C] px-5 py-3.5 text-xs font-bold uppercase tracking-[0.16em] text-white hover:bg-[#112240]">
          Return to sign in
        </RouterLink>
      </div>
    </section>
  </main>
</template>
