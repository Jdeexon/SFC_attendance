<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import axios from 'axios'
import {
  ArrowLeft,
  Calendar,
  ChartLine,
  Download,
  KeyRound,
  Plus,
  Search,
  User,
  UserPlus,
  Users,
  X,
} from 'lucide-vue-next'
import AdminLayout, { type AdminMenuId } from '@/components/AdminLayout.vue'
import AppIconChip from '@/components/ui/AppIconChip.vue'
import AppStatusPill from '@/components/ui/AppStatusPill.vue'
import AppStatCard from '@/components/ui/AppStatCard.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import AppSkeleton from '@/components/ui/AppSkeleton.vue'
import AppToast from '@/components/ui/AppToast.vue'
import { sfcApi } from '@/services/api'
import { useSfcStore } from '@/stores/sfcStore'
import type { AdminEvent, AdminEventAttendance } from '@/types/sfc'

const VALID_MENUS: readonly AdminMenuId[] = ['overview', 'officers', 'events', 'students', 'reports', 'settings']

const store = useSfcStore()
const route = useRoute()
const router = useRouter()

const activeMenu = computed<AdminMenuId>(() => {
  const raw = typeof route.query.menu === 'string' ? route.query.menu : ''
  return VALID_MENUS.includes(raw as AdminMenuId) ? (raw as AdminMenuId) : 'overview'
})

// Toast & Modal State
const toastError = ref<string | null>(null)
const addOfficerModalOpen = ref(false)
const newEventModalOpen = ref(false)
const officerModalRef = ref<HTMLElement | null>(null)
const eventModalRef = ref<HTMLElement | null>(null)

// Officer Form State
const officerForm = reactive({ fullName: '', email: '', password: '' })
const officerBusy = ref(false)
const officerError = ref('')
const officerSuccess = ref('')

// Events & Attendance State
const events = ref<AdminEvent[]>([])
const eventAttendanceCounts = ref<Record<string, number>>({})
const selectedEvent = ref<AdminEvent | null>(null)
const eventAttendance = ref<AdminEventAttendance[]>([])
const attendanceLoading = ref(false)
const attendanceSearch = ref('')
const attendanceSort = ref<'name' | 'church'>('name')
const eventsLoading = ref(false)
const eventBusy = ref(false)
const eventError = ref('')
const eventSuccess = ref('')
const eventForm = reactive({
  title: '',
  category: '',
  description: '',
  startsAt: '',
  endsAt: '',
  location: '',
  publishNow: true,
})

// Settings Password Form State
const passwordForm = reactive({ currentPassword: '', newPassword: '', confirmPassword: '' })
const passwordBusy = ref(false)
const passwordError = ref('')
const passwordSuccess = ref('')

