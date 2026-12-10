<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import axios from 'axios'
import { sfcApi } from '@/services/api'
import { useSfcStore } from '@/stores/sfcStore'
import type { ChurchBranch } from '@/types/sfc'

type AuthMode = 'signin' | 'register'

const store = useSfcStore()
const router = useRouter()
const route = useRoute()

const mode = ref<AuthMode>(
  route.query.mode === 'register' || route.name === 'register' ? 'register' : 'signin'
)
const isLoading = ref(false)
const showPassword = ref(false)
const showConfirmPassword = ref(false)
const errorMessage = ref('')
const statusMessage = ref('')

// Church branch state for registration
const branches = ref<ChurchBranch[]>([])
const loadingBranches = ref(false)
const branchesLoaded = ref(false)
const branchSearch = ref('')
const branchOptionsOpen = ref(false)
const highlightedBranchIndex = ref(-1)
const branchConfirmed = ref(false)

const form = reactive({
  fullName: '',
  identifier: '',
  email: '',
  password: '',
  confirmPassword: '',
  rememberMe: true,
  churchId: '',
  privacyConsent: false,
})

const isRegister = computed(() => mode.value === 'register')

const headingText = computed(() =>
  isRegister.value ? 'Create account' : 'Welcome back'
)

const subtitleText = computed(() =>
  isRegister.value
    ? 'Register for your SFC Portal to receive your permanent Student ID and QR code.'
    : 'Sign in to your SFC Portal to access your QR code, events, and attendance history.'
)

const selectedBranch = computed(
  () => branches.value.find((branch) => branch.id === form.churchId) ?? null
)

const sortedBranches = computed(() =>
  [...branches.value].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
  )
)

const filteredBranches = computed(() => {
  const query = branchSearch.value.trim().toLocaleLowerCase()
  return sortedBranches.value.filter((branch) =>
    branch.name.toLocaleLowerCase().includes(query)
  )
})

async function loadChurchesIfNeeded() {
  if (branchesLoaded.value || loadingBranches.value) return
  loadingBranches.value = true
  try {
    branches.value = await sfcApi.getActiveChurches()
    branchesLoaded.value = true
  } catch {
    errorMessage.value = 'Church branches could not be loaded. Please try again later.'
  } finally {
    loadingBranches.value = false
  }
}

onMounted(() => {
  const remembered = localStorage.getItem('sfc_remembered_id')
  if (remembered) {
    form.identifier = remembered
  }
  if (isRegister.value) {
    void loadChurchesIfNeeded()
  }
})

watch(isRegister, (enteringRegister) => {
  if (enteringRegister) {
    void loadChurchesIfNeeded()
  }
})

function switchMode(nextMode: AuthMode) {
  if (mode.value === nextMode || isLoading.value || store.isLoadingAuth) return
  mode.value = nextMode
  errorMessage.value = ''
  statusMessage.value = ''
  showPassword.value = false
  showConfirmPassword.value = false
}

function handleBranchSearchInput() {
  if (selectedBranch.value?.name !== branchSearch.value) {
    form.churchId = ''
    branchConfirmed.value = false
  }
  branchOptionsOpen.value = true
  highlightedBranchIndex.value = -1
}

function chooseBranch(branch: ChurchBranch) {
  form.churchId = branch.id
  branchSearch.value = branch.name
  branchConfirmed.value = false
  branchOptionsOpen.value = false
}

function moveBranchHighlight(direction: number) {
  if (!branchOptionsOpen.value) branchOptionsOpen.value = true
  if (!filteredBranches.value.length) return
  const count = filteredBranches.value.length
  if (highlightedBranchIndex.value < 0) {
    highlightedBranchIndex.value = direction > 0 ? 0 : count - 1
    return
  }
  highlightedBranchIndex.value =
    (highlightedBranchIndex.value + direction + count) % count
}

function chooseHighlightedBranch(event: KeyboardEvent) {
  if (!branchOptionsOpen.value) return
  event.preventDefault()
  const branch = filteredBranches.value[highlightedBranchIndex.value]
  if (branch) chooseBranch(branch)
}

function handleForgotPassword() {
  void router.push({ name: 'forgot-password' })
}

