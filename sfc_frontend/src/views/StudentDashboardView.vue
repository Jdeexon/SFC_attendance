<script setup lang="ts">
import { onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import axios from 'axios'
import { useRouter } from 'vue-router'
import {
  ArrowLeft,
  Bell,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Lock,
  LogOut,
  MapPin,
  QrCode,
  Save,
  ShieldCheck,
} from 'lucide-vue-next'
import SfcEmblem from '@/components/SfcEmblem.vue'
import QrCodeGraphic from '@/components/QrCodeGraphic.vue'
import StudentBottomNav from '@/components/StudentBottomNav.vue'
import { useSfcStore } from '@/stores/sfcStore'
import type { StudentDashboardTab, StudentOptionalDetails, UpcomingEvent } from '@/types/sfc'

const store = useSfcStore()
const router = useRouter()

const activeTab = ref<StudentDashboardTab>('qr')
const selectedNotificationEvent = ref<UpcomingEvent | null>(null)
const notificationsLoading = ref(false)
const notificationsError = ref('')
let notificationsRefreshTimer: number | undefined
const qrContainerRef = ref<HTMLElement | null>(null)
const isSavingProfile = ref(false)
const profileError = ref<string | null>(null)

const profileForm = reactive<StudentOptionalDetails>({
  phoneNumber: store.studentProfile.phoneNumber,
  birthdate: store.studentProfile.birthdate,
  schoolName: store.studentProfile.schoolName,
  yearLevel: store.studentProfile.yearLevel,
  emergencyContactName: store.studentProfile.emergencyContactName,
  emergencyContactPhone: store.studentProfile.emergencyContactPhone,
  lifeVerse: store.studentProfile.lifeVerse,
})

watch(
  () => store.studentProfile,
  (next) => {
    profileForm.phoneNumber = next.phoneNumber
    profileForm.birthdate = next.birthdate
    profileForm.schoolName = next.schoolName
    profileForm.yearLevel = next.yearLevel
    profileForm.emergencyContactName = next.emergencyContactName
    profileForm.emergencyContactPhone = next.emergencyContactPhone
    profileForm.lifeVerse = next.lifeVerse
  },
)

async function refreshNotifications() {
  if (notificationsLoading.value || store.isDemoSession) return
  notificationsLoading.value = true
  notificationsError.value = ''
  try {
    await store.refreshStudentPortal()
    if (selectedNotificationEvent.value
      && !store.upcomingEvents.some((event) => event.id === selectedNotificationEvent.value?.id)) {
      selectedNotificationEvent.value = null
    }
  } catch (error) {
    notificationsError.value = axios.isAxiosError(error) && typeof error.response?.data?.error === 'string'
      ? error.response.data.error
      : 'Notifications could not be refreshed. Check your connection and try again.'
  } finally {
    notificationsLoading.value = false
  }
}

watch(activeTab, (tab) => {
  if (tab === 'notifications') void refreshNotifications()
})

onMounted(() => {
  notificationsRefreshTimer = window.setInterval(() => {
    if (activeTab.value === 'notifications' && store.accountRole === 'student' && !store.isDemoSession) void refreshNotifications()
  }, 60_000)
})

onUnmounted(() => {
  if (notificationsRefreshTimer !== undefined) window.clearInterval(notificationsRefreshTimer)
})

function handleSignOut() {
  store.logoutStudent()
  router.push({ name: 'signin' })
}

function handleDownloadQr() {
  const canvas = qrContainerRef.value?.querySelector('canvas')
  if (!canvas) return

  const link = document.createElement('a')
  link.href = canvas.toDataURL('image/png')
  link.download = `${store.studentProfile.studentId || 'sfc-student'}-qr.png`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  store.showToast('Downloaded your SFC QR code.')
}

async function handleSaveProfile() {
  isSavingProfile.value = true
  profileError.value = null
  try {
    await store.updateOptionalProfile({ ...profileForm })
  } catch (error) {
    profileError.value = axios.isAxiosError(error) && typeof error.response?.data?.error === 'string'
      ? error.response.data.error
      : 'Your profile could not be saved. Check your connection and try again.'
  } finally {
    isSavingProfile.value = false
  }
}
</script>

<template>
  <div class="min-h-screen bg-[#FDFCF9] pb-28 text-[#0B162C]">
    <!-- Compact Top Dashboard Header -->
    <header class="sticky top-0 z-30 border-b border-[#E7DECB] bg-[#FDFCF9]/95 backdrop-blur-md">
      <div class="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <div class="flex items-center gap-3">
          <RouterLink :to="{ name: 'home' }" aria-label="Go to SFC Home" class="shrink-0">
            <SfcEmblem variant="dark" size="sm" />
          </RouterLink>
          <div class="min-w-0">
            <p class="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9F7C30]">
              Student Dashboard
            </p>
            <p class="truncate font-serif text-base font-semibold text-[#0B162C] sm:text-lg">
              {{ store.studentProfile.fullName }}
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2.5">
          <span
            class="hidden rounded-full border border-[#E7DECB] bg-[#FAF7F0] px-3 py-1 font-mono text-xs font-semibold text-[#0B162C] sm:inline-block"
          >
            {{ store.studentProfile.studentId }}
          </span>
          <button
            type="button"
            @click="handleSignOut"
            class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E7DECB] bg-white px-3 py-1.5 text-xs font-bold uppercase tracking-[0.12em] text-[#3A465E] transition-colors hover:border-[#0B162C] hover:text-[#0B162C]"
          >
            <LogOut class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      <!-- Demo Mode Banner -->
      <div
        v-if="store.isDemoSession"
        class="border-t border-[#E7DECB] bg-[#FAF7F0] px-4 py-1.5 text-center text-xs text-[#3A465E]"
      >
        Preview mode with sample student data. Sign in with an approved Student ID when the backend is running.
      </div>
    </header>

    <!-- Main Dashboard Content -->
    <main class="mx-auto max-w-4xl px-4 pt-6 sm:px-6 sm:pt-8">
      <!-- TAB 1: MY QR -->
      <section v-if="activeTab === 'qr'" aria-labelledby="tab-qr-heading" class="space-y-6">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p class="text-[11px] font-bold uppercase tracking-[0.22em] text-[#9F7C30]">
              Digital Member Pass
            </p>
            <h1 id="tab-qr-heading" class="mt-1 font-serif text-2xl font-semibold text-[#0B162C] sm:text-3xl">
              My QR Code
            </h1>
          </div>

          <span class="inline-flex items-center gap-1.5 rounded-full bg-[#287A55]/10 px-3 py-1 text-xs font-bold text-[#287A55]">
            <CheckCircle2 class="h-3.5 w-3.5" aria-hidden="true" />
            Active
          </span>
        </div>

        <div class="overflow-hidden rounded-2xl border border-[#E7DECB] bg-white shadow-sm">
          <!-- Navy Identity Banner -->
          <div class="bg-[#0B162C] px-6 py-5 text-[#FAF7F0]">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p class="text-[10px] font-bold uppercase tracking-[0.22em] text-[#E4C982]">
                  Students for Christ
                </p>
                <h2 class="mt-1 font-serif text-xl font-semibold text-white">
                  {{ store.studentProfile.fullName }}
                </h2>
              </div>
              <div class="text-left sm:text-right">
                <p class="text-[10px] font-bold uppercase tracking-[0.18em] text-[#FAF7F0]/70">
                  Student ID
                </p>
                <p class="font-mono text-base font-bold tracking-wider text-[#E4C982]">
                  {{ store.studentProfile.studentId }}
                </p>
              </div>
            </div>
          </div>

          <!-- QR & Branch Details -->
          <div class="flex flex-col items-center gap-6 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div class="flex flex-col items-center">
              <div ref="qrContainerRef" class="rounded-xl border border-[#E7DECB] bg-[#FAF7F0] p-3">
                <QrCodeGraphic :token="store.studentProfile.qrToken" :size="190" />
              </div>
              <p class="mt-2.5 font-mono text-xs font-semibold text-[#647087]">
                {{ store.studentProfile.studentId }}
              </p>
            </div>

            <div class="w-full flex-1 space-y-4 text-center sm:text-left">
              <div class="rounded-xl border border-[#E7DECB] bg-[#FAF7F0] p-4">
                <p class="text-[11px] font-bold uppercase tracking-[0.16em] text-[#647087]">
                  Church Branch
                </p>
                <p class="mt-1 font-serif text-lg font-semibold text-[#0B162C]">
                  {{ store.studentProfile.churchName }}
                  <span v-if="store.studentProfile.branchCode" class="ml-1 font-mono text-xs text-[#9F7C30]">
                    ({{ store.studentProfile.branchCode }})
                  </span>
                </p>
              </div>

              <p class="text-sm leading-relaxed text-[#3A465E]">
                Present this permanent QR code to SFC Officer at any event check-in. Your
                code contains no personal details and works across all gatherings.
              </p>

              <div class="flex flex-wrap justify-center gap-3 sm:justify-start">
                <button
                  type="button"
                  @click="handleDownloadQr"
                  class="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#0B162C] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.15em] text-[#FAF7F0] transition-colors hover:bg-[#112240]"
                >
                  <Download class="h-4 w-4 text-[#E4C982]" aria-hidden="true" />
                  <span>Download QR</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- TAB 2: NOTIFICATIONS -->
      <section v-else-if="activeTab === 'notifications'" aria-labelledby="tab-notifications-heading" class="space-y-8">
        <div>
          <p class="text-[11px] font-bold uppercase tracking-[0.22em] text-[#9F7C30]">
            Published updates
          </p>
          <h1 id="tab-notifications-heading" class="mt-1 font-serif text-2xl font-semibold text-[#0B162C] sm:text-3xl">
            Notifications
          </h1>
          <p class="mt-1 text-sm text-[#647087]">
            Events published by your System Admin appear here. You can open any event to read its details.
          </p>
          <button type="button" :disabled="notificationsLoading || store.isDemoSession" @click="refreshNotifications" class="mt-3 min-h-10 rounded-lg border border-[#E7DECB] bg-white px-3 text-xs font-bold text-[#3A465E] disabled:opacity-50">{{ notificationsLoading ? 'Refreshing…' : 'Refresh notifications' }}</button>
        </div>

        <p v-if="notificationsError" role="alert" class="rounded-lg bg-red-50 px-4 py-3 text-sm text-[#8A3030]">{{ notificationsError }}</p>

<article v-if="selectedNotificationEvent" class="rounded-xl border border-[#E7DECB] bg-white p-5 sm:p-6">
  <button type="button" class="inline-flex min-h-9 items-center gap-1 text-xs font-bold text-[#647087] underline" @click="selectedNotificationEvent = null"><ArrowLeft class="h-3.5 w-3.5" aria-hidden="true" />Back to notifications</button>
  <div class="mt-4 flex flex-wrap items-center justify-between gap-2"><span class="rounded-full bg-[#FAF7F0] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#9F7C30]">{{ selectedNotificationEvent.category }}</span><span class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3A465E]"><CalendarDays class="h-3.5 w-3.5 text-[#9F7C30]" aria-hidden="true" />{{ selectedNotificationEvent.dateLabel }} · {{ selectedNotificationEvent.timeLabel }}</span></div>
  <h2 class="mt-4 font-serif text-2xl font-semibold text-[#0B162C]">{{ selectedNotificationEvent.title }}</h2>
  <p class="mt-3 whitespace-pre-line text-sm leading-relaxed text-[#3A465E]">{{ selectedNotificationEvent.description || 'No additional event details were provided.' }}</p>
  <p v-if="selectedNotificationEvent.location" class="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#647087]"><MapPin class="h-4 w-4 text-[#9F7C30]" aria-hidden="true" />{{ selectedNotificationEvent.location }}</p>
</article>

        <p v-else-if="notificationsLoading && !store.upcomingEvents.length" role="status" class="rounded-xl bg-[#FAF7F0] p-4 text-sm text-[#647087]">Checking for published events…</p>
        <div v-else-if="store.upcomingEvents.length" class="grid gap-4">
          <article
            v-for="event in store.upcomingEvents"
            :key="event.id"
            role="button" tabindex="0" :aria-label="`View details for ${event.title}`" @click="selectedNotificationEvent = event" @keydown.enter="selectedNotificationEvent = event" @keydown.space.prevent="selectedNotificationEvent = event" class="rounded-xl border border-[#E7DECB] bg-white transition-colors hover:border-[#C8A24E] focus-visible:outline-2 focus-visible:outline-[#C8A24E] cursor-pointer"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="rounded-full bg-[#FAF7F0] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#9F7C30]">
                {{ event.category }}
              </span>
              <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3A465E]">
                <CalendarDays class="h-3.5 w-3.5 text-[#9F7C30]" aria-hidden="true" />
                {{ event.dateLabel }} &bull; {{ event.timeLabel }}
              </span>
            </div>
            <h2 class="mt-3 font-serif text-xl font-semibold text-[#0B162C]">
              {{ event.title }}
            </h2>
            <p class="mt-1.5 text-sm leading-relaxed text-[#3A465E]">
              {{ event.description || 'Open to view event details.' }}
            </p>
            <p class="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#647087]">
              <MapPin class="h-3.5 w-3.5 text-[#9F7C30]" aria-hidden="true" />
              {{ event.location }}
            </p>
            <span class="mt-4 inline-block text-xs font-bold text-[#9F7C30]">Open event details →</span>
          </article>
        </div>
        <div v-else class="rounded-xl border border-dashed border-[#E7DECB] bg-[#FAF7F0] p-7 text-center">
          <CalendarDays class="mx-auto h-7 w-7 text-[#9F7C30]" aria-hidden="true" />
          <h2 class="mt-3 font-serif text-lg font-semibold">No published events</h2>
          <p class="mt-1 text-sm text-[#647087]">New events will appear here when your System Admin publishes them.</p>
        </div>

        <!-- Published announcements remain in the notifications feed. -->
        <div class="space-y-4 border-t border-[#E7DECB] pt-6">
          <div class="flex items-center gap-2">
            <Bell class="h-4 w-4 text-[#9F7C30]" aria-hidden="true" />
            <h2 class="font-serif text-xl font-semibold text-[#0B162C]">
              Announcements
            </h2>
          </div>

          <div v-if="store.announcements.length" class="space-y-3">
            <article
              v-for="item in store.announcements"
              :key="item.id"
              class="rounded-xl border border-[#E7DECB] bg-[#FAF7F0] p-4"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h3 class="font-semibold text-[#0B162C]">{{ item.title }}</h3>
                <span class="text-xs text-[#647087]">{{ item.publishedAt }}</span>
              </div>
              <p class="mt-1.5 text-sm leading-relaxed text-[#3A465E]">
                {{ item.summary }}
              </p>
            </article>
          </div>
          <p v-else class="rounded-xl bg-[#FAF7F0] p-4 text-sm text-[#647087]">There are no published announcements right now.</p>
        </div>
      </section>

      <!-- TAB 3: HISTORY -->
      <section v-else-if="activeTab === 'history'" aria-labelledby="tab-history-heading" class="space-y-6">
        <div>
          <p class="text-[11px] font-bold uppercase tracking-[0.22em] text-[#9F7C30]">
            Personal Record
          </p>
          <h1 id="tab-history-heading" class="mt-1 font-serif text-2xl font-semibold text-[#0B162C] sm:text-3xl">
            Attendance History
          </h1>
        </div>

        <!-- Summary Cards -->
        <div class="grid grid-cols-2 gap-4">
          <div class="rounded-xl border border-[#E7DECB] bg-white p-5">
            <p class="text-[11px] font-bold uppercase tracking-[0.16em] text-[#647087]">
              Gatherings Attended
            </p>
            <p class="mt-2 font-serif text-3xl font-semibold text-[#0B162C]">
              {{ store.studentProfile.gatheringsAttended }}
            </p>
          </div>
          <div class="rounded-xl border border-[#E7DECB] bg-white p-5">
            <p class="text-[11px] font-bold uppercase tracking-[0.16em] text-[#647087]">
              Most Recent Check-in
            </p>
            <p class="mt-2 font-serif text-3xl font-semibold text-[#0B162C]">
              {{ store.studentProfile.recentRecords[0]?.date ?? '—' }}
            </p>
          </div>
        </div>

        <!-- Attendance List -->
        <div v-if="store.studentProfile.recentRecords.length > 0" class="space-y-3">
          <article
            v-for="record in store.studentProfile.recentRecords"
            :key="record.id"
            class="flex flex-col justify-between gap-3 rounded-xl border border-[#E7DECB] bg-white p-4 sm:flex-row sm:items-center"
          >
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-[11px] font-bold uppercase tracking-wider text-[#9F7C30]">
                  {{ record.category }}
                </span>
                <span class="text-xs text-[#647087]">&bull; {{ record.date }}</span>
              </div>
              <h2 class="mt-1 font-serif text-lg font-semibold text-[#0B162C]">
                {{ record.eventName }}
              </h2>
              <p class="mt-0.5 text-xs text-[#647087]">
                Checked in at {{ record.checkInTime }}
                <span v-if="record.method">({{ record.method === 'qr' ? 'QR Scan' : 'Manual ID' }})</span>
              </p>
            </div>

            <span class="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#287A55]/10 px-3 py-1 text-xs font-bold text-[#287A55]">
              <ClipboardCheck class="h-3.5 w-3.5" aria-hidden="true" />
              {{ record.status }}
            </span>
          </article>
        </div>

        <div
          v-else
          class="rounded-xl border border-dashed border-[#E7DECB] bg-[#FAF7F0] p-8 text-center"
        >
          <QrCode class="mx-auto h-8 w-8 text-[#9F7C30]" aria-hidden="true" />
          <h2 class="mt-3 font-serif text-lg font-semibold text-[#0B162C]">
            No attendance records yet
          </h2>
          <p class="mt-1 text-sm text-[#647087]">
            Once an SFC Officer scans your QR pass at an SFC gathering, your check-in history will appear here.
          </p>
        </div>
      </section>

      <!-- TAB 4: PROFILE -->
      <section v-else aria-labelledby="tab-profile-heading" class="space-y-6">
        <div>
          <p class="text-[11px] font-bold uppercase tracking-[0.22em] text-[#9F7C30]">
            Student Account
          </p>
          <h1 id="tab-profile-heading" class="mt-1 font-serif text-2xl font-semibold text-[#0B162C] sm:text-3xl">
            My Profile
          </h1>
        </div>

        <!-- Read-only Official Identity Block -->
        <div class="rounded-xl border border-[#E7DECB] bg-[#FAF7F0] p-5 sm:p-6">
          <div class="flex items-center justify-between gap-2 border-b border-[#E7DECB] pb-3">
            <div class="flex items-center gap-2">
              <Lock class="h-4 w-4 text-[#9F7C30]" aria-hidden="true" />
              <h2 class="text-xs font-bold uppercase tracking-[0.18em] text-[#0B162C]">
                Verified Identity (Read-Only)
              </h2>
            </div>
            <span class="inline-flex items-center gap-1 text-xs font-semibold text-[#287A55]">
              <ShieldCheck class="h-3.5 w-3.5" aria-hidden="true" />
              Approved
            </span>
          </div>

          <dl class="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <dt class="text-xs font-semibold uppercase tracking-wider text-[#647087]">Full Name</dt>
              <dd class="mt-1 text-sm font-semibold text-[#0B162C]">{{ store.studentProfile.fullName }}</dd>
            </div>
            <div>
              <dt class="text-xs font-semibold uppercase tracking-wider text-[#647087]">Student ID</dt>
              <dd class="mt-1 font-mono text-sm font-semibold text-[#0B162C]">{{ store.studentProfile.studentId }}</dd>
            </div>
            <div>
              <dt class="text-xs font-semibold uppercase tracking-wider text-[#647087]">Church Branch</dt>
              <dd class="mt-1 text-sm font-semibold text-[#0B162C]">
                {{ store.studentProfile.churchName }}
                <span v-if="store.studentProfile.branchCode" class="font-mono text-xs text-[#647087]">
                  ({{ store.studentProfile.branchCode }})
                </span>
              </dd>
            </div>
            <div>
              <dt class="text-xs font-semibold uppercase tracking-wider text-[#647087]">Member Since</dt>
              <dd class="mt-1 text-sm font-semibold text-[#0B162C]">{{ store.studentProfile.memberSince }}</dd>
            </div>
          </dl>
        </div>

        <!-- Editable Optional Profile Form -->
        <form
          class="space-y-5 rounded-xl border border-[#E7DECB] bg-white p-5 sm:p-6"
          @submit.prevent="handleSaveProfile"
        >
          <div class="border-b border-[#E7DECB] pb-3">
            <h2 class="text-xs font-bold uppercase tracking-[0.18em] text-[#0B162C]">
              Additional Information (Editable)
            </h2>
            <p class="mt-1 text-xs text-[#647087]">
              Add or update your optional contact and campus details anytime.
            </p>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <div>
              <label for="profile-phone" class="block text-xs font-bold uppercase tracking-[0.14em] text-[#0B162C]">
                Mobile Number
              </label>
              <input
                id="profile-phone"
                v-model="profileForm.phoneNumber"
                type="tel"
                placeholder="e.g. 09XX XXX XXXX"
                class="mt-1.5 w-full rounded-lg border border-[#E7DECB] bg-white px-3.5 py-2.5 text-sm text-[#0B162C] focus:border-[#C8A24E] focus:outline-none"
              />
            </div>

            <div>
              <label for="profile-birthdate" class="block text-xs font-bold uppercase tracking-[0.14em] text-[#0B162C]">
                Birthdate
              </label>
              <input
                id="profile-birthdate"
                v-model="profileForm.birthdate"
                type="date"
                class="mt-1.5 w-full rounded-lg border border-[#E7DECB] bg-white px-3.5 py-2.5 text-sm text-[#0B162C] focus:border-[#C8A24E] focus:outline-none"
              />
            </div>

            <div>
              <label for="profile-school" class="block text-xs font-bold uppercase tracking-[0.14em] text-[#0B162C]">
                School / University
              </label>
              <input
                id="profile-school"
                v-model="profileForm.schoolName"
                type="text"
                placeholder="Optional"
                class="mt-1.5 w-full rounded-lg border border-[#E7DECB] bg-white px-3.5 py-2.5 text-sm text-[#0B162C] focus:border-[#C8A24E] focus:outline-none"
              />
            </div>

            <div>
              <label for="profile-year" class="block text-xs font-bold uppercase tracking-[0.14em] text-[#0B162C]">
                Year / Grade Level
              </label>
              <input
                id="profile-year"
                v-model="profileForm.yearLevel"
                type="text"
                placeholder="Optional"
                class="mt-1.5 w-full rounded-lg border border-[#E7DECB] bg-white px-3.5 py-2.5 text-sm text-[#0B162C] focus:border-[#C8A24E] focus:outline-none"
              />
            </div>

            <div>
              <label for="profile-ec-name" class="block text-xs font-bold uppercase tracking-[0.14em] text-[#0B162C]">
                Emergency Contact Name
              </label>
              <input
                id="profile-ec-name"
                v-model="profileForm.emergencyContactName"
                type="text"
                placeholder="Optional"
                class="mt-1.5 w-full rounded-lg border border-[#E7DECB] bg-white px-3.5 py-2.5 text-sm text-[#0B162C] focus:border-[#C8A24E] focus:outline-none"
              />
            </div>

            <div>
              <label for="profile-ec-phone" class="block text-xs font-bold uppercase tracking-[0.14em] text-[#0B162C]">
                Emergency Contact Phone
              </label>
              <input
                id="profile-ec-phone"
                v-model="profileForm.emergencyContactPhone"
                type="tel"
                placeholder="Optional"
                class="mt-1.5 w-full rounded-lg border border-[#E7DECB] bg-white px-3.5 py-2.5 text-sm text-[#0B162C] focus:border-[#C8A24E] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label for="profile-verse" class="block text-xs font-bold uppercase tracking-[0.14em] text-[#0B162C]">
              Life Verse
            </label>
            <textarea
              id="profile-verse"
              v-model="profileForm.lifeVerse"
              rows="2"
              placeholder="Optional favorite Scripture verse"
              class="mt-1.5 w-full rounded-lg border border-[#E7DECB] bg-white px-3.5 py-2.5 text-sm text-[#0B162C] focus:border-[#C8A24E] focus:outline-none"
            />
          </div>

          <div class="flex justify-end">
            <button
              type="submit"
              :disabled="isSavingProfile"
              class="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#0B162C] px-6 py-2.5 text-xs font-bold uppercase tracking-[0.15em] text-[#FAF7F0] transition-colors hover:bg-[#112240]"
            >
              <Save class="h-4 w-4 text-[#E4C982]" aria-hidden="true" />
              <span>{{ isSavingProfile ? 'Saving…' : 'Save Profile' }}</span>
            </button>
          </div>
          <p v-if="profileError" role="alert" class="text-sm font-medium text-[#B54747]">{{ profileError }}</p>
        </form>
      </section>
    </main>

    <!-- Fixed Horizontal Bottom Navigation Bar -->
    <StudentBottomNav v-model:active-tab="activeTab" :notification-count="store.upcomingEvents.length + store.announcements.length" />
  </div>
</template>
