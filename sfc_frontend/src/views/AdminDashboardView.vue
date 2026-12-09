<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import axios from 'axios'
import {
  CalendarDays,
  KeyRound,
  LogOut,
  Settings2,
  UserPlus,
  UsersRound,
} from 'lucide-vue-next'
import SfcEmblem from '@/components/SfcEmblem.vue'
import { sfcApi } from '@/services/api'
import { useSfcStore } from '@/stores/sfcStore'
import type { AdminEvent, AdminEventAttendance } from '@/types/sfc'

type AdminMenu = 'officers' | 'events' | 'settings'
const store = useSfcStore()
const router = useRouter()
const activeMenu = ref<AdminMenu>('officers')

const officerForm = reactive({ fullName: '', email: '', password: '' })
const officerBusy = ref(false)
const officerError = ref('')
const officerSuccess = ref('')

const events = ref<AdminEvent[]>([])
const selectedEvent = ref<AdminEvent | null>(null)
const eventAttendance = ref<AdminEventAttendance[]>([])
const attendanceLoading = ref(false)
const attendanceError = ref('')
const attendanceSearch = ref('')
const attendanceSort = ref<'name' | 'church'>('name')
const eventsLoading = ref(false)
const eventBusy = ref(false)
const eventError = ref('')
const eventSuccess = ref('')
const eventForm = reactive({
  title: '', category: 'Fellowship', description: '', startsAt: '', endsAt: '', location: '', publishNow: true,
})

const passwordForm = reactive({ currentPassword: '', newPassword: '', confirmPassword: '' })
const passwordBusy = ref(false)
const passwordError = ref('')
const passwordSuccess = ref('')

function requestError(cause: unknown, fallback: string) {
  return axios.isAxiosError(cause) && typeof cause.response?.data?.error === 'string'
    ? cause.response.data.error : fallback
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
    officerSuccess.value = 'SFC Officer account created. Share the initial password securely.'
    officerForm.fullName = ''
    officerForm.email = ''
    officerForm.password = ''
  } catch (cause) {
    officerError.value = requestError(cause, 'Could not create the SFC Officer account.')
  } finally {
    officerBusy.value = false
  }
}

async function loadEvents() {
  eventsLoading.value = true
  eventError.value = ''
  try {
    events.value = await sfcApi.getAdminEvents()
  } catch (cause) {
    eventError.value = requestError(cause, 'Could not load events.')
  } finally {
    eventsLoading.value = false
  }
}

async function openEventAttendance(event: AdminEvent) {
  selectedEvent.value = event
  attendanceSearch.value = ''
  attendanceSort.value = 'name'
  attendanceError.value = ''
  attendanceLoading.value = true
  try {
    eventAttendance.value = await sfcApi.getAdminEventAttendance(event.id)
  } catch (cause) {
    attendanceError.value = requestError(cause, 'Could not load attendance for this event.')
    eventAttendance.value = []
  } finally {
    attendanceLoading.value = false
  }
}

const filteredEventAttendance = computed(() => {
  const query = attendanceSearch.value.trim().toLocaleLowerCase()
  return eventAttendance.value
    .filter((entry) => !query || [entry.studentName, entry.studentNumber, entry.churchName]
      .some((value) => value.toLocaleLowerCase().includes(query)))
    .sort((a, b) => {
      const primary = attendanceSort.value === 'church'
        ? a.churchName.localeCompare(b.churchName, undefined, { sensitivity: 'base' })
        : a.studentName.localeCompare(b.studentName, undefined, { sensitivity: 'base' })
      return primary || a.studentName.localeCompare(b.studentName, undefined, { sensitivity: 'base' })
    })
})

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
      ? 'Event created and published. SFC Officers can select it for attendance.'
      : 'Event saved as a draft. Publish it when Officers should see it.'
    eventForm.title = ''
    eventForm.category = 'Fellowship'
    eventForm.description = ''
    eventForm.startsAt = ''
    eventForm.endsAt = ''
    eventForm.location = ''
    eventForm.publishNow = true
    await loadEvents()
  } catch (cause) {
    eventError.value = requestError(cause, 'Could not create the event.')
  } finally {
    eventBusy.value = false
  }
}

