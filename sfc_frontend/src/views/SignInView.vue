<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import axios from 'axios'
import { ArrowLeft, Eye, EyeOff, LogIn } from 'lucide-vue-next'
import SfcEmblem from '@/components/SfcEmblem.vue'
import { useSfcStore } from '@/stores/sfcStore'

const store = useSfcStore()
const router = useRouter()

const showPassword = ref(false)
const formError = ref<string | null>(null)
const forgotNotice = ref(false)

const form = reactive({
  identifier: '',
  password: '',
  rememberMe: true,
})

onMounted(() => {
  const remembered = localStorage.getItem('sfc_remembered_id')
  if (remembered) {
    form.identifier = remembered
  }
})

async function handleSignIn() {
  formError.value = null
  forgotNotice.value = false

  if (!form.identifier.trim()) {
    formError.value = 'Enter your Student ID or SFC Officer/System Admin email.'
    return
  }
  if (!form.password.trim()) {
    formError.value = 'Please enter your password.'
    return
  }

  try {
    await store.login({
      identifier: form.identifier,
      password: form.password,
      rememberMe: form.rememberMe,
    })
    const destination = store.accountRole === 'system_admin'
      ? 'admin-dashboard'
      : store.accountRole === 'sfc_officer'
        ? 'officer-dashboard'
        : 'student-dashboard'
    await router.push({ name: destination })
  } catch (err) {
    if (axios.isAxiosError(err)) {
      const apiError = err.response?.data?.error
      formError.value =
        typeof apiError === 'string'
          ? apiError
          : 'Could not reach the local backend. Start `sfc_backend` or use Demo Preview below.'
    } else {
      formError.value = err instanceof Error ? err.message : 'Unable to sign in right now. Please try again.'
    }
  }
}

function handleDemoPreview() {
  store.enterDemoPreview()
  router.push({ name: 'student-dashboard' })
}

function handleForgotPassword() {
  forgotNotice.value = true
}
</script>

