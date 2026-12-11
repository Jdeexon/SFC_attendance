<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import axios from 'axios'
import { useRoute, useRouter } from 'vue-router'
import {
  ArrowLeft,
  Bell,
  Calendar,
  Check,
  Clock,
  Download,
  Flame,
  Lock,
  LogOut,
  MapPin,
  QrCode,
  Save,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-vue-next'
import QrCodeGraphic from '@/components/QrCodeGraphic.vue'
import BottomNav from '@/components/BottomNav.vue'
import AppIconChip from '@/components/ui/AppIconChip.vue'
import AppStatusPill from '@/components/ui/AppStatusPill.vue'
import AppStatCard from '@/components/ui/AppStatCard.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import AppSkeleton from '@/components/ui/AppSkeleton.vue'
import AppToast from '@/components/ui/AppToast.vue'
import { useSfcStore } from '@/stores/sfcStore'
import type { StudentDashboardTab, StudentOptionalDetails, UpcomingEvent } from '@/types/sfc'

const store = useSfcStore()
const route = useRoute()
const router = useRouter()

const VALID_TABS: readonly StudentDashboardTab[] = ['qr', 'notifications', 'history', 'profile']

const activeTab = computed<StudentDashboardTab>(() => {
  const raw = typeof route.query.tab === 'string' ? route.query.tab : ''
  return VALID_TABS.includes(raw as StudentDashboardTab) ? (raw as StudentDashboardTab) : 'qr'
})

const selectedNotificationEvent = ref<UpcomingEvent | null>(null)
const notificationsLoading = ref(false)
const toastError = ref<string | null>(null)
const brightnessModalOpen = ref(false)
let notificationsRefreshTimer: number | undefined
const qrContainerRef = ref<HTMLElement | null>(null)
const isSavingProfile = ref(false)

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

const initials = computed(() => {
  const parts = store.studentProfile.fullName.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return 'SF'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
})

const greeting = computed(() => {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
})

const unreadCount = computed(() => store.upcomingEvents.length)

const todayLabel = computed(() =>
  new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date()),
)

const todaysEvent = computed(() =>
  store.upcomingEvents.find((event) => event.dateLabel === todayLabel.value) ?? null,
)

const isTodaysEventCheckedIn = computed(() => {
  if (!todaysEvent.value) return false
  return store.studentProfile.recentRecords.some(
    (record) => record.eventName === todaysEvent.value?.title && record.date === todayLabel.value,
  )
})

const attendedCount = computed(
  () => store.studentProfile.gatheringsAttended || store.studentProfile.recentRecords.length,
)

const streakCount = computed(() => {
  const records = store.studentProfile.recentRecords
  if (!records.length) return 0
  return Math.min(records.length, 12)
})

async function refreshNotifications() {
  if (notificationsLoading.value) return
  notificationsLoading.value = true
  toastError.value = null
  try {
    await store.refreshStudentPortal()
    if (
      selectedNotificationEvent.value &&
      !store.upcomingEvents.some((event) => event.id === selectedNotificationEvent.value?.id)
    ) {
      selectedNotificationEvent.value = null
    }
  } catch (error) {
    toastError.value =
      axios.isAxiosError(error) && typeof error.response?.data?.error === 'string'
        ? error.response.data.error
        : 'Notifications could not be refreshed. Check your connection and try again.'
  } finally {
    notificationsLoading.value = false
  }
}

watch(activeTab, (tab) => {
  if (tab === 'notifications') void refreshNotifications()
})

function handleEscapeKey(event: KeyboardEvent) {
  if (event.key === 'Escape' && brightnessModalOpen.value) {
    brightnessModalOpen.value = false
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleEscapeKey)
  notificationsRefreshTimer = window.setInterval(() => {
    if (activeTab.value === 'notifications' && store.accountRole === 'student') {
      void refreshNotifications()
    }
  }, 60_000)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleEscapeKey)
  if (notificationsRefreshTimer !== undefined) window.clearInterval(notificationsRefreshTimer)
})

function openNotifications() {
  router.push({ name: 'student-dashboard', query: { tab: 'notifications' } })
}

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
  toastError.value = null
  try {
    await store.updateOptionalProfile({ ...profileForm })
  } catch (error) {
    toastError.value =
      axios.isAxiosError(error) && typeof error.response?.data?.error === 'string'
        ? error.response.data.error
        : 'Your profile could not be saved. Check your connection and try again.'
  } finally {
    isSavingProfile.value = false
  }
}
</script>