async function changeEventStatus(event: AdminEvent, status: 'draft' | 'published' | 'cancelled') {
  eventError.value = ''
  eventSuccess.value = ''
  try {
    await sfcApi.setAdminEventStatus(event.id, status)
    await loadEvents()
    eventSuccess.value = status === 'published'
      ? 'Event published and available to SFC Officers.'
      : status === 'cancelled' ? 'Event cancelled.' : 'Event moved back to draft.'
  } catch (cause) {
    eventError.value = requestError(cause, 'Could not update this event.')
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

function formatDate(value: string) {
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

function signOut() {
  store.logoutStudent()
  router.replace({ name: 'signin' })
}

onMounted(() => {
  if (activeMenu.value === 'events') void loadEvents()
})
watch(activeMenu, (menu) => {
  if (menu === 'events') void loadEvents()
})
</script>

<template>
  <div class="min-h-screen bg-[#FDFCF9] pb-8 text-[#0B162C]">
    <header class="border-b border-[#E7DECB] bg-white">
      <div class="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <div class="flex items-center gap-3"><SfcEmblem variant="dark" size="sm" /><div><p class="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9F7C30]">System Admin</p><p class="font-semibold">{{ store.accountName }}</p></div></div>
        <button type="button" class="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#E7DECB] px-3 text-xs font-bold uppercase tracking-wider text-[#3A465E]" @click="signOut"><LogOut class="h-4 w-4" aria-hidden="true" /> Sign out</button>
      </div>
    </header>

    <main class="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-11">
      <p class="text-xs font-bold uppercase tracking-[0.2em] text-[#9F7C30]">Administration</p>
      <h1 class="mt-2 font-serif text-3xl font-semibold sm:text-4xl">System Admin dashboard</h1>
      <p class="mt-2 text-sm text-[#647087]">Manage Officer access, publish attendance events, and secure your account.</p>

      <nav aria-label="System Admin menu" class="mt-7 flex gap-2 overflow-x-auto border-b border-[#E7DECB] pb-2">
        <button type="button" :aria-pressed="activeMenu === 'officers'" class="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-4 text-sm font-bold" :class="activeMenu === 'officers' ? 'bg-[#0B162C] text-white' : 'text-[#647087] hover:bg-[#FAF7F0]'" @click="activeMenu = 'officers'"><UsersRound class="h-4 w-4" aria-hidden="true" />Officer Accounts</button>
        <button type="button" :aria-pressed="activeMenu === 'events'" class="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-4 text-sm font-bold" :class="activeMenu === 'events' ? 'bg-[#0B162C] text-white' : 'text-[#647087] hover:bg-[#FAF7F0]'" @click="activeMenu = 'events'"><CalendarDays class="h-4 w-4" aria-hidden="true" />Events</button>
        <button type="button" :aria-pressed="activeMenu === 'settings'" class="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-4 text-sm font-bold" :class="activeMenu === 'settings' ? 'bg-[#0B162C] text-white' : 'text-[#647087] hover:bg-[#FAF7F0]'" @click="activeMenu = 'settings'"><Settings2 class="h-4 w-4" aria-hidden="true" />Settings</button>
      </nav>

      <section v-if="activeMenu === 'officers'" class="mt-6 grid gap-8 rounded-xl border border-[#E7DECB] bg-white p-5 shadow-sm lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] sm:p-7">
        <div>
          <p class="text-xs font-bold uppercase tracking-[0.18em] text-[#9F7C30]">Account management</p>
          <h2 class="mt-2 font-serif text-2xl font-semibold">Create an Officer</h2>
          <form class="mt-5 space-y-4" @submit.prevent="createOfficer">
            <div><label for="officer-name" class="block text-xs font-bold uppercase tracking-wider">Full name</label><input id="officer-name" v-model="officerForm.fullName" required minlength="2" maxlength="120" autocomplete="name" class="mt-2 w-full rounded-lg border border-[#E7DECB] px-4 py-3 text-sm focus:border-[#C8A24E] focus:outline-none" /></div>
            <div><label for="officer-email" class="block text-xs font-bold uppercase tracking-wider">Email</label><input id="officer-email" v-model="officerForm.email" required type="email" maxlength="254" autocomplete="email" class="mt-2 w-full rounded-lg border border-[#E7DECB] px-4 py-3 text-sm focus:border-[#C8A24E] focus:outline-none" /></div>
            <div><label for="officer-password" class="block text-xs font-bold uppercase tracking-wider">Initial password</label><input id="officer-password" v-model="officerForm.password" required type="password" minlength="8" autocomplete="new-password" class="mt-2 w-full rounded-lg border border-[#E7DECB] px-4 py-3 text-sm focus:border-[#C8A24E] focus:outline-none" /><p class="mt-1 text-xs text-[#647087]">At least 8 characters. Give it to the Officer securely.</p></div>
            <p v-if="officerError" role="alert" class="rounded-lg bg-red-50 px-4 py-3 text-sm text-[#8A3030]">{{ officerError }}</p>
            <p v-if="officerSuccess" role="status" class="rounded-lg bg-green-50 px-4 py-3 text-sm text-[#245F45]">{{ officerSuccess }}</p>
            <button type="submit" :disabled="officerBusy" class="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#0B162C] px-5 text-xs font-bold uppercase tracking-wider text-white disabled:opacity-60"><UserPlus class="h-4 w-4" aria-hidden="true" />{{ officerBusy ? 'Creating…' : 'Create Officer account' }}</button>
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

      <section v-else-if="activeMenu === 'events'" class="mt-6 grid gap-7 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div v-if="selectedEvent" class="rounded-xl border border-[#E7DECB] bg-white p-5 shadow-sm sm:p-7 xl:col-span-2">
          <button type="button" class="mb-5 text-xs font-bold text-[#647087] underline" @click="selectedEvent = null">← Back to events</button>
          <div class="flex flex-wrap items-start justify-between gap-4">
            <div><p class="text-xs font-bold uppercase tracking-[0.18em] text-[#9F7C30]">Event attendance</p><h2 class="mt-2 font-serif text-2xl font-semibold">{{ selectedEvent.title }}</h2><p class="mt-1 text-sm text-[#647087]">{{ formatDate(selectedEvent.startsAt) }}<span v-if="selectedEvent.location"> · {{ selectedEvent.location }}</span></p></div>
            <span class="rounded-full bg-[#FAF7F0] px-3 py-1.5 text-xs font-bold text-[#3A465E]">{{ filteredEventAttendance.length }} {{ filteredEventAttendance.length === 1 ? 'record' : 'records' }}</span>
          </div>
          <div class="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
            <label class="sr-only" for="attendance-search">Search attendance by student name, ID, or church</label><input id="attendance-search" v-model="attendanceSearch" type="search" placeholder="Search student name, ID, or church" class="min-h-11 rounded-lg border border-[#E7DECB] px-4 text-sm focus:border-[#C8A24E] focus:outline-none" />
            <label class="sr-only" for="attendance-sort">Sort attendance</label><select id="attendance-sort" v-model="attendanceSort" class="min-h-11 rounded-lg border border-[#E7DECB] bg-white px-3 text-sm focus:border-[#C8A24E] focus:outline-none"><option value="name">Student name (A–Z)</option><option value="church">Church (A–Z)</option></select>
          </div>
          <p v-if="attendanceError" role="alert" class="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-[#8A3030]">{{ attendanceError }}</p>
          <p v-else-if="attendanceLoading" class="mt-4 animate-pulse rounded-lg bg-[#FAF7F0] p-6 text-sm text-[#647087]">Loading attendance…</p>
          <p v-else-if="!eventAttendance.length" class="mt-4 rounded-lg bg-[#FAF7F0] px-4 py-7 text-center text-sm text-[#647087]">No attendance has been recorded for this event yet.</p>
          <p v-else-if="!filteredEventAttendance.length" class="mt-4 rounded-lg bg-[#FAF7F0] px-4 py-7 text-center text-sm text-[#647087]">No attendance matches this search.</p>
          <div v-else class="mt-4 overflow-x-auto rounded-lg border border-[#E7DECB]"><table class="w-full min-w-[760px] text-left text-sm"><thead class="bg-[#FAF7F0] text-[10px] uppercase tracking-wider text-[#647087]"><tr><th class="px-4 py-3">Student</th><th class="px-4 py-3">Church</th><th class="px-4 py-3">Checked in</th><th class="px-4 py-3">Recorded by</th><th class="px-4 py-3">Method</th></tr></thead><tbody class="divide-y divide-[#E7DECB]"><tr v-for="entry in filteredEventAttendance" :key="entry.id"><td class="px-4 py-3"><p class="font-semibold">{{ entry.studentName }}</p><p class="mt-0.5 text-xs text-[#647087]">{{ entry.studentNumber }}</p></td><td class="px-4 py-3">{{ entry.churchName }}</td><td class="whitespace-nowrap px-4 py-3">{{ formatDate(entry.checkedInAt) }}</td><td class="px-4 py-3">{{ entry.officerName }}</td><td class="px-4 py-3"><span class="rounded-full px-2.5 py-1 text-[10px] font-bold uppercase" :class="entry.method === 'qr' ? 'bg-[#287A55]/10 text-[#245F45]' : 'bg-[#FAF7F0] text-[#3A465E]'">{{ entry.method === 'qr' ? 'QR' : 'Manual' }}</span><span v-if="entry.status === 'voided'" class="ml-2 text-[10px] font-bold uppercase text-[#8A3030]">Voided</span></td></tr></tbody></table></div>
        </div>
        <div v-else class="rounded-xl border border-[#E7DECB] bg-white p-5 shadow-sm sm:p-7">
          <p class="text-xs font-bold uppercase tracking-[0.18em] text-[#9F7C30]">Attendance schedule</p>
          <h2 class="mt-2 font-serif text-2xl font-semibold">Create event</h2>
          <p class="mt-2 text-sm text-[#647087]">Published events appear in the SFC Officer attendance selector.</p>
          <form class="mt-5 space-y-4" @submit.prevent="createEvent">
            <div><label for="event-title" class="block text-xs font-bold uppercase tracking-wider">Event title</label><input id="event-title" v-model="eventForm.title" required minlength="2" maxlength="160" class="mt-2 w-full rounded-lg border border-[#E7DECB] px-4 py-3 text-sm focus:border-[#C8A24E] focus:outline-none" /></div>
            <div class="grid gap-4 sm:grid-cols-2"><div><label for="event-category" class="block text-xs font-bold uppercase tracking-wider">Category</label><input id="event-category" v-model="eventForm.category" maxlength="80" class="mt-2 w-full rounded-lg border border-[#E7DECB] px-4 py-3 text-sm focus:border-[#C8A24E] focus:outline-none" /></div><div><label for="event-location" class="block text-xs font-bold uppercase tracking-wider">Location</label><input id="event-location" v-model="eventForm.location" maxlength="240" class="mt-2 w-full rounded-lg border border-[#E7DECB] px-4 py-3 text-sm focus:border-[#C8A24E] focus:outline-none" /></div></div>
            <div><label for="event-description" class="block text-xs font-bold uppercase tracking-wider">Description</label><textarea id="event-description" v-model="eventForm.description" rows="3" maxlength="4000" class="mt-2 w-full rounded-lg border border-[#E7DECB] px-4 py-3 text-sm focus:border-[#C8A24E] focus:outline-none" /></div>
            <div class="grid gap-4 sm:grid-cols-2"><div><label for="event-start" class="block text-xs font-bold uppercase tracking-wider">Starts</label><input id="event-start" v-model="eventForm.startsAt" required type="datetime-local" class="mt-2 w-full rounded-lg border border-[#E7DECB] px-3 py-3 text-sm focus:border-[#C8A24E] focus:outline-none" /></div><div><label for="event-end" class="block text-xs font-bold uppercase tracking-wider">Ends <span class="font-normal normal-case text-[#647087]">(optional)</span></label><input id="event-end" v-model="eventForm.endsAt" type="datetime-local" class="mt-2 w-full rounded-lg border border-[#E7DECB] px-3 py-3 text-sm focus:border-[#C8A24E] focus:outline-none" /></div></div>
            <label class="flex items-start gap-3 rounded-lg bg-[#FAF7F0] p-3 text-sm"><input v-model="eventForm.publishNow" type="checkbox" class="mt-0.5 h-4 w-4 accent-[#0B162C]" /><span><strong>Publish now</strong><span class="block text-xs text-[#647087]">Officers can select this event for attendance immediately.</span></span></label>
            <p v-if="eventError" role="alert" class="rounded-lg bg-red-50 px-4 py-3 text-sm text-[#8A3030]">{{ eventError }}</p><p v-if="eventSuccess" role="status" class="rounded-lg bg-green-50 px-4 py-3 text-sm text-[#245F45]">{{ eventSuccess }}</p>
            <button type="submit" :disabled="eventBusy" class="min-h-11 rounded-lg bg-[#0B162C] px-5 text-xs font-bold uppercase tracking-wider text-white disabled:opacity-60">{{ eventBusy ? 'Saving…' : eventForm.publishNow ? 'Create and publish event' : 'Save event draft' }}</button>
          </form>
        </div>

        <div v-if="!selectedEvent" class="rounded-xl border border-[#E7DECB] bg-white p-5 shadow-sm sm:p-7">
          <div class="flex items-center justify-between gap-3"><div><p class="text-xs font-bold uppercase tracking-[0.18em] text-[#9F7C30]">Schedule</p><h2 class="mt-2 font-serif text-2xl font-semibold">Events</h2></div><button type="button" class="text-xs font-bold text-[#647087] underline" @click="loadEvents">Refresh</button></div>
          <div v-if="eventsLoading" class="mt-5 animate-pulse rounded-lg bg-[#FAF7F0] p-6 text-sm text-[#647087]">Loading events…</div>
          <p v-else-if="!events.length" class="mt-5 rounded-lg bg-[#FAF7F0] px-4 py-7 text-center text-sm text-[#647087]">No events created yet.</p>
          <ul v-else class="mt-4 divide-y divide-[#E7DECB]">
            <li v-for="event in events" :key="event.id" class="py-4">
              <div class="flex flex-wrap items-start justify-between gap-3"><div class="min-w-0"><h3 class="font-semibold">{{ event.title }}</h3><p class="mt-1 text-xs text-[#647087]">{{ formatDate(event.startsAt) }}<span v-if="event.location"> · {{ event.location }}</span></p><p v-if="event.description" class="mt-2 text-sm text-[#647087]">{{ event.description }}</p></div><span class="rounded-full px-2.5 py-1 text-[10px] font-bold uppercase" :class="event.status === 'published' ? 'bg-[#287A55]/10 text-[#245F45]' : event.status === 'cancelled' ? 'bg-red-50 text-[#8A3030]' : 'bg-[#FAF7F0] text-[#647087]'">{{ event.status }}</span></div>
              <div class="mt-3 flex flex-wrap gap-2"><button type="button" class="rounded-lg border border-[#0B162C] px-3 py-2 text-xs font-bold hover:bg-[#FAF7F0]" @click="openEventAttendance(event)">View attendance</button><button v-if="event.status !== 'published' && event.status !== 'completed'" type="button" class="rounded-lg border border-[#E7DECB] px-3 py-2 text-xs font-bold hover:border-[#0B162C]" @click="changeEventStatus(event, 'published')">Publish for Officers</button><button v-if="event.status === 'published'" type="button" class="rounded-lg border border-[#E7DECB] px-3 py-2 text-xs font-bold hover:border-[#0B162C]" @click="changeEventStatus(event, 'draft')">Move to draft</button><button v-if="event.status !== 'cancelled' && event.status !== 'completed'" type="button" class="rounded-lg px-3 py-2 text-xs font-bold text-[#8A3030] hover:bg-red-50" @click="changeEventStatus(event, 'cancelled')">Cancel event</button></div>
            </li>
          </ul>
        </div>
      </section>

      <section v-else class="mt-6 max-w-2xl rounded-xl border border-[#E7DECB] bg-white p-5 shadow-sm sm:p-7">
        <p class="text-xs font-bold uppercase tracking-[0.18em] text-[#9F7C30]">Account security</p>
        <h2 class="mt-2 font-serif text-2xl font-semibold">Change password</h2>
        <p class="mt-2 text-sm text-[#647087]">Confirm your current password before setting a new one.</p>
        <form class="mt-5 space-y-4" @submit.prevent="changePassword">
          <div><label for="current-password" class="block text-xs font-bold uppercase tracking-wider">Current password</label><input id="current-password" v-model="passwordForm.currentPassword" required type="password" autocomplete="current-password" class="mt-2 w-full rounded-lg border border-[#E7DECB] px-4 py-3 text-sm focus:border-[#C8A24E] focus:outline-none" /></div>
          <div><label for="new-password" class="block text-xs font-bold uppercase tracking-wider">New password</label><input id="new-password" v-model="passwordForm.newPassword" required type="password" minlength="8" maxlength="128" autocomplete="new-password" class="mt-2 w-full rounded-lg border border-[#E7DECB] px-4 py-3 text-sm focus:border-[#C8A24E] focus:outline-none" /><p class="mt-1 text-xs text-[#647087]">Use 8 to 128 characters.</p></div>
          <div><label for="confirm-password" class="block text-xs font-bold uppercase tracking-wider">Confirm new password</label><input id="confirm-password" v-model="passwordForm.confirmPassword" required type="password" minlength="8" maxlength="128" autocomplete="new-password" class="mt-2 w-full rounded-lg border border-[#E7DECB] px-4 py-3 text-sm focus:border-[#C8A24E] focus:outline-none" /></div>
          <p v-if="passwordError" role="alert" class="rounded-lg bg-red-50 px-4 py-3 text-sm text-[#8A3030]">{{ passwordError }}</p><p v-if="passwordSuccess" role="status" class="rounded-lg bg-green-50 px-4 py-3 text-sm text-[#245F45]">{{ passwordSuccess }}</p>
          <button type="submit" :disabled="passwordBusy" class="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#0B162C] px-5 text-xs font-bold uppercase tracking-wider text-white disabled:opacity-60"><KeyRound class="h-4 w-4" aria-hidden="true" />{{ passwordBusy ? 'Updating…' : 'Update password' }}</button>
        </form>
      </section>
    </main>
  </div>
</template>
