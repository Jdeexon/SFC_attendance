<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import axios from 'axios'
import { ArrowLeft, Mail, CheckCircle, Lock } from 'lucide-vue-next'
import SfcEmblem from '@/components/SfcEmblem.vue'
import { sfcApi } from '@/services/api'

const email = ref('')
const submitting = ref(false)
const sent = ref(false)
const errorMessage = ref<string | null>(null)
const inputFocus = ref(false)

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
  <div class="min-h-screen bg-[#FDFCF9] flex">
    <!-- Subtle Background Accent -->
    <div class="fixed inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
      <div class="absolute -top-40 -right-40 w-80 h-80 rounded-full bg-[#C8A24E]/10 blur-3xl animate-pulse-slow" />
      <div class="absolute -bottom-40 -left-40 w-80 h-80 rounded-full bg-[#0B162C]/05 blur-3xl animate-pulse-slow" style="animation-delay: 2s;" />
      <div class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full bg-gradient-to-r from-[#C8A24E]/05 to-[#0B162C]/05 blur-3xl" />
    </div>

    <!-- Floating Particles -->
    <div class="fixed inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
      <div v-for="i in 12" :key="i" class="absolute w-1.5 h-1.5 rounded-full bg-[#C8A24E]/15 animate-float"
        :style="{
          left: `${10 + (i * 7) % 80}%`,
          top: `${15 + (i * 11) % 70}%`,
          animationDelay: `${(i * 0.7)}s`,
          animationDuration: `${15 + (i * 2)}s`,
        }" />
    </div>

    <main class="relative z-10 flex-1 flex items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div class="w-full max-w-md animate-slide-up">
        <!-- Header -->
        <div class="text-center mb-10 animate-fade-up">
          <div class="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-[#0B162C] to-[#1B3159] mb-6 shadow-lg shadow-[#0B162C]/20 animate-scale-in">
            <SfcEmblem variant="light" size="lg" />
          </div>
          <h1 class="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-[#0B162C] mb-2" v-if="!sent">
            Forgot Password?
          </h1>
          <h1 class="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-[#0B162C] mb-2" v-else>
            Check Your Email
          </h1>
          <p class="text-[#647087] text-base leading-relaxed" v-if="!sent">
            Enter your email and we'll send a secure reset link. You can request this once every 30 days.
          </p>
          <p class="text-[#647087] text-base leading-relaxed" v-else>
            If this address belongs to an SFC account eligible for a reset, an email will arrive with next steps.
          </p>
        </div>

        <!-- Card -->
        <div class="bg-white/80 backdrop-blur-sm rounded-2xl border border-[#E7DECB] shadow-xl shadow-[#0B162C]/5 p-7 sm:p-8 animate-fade-up-delay-1">
          <!-- Form State -->
          <div v-if="!sent">
            <form @submit.prevent="requestReset" novalidate class="space-y-5">
              <!-- Email Field -->
              <div :class="['relative', inputFocus ? 'ring-2 ring-[#C8A24E]/30 rounded-xl' : '']">
                <label for="reset-email" class="block text-xs font-bold uppercase tracking-[0.16em] text-[#0B162C] mb-2 transition-colors duration-200"
                  :class="inputFocus ? 'text-[#C8A24E]' : ''">
                  Email Address
                </label>
                <div class="relative">
                  <input
                    id="reset-email"
                    v-model="email"
                    type="email"
                    autocomplete="email"
                    required
                    maxlength="254"
                    placeholder="you@example.com"
                    class="w-full border border-[#E7DECB] bg-white px-4 py-3.5 text-sm text-[#0B162C] placeholder:text-[#647087]/60 focus:border-[#C8A24E] focus:outline-none focus:ring-2 focus:ring-[#C8A24E]/20 transition-all duration-200 rounded-xl"
                    @focus="inputFocus = true"
                    @blur="inputFocus = false"
                    :disabled="submitting"
                  />
                  <div class="absolute inset-0 rounded-xl pointer-events-none transition-opacity duration-300"
                    :class="inputFocus ? 'opacity-100' : 'opacity-0'"
                    aria-hidden="true">
                    <div class="absolute inset-0 rounded-xl border border-[#C8A24E]/30" />
                  </div>
                </div>
              </div>

              <!-- Error Message -->
              <transition name="shake">
                <p v-if="errorMessage" key="error" class="relative flex items-center gap-2.5 border-l-4 border-red-500 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 rounded-r-xl animate-shake-in">
                  <svg class="h-5 w-5 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                  {{ errorMessage }}
                </p>
              </transition>

              <!-- Submit Button -->
              <button
                type="submit"
                :disabled="submitting"
                class="relative group w-full inline-flex items-center justify-center gap-2.5 bg-gradient-to-r from-[#0B162C] to-[#1B3159] px-6 py-4 text-xs font-bold uppercase tracking-[0.18em] text-[#FAF7F0] rounded-xl transition-all duration-300 hover:from-[#112240] hover:to-[#0B162C] hover:shadow-lg hover:shadow-[#0B162C]/30 focus:outline-none focus:ring-2 focus:ring-[#C8A24E]/50 focus:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:shadow-none disabled:hover:from-[#0B162C] disabled:hover:to-[#1B3159] animate-button-press"
              >
                <span v-if="submitting" class="flex items-center gap-2">
                  <svg class="animate-spin h-4.5 w-4.5 text-[#E4C982]" viewBox="0 0 24 24" aria-hidden="true">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3" fill="none" />
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  Sending...
                </span>
                <template v-else>
                  <Mail class="h-4.5 w-4.5 text-[#E4C982] group-hover:translate-x-0.5 transition-transform duration-200" />
                  <span>Send Reset Link</span>
                </template>
                <div class="absolute inset-0 rounded-xl bg-gradient-to-r from-transparent to-white/10 opacity-0 group-hover:opacity-100 transition-opacity duration-300" aria-hidden="true" />
              </button>
            </form>
          </div>

          <!-- Success State -->
          <div v-else class="text-center py-4 animate-scale-in">
            <div class="inline-flex items-center justify-center w-16 h-16 rounded-full bg-[#1A7A4A]/10 text-[#1A7A4A] mb-6 animate-bounce-in">
              <CheckCircle class="h-8 w-8" />
            </div>
            <h2 class="font-serif text-2xl font-semibold text-[#0B162C] mb-3">Email Sent!</h2>
            <p class="text-[#647087] text-sm leading-relaxed mb-6">
              Check your inbox (and spam folder) for the password reset link. The link expires in 1 hour.
            </p>
            <p class="text-xs text-[#647087]/70 mb-6">
              Didn't receive it? A new reset email is available once every 30 days.
            </p>

            <RouterLink
              :to="{ name: 'signin' }"
              class="relative group inline-flex items-center justify-center gap-2 w-full bg-gradient-to-r from-[#0B162C] to-[#1B3159] px-6 py-4 text-xs font-bold uppercase tracking-[0.18em] text-[#FAF7F0] rounded-xl transition-all duration-300 hover:from-[#112240] hover:to-[#0B162C] hover:shadow-lg hover:shadow-[#0B162C]/30 focus:outline-none focus:ring-2 focus:ring-[#C8A24E]/50 focus:ring-offset-2 animate-button-press"
            >
              <Lock class="h-4.5 w-4.5 text-[#E4C982] group-hover:translate-x-0.5 transition-transform duration-200" />
              <span>Return to Sign In</span>
              <div class="absolute inset-0 rounded-xl bg-gradient-to-r from-transparent to-white/10 opacity-0 group-hover:opacity-100 transition-opacity duration-300" aria-hidden="true" />
            </RouterLink>
          </div>
        </div>

        <!-- Footer -->
        <p class="mt-8 text-center text-xs text-[#647087]/70 animate-fade-up-delay-2">
          &copy; {{ new Date().getFullYear() }} Students for Christ &bull; Tuguegarao Presbyterian Church
        </p>

        <!-- Back to Sign In (when not sent) -->
        <div v-if="!sent" class="mt-6 text-center animate-fade-up-delay-2">
          <RouterLink
            :to="{ name: 'signin' }"
            class="group inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#3A465E] transition-colors hover:text-[#0B162C]"
          >
            <ArrowLeft class="h-4 w-4 transition-transform duration-200 group-hover:-translate-x-1" />
            <span>Back to Sign In</span>
          </RouterLink>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