async function handleSignIn() {
  if (!form.identifier.trim()) {
    errorMessage.value = 'Enter your Student ID or SFC Officer/System Admin email.'
    return
  }
  if (!form.password.trim()) {
    errorMessage.value = 'Please enter your password.'
    return
  }

  isLoading.value = true
  try {
    await store.login({
      identifier: form.identifier,
      password: form.password,
      rememberMe: form.rememberMe,
    })
    const destination =
      store.accountRole === 'system_admin'
        ? 'admin-dashboard'
        : store.accountRole === 'sfc_officer'
          ? 'officer-dashboard'
          : 'student-dashboard'
    await router.push({ name: destination })
  } catch (err) {
    if (axios.isAxiosError(err)) {
      const apiError = err.response?.data?.error
      errorMessage.value =
        typeof apiError === 'string'
          ? apiError
          : 'Could not reach the backend. Please try again.'
    } else {
      errorMessage.value =
        err instanceof Error
          ? err.message
          : 'Unable to sign in right now. Please try again.'
    }
  } finally {
    isLoading.value = false
  }
}

async function handleRegister() {
  const branch = selectedBranch.value
  if (!form.fullName.trim()) {
    errorMessage.value = 'Please enter your full name.'
    return
  }
  if (!form.email.trim()) {
    errorMessage.value = 'Please enter a valid email address.'
    return
  }
  if (form.password.length < 8) {
    errorMessage.value = 'Password must be at least 8 characters.'
    return
  }
  if (form.password !== form.confirmPassword) {
    errorMessage.value = 'Passwords do not match.'
    return
  }
  if (!branch) {
    errorMessage.value = 'Please choose an available church branch.'
    return
  }
  if (!branchConfirmed.value) {
    errorMessage.value = 'Confirm your selected branch before submitting.'
    return
  }
  if (!form.privacyConsent) {
    errorMessage.value = 'Please acknowledge the Data Privacy Notice to continue.'
    return
  }

  isLoading.value = true
  try {
    const result = await sfcApi.registerStudent({
      fullName: form.fullName.trim(),
      email: form.email.trim(),
      password: form.password,
      churchId: branch.id,
      branchConfirmed: branchConfirmed.value,
      privacyConsent: form.privacyConsent,
    })
    statusMessage.value = result.message
    form.password = ''
    form.confirmPassword = ''
  } catch (err) {
    errorMessage.value =
      axios.isAxiosError(err) && typeof err.response?.data?.error === 'string'
        ? err.response.data.error
        : 'Registration could not be submitted. Check your connection and try again.'
  } finally {
    isLoading.value = false
  }
}

async function handleSubmit() {
  errorMessage.value = ''
  statusMessage.value = ''
  if (isRegister.value) {
    await handleRegister()
  } else {
    await handleSignIn()
  }
}
</script>