<template>
  <div class="min-h-screen bg-cream pb-[calc(7rem+env(safe-area-inset-bottom))] text-navy">
    <div class="mx-auto max-w-[430px] px-4 pt-5 md:max-w-4xl md:px-6 lg:max-w-5xl">
      <!-- Top Header -->
      <header class="flex items-center justify-between gap-3">
        <div class="flex min-w-0 items-center gap-3">
          <div
            class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-navy text-sm font-extrabold text-gold"
            aria-hidden="true"
          >
            {{ initials }}
          </div>
          <div class="min-w-0">
            <p class="text-xs font-medium text-muted">{{ greeting }}</p>
            <h1 class="truncate font-sans text-[18px] font-extrabold leading-tight text-navy">
              {{ store.studentProfile.fullName || 'Student' }}
            </h1>
          </div>
        </div>

        <button
          type="button"
          aria-label="Notifications"
          class="relative inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-2xl bg-white text-navy shadow-[0_1px_3px_rgba(11,18,32,0.05)] transition-colors duration-200 hover:bg-white/80"
          @click="openNotifications"
        >
          <Bell :size="20" :stroke-width="2" aria-hidden="true" />
          <span
            v-if="unreadCount > 0"
            class="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-danger"
            aria-hidden="true"
          />
        </button>
      </header>

      <!-- TAB 1: MY QR -->
      <main class="mt-5">
        <section
          v-if="activeTab === 'qr'"
          aria-label="My QR Pass"
          class="space-y-4 md:grid md:grid-cols-[360px_minmax(0,1fr)] md:items-start md:gap-6 md:space-y-0"
        >
          <!-- Pass Card -->
          <div class="rounded-[28px] bg-linear-160 from-[#13203D] to-navy p-5 text-white shadow-[0_16px_40px_rgba(11,18,32,0.18)]">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] font-bold uppercase tracking-[.14em] text-gold">
                STUDENTS FOR CHRIST
              </span>
              <span class="inline-flex items-center gap-1 text-xs font-bold text-success-soft">
                <Check :size="16" :stroke-width="2" aria-hidden="true" />
                Active
              </span>
            </div>

            <div class="mt-5 flex justify-center">
              <div ref="qrContainerRef">
                <QrCodeGraphic :token="store.studentProfile.qrToken" :size="180" />
              </div>
            </div>

            <div class="mt-4 text-center">
              <p class="font-mono text-[18px] font-bold tracking-wider text-white">
                {{ store.studentProfile.studentId }}
              </p>
              <p class="mt-0.5 text-xs font-medium text-muted-dark">
                {{ store.studentProfile.churchName }}
              </p>
            </div>

            <div class="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                class="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gold px-4 text-xs font-bold text-navy transition-opacity duration-200 hover:opacity-90"
                @click="handleDownloadQr"
              >
                <Download :size="16" :stroke-width="2" aria-hidden="true" />
                <span>Save pass</span>
              </button>
              <button
                type="button"
                class="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-navy-line px-4 text-xs font-bold text-white transition-colors duration-200 hover:bg-white/5"
                @click="brightnessModalOpen = true"
              >
                <Sun :size="16" :stroke-width="2" aria-hidden="true" />
                <span>Brightness</span>
              </button>
            </div>
          </div>

          <!-- Right Column: Today's Event + Stats -->
          <div class="space-y-4">
            <!-- Today's Event Card (only shown when there is an event today) -->
            <div
              v-if="todaysEvent"
              class="flex items-center justify-between gap-3 rounded-[22px] bg-white p-4 shadow-[0_1px_3px_rgba(11,18,32,0.04)]"
            >
              <div class="flex min-w-0 items-center gap-3">
                <AppIconChip :icon="Calendar" tone="gold" />
                <div class="min-w-0">
                  <p class="truncate text-sm font-bold text-navy">{{ todaysEvent.title }}</p>
                  <p class="mt-0.5 flex items-center gap-1 truncate text-xs text-muted">
                    <MapPin :size="14" :stroke-width="2" class="shrink-0" aria-hidden="true" />
                    <span class="truncate">{{ todaysEvent.location || 'SFC Venue' }} · {{ todaysEvent.timeLabel }}</span>
                  </p>
                </div>
              </div>
              <AppStatusPill :status="isTodaysEventCheckedIn ? 'checked-in' : 'pending'" />
            </div>

            <!-- Stats Grid -->
            <div class="grid grid-cols-2 gap-3">
              <AppStatCard
                :icon="Check"
                tone="success"
                :value="attendedCount"
                label="Attended"
              />
              <AppStatCard
                :icon="Flame"
                tone="warn"
                :value="streakCount"
                label="Streak"
              />
            </div>
          </div>
        </section>

        <!-- TAB 2: NOTIFICATIONS -->
        <section v-else-if="activeTab === 'notifications'" aria-label="Notifications" class="space-y-4">
          <div class="flex items-center justify-between gap-3">
            <div>
              <h2 class="font-sans text-xl font-extrabold text-navy">Notifications</h2>
              <p class="text-xs text-muted">Published SFC events</p>
            </div>
            <button
              type="button"
              :disabled="notificationsLoading"
              class="inline-flex h-11 cursor-pointer items-center rounded-2xl bg-white px-4 text-xs font-bold text-navy shadow-[0_1px_3px_rgba(11,18,32,0.04)] transition-opacity duration-200 disabled:opacity-50"
              @click="refreshNotifications"
            >
              {{ notificationsLoading ? 'Refreshing…' : 'Refresh' }}
            </button>
          </div>

          <article
            v-if="selectedNotificationEvent"
            class="rounded-[22px] bg-white p-5 shadow-[0_1px_3px_rgba(11,18,32,0.04)]"
          >
            <button
              type="button"
              class="inline-flex h-11 cursor-pointer items-center gap-1.5 text-xs font-bold text-muted hover:text-navy"
              @click="selectedNotificationEvent = null"
            >
              <ArrowLeft :size="16" :stroke-width="2" aria-hidden="true" />
              Back to notifications
            </button>
            <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
              <AppStatusPill status="published" :label="selectedNotificationEvent.category" />
              <span class="text-xs font-medium text-muted">
                {{ selectedNotificationEvent.dateLabel }} · {{ selectedNotificationEvent.timeLabel }}
              </span>
            </div>
            <h3 class="mt-3 font-sans text-lg font-extrabold text-navy">
              {{ selectedNotificationEvent.title }}
            </h3>
            <p class="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted">
              {{ selectedNotificationEvent.description || 'No additional event details were provided.' }}
            </p>
            <p
              v-if="selectedNotificationEvent.location"
              class="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-navy"
            >
              <MapPin :size="16" :stroke-width="2" class="text-gold-text" aria-hidden="true" />
              {{ selectedNotificationEvent.location }}
            </p>
          </article>

          <AppSkeleton v-else-if="notificationsLoading && !store.upcomingEvents.length" :rows="3" />

          <div v-else-if="store.upcomingEvents.length" class="grid gap-3 md:grid-cols-2">
            <article
              v-for="event in store.upcomingEvents"
              :key="event.id"
              role="button"
              tabindex="0"
              :aria-label="`View details for ${event.title}`"
              class="cursor-pointer rounded-[22px] bg-white p-4 shadow-[0_1px_3px_rgba(11,18,32,0.04)] transition-transform duration-150 active:scale-[0.99]"
              @click="selectedNotificationEvent = event"
              @keydown.enter="selectedNotificationEvent = event"
              @keydown.space.prevent="selectedNotificationEvent = event"
            >
              <div class="flex items-start gap-3">
                <AppIconChip :icon="Calendar" tone="gold" />
                <div class="min-w-0 flex-1">
                  <div class="flex items-center justify-between gap-2">
                    <h3 class="truncate text-sm font-bold text-navy">{{ event.title }}</h3>
                    <AppStatusPill status="published" :label="event.category" />
                  </div>
                  <p class="mt-1 text-xs font-medium text-muted">
                    {{ event.dateLabel }} · {{ event.timeLabel }}
                  </p>
                  <p v-if="event.location" class="mt-1 flex items-center gap-1 text-xs text-muted">
                    <MapPin :size="14" :stroke-width="2" aria-hidden="true" />
                    <span class="truncate">{{ event.location }}</span>
                  </p>
                </div>
              </div>
            </article>
          </div>

          <AppEmptyState
            v-else
            :icon="Calendar"
            tone="gold"
            message="No published events yet. New events will appear here when published."
          />
        </section>

        <!-- TAB 3: HISTORY -->
        <section v-else-if="activeTab === 'history'" aria-label="Attendance History" class="space-y-4">
          <div>
            <h2 class="font-sans text-xl font-extrabold text-navy">Attendance History</h2>
            <p class="text-xs text-muted">Your verified check-ins</p>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <AppStatCard
              :icon="Check"
              tone="success"
              :value="attendedCount"
              label="Total attended"
            />
            <AppStatCard
              :icon="Clock"
              tone="info"
              :value="store.studentProfile.recentRecords[0]?.checkInTime ?? '—'"
              label="Latest check-in"
            />
          </div>

          <div v-if="store.studentProfile.recentRecords.length > 0" class="grid gap-3 md:grid-cols-2">
            <article
              v-for="record in store.studentProfile.recentRecords"
              :key="record.id"
              class="flex items-center justify-between gap-3 rounded-[22px] bg-white p-4 shadow-[0_1px_3px_rgba(11,18,32,0.04)]"
            >
              <div class="flex min-w-0 items-center gap-3">
                <AppIconChip :icon="Check" tone="success" />
                <div class="min-w-0">
                  <h3 class="truncate text-sm font-bold text-navy">{{ record.eventName }}</h3>
                  <p class="mt-0.5 truncate text-xs text-muted">
                    {{ record.date }} · {{ record.checkInTime }}
                    <span v-if="record.method">({{ record.method === 'qr' ? 'QR' : 'Manual' }})</span>
                  </p>
                </div>
              </div>
              <AppStatusPill status="checked-in" :label="record.status" />
            </article>
          </div>

          <AppEmptyState
            v-else
            :icon="QrCode"
            tone="gold"
            message="No attendance records yet. Present your QR pass at an SFC gathering to check in."
          />
        </section>

        <!-- TAB 4: PROFILE -->
        <section v-else aria-label="My Profile" class="space-y-4">
          <div class="flex items-center justify-between gap-3">
            <div>
              <h2 class="font-sans text-xl font-extrabold text-navy">My Profile</h2>
              <p class="text-xs text-muted">Identity and optional details</p>
            </div>
            <button
              type="button"
              class="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-2xl bg-white px-4 text-xs font-bold text-navy shadow-[0_1px_3px_rgba(11,18,32,0.04)] transition-colors duration-200 hover:bg-white/80"
              @click="handleSignOut"
            >
              <LogOut :size="16" :stroke-width="2" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>

          <div class="space-y-4 md:grid md:grid-cols-[340px_minmax(0,1fr)] md:items-start md:gap-6 md:space-y-0">
          <!-- Read-only Official Identity Card -->
          <div class="rounded-[22px] bg-white p-5 shadow-[0_1px_3px_rgba(11,18,32,0.04)]">
            <div class="flex items-center justify-between gap-2 pb-3">
              <div class="flex items-center gap-2">
                <Lock :size="16" :stroke-width="2" class="text-gold-text" aria-hidden="true" />
                <h3 class="text-xs font-bold uppercase tracking-wider text-navy">Verified Identity</h3>
              </div>
              <span class="inline-flex items-center gap-1 text-xs font-bold text-success">
                <ShieldCheck :size="16" :stroke-width="2" aria-hidden="true" />
                Approved
              </span>
            </div>

            <dl class="grid grid-cols-2 gap-4 pt-1 text-sm">
              <div>
                <dt class="text-[11px] font-semibold uppercase tracking-wider text-muted">Full Name</dt>
                <dd class="mt-0.5 font-bold text-navy">{{ store.studentProfile.fullName }}</dd>
              </div>
              <div>
                <dt class="text-[11px] font-semibold uppercase tracking-wider text-muted">Student ID</dt>
                <dd class="mt-0.5 font-mono font-bold text-navy">{{ store.studentProfile.studentId }}</dd>
              </div>
              <div>
                <dt class="text-[11px] font-semibold uppercase tracking-wider text-muted">Church Branch</dt>
                <dd class="mt-0.5 font-bold text-navy">{{ store.studentProfile.churchName }}</dd>
              </div>
              <div>
                <dt class="text-[11px] font-semibold uppercase tracking-wider text-muted">Member Since</dt>
                <dd class="mt-0.5 font-bold text-navy">{{ store.studentProfile.memberSince || '—' }}</dd>
              </div>
            </dl>
          </div>

          <!-- Editable Optional Profile Form -->
          <form
            class="space-y-4 rounded-[22px] bg-white p-5 shadow-[0_1px_3px_rgba(11,18,32,0.04)]"
            @submit.prevent="handleSaveProfile"
          >
            <div>
              <h3 class="text-xs font-bold uppercase tracking-wider text-navy">Optional Details</h3>
              <p class="mt-0.5 text-xs text-muted">Add or update your contact and campus info.</p>
            </div>

            <div class="grid gap-3 sm:grid-cols-2">
              <div>
                <label for="profile-phone" class="block text-xs font-bold text-navy">Mobile Number</label>
                <input
                  id="profile-phone"
                  v-model="profileForm.phoneNumber"
                  type="tel"
                  placeholder="e.g. 09XX XXX XXXX"
                  class="mt-1 h-11 w-full rounded-xl bg-cream px-3.5 text-sm text-navy focus:outline-2 focus:outline-gold"
                />
              </div>

              <div>
                <label for="profile-birthdate" class="block text-xs font-bold text-navy">Birthdate</label>
                <input
                  id="profile-birthdate"
                  v-model="profileForm.birthdate"
                  type="date"
                  class="mt-1 h-11 w-full rounded-xl bg-cream px-3.5 text-sm text-navy focus:outline-2 focus:outline-gold"
                />
              </div>

              <div>
                <label for="profile-school" class="block text-xs font-bold text-navy">School / University</label>
                <input
                  id="profile-school"
                  v-model="profileForm.schoolName"
                  type="text"
                  placeholder="Optional"
                  class="mt-1 h-11 w-full rounded-xl bg-cream px-3.5 text-sm text-navy focus:outline-2 focus:outline-gold"
                />
              </div>

              <div>
                <label for="profile-year" class="block text-xs font-bold text-navy">Year / Grade Level</label>
                <input
                  id="profile-year"
                  v-model="profileForm.yearLevel"
                  type="text"
                  placeholder="Optional"
                  class="mt-1 h-11 w-full rounded-xl bg-cream px-3.5 text-sm text-navy focus:outline-2 focus:outline-gold"
                />
              </div>

              <div>
                <label for="profile-ec-name" class="block text-xs font-bold text-navy">Emergency Contact Name</label>
                <input
                  id="profile-ec-name"
                  v-model="profileForm.emergencyContactName"
                  type="text"
                  placeholder="Optional"
                  class="mt-1 h-11 w-full rounded-xl bg-cream px-3.5 text-sm text-navy focus:outline-2 focus:outline-gold"
                />
              </div>

              <div>
                <label for="profile-ec-phone" class="block text-xs font-bold text-navy">Emergency Contact Phone</label>
                <input
                  id="profile-ec-phone"
                  v-model="profileForm.emergencyContactPhone"
                  type="tel"
                  placeholder="Optional"
                  class="mt-1 h-11 w-full rounded-xl bg-cream px-3.5 text-sm text-navy focus:outline-2 focus:outline-gold"
                />
              </div>

              <div class="sm:col-span-2">
                <label for="profile-verse" class="block text-xs font-bold text-navy">Life Verse</label>
                <textarea
                  id="profile-verse"
                  v-model="profileForm.lifeVerse"
                  rows="2"
                  placeholder="Optional favorite Scripture verse"
                  class="mt-1 w-full rounded-xl bg-cream p-3.5 text-sm text-navy focus:outline-2 focus:outline-gold"
                />
              </div>
            </div>

            <button
              type="submit"
              :disabled="isSavingProfile"
              class="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-navy px-5 text-xs font-bold text-white transition-opacity duration-200 hover:opacity-90 disabled:opacity-60"
            >
              <Save :size="16" :stroke-width="2" class="text-gold" aria-hidden="true" />
              <span>{{ isSavingProfile ? 'Saving…' : 'Save Profile' }}</span>
            </button>
          </form>
          </div>
        </section>
      </main>
    </div>

    <!-- Full-screen Brightness QR Modal -->
    <Teleport to="body">
      <Transition
        enter-active-class="transition duration-200 ease-out"
        enter-from-class="opacity-0"
        enter-to-class="opacity-100"
        leave-active-class="transition duration-150 ease-in"
        leave-from-class="opacity-100"
        leave-to-class="opacity-0"
      >
        <div
          v-if="brightnessModalOpen"
          role="dialog"
          aria-modal="true"
          aria-label="Full-screen QR Pass"
          class="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white p-6 text-navy"
          @click.self="brightnessModalOpen = false"
        >
          <button
            type="button"
            aria-label="Close full-screen QR pass"
            class="absolute right-5 top-5 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-2xl bg-cream text-navy"
            @click="brightnessModalOpen = false"
          >
            <X :size="20" :stroke-width="2" aria-hidden="true" />
          </button>

          <p class="text-xs font-bold uppercase tracking-[.14em] text-gold-text">
            STUDENTS FOR CHRIST
          </p>
          <div class="mt-4">
            <QrCodeGraphic :token="store.studentProfile.qrToken" :size="260" />
          </div>
          <p class="mt-4 font-mono text-xl font-extrabold tracking-wider text-navy">
            {{ store.studentProfile.studentId }}
          </p>
          <p class="mt-1 text-sm font-medium text-muted">
            {{ store.studentProfile.fullName }}
          </p>
        </div>
      </Transition>
    </Teleport>

    <AppToast :message="toastError" variant="error" @close="toastError = null" />
    <BottomNav :active-tab="activeTab" :unread-count="unreadCount" />
  </div>
</template>