<template>
  <div class="grid min-h-screen bg-[#FDFCF9] text-[#0B162C] lg:grid-cols-12">
    <!-- Left Subtle Christian Visual Panel -->
    <aside class="relative hidden overflow-hidden bg-[#070F1F] lg:col-span-5 lg:flex lg:flex-col lg:justify-between lg:p-12">
      <img
        src="/images/motto-christ.jpg"
        alt="Students gathered in quiet prayer under golden sunlight"
        class="absolute inset-0 h-full w-full object-cover object-center opacity-45"
      />
      <div
        class="absolute inset-0 bg-gradient-to-t from-[#070F1F] via-[#0B162C]/80 to-[#070F1F]/70"
        aria-hidden="true"
      />

      <!-- Top Brand -->
      <div class="relative z-10 flex items-center gap-3">
        <SfcEmblem variant="light" size="md" />
        <div>
          <p class="font-serif text-xl font-semibold text-[#FAF7F0]">Students for Christ</p>
          <p class="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#E4C982]">
            Church &bull; Bible &bull; Christ
          </p>
        </div>
      </div>

      <!-- Bottom Scripture & Identity Note -->
      <div class="relative z-10 max-w-md border-l-2 border-[#C8A24E] pl-5">
        <p class="font-serif text-xl italic leading-relaxed text-[#FAF7F0]/95">
          “Whatever you do, work at it with all your heart, as working for the Lord, not for human
          masters.”
        </p>
        <p class="mt-3 text-xs font-bold uppercase tracking-[0.2em] text-[#E4C982]">
          Colossians 3:23
        </p>
      </div>
    </aside>

    <!-- Right Clean Minimalist Login Column -->
    <main class="flex flex-col justify-between px-6 py-8 sm:px-12 lg:col-span-7 lg:px-20 lg:py-12">
      <!-- Top Bar with Return to Home -->
      <div class="flex items-center justify-between">
        <RouterLink
          :to="{ name: 'home' }"
          class="group inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#3A465E] transition-colors hover:text-[#0B162C]"
        >
          <ArrowLeft class="h-4 w-4 transition-transform duration-200 group-hover:-translate-x-1" />
          <span>Return to Home</span>
        </RouterLink>

        <div class="flex items-center gap-2.5 lg:hidden">
          <SfcEmblem variant="dark" size="sm" />
          <span class="font-serif text-base font-semibold text-[#0B162C]">SFC</span>
        </div>
      </div>

      <!-- Centered Form / Authenticated Preview -->
      <div class="mx-auto my-auto w-full max-w-md py-12">
        <!-- Sign In Form -->
        <div v-if="!store.isAuthenticated" class="animate-fade-up">
          <div class="mb-4 flex items-center gap-3">
            <span class="h-px w-8 bg-[#C8A24E]" aria-hidden="true" />
            <span class="text-[11px] font-bold uppercase tracking-[0.24em] text-[#9F7C30]">
              Member Portal
            </span>
          </div>

          <h1 class="font-serif text-3xl font-semibold tracking-tight text-[#0B162C] sm:text-4xl">
            SFC Portal Sign In
          </h1>
          <p class="mt-3 text-sm leading-relaxed text-[#3A465E]">
            Students sign in with Student ID. SFC Officers and System Admins sign in with email.
          </p>

          <form class="mt-8 space-y-5" @submit.prevent="handleSignIn" novalidate>
            <!-- Student ID or Officer/System Admin email -->
            <div>
              <label
                for="login-identifier"
                class="block text-xs font-bold uppercase tracking-[0.16em] text-[#0B162C]"
              >
                Student ID or Officer/System Admin email
              </label>
              <input
                id="login-identifier"
                v-model="form.identifier"
                type="text"
                autocomplete="username"
                placeholder="Student ID or email address"
                class="mt-2 w-full border border-[#E7DECB] bg-white px-4 py-3.5 text-sm text-[#0B162C] placeholder:text-[#647087]/60 focus:border-[#C8A24E] focus:outline-none"
              />
            </div>

            <!-- Password with Show / Hide -->
            <div>
              <label
                for="login-password"
                class="block text-xs font-bold uppercase tracking-[0.16em] text-[#0B162C]"
              >
                Password
              </label>
              <div class="relative mt-2">
                <input
                  id="login-password"
                  v-model="form.password"
                  :type="showPassword ? 'text' : 'password'"
                  autocomplete="current-password"
                  placeholder="Enter your password"
                  class="w-full border border-[#E7DECB] bg-white py-3.5 pl-4 pr-12 text-sm text-[#0B162C] placeholder:text-[#647087]/60 focus:border-[#C8A24E] focus:outline-none"
                />
                <button
                  type="button"
                  @click="showPassword = !showPassword"
                  class="absolute inset-y-0 right-0 flex cursor-pointer items-center px-3.5 text-[#647087] transition-colors hover:text-[#0B162C]"
                  :aria-label="showPassword ? 'Hide password' : 'Show password'"
                >
                  <EyeOff v-if="showPassword" class="h-4.5 w-4.5" />
                  <Eye v-else class="h-4.5 w-4.5" />
                </button>
              </div>
            </div>

            <!-- Remember Me & Forgot Password -->
            <div class="flex items-center justify-between pt-1">
              <label class="inline-flex cursor-pointer items-center gap-2.5 text-sm text-[#3A465E]">
                <input
                  v-model="form.rememberMe"
                  type="checkbox"
                  class="h-4 w-4 accent-[#0B162C]"
                />
                <span>Remember me</span>
              </label>

              <button
                type="button"
                @click="handleForgotPassword"
                class="cursor-pointer text-xs font-semibold text-[#9F7C30] underline decoration-[#C8A24E]/50 underline-offset-4 transition-colors hover:text-[#0B162C]"
              >
                Forgot password?
              </button>
            </div>

            <!-- Inline Notices -->
            <p v-if="formError" class="border-l-2 border-red-600 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
              {{ formError }}
            </p>

            <p
              v-if="forgotNotice"
              class="border-l-2 border-[#C8A24E] bg-[#FAF7F0] px-3.5 py-2.5 text-xs leading-relaxed text-[#3A465E]"
            >
              Password reset requests are handled through your SFC administrator or the upcoming
              Supabase authentication integration.
            </p>

            <!-- Sign In Submit Button -->
            <button
              type="submit"
              :disabled="store.isLoadingAuth"
              class="mt-2 inline-flex w-full cursor-pointer items-center justify-center gap-2.5 bg-[#0B162C] px-6 py-4 text-xs font-bold uppercase tracking-[0.18em] text-[#FAF7F0] transition-colors duration-200 hover:bg-[#112240] disabled:opacity-60"
            >
              <LogIn class="h-4 w-4 text-[#E4C982]" />
              <span>{{ store.isLoadingAuth ? 'Signing In...' : 'Sign In' }}</span>
            </button>

            <div class="border-t border-[#E7DECB] pt-4 text-center">
              <button
                type="button"
                @click="handleDemoPreview"
                class="cursor-pointer text-xs font-semibold text-[#3A465E] underline decoration-[#C8A24E] underline-offset-4 transition-colors hover:text-[#0B162C]"
              >
                Preview Student Dashboard (Demo Data)
              </button>
            </div>
          </form>
          <p class="mt-5 text-center text-sm text-[#647087]">
            New to SFC?
            <RouterLink :to="{ name: 'register' }" class="font-semibold text-[#9F7C30] underline underline-offset-2">
              Create an account
            </RouterLink>
          </p>
        </div>
      </div>

      <!-- Subtle Footer Note -->
      <p class="text-xs text-[#647087]">
        &copy; {{ new Date().getFullYear() }} Students for Christ &bull; Tuguegarao Presbyterian
        Church
      </p>
    </main>
  </div>
</template>