/* Custom Animations */
@keyframes slideUp {
  from {
    opacity: 0;
    transform: translateY(30px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes scaleIn {
  from {
    opacity: 0;
    transform: scale(0.9);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes bounceIn {
  0% {
    opacity: 0;
    transform: scale(0.3);
  }
  50% {
    transform: scale(1.05);
  }
  70% {
    transform: scale(0.95);
  }
  100% {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes float {
  0%, 100% {
    transform: translateY(0) translateX(0);
  }
  25% {
    transform: translateY(-20px) translateX(10px);
  }
  50% {
    transform: translateY(-10px) translateX(-15px);
  }
  75% {
    transform: translateY(-30px) translateX(5px);
  }
}

@keyframes pulseSlow {
  0%, 100% { opacity: 0.3; transform: scale(1); }
  50% { opacity: 0.6; transform: scale(1.1); }
}

@keyframes shakeIn {
  0% { transform: translateX(-10px); opacity: 0; }
  20% { transform: translateX(10px); }
  40% { transform: translateX(-8px); }
  60% { transform: translateX(6px); }
  80% { transform: translateX(-3px); }
  100% { transform: translateX(0); opacity: 1; }
}

@keyframes buttonPress {
  0% { transform: scale(1); }
  50% { transform: scale(0.98); }
  100% { transform: scale(1); }
}

.animate-slide-up {
  animation: slideUp 0.8s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.animate-fade-up {
  animation: fadeIn 0.6s cubic-bezier(0.22, 1, 0.36, 1) both;
  transform: translateY(20px);
}

.animate-fade-up-delay-1 {
  animation: fadeIn 0.6s cubic-bezier(0.22, 1, 0.36, 1) 0.1s both;
  transform: translateY(20px);
}

.animate-fade-up-delay-2 {
  animation: fadeIn 0.6s cubic-bezier(0.22, 1, 0.36, 1) 0.2s both;
  transform: translateY(20px);
}

.animate-scale-in {
  animation: scaleIn 0.7s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.animate-bounce-in {
  animation: bounceIn 0.6s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.animate-float {
  animation: float 20s ease-in-out infinite;
}

.animate-pulse-slow {
  animation: pulseSlow 8s ease-in-out infinite;
}

.animate-shake-in {
  animation: shakeIn 0.5s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.animate-button-press:active {
  animation: buttonPress 0.1s ease-out;
}

/* Reduced Motion */
@media (prefers-reduced-motion: reduce) {
  .animate-slide-up,
  .animate-fade-up,
  .animate-fade-up-delay-1,
  .animate-fade-up-delay-2,
  .animate-scale-in,
  .animate-bounce-in,
  .animate-float,
  .animate-pulse-slow,
  .animate-shake-in,
  .animate-button-press {
    animation: none !important;
    opacity: 1 !important;
    transform: none !important;
  }
}

/* Focus visible for accessibility */
input:focus-visible,
button:focus-visible,
a:focus-visible {
  outline: 2px solid #C8A24E;
  outline-offset: 2px;
}

/* Custom scrollbar for the page */
::-webkit-scrollbar {
  width: 6px;
}

::-webkit-scrollbar-track {
  background: transparent;
}

::-webkit-scrollbar-thumb {
  background: #C8A24E;
  border-radius: 3px;
}

::-webkit-scrollbar-thumb:hover {
  background: #9F7C30;
}
</style>