<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import axios from 'axios'
import { ArrowLeft, Eye, EyeOff, UserPlus } from 'lucide-vue-next'
import SfcEmblem from '@/components/SfcEmblem.vue'
import { sfcApi } from '@/services/api'
import type { ChurchBranch } from '@/types/sfc'

const router = useRouter()
const branches = ref<ChurchBranch[]>([])
const loadingBranches = ref(true)
const submitting = ref(false)
const showPassword = ref(false)
const branchConfirmationOpen = ref(false)
const branchConfirmed = ref(false)
const branchSearch = ref('')
const branchOptionsOpen = ref(false)
const highlightedBranchIndex = ref(0)
const errorMessage = ref('')
const successMessage = ref('')
const form = reactive({ fullName: '', email: '', password: '', churchId: '', privacyConsent: false })

const selectedBranch = computed(() => branches.value.find((branch) => branch.id === form.churchId) ?? null)
const sortedBranches = computed(() =>
  [...branches.value].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })),
)
const filteredBranches = computed(() => {
  const query = branchSearch.value.trim().toLocaleLowerCase()
  return sortedBranches.value.filter((branch) => branch.name.toLocaleLowerCase().includes(query))
})

onMounted(async () => {
  try {
    branches.value = await sfcApi.getActiveChurches()
  } catch {
    errorMessage.value = 'Church branches could not be loaded. Please try again later.'
  } finally {
    loadingBranches.value = false
  }
})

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
  highlightedBranchIndex.value = (highlightedBranchIndex.value + direction + count) % count
}

function chooseHighlightedBranch(event: KeyboardEvent) {
  if (!branchOptionsOpen.value) return
  event.preventDefault()
  const branch = filteredBranches.value[highlightedBranchIndex.value]
  if (branch) chooseBranch(branch)
}

function confirmBranch() {
  if (!selectedBranch.value) return
  branchConfirmed.value = true
  branchConfirmationOpen.value = false
}