<template>
  <div
    class="sfc-portal relative min-h-screen overflow-hidden bg-[#fbf9f4] text-[#0f1b3d] transition-colors duration-300 dark:bg-[#0a1124] dark:text-[#fbf9f4]"
  >
    <!-- Faint Dot Grid + Drifting Gradients + Ambient Particles -->
    <div class="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
      <div class="dot-grid absolute inset-0" />
      <div
        class="drift-gold absolute -left-32 -top-32 h-[28rem] w-[28rem] rounded-full blur-3xl"
      />
      <div
        class="drift-navy absolute -bottom-40 -right-32 h-[32rem] w-[32rem] rounded-full blur-3xl"
      />
      <span
        v-for="i in 8"
        :key="i"
        class="ambient-particle absolute h-1.5 w-1.5 rounded-full bg-[#b8923a]/25 dark:bg-[#d4ad55]/25"
        :style="{
          left: `${12 + ((i * 11) % 76)}%`,
          top: `${14 + ((i * 13) % 72)}%`,
          animationDelay: `${i * 0.6}s`,
          animationDuration: `${10 + i * 1.5}s`,
        }"
      />
    </div>

    <!-- Main Container -->
    <main
      class="relative z-10 flex min-h-screen flex-col items-center justify-center px-4 py-12 sm:px-6"
    >
      <!-- Back to Landing Page Button -->
      <RouterLink
        :to="{ name: 'home' }"
        class="enter-fade-up group mb-6 inline-flex items-center gap-2 rounded-full border border-[#e8e3d6] bg-white/75 px-4 py-2 text-xs font-semibold text-[#0f1b3d] shadow-sm backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-[#b8923a]/60 hover:text-[#b8923a] hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#b8923a] sm:absolute sm:left-6 sm:top-6 sm:mb-0 dark:border-white/10 dark:bg-[#0f1b3d]/60 dark:text-[#fbf9f4] dark:hover:border-[#d4ad55]/50 dark:hover:text-[#d4ad55] dark:focus-visible:ring-[#d4ad55]"
      >
        <svg
          class="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-x-0.5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M19 12H5" />
          <path d="M12 19l-7-7 7-7" />
        </svg>
        <span>Back to SFC</span>
      </RouterLink>

      <div class="w-full max-w-[440px]">
        <!-- Header -->
        <header class="mb-8 text-center">
          <!-- Animated Logo Box with Gold Pulse Rings -->
          <div class="logo-float relative mb-5 inline-flex items-center justify-center">
            <span
              class="logo-pulse-ring absolute inset-0 rounded-2xl border border-[#b8923a]/60 dark:border-[#d4ad55]/60"
              aria-hidden="true"
            />
            <span
              class="logo-pulse-ring-delayed absolute inset-0 rounded-2xl border border-[#b8923a]/40 dark:border-[#d4ad55]/40"
              aria-hidden="true"
            />
            <div
              class="logo-pop logo-breathe relative flex h-14 w-14 items-center justify-center rounded-2xl border border-[#b8923a]/30 bg-gradient-to-br from-[#0f1b3d] to-[#1d2f63] shadow-lg shadow-[#0f1b3d]/20 transition-transform duration-300 hover:scale-105 dark:border-[#d4ad55]/30 dark:shadow-black/40"
            >
              <svg
                class="h-7 w-7 text-[#b8923a] dark:text-[#d4ad55]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path
                  class="logo-draw-shield"
                  d="M12 2.5L19 5.5V11.5C19 16.2 16 20 12 21.5C8 20 5 16.2 5 11.5V5.5L12 2.5Z"
                />
                <path class="logo-draw-cross" d="M12 7.5V15.5M8.5 11H15.5" />
              </svg>
            </div>
          </div>

          <Transition name="text-fade" mode="out-in">
            <h1
              :key="headingText"
              class="enter-fade-up enter-delay-1 font-serif-display text-3xl font-bold tracking-tight text-[#0f1b3d] sm:text-4xl dark:text-[#fbf9f4]"
            >
              {{ headingText }}
            </h1>
          </Transition>

          <Transition name="text-fade" mode="out-in">
            <p
              :key="subtitleText"
              class="enter-fade-up enter-delay-2 mx-auto mt-2.5 max-w-sm text-sm leading-relaxed text-[#64708a] dark:text-[#94a3b8]"
            >
              {{ subtitleText }}
            </p>
          </Transition>
        </header>

        <!-- Glass Card -->
        <section
          class="enter-fade-up enter-delay-3 rounded-3xl border border-[#e8e3d6] bg-white/75 p-6 shadow-[0_20px_50px_-15px_rgba(15,27,61,0.12)] backdrop-blur-xl sm:p-8 dark:border-white/10 dark:bg-[#0f1b3d]/55 dark:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.6)]"
          aria-label="Authentication"
        >
          <!-- Sliding Pill Toggle -->
          <div
            role="tablist"
            aria-label="Authentication mode"
            class="relative mb-6 grid grid-cols-2 rounded-xl border border-[#e8e3d6] bg-[#fbf9f4]/90 p-1 dark:border-white/10 dark:bg-[#0a1124]/80"
          >
            <div
              class="pointer-events-none absolute bottom-1 top-1 w-[calc(50%-0.25rem)] rounded-lg bg-gradient-to-r from-[#0f1b3d] to-[#1d2f63] shadow-sm transition-transform duration-300 ease-out dark:border dark:border-[#d4ad55]/25"
              :class="isRegister ? 'translate-x-full' : 'translate-x-0'"
              aria-hidden="true"
            />

            <button
              type="button"
              role="tab"
              :aria-selected="!isRegister"
              class="relative z-10 cursor-pointer rounded-lg py-2 text-xs font-semibold tracking-wide transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#b8923a] dark:focus-visible:ring-[#d4ad55]"
              :class="
                !isRegister
                  ? 'text-[#fbf9f4]'
                  : 'text-[#64708a] hover:text-[#0f1b3d] dark:text-[#94a3b8] dark:hover:text-[#fbf9f4]'
              "
              @click="switchMode('signin')"
            >
              Sign in
            </button>

            <button
              type="button"
              role="tab"
              :aria-selected="isRegister"
              class="relative z-10 cursor-pointer rounded-lg py-2 text-xs font-semibold tracking-wide transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#b8923a] dark:focus-visible:ring-[#d4ad55]"
              :class="
                isRegister
                  ? 'text-[#fbf9f4]'
                  : 'text-[#64708a] hover:text-[#0f1b3d] dark:text-[#94a3b8] dark:hover:text-[#fbf9f4]'
              "
              @click="switchMode('register')"
            >
              Register
            </button>
          </div>

          <!-- Form -->
          <form novalidate class="space-y-4" @submit.prevent="handleSubmit">
            <Transition name="field-fade" mode="out-in">
              <div :key="mode" class="space-y-4">
                <!-- Register Fields -->
                <template v-if="isRegister">
                  <div>
                    <label
                      for="sfc-fullname"
                      class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0f1b3d] dark:text-[#e2e8f0]"
                    >
                      Full name
                    </label>
                    <input
                      id="sfc-fullname"
                      v-model="form.fullName"
                      type="text"
                      maxlength="120"
                      autocomplete="name"
                      placeholder="Juan Dela Cruz"
                      :disabled="isLoading"
                      class="sfc-input w-full rounded-xl border border-[#e8e3d6] bg-white/80 px-4 py-3 text-sm text-[#0f1b3d] placeholder:text-[#64708a]/65 transition-all duration-200 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:bg-[#0a1124]/60 dark:text-[#fbf9f4] dark:placeholder:text-[#64708a]"
                    />
                  </div>

                  <div>
                    <label
                      for="sfc-register-email"
                      class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0f1b3d] dark:text-[#e2e8f0]"
                    >
                      Email
                    </label>
                    <input
                      id="sfc-register-email"
                      v-model="form.email"
                      type="email"
                      maxlength="254"
                      autocomplete="email"
                      placeholder="you@example.com"
                      :disabled="isLoading"
                      class="sfc-input w-full rounded-xl border border-[#e8e3d6] bg-white/80 px-4 py-3 text-sm text-[#0f1b3d] placeholder:text-[#64708a]/65 transition-all duration-200 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:bg-[#0a1124]/60 dark:text-[#fbf9f4] dark:placeholder:text-[#64708a]"
                    />
                  </div>

                  <div>
                    <label
                      for="sfc-register-password"
                      class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0f1b3d] dark:text-[#e2e8f0]"
                    >
                      Password
                    </label>
                    <div class="relative">
                      <input
                        id="sfc-register-password"
                        v-model="form.password"
                        :type="showPassword ? 'text' : 'password'"
                        autocomplete="new-password"
                        placeholder="At least 8 characters"
                        :disabled="isLoading"
                        class="sfc-input w-full rounded-xl border border-[#e8e3d6] bg-white/80 py-3 pl-4 pr-16 text-sm text-[#0f1b3d] placeholder:text-[#64708a]/65 transition-all duration-200 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:bg-[#0a1124]/60 dark:text-[#fbf9f4] dark:placeholder:text-[#64708a]"
                      />
                      <button
                        type="button"
                        class="absolute inset-y-0 right-0 flex cursor-pointer items-center px-3.5 text-xs font-semibold text-[#b8923a] transition-colors hover:text-[#0f1b3d] focus:outline-none focus-visible:underline dark:text-[#d4ad55] dark:hover:text-[#fbf9f4]"
                        :aria-label="showPassword ? 'Hide password' : 'Show password'"
                        @click="showPassword = !showPassword"
                      >
                        {{ showPassword ? 'Hide' : 'Show' }}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      for="sfc-confirm-password"
                      class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0f1b3d] dark:text-[#e2e8f0]"
                    >
                      Confirm password
                    </label>
                    <div class="relative">
                      <input
                        id="sfc-confirm-password"
                        v-model="form.confirmPassword"
                        :type="showConfirmPassword ? 'text' : 'password'"
                        autocomplete="new-password"
                        placeholder="Re-enter your password"
                        :disabled="isLoading"
                        class="sfc-input w-full rounded-xl border border-[#e8e3d6] bg-white/80 py-3 pl-4 pr-16 text-sm text-[#0f1b3d] placeholder:text-[#64708a]/65 transition-all duration-200 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:bg-[#0a1124]/60 dark:text-[#fbf9f4] dark:placeholder:text-[#64708a]"
                      />
                      <button
                        type="button"
                        class="absolute inset-y-0 right-0 flex cursor-pointer items-center px-3.5 text-xs font-semibold text-[#b8923a] transition-colors hover:text-[#0f1b3d] focus:outline-none focus-visible:underline dark:text-[#d4ad55] dark:hover:text-[#fbf9f4]"
                        :aria-label="
                          showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                        "
                        @click="showConfirmPassword = !showConfirmPassword"
                      >
                        {{ showConfirmPassword ? 'Hide' : 'Show' }}
                      </button>
                    </div>
                  </div>

                  <!-- Church Branch Combobox -->
                  <div>
                    <label
                      for="sfc-branch"
                      class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0f1b3d] dark:text-[#e2e8f0]"
                    >
                      Church branch
                    </label>
                    <div class="relative">
                      <input
                        id="sfc-branch"
                        v-model="branchSearch"
                        type="text"
                        role="combobox"
                        aria-autocomplete="list"
                        :aria-expanded="branchOptionsOpen"
                        aria-controls="sfc-branch-options"
                        :aria-activedescendant="
                          branchOptionsOpen &&
                          highlightedBranchIndex >= 0 &&
                          filteredBranches[highlightedBranchIndex]
                            ? 'branch-option-' + filteredBranches[highlightedBranchIndex].id
                            : undefined
                        "
                        :placeholder="
                          loadingBranches
                            ? 'Loading churches…'
                            : branches.length
                              ? 'Type to search churches'
                              : 'No churches available'
                        "
                        :disabled="isLoading || loadingBranches || branches.length === 0"
                        autocomplete="off"
                        class="sfc-input w-full rounded-xl border border-[#e8e3d6] bg-white/80 px-4 py-3 text-sm text-[#0f1b3d] placeholder:text-[#64708a]/65 transition-all duration-200 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:bg-[#0a1124]/60 dark:text-[#fbf9f4] dark:placeholder:text-[#64708a]"
                        @focus="
                          branchOptionsOpen = true;
                          highlightedBranchIndex = -1
                        "
                        @input="handleBranchSearchInput"
                        @keydown.down.prevent="moveBranchHighlight(1)"
                        @keydown.up.prevent="moveBranchHighlight(-1)"
                        @keydown.enter="chooseHighlightedBranch"
                        @keydown.esc="branchOptionsOpen = false"
                        @blur="branchOptionsOpen = false"
                      />
                      <ul
                        v-if="branchOptionsOpen"
                        id="sfc-branch-options"
                        role="listbox"
                        class="absolute z-20 mt-2 max-h-52 w-full overflow-y-auto rounded-xl border border-[#e8e3d6] bg-white py-1 shadow-lg dark:border-white/10 dark:bg-[#0f1b3d]"
                      >
                        <li
                          v-if="!filteredBranches.length"
                          class="px-4 py-2.5 text-sm text-[#64708a] dark:text-[#94a3b8]"
                        >
                          {{
                            branchSearch.trim() ? 'No matching churches' : 'No churches available'
                          }}
                        </li>
                        <li
                          v-for="(branch, index) in filteredBranches"
                          :id="'branch-option-' + branch.id"
                          :key="branch.id"
                          role="option"
                          :aria-selected="form.churchId === branch.id"
                          :class="
                            highlightedBranchIndex === index
                              ? 'bg-[#fbf9f4] text-[#0f1b3d] dark:bg-[#1d2f63] dark:text-[#fbf9f4]'
                              : 'text-[#0f1b3d]/80 dark:text-[#cbd5e1]'
                          "
                          class="cursor-pointer px-4 py-2.5 text-sm hover:bg-[#fbf9f4] dark:hover:bg-[#1d2f63]"
                          @mousedown.prevent
                          @mousemove="highlightedBranchIndex = index"
                          @click="chooseBranch(branch)"
                        >
                          {{ branch.name }}
                        </li>
                      </ul>
                    </div>

                    <label
                      v-if="selectedBranch"
                      class="mt-2.5 flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#64708a] dark:text-[#cbd5e1]"
                    >
                      <input
                        v-model="branchConfirmed"
                        type="checkbox"
                        class="mt-0.5 h-4 w-4 shrink-0 rounded border-[#e8e3d6] accent-[#b8923a] dark:accent-[#d4ad55]"
                      />
                      <span>
                        I confirm that
                        <strong class="text-[#0f1b3d] dark:text-[#fbf9f4]">{{
                          selectedBranch.name
                        }}</strong>
                        is my church.
                      </span>
                    </label>
                  </div>

                  <!-- Data Privacy Notice & Consent -->
                  <details
                    class="rounded-xl border border-[#e8e3d6] bg-[#fbf9f4]/70 px-3.5 py-2.5 text-xs text-[#64708a] dark:border-white/10 dark:bg-[#0a1124]/50 dark:text-[#94a3b8]"
                  >
                    <summary
                      class="cursor-pointer font-semibold text-[#0f1b3d] dark:text-[#fbf9f4]"
                    >
                      Data Privacy Notice
                    </summary>
                    <p class="mt-2 leading-relaxed">
                      SFC uses your name, email, and selected church branch to create your member
                      account, send your Student ID, and provide your QR pass and attendance
                      history. Access is limited to authorized SFC personnel.
                    </p>
                  </details>

                  <label
                    class="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#64708a] dark:text-[#cbd5e1]"
                  >
                    <input
                      v-model="form.privacyConsent"
                      type="checkbox"
                      class="mt-0.5 h-4 w-4 shrink-0 rounded border-[#e8e3d6] accent-[#b8923a] dark:accent-[#d4ad55]"
                    />
                    <span>
                      I have read the Data Privacy Notice and consent to SFC using these details
                      for registration.
                    </span>
                  </label>
                </template>

                <!-- Sign In Fields -->
                <template v-else>
                  <div>
                    <label
                      for="sfc-identifier"
                      class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0f1b3d] dark:text-[#e2e8f0]"
                    >
                      Student ID or Officer/Admin Email
                    </label>
                    <input
                      id="sfc-identifier"
                      v-model="form.identifier"
                      type="text"
                      autocomplete="username"
                      placeholder="Student ID or email"
                      :disabled="isLoading || store.isLoadingAuth"
                      class="sfc-input w-full rounded-xl border border-[#e8e3d6] bg-white/80 px-4 py-3 text-sm text-[#0f1b3d] placeholder:text-[#64708a]/65 transition-all duration-200 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:bg-[#0a1124]/60 dark:text-[#fbf9f4] dark:placeholder:text-[#64708a]"
                    />
                  </div>

                  <div>
                    <label
                      for="sfc-password"
                      class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0f1b3d] dark:text-[#e2e8f0]"
                    >
                      Password
                    </label>
                    <div class="relative">
                      <input
                        id="sfc-password"
                        v-model="form.password"
                        :type="showPassword ? 'text' : 'password'"
                        autocomplete="current-password"
                        placeholder="Enter your password"
                        :disabled="isLoading || store.isLoadingAuth"
                        class="sfc-input w-full rounded-xl border border-[#e8e3d6] bg-white/80 py-3 pl-4 pr-16 text-sm text-[#0f1b3d] placeholder:text-[#64708a]/65 transition-all duration-200 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:bg-[#0a1124]/60 dark:text-[#fbf9f4] dark:placeholder:text-[#64708a]"
                      />
                      <button
                        type="button"
                        class="absolute inset-y-0 right-0 flex cursor-pointer items-center px-3.5 text-xs font-semibold text-[#b8923a] transition-colors hover:text-[#0f1b3d] focus:outline-none focus-visible:underline dark:text-[#d4ad55] dark:hover:text-[#fbf9f4]"
                        :aria-label="showPassword ? 'Hide password' : 'Show password'"
                        @click="showPassword = !showPassword"
                      >
                        {{ showPassword ? 'Hide' : 'Show' }}
                      </button>
                    </div>
                  </div>

                  <div class="flex items-center justify-between pt-0.5 text-xs">
                    <label
                      class="inline-flex cursor-pointer items-center gap-2 text-[#64708a] dark:text-[#cbd5e1]"
                    >
                      <input
                        v-model="form.rememberMe"
                        type="checkbox"
                        class="h-4 w-4 rounded border-[#e8e3d6] accent-[#b8923a] focus:ring-2 focus:ring-[#b8923a]/30 dark:accent-[#d4ad55]"
                      />
                      <span>Remember me</span>
                    </label>

                    <button
                      type="button"
                      class="cursor-pointer font-semibold text-[#b8923a] transition-colors hover:underline dark:text-[#d4ad55]"
                      @click="handleForgotPassword"
                    >
                      Forgot password?
                    </button>
                  </div>
                </template>
              </div>
            </Transition>

            <!-- Feedback Messages -->
            <Transition name="shake-fade">
              <p
                v-if="errorMessage"
                role="alert"
                class="rounded-xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300"
              >
                {{ errorMessage }}
              </p>
            </Transition>

            <div
              v-if="statusMessage"
              role="status"
              aria-live="polite"
              class="rounded-xl border border-[#b8923a]/30 bg-[#b8923a]/10 px-3.5 py-2.5 text-xs font-medium text-[#0f1b3d] dark:border-[#d4ad55]/30 dark:bg-[#d4ad55]/15 dark:text-[#fbf9f4]"
            >
              <p>{{ statusMessage }}</p>
              <button
                v-if="isRegister"
                type="button"
                class="mt-1.5 cursor-pointer font-semibold text-[#b8923a] underline underline-offset-2 dark:text-[#d4ad55]"
                @click="switchMode('signin')"
              >
                Continue to Sign in
              </button>
            </div>

            <!-- Submit Button with Hover Shine & Spinner -->
            <button
              type="submit"
              :disabled="isLoading || store.isLoadingAuth || (isRegister && !!statusMessage)"
              :aria-busy="isLoading || store.isLoadingAuth"
              class="btn-shine group relative mt-2 inline-flex w-full cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-[#0f1b3d] to-[#1d2f63] px-6 py-3.5 text-xs font-bold uppercase tracking-[0.16em] text-[#fbf9f4] shadow-md shadow-[#0f1b3d]/20 transition-all duration-200 hover:shadow-lg hover:shadow-[#0f1b3d]/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#b8923a] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70 dark:border dark:border-[#d4ad55]/30 dark:shadow-black/40 dark:focus-visible:ring-[#d4ad55] dark:focus-visible:ring-offset-[#0a1124]"
            >
              <svg
                v-if="isLoading || store.isLoadingAuth"
                class="h-4 w-4 animate-spin text-[#d4ad55]"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <circle
                  class="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  stroke-width="3"
                />
                <path
                  class="opacity-90"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8v3a5 5 0 00-5 5H4z"
                />
              </svg>
              <span>
                {{
                  isLoading || store.isLoadingAuth
                    ? isRegister
                      ? 'Creating account...'
                      : 'Signing in...'
                    : isRegister
                      ? 'Create account'
                      : 'Sign in'
                }}
              </span>
              <span
                v-if="!isLoading && !store.isLoadingAuth"
                class="transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              >
                →
              </span>
            </button>
          </form>
        </section>

        <!-- Single Footer Line -->
        <footer
          class="enter-fade-up enter-delay-4 mt-6 text-center text-xs text-[#64708a] dark:text-[#94a3b8]"
        >
          Encrypted sign-in with rate limiting · Church · Bible · Christ-centered life
        </footer>
      </div>
    </main>
  </div>
</template>

<style scoped>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Playfair+Display:wght@600;700&display=swap');

.sfc-portal {
  font-family: 'Inter', ui-sans-serif, system-ui, -apple-system, sans-serif;
}

.font-serif-display {
  font-family: 'Playfair Display', Georgia, Cambria, 'Times New Roman', serif;
}

/* Faint Dot Grid */
.dot-grid {
  background-image: radial-gradient(rgba(15, 27, 61, 0.1) 1px, transparent 1px);
  background-size: 24px 24px;
}

@media (prefers-color-scheme: dark) {
  .dot-grid {
    background-image: radial-gradient(rgba(212, 173, 85, 0.12) 1px, transparent 1px);
  }
}

/* Drifting Background Gradients */
.drift-gold {
  background: radial-gradient(circle, rgba(184, 146, 58, 0.22) 0%, transparent 70%);
  animation: driftSlow 18s ease-in-out infinite alternate;
}

.drift-navy {
  background: radial-gradient(circle, rgba(29, 47, 99, 0.16) 0%, transparent 70%);
  animation: driftSlow 22s ease-in-out infinite alternate-reverse;
}

@media (prefers-color-scheme: dark) {
  .drift-gold {
    background: radial-gradient(circle, rgba(212, 173, 85, 0.18) 0%, transparent 70%);
  }
  .drift-navy {
    background: radial-gradient(circle, rgba(29, 47, 99, 0.45) 0%, transparent 70%);
  }
}

/* Gold Focus Glow */
.sfc-input:focus {
  border-color: #b8923a;
  box-shadow: 0 0 0 4px rgba(184, 146, 58, 0.16);
}

@media (prefers-color-scheme: dark) {
  .sfc-input:focus {
    border-color: #d4ad55;
    box-shadow: 0 0 0 4px rgba(212, 173, 85, 0.2);
  }
}

/* Button Hover Shine */
.btn-shine::after {
  content: '';
  position: absolute;
  inset: 0;
  transform: translateX(-100%) skewX(-20deg);
  background: linear-gradient(
    90deg,
    transparent,
    rgba(255, 255, 255, 0.22),
    transparent
  );
  transition: transform 0.65s ease;
  pointer-events: none;
}

.btn-shine:not(:disabled):hover::after {
  transform: translateX(120%) skewX(-20deg);
}

/* Opening & Logo Animations */
.logo-float {
  animation: logoFloat 5s ease-in-out 0.8s infinite;
}

.logo-pop {
  animation:
    logoPop 0.55s cubic-bezier(0.22, 1, 0.36, 1) both,
    logoBreathe 3.8s ease-in-out 0.8s infinite;
}

.logo-pulse-ring {
  animation: pulseRing 2.8s cubic-bezier(0.22, 1, 0.36, 1) 0.15s infinite;
}

.logo-pulse-ring-delayed {
  animation: pulseRing 2.8s cubic-bezier(0.22, 1, 0.36, 1) 1.55s infinite;
}

.logo-draw-shield {
  stroke-dasharray: 64;
  stroke-dashoffset: 64;
  animation: drawStroke 0.8s cubic-bezier(0.22, 1, 0.36, 1) 0.2s forwards;
}

.logo-draw-cross {
  stroke-dasharray: 20;
  stroke-dashoffset: 20;
  animation: drawStroke 0.5s cubic-bezier(0.22, 1, 0.36, 1) 0.55s forwards;
}

.ambient-particle {
  animation: particleFloat 12s ease-in-out infinite alternate;
}

.enter-fade-up {
  opacity: 0;
  animation: fadeUp 0.55s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.enter-delay-1 {
  animation-delay: 120ms;
}
.enter-delay-2 {
  animation-delay: 220ms;
}
.enter-delay-3 {
  animation-delay: 320ms;
}
.enter-delay-4 {
  animation-delay: 420ms;
}

/* Text & Field Cross-fade */
.text-fade-enter-active,
.text-fade-leave-active {
  transition:
    opacity 0.18s ease,
    transform 0.18s ease;
}

.text-fade-enter-from {
  opacity: 0;
  transform: translateY(4px);
}

.text-fade-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

.field-fade-enter-active,
.field-fade-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}

.field-fade-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.field-fade-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

/* Error Shake */
.shake-fade-enter-active {
  animation: shakeIn 0.36s cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
}

.shake-fade-leave-active {
  transition: opacity 0.15s ease;
}

.shake-fade-leave-to {
  opacity: 0;
}

@keyframes driftSlow {
  0% {
    transform: translate(0, 0) scale(1);
  }
  100% {
    transform: translate(32px, 24px) scale(1.08);
  }
}

@keyframes particleFloat {
  0% {
    transform: translate(0, 0) scale(0.9);
    opacity: 0.2;
  }
  50% {
    opacity: 0.55;
  }
  100% {
    transform: translate(14px, -22px) scale(1.15);
    opacity: 0.25;
  }
}

@keyframes logoPop {
  from {
    opacity: 0;
    transform: scale(0.78);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes logoFloat {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-4px);
  }
}

@keyframes logoBreathe {
  0%,
  100% {
    box-shadow: 0 10px 25px -5px rgba(15, 27, 61, 0.22);
  }
  50% {
    box-shadow: 0 12px 30px -4px rgba(184, 146, 58, 0.32);
  }
}

@keyframes drawStroke {
  to {
    stroke-dashoffset: 0;
  }
}

@keyframes pulseRing {
  0% {
    opacity: 0.65;
    transform: scale(0.96);
  }
  70%,
  100% {
    opacity: 0;
    transform: scale(1.65);
  }
}

@keyframes fadeUp {
  from {
    opacity: 0;
    transform: translateY(14px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes shakeIn {
  0%,
  100% {
    transform: translateX(0);
  }
  20%,
  60% {
    transform: translateX(-5px);
  }
  40%,
  80% {
    transform: translateX(5px);
  }
}

/* Reduced Motion Support */
@media (prefers-reduced-motion: reduce) {
  .drift-gold,
  .drift-navy,
  .ambient-particle,
  .logo-float,
  .logo-pop,
  .logo-pulse-ring,
  .logo-pulse-ring-delayed,
  .logo-draw-shield,
  .logo-draw-cross,
  .enter-fade-up,
  .shake-fade-enter-active {
    animation: none !important;
    opacity: 1 !important;
    transform: none !important;
    stroke-dashoffset: 0 !important;
  }

  .logo-pulse-ring,
  .logo-pulse-ring-delayed,
  .ambient-particle {
    display: none;
  }

  .btn-shine::after {
    display: none;
  }

  .text-fade-enter-active,
  .text-fade-leave-active,
  .field-fade-enter-active,
  .field-fade-leave-active {
    transition: none !important;
  }
}
</style>
