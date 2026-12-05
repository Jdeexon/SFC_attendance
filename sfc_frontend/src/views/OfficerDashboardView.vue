<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import axios from 'axios'
import { BrowserQRCodeReader } from '@zxing/browser'
import { Camera, ClipboardCheck, LogOut, ScanLine } from 'lucide-vue-next'
import SfcEmblem from '@/components/SfcEmblem.vue'
import { sfcApi } from '@/services/api'
import { useSfcStore } from '@/stores/sfcStore'
import type { OfficerCheckInResult } from '@/types/sfc'

const store = useSfcStore()
const router = useRouter()
const activeMenu = ref<'scan' | 'manual'>('scan')
const events = ref<Awaited<ReturnType<typeof sfcApi.getOfficerEvents>>>([])
const eventId = ref('')
const video = ref<HTMLVideoElement | null>(null)
const scanner = new BrowserQRCodeReader()
let scannerControls: { stop: () => void } | undefined
const scanning = ref(false)
const studentNumber = ref('')
const busy = ref(false)
const error = ref('')
const result = ref<OfficerCheckInResult | null>(null)
const selectedEvent = computed(() => events.value.find((event) => event.id === eventId.value))

async function loadEvents() {
  try {
    events.value = await sfcApi.getOfficerEvents()
    if (!eventId.value && events.value.length) eventId.value = events.value[0].id
  } catch (cause) {
    error.value = apiError(cause, 'Could not load published events.')
  }
}

function apiError(cause: unknown, fallback: string) {
  return axios.isAxiosError(cause) && typeof cause.response?.data?.error === 'string' ? cause.response.data.error : fallback
}

function stopScanner() {
  scannerControls?.stop()
  scannerControls = undefined
  scanning.value = false
}

async function startScanner() {
  if (!video.value || !eventId.value || busy.value) return
  error.value = ''
  result.value = null
  scanning.value = true
  try {
    scannerControls = await scanner.decodeFromVideoDevice(undefined, video.value, async (decoded) => {
      if (!decoded || busy.value) return
      stopScanner()
      await submitAttendance({ method: 'qr', qrToken: decoded.getText() })
    })
  } catch (cause) {
    scanning.value = false
    error.value = apiError(cause, 'Camera access failed. Allow camera permission or use Manual Attendance.')
  }
}

async function submitAttendance(payload: { method: 'qr' | 'manual'; qrToken?: string; studentNumber?: string }) {
  if (!eventId.value) return
  busy.value = true
  error.value = ''
  result.value = null
  try {
    result.value = await sfcApi.recordOfficerAttendance({ eventId: eventId.value, ...payload })
    studentNumber.value = ''
  } catch (cause) {
    error.value = apiError(cause, 'Could not record attendance. Please retry.')
  } finally {
    busy.value = false
  }
}

function signOut() {
  stopScanner()
  store.logoutStudent()
  router.replace({ name: 'signin' })
}

onMounted(loadEvents)
onUnmounted(stopScanner)
</script>