async function submitRegistration() {
  errorMessage.value = ''
  successMessage.value = ''
  const branch = selectedBranch.value
  if (!form.fullName.trim() || !form.email.trim() || form.password.length < 8 || !branch) {
    errorMessage.value = 'Complete each field and choose an available church branch.'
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

  submitting.value = true
  try {
    const result = await sfcApi.registerStudent({
      fullName: form.fullName.trim(),
      email: form.email.trim(),
      password: form.password,
      churchId: branch.id,
      branchConfirmed: branchConfirmed.value,
      privacyConsent: form.privacyConsent,
    })
    successMessage.value = result.message
    form.password = ''
  } catch (error) {
    errorMessage.value = axios.isAxiosError(error) && typeof error.response?.data?.error === 'string'
      ? error.response.data.error
      : 'Registration could not be submitted. Check your connection and try again.'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <main class="grid min-h-screen bg-[#FDFCF9] text-[#0B162C] lg:grid-cols-2">
    <aside class="relative hidden flex-col justify-between overflow-hidden bg-[#070F1F] p-12 text-[#FAF7F0] lg:flex">
      <div class="absolute inset-0 bg-[linear-gradient(145deg,#112240,#070F1F_65%)]" aria-hidden="true" />
      <RouterLink :to="{ name: 'home' }" class="relative inline-flex w-fit items-center gap-3">
        <SfcEmblem variant="light" size="md" />
        <span class="font-serif text-xl font-semibold">Students for Christ</span>
      </RouterLink>
      <div class="relative max-w-lg border-l-2 border-[#C8A24E] pl-6">
        <p class="text-xs font-bold uppercase tracking-[0.22em] text-[#E4C982]">Join the community</p>
        <h1 class="mt-4 font-serif text-4xl leading-tight">Grow in Christ, together with your local church.</h1>
        <p class="mt-5 text-sm leading-relaxed text-white/70">Submit your details for SFC administrator review. Your Student ID and QR pass are issued after approval.</p>
      </div>
      <p class="relative text-xs text-white/50">Church &bull; Bible &bull; Christ</p>
    </aside>

    <section class="flex min-h-screen items-center justify-center px-5 py-10 sm:px-10">
      <div class="w-full max-w-lg">
        <RouterLink :to="{ name: 'home' }" class="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#647087] hover:text-[#0B162C]">
          <ArrowLeft class="h-4 w-4" aria-hidden="true" /> Back to SFC
        </RouterLink>
        <div class="mt-9 flex items-center gap-3 lg:hidden">
          <SfcEmblem variant="dark" size="sm" />
          <span class="font-serif text-lg font-semibold">Students for Christ</span>
        </div>
        <p class="mt-9 text-[11px] font-bold uppercase tracking-[0.22em] text-[#9F7C30]">Student registration</p>
        <h2 class="mt-2 font-serif text-3xl font-semibold sm:text-4xl">Create your account</h2>
        <p class="mt-3 text-sm leading-relaxed text-[#647087]">After an administrator approves your registration, we’ll email your permanent Student ID.</p>

        <form class="mt-8 space-y-5" @submit.prevent="submitRegistration">
          <div>
            <label for="register-name" class="block text-xs font-bold uppercase tracking-[0.12em]">Full name</label>
            <input id="register-name" v-model="form.fullName" required maxlength="120" autocomplete="name" class="mt-2 w-full rounded-lg border border-[#E7DECB] bg-white px-4 py-3 text-sm focus:border-[#C8A24E] focus:outline-none" />
          </div>
          <div>
            <label for="register-email" class="block text-xs font-bold uppercase tracking-[0.12em]">Email</label>
            <input id="register-email" v-model="form.email" required type="email" autocomplete="email" maxlength="254" class="mt-2 w-full rounded-lg border border-[#E7DECB] bg-white px-4 py-3 text-sm focus:border-[#C8A24E] focus:outline-none" />
          </div>
          <div>
            <label for="register-password" class="block text-xs font-bold uppercase tracking-[0.12em]">Password</label>
            <div class="relative mt-2">
              <input id="register-password" v-model="form.password" required minlength="8" autocomplete="new-password" :type="showPassword ? 'text' : 'password'" class="w-full rounded-lg border border-[#E7DECB] bg-white px-4 py-3 pr-12 text-sm focus:border-[#C8A24E] focus:outline-none" />
              <button type="button" class="absolute inset-y-0 right-0 px-4 text-[#647087]" :aria-label="showPassword ? 'Hide password' : 'Show password'" @click="showPassword = !showPassword">
                <EyeOff v-if="showPassword" class="h-4 w-4" aria-hidden="true" />
                <Eye v-else class="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p class="mt-1 text-xs text-[#647087]">Use at least 8 characters.</p>
          </div>
          <div>
            <label for="register-branch" class="block text-xs font-bold uppercase tracking-[0.12em]">Church branch</label>
            <div class="relative mt-2">
              <input
                id="register-branch"
                v-model="branchSearch"
                type="text"
                role="combobox"
                aria-autocomplete="list"
                :aria-expanded="branchOptionsOpen"
                aria-controls="register-branch-options"
                :aria-activedescendant="branchOptionsOpen && highlightedBranchIndex >= 0 && filteredBranches[highlightedBranchIndex] ? 'branch-option-' + filteredBranches[highlightedBranchIndex].id : undefined"
                :placeholder="loadingBranches ? 'Loading churches…' : branches.length ? 'Type to search churches' : 'No churches available'"
                :disabled="loadingBranches || branches.length === 0"
                autocomplete="off"
                class="w-full rounded-lg border border-[#E7DECB] bg-white px-4 py-3 text-sm focus:border-[#C8A24E] focus:outline-none disabled:bg-[#FAF7F0]"
                @focus="branchOptionsOpen = true; highlightedBranchIndex = -1"
                @input="handleBranchSearchInput"
                @keydown.down.prevent="moveBranchHighlight(1)"
                @keydown.up.prevent="moveBranchHighlight(-1)"
                @keydown.enter="chooseHighlightedBranch"
                @keydown.esc="branchOptionsOpen = false"
                @blur="branchOptionsOpen = false"
              />
              <ul
                v-if="branchOptionsOpen"
                id="register-branch-options"
                role="listbox"
                class="absolute z-20 mt-2 max-h-60 w-full overflow-y-auto rounded-lg border border-[#E7DECB] bg-white py-1 shadow-lg"
              >
                <li v-if="!filteredBranches.length" class="px-4 py-3 text-sm text-[#647087]">
                  {{ branchSearch.trim() ? 'No matching churches' : 'No churches available' }}
                </li>
                <li
                  v-for="(branch, index) in filteredBranches"
                  :id="'branch-option-' + branch.id"
                  :key="branch.id"
                  role="option"
                  :aria-selected="form.churchId === branch.id"
                  :class="highlightedBranchIndex === index ? 'bg-[#FAF7F0] text-[#0B162C]' : 'text-[#3A465E]'"
                  class="cursor-pointer px-4 py-3 text-sm hover:bg-[#FAF7F0]"
                  @mousedown.prevent
                  @mousemove="highlightedBranchIndex = index"
                  @click="chooseBranch(branch)"
                >
                  {{ branch.name }}
                </li>
              </ul>
            </div>
            <button v-if="selectedBranch && !branchConfirmed" type="button" class="mt-2 text-xs font-semibold text-[#9F7C30] underline underline-offset-4" @click="branchConfirmationOpen = true">Confirm {{ selectedBranch.name }} as my branch</button>
            <p v-else-if="branchConfirmed && selectedBranch" class="mt-2 text-xs font-semibold text-[#287A55]">{{ selectedBranch.name }} confirmed</p>
          </div>
          <details class="rounded-lg border border-[#E7DECB] bg-[#FAF7F0] px-4 py-3 text-sm text-[#3A465E]">
            <summary class="cursor-pointer font-semibold text-[#0B162C]">Data Privacy Notice</summary>
            <p class="mt-2 leading-relaxed">SFC uses your name, email, and selected church branch to review this registration and contact you about its outcome. If approved, these details are kept with your member account to provide your Student ID, QR pass, and attendance history. Access is limited to authorized SFC personnel. You may contact SFC to ask about your information; official privacy contact details are pending confirmation.</p>
          </details>
          <label class="flex items-start gap-3 text-sm leading-relaxed text-[#3A465E]">
            <input v-model="form.privacyConsent" type="checkbox" required class="mt-1 h-4 w-4 shrink-0 accent-[#0B162C]" />
            <span>I have read the Data Privacy Notice above and consent to SFC using these details for registration review and member services.</span>
          </label>

          <p v-if="errorMessage" role="alert" class="rounded-lg border-l-2 border-[#B54747] bg-red-50 px-4 py-3 text-sm text-[#8A3030]">{{ errorMessage }}</p>
          <div v-if="successMessage" role="status" class="rounded-lg border border-[#287A55]/25 bg-[#287A55]/5 p-4 text-sm text-[#245F45]">
            <p class="font-semibold">Registration submitted</p>
            <p class="mt-1">{{ successMessage }}</p>
            <button type="button" class="mt-3 font-bold underline underline-offset-2" @click="router.push({ name: 'signin' })">Go to sign in</button>
          </div>
          <button type="submit" :disabled="submitting || loadingBranches || !branches.length || !!successMessage" class="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#0B162C] px-5 py-3 text-xs font-bold uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#112240] disabled:cursor-not-allowed disabled:opacity-60">
            <UserPlus class="h-4 w-4 text-[#E4C982]" aria-hidden="true" />
            {{ submitting ? 'Submitting…' : 'Submit registration' }}
          </button>
        </form>

        <p class="mt-6 text-center text-sm text-[#647087]">Already registered? <RouterLink :to="{ name: 'signin' }" class="font-semibold text-[#9F7C30] underline underline-offset-2">Sign in</RouterLink></p>
      </div>
    </section>

    <div v-if="branchConfirmationOpen && selectedBranch" class="fixed inset-0 z-50 flex items-center justify-center bg-[#070F1F]/65 p-5" @click.self="branchConfirmationOpen = false">
      <section role="dialog" aria-modal="true" aria-labelledby="branch-confirm-title" class="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <h2 id="branch-confirm-title" class="font-serif text-2xl font-semibold">Confirm your branch</h2>
        <p class="mt-3 text-sm leading-relaxed text-[#3A465E]">Your registration will be linked to <strong>{{ selectedBranch.name }}</strong>. Is this the correct church?</p>
        <div class="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" class="min-h-10 rounded-lg border border-[#E7DECB] px-4 text-sm font-semibold" @click="branchConfirmationOpen = false">Go back</button>
          <button type="button" class="min-h-10 rounded-lg bg-[#0B162C] px-4 text-sm font-semibold text-white" @click="confirmBranch">Yes, confirm branch</button>
        </div>
      </section>
    </div>
  </main>
</template>