function requestError(cause: unknown, fallback: string) {
  return axios.isAxiosError(cause) && typeof cause.response?.data?.error === 'string'
    ? cause.response.data.error
    : fallback
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return 'OF'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

const activeOfficersCount = computed(
  () => store.officerAccounts.filter((account) => account.accountStatus === 'active').length,
)

const eventsThisMonthCount = computed(() => {
  const now = new Date()
  return events.value.filter((event) => {
    const d = new Date(event.startsAt)
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()
  }).length
})

const liveEvent = computed(() => events.value.find((event) => event.status === 'published') ?? null)

const totalLoadedCheckIns = computed(() =>
  Object.values(eventAttendanceCounts.value).reduce((sum, count) => sum + count, 0),
)

const filteredEventAttendance = computed(() => {
  const query = attendanceSearch.value.trim().toLocaleLowerCase()
  return eventAttendance.value
    .filter(
      (entry) =>
        !query ||
        [entry.studentName, entry.studentNumber, entry.churchName].some((value) =>
          value.toLocaleLowerCase().includes(query),
        ),
    )
    .sort((a, b) => {
      const primary =
        attendanceSort.value === 'church'
          ? a.churchName.localeCompare(b.churchName, undefined, { sensitivity: 'base' })
          : a.studentName.localeCompare(b.studentName, undefined, { sensitivity: 'base' })
      return primary || a.studentName.localeCompare(b.studentName, undefined, { sensitivity: 'base' })
    })
})

async function loadEvents() {
  eventsLoading.value = true
  toastError.value = null
  try {
    events.value = await sfcApi.getAdminEvents()
    const published = events.value.filter((e) => e.status === 'published').slice(0, 5)
    await Promise.all(
      published.map(async (event) => {
        try {
          const rows = await sfcApi.getAdminEventAttendance(event.id)
          eventAttendanceCounts.value[event.id] = rows.length
        } catch {
          // Ignore individual count errors
        }
      }),
    )
  } catch (cause) {
    toastError.value = requestError(cause, 'Could not load events.')
  } finally {
    eventsLoading.value = false
  }
}

async function openEventAttendance(event: AdminEvent) {
  selectedEvent.value = event
  attendanceSearch.value = ''
  attendanceSort.value = 'name'
  attendanceLoading.value = true
  toastError.value = null
  try {
    eventAttendance.value = await sfcApi.getAdminEventAttendance(event.id)
    eventAttendanceCounts.value[event.id] = eventAttendance.value.length
  } catch (cause) {
    toastError.value = requestError(cause, 'Could not load attendance for this event.')
    eventAttendance.value = []
  } finally {
    attendanceLoading.value = false
  }
}

async function createOfficer() {
  officerError.value = ''
  officerSuccess.value = ''
  officerBusy.value = true
  try {
    await store.createOfficerAccount({
      fullName: officerForm.fullName.trim(),
      email: officerForm.email.trim(),
      password: officerForm.password,
    })
    officerSuccess.value = 'SFC Officer account created.'
    officerForm.fullName = ''
    officerForm.email = ''
    officerForm.password = ''
    addOfficerModalOpen.value = false
  } catch (cause) {
    officerError.value = requestError(cause, 'Could not create the SFC Officer account.')
  } finally {
    officerBusy.value = false
  }
}

async function createEvent() {
  eventError.value = ''
  eventSuccess.value = ''
  if (!eventForm.startsAt) {
    eventError.value = 'Choose an event start date and time.'
    return
  }
  eventBusy.value = true
  try {
    await sfcApi.createAdminEvent({
      title: eventForm.title.trim(),
      description: eventForm.description.trim(),
      category: eventForm.category.trim(),
      startsAt: new Date(eventForm.startsAt).toISOString(),
      endsAt: eventForm.endsAt ? new Date(eventForm.endsAt).toISOString() : null,
      location: eventForm.location.trim(),
      status: eventForm.publishNow ? 'published' : 'draft',
    })
    eventSuccess.value = eventForm.publishNow
      ? 'Event created and published.'
      : 'Event saved as a draft.'
    eventForm.title = ''
    eventForm.category = ''
    eventForm.description = ''
    eventForm.startsAt = ''
    eventForm.endsAt = ''
    eventForm.location = ''
    eventForm.publishNow = true
    newEventModalOpen.value = false
    await loadEvents()
    store.showToast(eventSuccess.value)
  } catch (cause) {
    eventError.value = requestError(cause, 'Could not create the event.')
  } finally {
    eventBusy.value = false
  }
}

async function changeEventStatus(event: AdminEvent, status: 'draft' | 'published' | 'cancelled') {
  toastError.value = null
  try {
    await sfcApi.setAdminEventStatus(event.id, status)
    await loadEvents()
    store.showToast(
      status === 'published'
        ? 'Event published for Officers.'
        : status === 'cancelled'
          ? 'Event cancelled.'
          : 'Event moved to draft.',
    )
  } catch (cause) {
    toastError.value = requestError(cause, 'Could not update this event.')
  }
}

async function changePassword() {
  passwordError.value = ''
  passwordSuccess.value = ''
  if (passwordForm.newPassword !== passwordForm.confirmPassword) {
    passwordError.value = 'The new passwords do not match.'
    return
  }
  if (passwordForm.newPassword.length < 8) {
    passwordError.value = 'Use at least 8 characters for the new password.'
    return
  }
  passwordBusy.value = true
  try {
    await sfcApi.changeSystemAdminPassword({
      currentPassword: passwordForm.currentPassword,
      newPassword: passwordForm.newPassword,
    })
    passwordSuccess.value = 'Your password was updated.'
    passwordForm.currentPassword = ''
    passwordForm.newPassword = ''
    passwordForm.confirmPassword = ''
  } catch (cause) {
    passwordError.value = requestError(cause, 'Could not update your password.')
  } finally {
    passwordBusy.value = false
  }
}

function exportEventsCsv() {
  if (!events.value.length) {
    toastError.value = 'No events available to export.'
    return
  }
  const header = ['Title', 'Category', 'Location', 'Starts At', 'Status', 'Check-ins']
  const rows = events.value.map((e) => [
    `"${e.title.replace(/"/g, '""')}"`,
    `"${e.category.replace(/"/g, '""')}"`,
    `"${e.location.replace(/"/g, '""')}"`,
    `"${e.startsAt}"`,
    `"${e.status}"`,
    String(eventAttendanceCounts.value[e.id] ?? 0),
  ])
  const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'sfc-events-report.csv'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
  store.showToast('Exported events CSV.')
}

function formatDate(value: string) {
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

function signOut() {
  store.logoutStudent()
  router.replace({ name: 'signin' })
}

function openAddOfficerModal() {
  officerError.value = ''
  officerSuccess.value = ''
  addOfficerModalOpen.value = true
  nextTick(() => {
    officerModalRef.value?.querySelector<HTMLElement>('input')?.focus()
  })
}

function openNewEventModal() {
  eventError.value = ''
  eventSuccess.value = ''
  newEventModalOpen.value = true
  nextTick(() => {
    eventModalRef.value?.querySelector<HTMLElement>('input')?.focus()
  })
}

function trapFocus(e: KeyboardEvent, container: HTMLElement | null) {
  if (e.key === 'Escape') {
    addOfficerModalOpen.value = false
    newEventModalOpen.value = false
    return
  }
  if (e.key !== 'Tab' || !container) return
  const focusables = Array.from(
    container.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  )
  if (!focusables.length) return
  const first = focusables[0]
  const last = focusables[focusables.length - 1]
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault()
    first.focus()
  }
}

function onWindowKeydown(e: KeyboardEvent) {
  if (addOfficerModalOpen.value) trapFocus(e, officerModalRef.value)
  else if (newEventModalOpen.value) trapFocus(e, eventModalRef.value)
}

onMounted(() => {
  window.addEventListener('keydown', onWindowKeydown)
  void loadEvents()
})

onUnmounted(() => {
  window.removeEventListener('keydown', onWindowKeydown)
})

watch(activeMenu, (menu) => {
  selectedEvent.value = null
  if (menu === 'events' || menu === 'overview' || menu === 'reports') {
    void loadEvents()
  }
})
</script>

<template>
  <AdminLayout :active-menu="activeMenu" :account-name="store.accountName" @sign-out="signOut">
    <!-- VIEW 1: OVERVIEW -->
    <section v-if="activeMenu === 'overview'" class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p class="text-xs font-semibold text-muted">
            {{ store.accountName || 'Local System Administrator' }}
          </p>
          <h1 class="mt-0.5 font-sans text-[30px] font-extrabold leading-tight tracking-tight text-navy">
            Overview
          </h1>
        </div>
        <button
          type="button"
          class="inline-flex h-[46px] cursor-pointer items-center gap-2 rounded-2xl bg-navy px-5 text-sm font-bold text-white transition-opacity duration-200 hover:opacity-90"
          @click="openNewEventModal"
        >
          <Plus :size="18" :stroke-width="2" aria-hidden="true" />
          <span>New event</span>
        </button>
      </div>

      <!-- Stats Grid -->
      <div class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,200px),1fr))] gap-3.5">
        <AppStatCard
          :icon="User"
          tone="info"
          :value="totalLoadedCheckIns"
          label="Students checked in"
        />
        <AppStatCard
          :icon="Users"
          tone="success"
          :value="activeOfficersCount"
          label="Active officers"
        />
        <AppStatCard
          :icon="Calendar"
          tone="warn"
          :value="eventsThisMonthCount"
          label="Events this month"
        />

        <!-- LIVE NOW Card -->
        <div
          v-if="liveEvent"
          class="flex flex-col justify-between rounded-[22px] bg-linear-160 from-[#13203D] to-navy p-[18px] text-white shadow-[0_8px_24px_rgba(11,18,32,0.14)]"
        >
          <div class="flex items-center gap-2">
            <span class="h-2 w-2 rounded-full bg-success-soft animate-pulse" aria-hidden="true" />
            <span class="text-[11px] font-bold uppercase tracking-wider text-success-soft">
              LIVE NOW
            </span>
          </div>
          <div class="mt-3">
            <p class="truncate text-sm font-extrabold text-white">{{ liveEvent.title }}</p>
            <p class="mt-0.5 text-xs text-muted-dark">
              {{ eventAttendanceCounts[liveEvent.id] ?? 0 }} check-ins
            </p>
          </div>
        </div>

        <AppEmptyState
          v-else
          :icon="Calendar"
          tone="neutral"
          message="No live published event right now."
        />
      </div>

      <!-- Panels -->
      <div class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,320px),1fr))] gap-4">
        <!-- Events Panel -->
        <div class="rounded-[22px] bg-white p-5 shadow-[0_1px_3px_rgba(11,18,32,0.04)]">
          <div class="flex items-center justify-between gap-3">
            <h2 class="font-sans text-base font-extrabold text-navy">Events</h2>
            <button
              type="button"
              class="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-info transition-colors duration-150 hover:bg-info-tint"
              @click="exportEventsCsv"
            >
              <Download :size="16" :stroke-width="2" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
          </div>

          <div class="mt-4">
            <AppSkeleton v-if="eventsLoading" :rows="3" />
            <AppEmptyState
              v-else-if="!events.length"
              :icon="Calendar"
              tone="gold"
              message="No events created yet."
            />
            <ul v-else class="space-y-2.5">
              <li
                v-for="event in events.slice(0, 6)"
                :key="event.id"
                class="flex cursor-pointer items-center justify-between gap-3 rounded-2xl p-2 transition-colors duration-150 hover:bg-cream"
                @click="router.push({ name: 'admin-dashboard', query: { menu: 'events' } }); openEventAttendance(event)"
              >
                <div class="flex min-w-0 items-center gap-3">
                  <AppIconChip :icon="Calendar" tone="gold" />
                  <div class="min-w-0">
                    <p class="truncate text-sm font-bold text-navy">{{ event.title }}</p>
                    <p class="truncate text-xs text-muted">
                      {{ formatDate(event.startsAt) }} · {{ eventAttendanceCounts[event.id] ?? 0 }} attendees
                    </p>
                  </div>
                </div>
                <AppStatusPill :status="event.status" />
              </li>
            </ul>
          </div>
        </div>

        <!-- Officers Panel -->
        <div class="rounded-[22px] bg-white p-5 shadow-[0_1px_3px_rgba(11,18,32,0.04)]">
          <div class="flex items-center justify-between gap-3">
            <h2 class="font-sans text-base font-extrabold text-navy">Officers</h2>
            <button
              type="button"
              class="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-cream px-3.5 text-xs font-bold text-navy transition-colors duration-150 hover:bg-gold/30"
              @click="openAddOfficerModal"
            >
              <Plus :size="16" :stroke-width="2" aria-hidden="true" />
              <span>Add</span>
            </button>
          </div>

          <div class="mt-4">
            <AppEmptyState
              v-if="!store.officerAccounts.length"
              :icon="Users"
              tone="info"
              message="No SFC Officer accounts created yet."
            />
            <ul v-else class="space-y-2.5">
              <li
                v-for="account in store.officerAccounts.slice(0, 6)"
                :key="account.id"
                class="flex items-center justify-between gap-3 rounded-2xl p-2"
              >
                <div class="flex min-w-0 items-center gap-3">
                  <div
                    class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-extrabold text-gold"
                    aria-hidden="true"
                  >
                    {{ getInitials(account.fullName) }}
                  </div>
                  <div class="min-w-0">
                    <p class="truncate text-sm font-bold text-navy">{{ account.fullName }}</p>
                    <p class="truncate text-xs text-muted">{{ account.email }}</p>
                  </div>
                </div>
                <AppStatusPill :status="account.accountStatus === 'active' ? 'active' : 'disabled'" />
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>

    <!-- VIEW 2: OFFICERS -->
    <section v-else-if="activeMenu === 'officers'" class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p class="text-xs font-semibold text-muted">Account management</p>
          <h1 class="mt-0.5 font-sans text-[30px] font-extrabold leading-tight tracking-tight text-navy">
            Officers
          </h1>
        </div>
        <button
          type="button"
          class="inline-flex h-[46px] cursor-pointer items-center gap-2 rounded-2xl bg-navy px-5 text-sm font-bold text-white transition-opacity duration-200 hover:opacity-90"
          @click="openAddOfficerModal"
        >
          <UserPlus :size="18" :stroke-width="2" aria-hidden="true" />
          <span>Add Officer</span>
        </button>
      </div>

      <div class="rounded-[22px] bg-white p-5 shadow-[0_1px_3px_rgba(11,18,32,0.04)]">
        <AppEmptyState
          v-if="!store.officerAccounts.length"
          :icon="Users"
          tone="info"
          message="No SFC Officer accounts created yet."
        />
        <ul v-else class="space-y-3">
          <li
            v-for="account in store.officerAccounts"
            :key="account.id"
            class="flex items-center justify-between gap-3 rounded-2xl bg-cream/60 px-4 py-3"
          >
            <div class="flex min-w-0 items-center gap-3">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-extrabold text-gold"
                aria-hidden="true"
              >
                {{ getInitials(account.fullName) }}
              </div>
              <div class="min-w-0">
                <p class="truncate text-sm font-bold text-navy">{{ account.fullName }}</p>
                <p class="truncate text-xs text-muted">{{ account.email }}</p>
              </div>
            </div>
            <AppStatusPill :status="account.accountStatus === 'active' ? 'active' : 'disabled'" />
          </li>
        </ul>
      </div>
    </section>

    <!-- VIEW 3: EVENTS -->
    <section v-else-if="activeMenu === 'events'" class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p class="text-xs font-semibold text-muted">Attendance schedule</p>
          <h1 class="mt-0.5 font-sans text-[30px] font-extrabold leading-tight tracking-tight text-navy">
            Events
          </h1>
        </div>
        <button
          v-if="!selectedEvent"
          type="button"
          class="inline-flex h-[46px] cursor-pointer items-center gap-2 rounded-2xl bg-navy px-5 text-sm font-bold text-white transition-opacity duration-200 hover:opacity-90"
          @click="openNewEventModal"
        >
          <Plus :size="18" :stroke-width="2" aria-hidden="true" />
          <span>New event</span>
        </button>
      </div>

      <!-- Event Attendance Detail -->
      <div v-if="selectedEvent" class="space-y-4 rounded-[22px] bg-white p-5 shadow-[0_1px_3px_rgba(11,18,32,0.04)]">
        <button
          type="button"
          class="inline-flex h-11 cursor-pointer items-center gap-1.5 text-xs font-bold text-muted hover:text-navy"
          @click="selectedEvent = null"
        >
          <ArrowLeft :size="16" :stroke-width="2" aria-hidden="true" />
          Back to events
        </button>

        <div class="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 class="font-sans text-xl font-extrabold text-navy">{{ selectedEvent.title }}</h2>
            <p class="mt-0.5 text-xs text-muted">
              {{ formatDate(selectedEvent.startsAt) }}
              <span v-if="selectedEvent.location"> · {{ selectedEvent.location }}</span>
            </p>
          </div>
          <AppStatusPill status="active" :label="`${filteredEventAttendance.length} records`" />
        </div>

        <div class="grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
          <div class="relative flex h-11 items-center rounded-xl bg-cream px-3.5">
            <Search :size="16" :stroke-width="2" class="shrink-0 text-muted" aria-hidden="true" />
            <label class="sr-only" for="attendance-search">Search attendance</label>
            <input
              id="attendance-search"
              v-model="attendanceSearch"
              type="search"
              placeholder="Search student name, ID, or church"
              class="ml-2.5 h-full w-full bg-transparent text-sm text-navy focus:outline-none"
            />
          </div>
          <label class="sr-only" for="attendance-sort">Sort attendance</label>
          <select
            id="attendance-sort"
            v-model="attendanceSort"
            class="h-11 rounded-xl bg-cream px-3.5 text-sm font-semibold text-navy focus:outline-2 focus:outline-gold"
          >
            <option value="name">Student name (A–Z)</option>
            <option value="church">Church (A–Z)</option>
          </select>
        </div>

        <AppSkeleton v-if="attendanceLoading" :rows="4" />
        <AppEmptyState
          v-else-if="!eventAttendance.length"
          :icon="Users"
          tone="neutral"
          message="No attendance has been recorded for this event yet."
        />
        <AppEmptyState
          v-else-if="!filteredEventAttendance.length"
          :icon="Search"
          tone="neutral"
          message="No attendance matches this search."
        />
        <div v-else class="overflow-x-auto">
          <table class="w-full min-w-[700px] text-left text-sm">
            <thead class="text-[11px] font-bold uppercase tracking-wider text-muted">
              <tr>
                <th class="px-3 py-3">Student</th>
                <th class="px-3 py-3">Church</th>
                <th class="px-3 py-3">Checked in</th>
                <th class="px-3 py-3">Recorded by</th>
                <th class="px-3 py-3">Method</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-cream">
              <tr v-for="entry in filteredEventAttendance" :key="entry.id">
                <td class="px-3 py-3">
                  <p class="font-bold text-navy">{{ entry.studentName }}</p>
                  <p class="font-mono text-xs text-muted">{{ entry.studentNumber }}</p>
                </td>
                <td class="px-3 py-3 text-navy">{{ entry.churchName }}</td>
                <td class="whitespace-nowrap px-3 py-3 text-muted">{{ formatDate(entry.checkedInAt) }}</td>
                <td class="px-3 py-3 text-navy">{{ entry.officerName }}</td>
                <td class="px-3 py-3">
                  <AppStatusPill
                    :status="entry.method === 'qr' ? 'checked-in' : 'draft'"
                    :label="entry.method === 'qr' ? 'QR' : 'Manual'"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Events List -->
      <div v-else class="rounded-[22px] bg-white p-5 shadow-[0_1px_3px_rgba(11,18,32,0.04)]">
        <AppSkeleton v-if="eventsLoading" :rows="4" />
        <AppEmptyState
          v-else-if="!events.length"
          :icon="Calendar"
          tone="gold"
          message="No events created yet."
        />
        <ul v-else class="space-y-3">
          <li
            v-for="event in events"
            :key="event.id"
            class="rounded-2xl bg-cream/60 p-4"
          >
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="flex min-w-0 items-start gap-3">
                <AppIconChip :icon="Calendar" tone="gold" />
                <div class="min-w-0">
                  <h2 class="text-sm font-bold text-navy">{{ event.title }}</h2>
                  <p class="mt-0.5 text-xs text-muted">
                    {{ formatDate(event.startsAt) }}
                    <span v-if="event.location"> · {{ event.location }}</span>
                  </p>
                </div>
              </div>
              <AppStatusPill :status="event.status" />
            </div>

            <div class="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                class="inline-flex h-11 cursor-pointer items-center rounded-xl bg-navy px-4 text-xs font-bold text-white"
                @click="openEventAttendance(event)"
              >
                View attendance
              </button>
              <button
                v-if="event.status !== 'published' && event.status !== 'completed'"
                type="button"
                class="inline-flex h-11 cursor-pointer items-center rounded-xl bg-white px-4 text-xs font-bold text-navy"
                @click="changeEventStatus(event, 'published')"
              >
                Publish
              </button>
              <button
                v-if="event.status === 'published'"
                type="button"
                class="inline-flex h-11 cursor-pointer items-center rounded-xl bg-white px-4 text-xs font-bold text-navy"
                @click="changeEventStatus(event, 'draft')"
              >
                Move to draft
              </button>
              <button
                v-if="event.status !== 'cancelled' && event.status !== 'completed'"
                type="button"
                class="inline-flex h-11 cursor-pointer items-center rounded-xl bg-white px-4 text-xs font-bold text-danger"
                @click="changeEventStatus(event, 'cancelled')"
              >
                Cancel
              </button>
            </div>
          </li>
        </ul>
      </div>
    </section>

    <!-- VIEW 4: STUDENTS -->
    <section v-else-if="activeMenu === 'students'" class="space-y-6">
      <div>
        <p class="text-xs font-semibold text-muted">Directory</p>
        <h1 class="mt-0.5 font-sans text-[30px] font-extrabold leading-tight tracking-tight text-navy">
          Students
        </h1>
      </div>

      <AppEmptyState
        :icon="User"
        tone="info"
        message="Students self-register and receive their Student ID automatically. View per-event student check-ins under Events."
      >
        <template #action>
          <RouterLink
            :to="{ name: 'admin-dashboard', query: { menu: 'events' } }"
            class="inline-flex h-11 items-center rounded-2xl bg-navy px-5 text-xs font-bold text-white"
          >
            Go to Events
          </RouterLink>
        </template>
      </AppEmptyState>
    </section>

    <!-- VIEW 5: REPORTS -->
    <section v-else-if="activeMenu === 'reports'" class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p class="text-xs font-semibold text-muted">Attendance summary</p>
          <h1 class="mt-0.5 font-sans text-[30px] font-extrabold leading-tight tracking-tight text-navy">
            Reports
          </h1>
        </div>
        <button
          type="button"
          class="inline-flex h-[46px] cursor-pointer items-center gap-2 rounded-2xl bg-navy px-5 text-sm font-bold text-white transition-opacity duration-200 hover:opacity-90"
          @click="exportEventsCsv"
        >
          <Download :size="18" :stroke-width="2" aria-hidden="true" />
          <span>Export CSV</span>
        </button>
      </div>

      <div class="rounded-[22px] bg-white p-5 shadow-[0_1px_3px_rgba(11,18,32,0.04)]">
        <AppSkeleton v-if="eventsLoading" :rows="3" />
        <AppEmptyState
          v-else-if="!events.length"
          :icon="ChartLine"
          tone="warn"
          message="No event attendance data available to report yet."
        />
        <ul v-else class="space-y-2.5">
          <li
            v-for="event in events"
            :key="event.id"
            class="flex items-center justify-between gap-3 rounded-2xl bg-cream/60 px-4 py-3"
          >
            <div class="flex min-w-0 items-center gap-3">
              <AppIconChip :icon="ChartLine" tone="info" />
              <div class="min-w-0">
                <p class="truncate text-sm font-bold text-navy">{{ event.title }}</p>
                <p class="text-xs text-muted">{{ formatDate(event.startsAt) }}</p>
              </div>
            </div>
            <div class="flex items-center gap-3">
              <span class="font-mono text-sm font-bold text-navy">
                {{ eventAttendanceCounts[event.id] ?? 0 }}
              </span>
              <AppStatusPill :status="event.status" />
            </div>
          </li>
        </ul>
      </div>
    </section>

    <!-- VIEW 6: SETTINGS -->
    <section v-else class="space-y-6">
      <div>
        <p class="text-xs font-semibold text-muted">Account security</p>
        <h1 class="mt-0.5 font-sans text-[30px] font-extrabold leading-tight tracking-tight text-navy">
          Settings
        </h1>
      </div>

      <div class="max-w-xl rounded-[22px] bg-white p-6 shadow-[0_1px_3px_rgba(11,18,32,0.04)]">
        <h2 class="font-sans text-lg font-extrabold text-navy">Change password</h2>
        <p class="mt-1 text-xs text-muted">Confirm your current password before setting a new one.</p>

        <form class="mt-5 space-y-4" @submit.prevent="changePassword">
          <div>
            <label for="current-password" class="block text-xs font-bold text-navy">Current password</label>
            <input
              id="current-password"
              v-model="passwordForm.currentPassword"
              required
              type="password"
              autocomplete="current-password"
              class="mt-1 h-11 w-full rounded-xl bg-cream px-3.5 text-sm text-navy focus:outline-2 focus:outline-gold"
            />
          </div>
          <div>
            <label for="new-password" class="block text-xs font-bold text-navy">New password</label>
            <input
              id="new-password"
              v-model="passwordForm.newPassword"
              required
              type="password"
              minlength="8"
              maxlength="128"
              autocomplete="new-password"
              class="mt-1 h-11 w-full rounded-xl bg-cream px-3.5 text-sm text-navy focus:outline-2 focus:outline-gold"
            />
            <p class="mt-1 text-xs text-muted">Use 8 to 128 characters.</p>
          </div>
          <div>
            <label for="confirm-password" class="block text-xs font-bold text-navy">Confirm new password</label>
            <input
              id="confirm-password"
              v-model="passwordForm.confirmPassword"
              required
              type="password"
              minlength="8"
              maxlength="128"
              autocomplete="new-password"
              class="mt-1 h-11 w-full rounded-xl bg-cream px-3.5 text-sm text-navy focus:outline-2 focus:outline-gold"
            />
          </div>

          <p v-if="passwordError" role="alert" class="rounded-xl bg-danger/10 px-4 py-3 text-xs font-bold text-danger">
            {{ passwordError }}
          </p>
          <p v-if="passwordSuccess" role="status" class="rounded-xl bg-success-tint px-4 py-3 text-xs font-bold text-success">
            {{ passwordSuccess }}
          </p>

          <button
            type="submit"
            :disabled="passwordBusy"
            class="inline-flex h-11 cursor-pointer items-center gap-2 rounded-2xl bg-navy px-5 text-xs font-bold text-white transition-opacity duration-200 hover:opacity-90 disabled:opacity-60"
          >
            <KeyRound :size="16" :stroke-width="2" class="text-gold" aria-hidden="true" />
            <span>{{ passwordBusy ? 'Updating…' : 'Update password' }}</span>
          </button>
        </form>
      </div>
    </section>

    <!-- MODAL: ADD OFFICER -->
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
          v-if="addOfficerModalOpen"
          class="fixed inset-0 z-50 flex items-center justify-center bg-navy/60 p-4 backdrop-blur-xs"
          @click.self="addOfficerModalOpen = false"
        >
          <div
            ref="officerModalRef"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-officer-modal-title"
            class="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-[28px] bg-white p-6 text-navy shadow-2xl"
          >
            <div class="flex items-center justify-between gap-3">
              <h2 id="add-officer-modal-title" class="font-sans text-lg font-extrabold text-navy">
                Create Officer Account
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                class="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-2xl bg-cream text-navy"
                @click="addOfficerModalOpen = false"
              >
                <X :size="18" :stroke-width="2" aria-hidden="true" />
              </button>
            </div>

            <form class="mt-4 space-y-4" @submit.prevent="createOfficer">
              <div>
                <label for="officer-name" class="block text-xs font-bold text-navy">Full name</label>
                <input
                  id="officer-name"
                  v-model="officerForm.fullName"
                  required
                  minlength="2"
                  maxlength="120"
                  autocomplete="name"
                  class="mt-1 h-11 w-full rounded-xl bg-cream px-3.5 text-sm text-navy focus:outline-2 focus:outline-gold"
                />
              </div>
              <div>
                <label for="officer-email" class="block text-xs font-bold text-navy">Email</label>
                <input
                  id="officer-email"
                  v-model="officerForm.email"
                  required
                  type="email"
                  maxlength="254"
                  autocomplete="email"
                  class="mt-1 h-11 w-full rounded-xl bg-cream px-3.5 text-sm text-navy focus:outline-2 focus:outline-gold"
                />
              </div>
              <div>
                <label for="officer-password" class="block text-xs font-bold text-navy">Initial password</label>
                <input
                  id="officer-password"
                  v-model="officerForm.password"
                  required
                  type="password"
                  minlength="8"
                  autocomplete="new-password"
                  class="mt-1 h-11 w-full rounded-xl bg-cream px-3.5 text-sm text-navy focus:outline-2 focus:outline-gold"
                />
                <p class="mt-1 text-xs text-muted">Minimum 8 characters.</p>
              </div>

              <p v-if="officerError" role="alert" class="rounded-xl bg-danger/10 px-4 py-3 text-xs font-bold text-danger">
                {{ officerError }}
              </p>

              <div class="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  class="inline-flex h-11 cursor-pointer items-center rounded-2xl bg-cream px-4 text-xs font-bold text-navy"
                  @click="addOfficerModalOpen = false"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  :disabled="officerBusy"
                  class="inline-flex h-11 cursor-pointer items-center gap-2 rounded-2xl bg-navy px-5 text-xs font-bold text-white disabled:opacity-60"
                >
                  <UserPlus :size="16" :stroke-width="2" class="text-gold" aria-hidden="true" />
                  <span>{{ officerBusy ? 'Creating…' : 'Create Officer' }}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- MODAL: NEW EVENT -->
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
          v-if="newEventModalOpen"
          class="fixed inset-0 z-50 flex items-center justify-center bg-navy/60 p-4 backdrop-blur-xs"
          @click.self="newEventModalOpen = false"
        >
          <div
            ref="eventModalRef"
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-event-modal-title"
            class="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-[28px] bg-white p-6 text-navy shadow-2xl"
          >
            <div class="flex items-center justify-between gap-3">
              <h2 id="new-event-modal-title" class="font-sans text-lg font-extrabold text-navy">
                Create Event
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                class="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-2xl bg-cream text-navy"
                @click="newEventModalOpen = false"
              >
                <X :size="18" :stroke-width="2" aria-hidden="true" />
              </button>
            </div>

            <form class="mt-4 space-y-3.5" @submit.prevent="createEvent">
              <div>
                <label for="event-title" class="block text-xs font-bold text-navy">Event title</label>
                <input
                  id="event-title"
                  v-model="eventForm.title"
                  required
                  minlength="2"
                  maxlength="160"
                  class="mt-1 h-11 w-full rounded-xl bg-cream px-3.5 text-sm text-navy focus:outline-2 focus:outline-gold"
                />
              </div>
              <div class="grid gap-3 sm:grid-cols-2">
                <div>
                  <label for="event-category" class="block text-xs font-bold text-navy">Category</label>
                  <input
                    id="event-category"
                    v-model="eventForm.category"
                    maxlength="80"
                    class="mt-1 h-11 w-full rounded-xl bg-cream px-3.5 text-sm text-navy focus:outline-2 focus:outline-gold"
                  />
                </div>
                <div>
                  <label for="event-location" class="block text-xs font-bold text-navy">Location</label>
                  <input
                    id="event-location"
                    v-model="eventForm.location"
                    maxlength="240"
                    class="mt-1 h-11 w-full rounded-xl bg-cream px-3.5 text-sm text-navy focus:outline-2 focus:outline-gold"
                  />
                </div>
              </div>
              <div>
                <label for="event-description" class="block text-xs font-bold text-navy">Description</label>
                <textarea
                  id="event-description"
                  v-model="eventForm.description"
                  rows="2"
                  maxlength="4000"
                  class="mt-1 w-full rounded-xl bg-cream p-3.5 text-sm text-navy focus:outline-2 focus:outline-gold"
                />
              </div>
              <div class="grid gap-3 sm:grid-cols-2">
                <div>
                  <label for="event-start" class="block text-xs font-bold text-navy">Starts</label>
                  <input
                    id="event-start"
                    v-model="eventForm.startsAt"
                    required
                    type="datetime-local"
                    class="mt-1 h-11 w-full rounded-xl bg-cream px-3 text-sm text-navy focus:outline-2 focus:outline-gold"
                  />
                </div>
                <div>
                  <label for="event-end" class="block text-xs font-bold text-navy">Ends (optional)</label>
                  <input
                    id="event-end"
                    v-model="eventForm.endsAt"
                    type="datetime-local"
                    class="mt-1 h-11 w-full rounded-xl bg-cream px-3 text-sm text-navy focus:outline-2 focus:outline-gold"
                  />
                </div>
              </div>
              <label class="flex items-center gap-3 rounded-xl bg-cream px-3.5 py-2.5 text-xs font-semibold text-navy">
                <input v-model="eventForm.publishNow" type="checkbox" class="h-4 w-4 accent-navy" />
                <span>Publish immediately for SFC Officers</span>
              </label>

              <p v-if="eventError" role="alert" class="rounded-xl bg-danger/10 px-4 py-3 text-xs font-bold text-danger">
                {{ eventError }}
              </p>

              <div class="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  class="inline-flex h-11 cursor-pointer items-center rounded-2xl bg-cream px-4 text-xs font-bold text-navy"
                  @click="newEventModalOpen = false"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  :disabled="eventBusy"
                  class="inline-flex h-11 cursor-pointer items-center gap-2 rounded-2xl bg-navy px-5 text-xs font-bold text-white disabled:opacity-60"
                >
                  <Plus :size="16" :stroke-width="2" class="text-gold" aria-hidden="true" />
                  <span>{{ eventBusy ? 'Saving…' : eventForm.publishNow ? 'Create & publish' : 'Save draft' }}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </Transition>
    </Teleport>

    <AppToast :message="toastError" variant="error" @close="toastError = null" />
  </AdminLayout>
</template>