<template>
  <main class="min-h-screen bg-[#FDFCF9] pb-24 text-[#0B162C]">
    <header class="border-b border-[#E7DECB] bg-white">
      <div class="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <div class="flex items-center gap-3"><SfcEmblem variant="dark" size="sm" /><div><p class="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9F7C30]">SFC Officer</p><p class="font-semibold">{{ store.accountName }}</p></div></div>
        <button type="button" class="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#E7DECB] px-3 text-xs font-bold uppercase tracking-wider text-[#3A465E]" @click="signOut"><LogOut class="h-4 w-4" aria-hidden="true" /> Sign out</button>
      </div>
    </header>
    <section class="mx-auto max-w-5xl px-5 py-8 sm:px-8 sm:py-11">
      <p class="text-xs font-bold uppercase tracking-[0.2em] text-[#9F7C30]">Attendance desk</p>
      <h1 class="mt-2 font-serif text-3xl font-semibold sm:text-4xl">Welcome, {{ store.accountName }}</h1>
      <p class="mt-2 text-sm text-[#647087]">Record attendance for a published event by scanning a student QR pass or entering their Student ID.</p>

      <div class="mt-7 max-w-xl"><label for="event-select" class="block text-xs font-bold uppercase tracking-wider">Event</label><select id="event-select" v-model="eventId" :disabled="!events.length || scanning || busy" class="mt-2 w-full rounded-lg border border-[#E7DECB] bg-white px-4 py-3 text-sm"><option value="" disabled>Select a published event</option><option v-for="event in events" :key="event.id" :value="event.id">{{ event.title }} · {{ new Date(event.startsAt).toLocaleDateString() }}</option></select></div>
      <p v-if="!events.length && !error" class="mt-4 rounded-lg bg-[#FAF7F0] p-4 text-sm text-[#647087]">No published events are available. Attendance can be recorded after an event is published.</p>

      <section class="mt-6 overflow-hidden rounded-2xl border border-[#E7DECB] bg-white shadow-sm">
        <div class="p-5 sm:p-7">
          <div v-if="activeMenu === 'scan'" class="max-w-xl">
            <h2 class="font-serif text-xl font-semibold">Scan student pass</h2>
            <p class="mt-1 text-sm text-[#647087]">Point the camera at the student’s permanent SFC QR pass.</p>
            <video ref="video" class="mt-4 aspect-video w-full rounded-xl bg-[#0B162C] object-cover" aria-label="QR scanner camera preview" playsinline muted />
            <button type="button" :disabled="!eventId || busy || !events.length" class="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#0B162C] px-5 text-xs font-bold uppercase tracking-wider text-white disabled:opacity-50" @click="scanning ? stopScanner() : startScanner()"><Camera class="h-4 w-4" aria-hidden="true" />{{ scanning ? 'Stop camera' : 'Start QR scanner' }}</button>
          </div>
          <div v-else class="max-w-xl">
            <h2 class="font-serif text-xl font-semibold">Enter Student ID</h2>
            <p class="mt-1 text-sm text-[#647087]">Use this when a student cannot present their QR pass.</p>
            <form class="mt-5 flex flex-col gap-3 sm:flex-row" @submit.prevent="submitAttendance({ method: 'manual', studentNumber: studentNumber.trim() })"><input v-model="studentNumber" required autocomplete="off" placeholder="e.g. 1LAG-00001" class="min-h-12 flex-1 rounded-lg border border-[#E7DECB] px-4 text-sm uppercase focus:border-[#C8A24E] focus:outline-none" /><button type="submit" :disabled="busy || !eventId || !studentNumber.trim()" class="min-h-12 rounded-lg bg-[#0B162C] px-5 text-xs font-bold uppercase tracking-wider text-white disabled:opacity-50">{{ busy ? 'Recording…' : 'Record attendance' }}</button></form>
          </div>
          <p v-if="error" role="alert" class="mt-5 rounded-lg border-l-2 border-[#B54747] bg-red-50 px-4 py-3 text-sm text-[#8A3030]">{{ error }}</p>
          <div v-if="result" role="status" class="mt-5 rounded-xl border border-[#287A55]/20 bg-[#287A55]/5 p-4"><p class="text-xs font-bold uppercase tracking-wider text-[#245F45]">{{ result.status === 'present' ? 'Attendance recorded' : 'Already checked in' }}</p><p class="mt-2 font-semibold">{{ result.student.fullName }} <span class="font-mono text-sm">({{ result.student.studentNumber }})</span></p><p class="mt-1 text-sm text-[#647087]">{{ result.student.churchName }} · {{ result.eventTitle }}</p><p class="mt-1 text-xs text-[#647087]">{{ new Date(result.checkedInAt).toLocaleString() }}</p></div>
        </div>
      </section>
      <p v-if="selectedEvent" class="mt-3 text-xs text-[#647087]">Selected: {{ selectedEvent.title }}<span v-if="selectedEvent.location"> · {{ selectedEvent.location }}</span></p>
    </section>
    <nav aria-label="Officer menu" class="fixed inset-x-0 bottom-0 z-20 border-t border-[#E7DECB] bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(11,22,44,0.08)] backdrop-blur">
      <div class="mx-auto grid max-w-lg grid-cols-2 px-3 py-2"><button type="button" class="flex min-h-14 flex-col items-center justify-center gap-1 text-xs font-bold" :class="activeMenu === 'scan' ? 'text-[#9F7C30]' : 'text-[#647087]'" @click="stopScanner(); activeMenu = 'scan'"><ScanLine class="h-5 w-5" aria-hidden="true" />QR Scan</button><button type="button" class="flex min-h-14 flex-col items-center justify-center gap-1 text-xs font-bold" :class="activeMenu === 'manual' ? 'text-[#9F7C30]' : 'text-[#647087]'" @click="stopScanner(); activeMenu = 'manual'"><ClipboardCheck class="h-5 w-5" aria-hidden="true" />Manual Attendance</button></div>
    </nav>
  </main>
</template>
