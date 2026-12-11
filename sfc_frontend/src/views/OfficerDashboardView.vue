<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import axios from 'axios'
import { BrowserQRCodeReader } from '@zxing/browser'
import {
  AlertCircle,
  Calendar,
  Camera,
  Check,
  Hash,
  LogOut,
  ScanLine,
  Users,
  Zap,
} from 'lucide-vue-next'
import AppScanBanner, { type ScanBannerType } from '@/components/ui/AppScanBanner.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import AppSkeleton from '@/components/ui/AppSkeleton.vue'
import AppToast from '@/components/ui/AppToast.vue'
import { sfcApi } from '@/services/api'
import { useSfcStore } from '@/stores/sfcStore'

interface RecentScanEntry {
  id: string
  status: 'present' | 'already_present'
  name: string
  studentId: string
  time: string
}

const store = useSfcStore()
const router = useRouter()

const activeMode = ref<'scan' | 'manual'>('scan')
const events = ref<Awaited<ReturnType<typeof sfcApi.getOfficerEvents>>>([])
const eventsLoading = ref(true)
const eventId = ref('')
const video = ref<HTMLVideoElement | null>(null)
const scanner = new BrowserQRCodeReader()
let scannerControls: { stop: () => void } | undefined

const scanning = ref(false)
const torchSupported = ref(false)
const torchEnabled = ref(false)
const studentNumber = ref('')
const busy = ref(false)
const toastError = ref<string | null>(null)
const checkInCount = ref(0)
const recentRecords = ref<RecentScanEntry[]>([])

const banner = ref<{
  type: ScanBannerType | null
  name?: string
  studentId?: string
  time?: string
  message?: string
}>({ type: null })

let bannerTimer: number | undefined
const lastScannedTokens = new Map<string, number>()

function apiError(cause: unknown, fallback: string) {
  return axios.isAxiosError(cause) && typeof cause.response?.data?.error === 'string'
    ? cause.response.data.error
    : fallback
}

function playFeedbackTone(kind: ScanBannerType) {
  try {
    navigator.vibrate?.(100)
  } catch {
    // Ignore vibration errors on unsupported browsers
  }

  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = kind === 'success' ? 880 : kind === 'duplicate' ? 520 : 280
    gain.gain.setValueAtTime(0.08, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.14)
  } catch {
    // Ignore audio context errors when blocked by autoplay policy
  }
}

function showBanner(next: typeof banner.value) {
  if (bannerTimer !== undefined) window.clearTimeout(bannerTimer)
  banner.value = next
  if (next.type) {
    playFeedbackTone(next.type)
    bannerTimer = window.setTimeout(() => {
      banner.value = { type: null }
    }, 3000)
  }
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

async function loadEvents() {
  eventsLoading.value = true
  toastError.value = null
  try {
    events.value = await sfcApi.getOfficerEvents()
    if (!eventId.value && events.value.length) {
      eventId.value = events.value[0].id
    }
  } catch (cause) {
    toastError.value = apiError(cause, 'Could not load published events.')
  } finally {
    eventsLoading.value = false
  }
}

function detectTorchSupport() {
  const stream = video.value?.srcObject as MediaStream | null
  const track = stream?.getVideoTracks()[0]
  if (!track || typeof track.getCapabilities !== 'function') {
    torchSupported.value = false
    return
  }
  const caps = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean }
  torchSupported.value = Boolean(caps.torch)
}

async function toggleTorch() {
  const stream = video.value?.srcObject as MediaStream | null
  const track = stream?.getVideoTracks()[0]
  if (!track || !torchSupported.value) return
  const next = !torchEnabled.value
  try {
    await track.applyConstraints({
      advanced: [{ torch: next } as MediaTrackConstraintSet],
    })
    torchEnabled.value = next
  } catch {
    toastError.value = 'Flashlight could not be toggled on this device.'
  }
}

function stopScanner() {
  scannerControls?.stop()
  scannerControls = undefined
  scanning.value = false
  torchSupported.value = false
  torchEnabled.value = false
}

async function startScanner() {
  if (!video.value || !eventId.value || busy.value) return
  toastError.value = null
  scanning.value = true
  try {
    scannerControls = await scanner.decodeFromVideoDevice(undefined, video.value, async (decoded) => {
      if (!decoded || busy.value) return
      const token = decoded.getText().trim()
      if (!token) return

      const now = Date.now()
      const lastSeen = lastScannedTokens.get(token) ?? 0
      if (now - lastSeen < 2000) return
      lastScannedTokens.set(token, now)

      await submitAttendance({ method: 'qr', qrToken: token })
    })
    window.setTimeout(detectTorchSupport, 400)
  } catch (cause) {
    scanning.value = false
    toastError.value = apiError(cause, 'Camera access failed. Allow camera permission or use Student ID mode.')
  }
}

async function submitAttendance(payload: { method: 'qr' | 'manual'; qrToken?: string; studentNumber?: string }) {
  if (!eventId.value || busy.value) return
  busy.value = true
  toastError.value = null
  try {
    const res = await sfcApi.recordOfficerAttendance({ eventId: eventId.value, ...payload })
    const timeLabel = formatTime(res.checkedInAt)

    if (res.status === 'present') {
      checkInCount.value += 1
      showBanner({
        type: 'success',
        name: res.student.fullName,
        studentId: res.student.studentNumber,
        time: timeLabel,
      })
    } else {
      showBanner({
        type: 'duplicate',
        name: res.student.fullName,
        studentId: res.student.studentNumber,
        time: timeLabel,
      })
    }

    recentRecords.value = [
      {
        id: `${res.student.studentNumber}-${res.checkedInAt}`,
        status: res.status,
        name: res.student.fullName,
        studentId: res.student.studentNumber,
        time: timeLabel,
      },
      ...recentRecords.value,
    ].slice(0, 10)

    if (payload.method === 'manual') {
      studentNumber.value = ''
    }
  } catch (cause) {
    if (axios.isAxiosError(cause) && cause.response?.status === 409) {
      showBanner({
        type: 'duplicate',
        message: apiError(cause, 'Already checked in'),
      })
    } else {
      showBanner({
        type: 'invalid',
        message: apiError(cause, 'Invalid pass'),
      })
    }
  } finally {
    busy.value = false
  }
}

function switchMode(mode: 'scan' | 'manual') {
  if (activeMode.value === mode) return
  stopScanner()
  activeMode.value = mode
}

function signOut() {
  stopScanner()
  store.logoutStudent()
  router.replace({ name: 'signin' })
}

onMounted(loadEvents)
onUnmounted(() => {
  stopScanner()
  if (bannerTimer !== undefined) window.clearTimeout(bannerTimer)
})
</script>

<template>
  <main class="min-h-screen bg-navy-deep pb-[calc(2.5rem+env(safe-area-inset-bottom))] text-white">
    <div class="mx-auto max-w-[430px] px-4 pt-5 md:max-w-3xl md:px-6 lg:max-w-5xl">
      <!-- Header -->
      <header class="flex items-center justify-between gap-3">
        <div class="min-w-0">
          <p class="truncate text-xs font-medium text-muted-dark">
            Officer · {{ store.accountName || 'SFC Officer' }}
          </p>
          <h1 class="font-sans text-[20px] font-extrabold leading-tight tracking-tight text-white">
            Attendance desk
          </h1>
        </div>

        <div class="flex shrink-0 items-center gap-2">
          <div
            class="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#12301F] px-3 text-xs font-bold text-success-soft"
            aria-label="Session check-in count"
          >
            <Users :size="16" :stroke-width="2" aria-hidden="true" />
            <span>{{ checkInCount }}</span>
          </div>
          <button
            type="button"
            aria-label="Sign out"
            class="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-2xl bg-navy-card text-muted-dark transition-colors duration-200 hover:text-white"
            @click="signOut"
          >
            <LogOut :size="18" :stroke-width="2" aria-hidden="true" />
          </button>
        </div>
      </header>

      <!-- Responsive 2-column Desk on Desktop (lg+) -->
      <div class="mt-5 space-y-4 lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-start lg:gap-6 lg:space-y-0">
        <div class="space-y-4">
          <!-- Event Selector -->
          <div>
            <AppSkeleton v-if="eventsLoading" :rows="1" :dark="true" />
            <AppEmptyState
              v-else-if="!events.length"
              :icon="Calendar"
              tone="gold"
              :dark="true"
              message="No published events are available yet."
            />
            <div v-else class="relative flex h-13 items-center rounded-2xl bg-navy-card px-4">
              <Calendar :size="18" :stroke-width="2" class="shrink-0 text-gold" aria-hidden="true" />
              <label for="officer-event-select" class="sr-only">Select published event</label>
              <select
                id="officer-event-select"
                v-model="eventId"
                :disabled="scanning || busy"
                class="ml-3 h-full w-full cursor-pointer appearance-none bg-transparent text-sm font-semibold text-white focus:outline-none disabled:opacity-60"
              >
                <option value="" disabled class="bg-navy text-muted-dark">Select a published event</option>
                <option v-for="event in events" :key="event.id" :value="event.id" class="bg-navy text-white">
                  {{ event.title }} · {{ new Date(event.startsAt).toLocaleDateString() }}
                </option>
              </select>
            </div>
          </div>

          <!-- Segmented Toggle -->
          <div class="grid grid-cols-2 rounded-2xl bg-navy-card p-1" role="tablist" aria-label="Check-in mode">
            <button
              type="button"
              role="tab"
              :aria-selected="activeMode === 'scan'"
              class="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl text-xs font-bold transition-all duration-200"
              :class="activeMode === 'scan' ? 'bg-gold text-navy' : 'text-muted-dark hover:text-white'"
              @click="switchMode('scan')"
            >
              <ScanLine :size="16" :stroke-width="2" aria-hidden="true" />
              <span>Scan</span>
            </button>
            <button
              type="button"
              role="tab"
              :aria-selected="activeMode === 'manual'"
              class="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl text-xs font-bold transition-all duration-200"
              :class="activeMode === 'manual' ? 'bg-gold text-navy' : 'text-muted-dark hover:text-white'"
              @click="switchMode('manual')"
            >
              <Hash :size="16" :stroke-width="2" aria-hidden="true" />
              <span>Student ID</span>
            </button>
          </div>

          <!-- Scan Feedback Banner -->
          <AppScanBanner
            :type="banner.type"
            :name="banner.name"
            :student-id="banner.studentId"
            :time="banner.time"
            :message="banner.message"
          />

          <!-- Mode 1: Camera Viewport -->
          <section v-if="activeMode === 'scan'" aria-label="QR Camera Scanner" class="space-y-3">
            <div class="relative h-72 overflow-hidden rounded-[28px] bg-navy-cam sm:h-80 lg:h-[380px]">
          <video
            ref="video"
            class="h-full w-full object-cover"
            aria-label="QR scanner camera preview"
            playsinline
            muted
          />

          <!-- Centered Gold Scan Frame -->
          <div class="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div class="relative h-48 w-48 overflow-hidden rounded-[22px] border-3 border-gold">
              <div
                v-if="scanning"
                class="animate-scan-line absolute inset-x-2 top-2 h-0.5 rounded-full bg-gold shadow-[0_0_12px_#F2C66D]"
              />
            </div>
          </div>

          <!-- Top-left Scanning Chip -->
          <div
            v-if="scanning"
            class="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-navy/80 px-3 py-1.5 text-xs font-bold text-gold backdrop-blur-sm"
          >
            <ScanLine :size="14" :stroke-width="2" aria-hidden="true" />
            <span>Scanning…</span>
          </div>

          <!-- Top-right Flashlight Toggle (only when supported) -->
          <button
            v-if="scanning && torchSupported"
            type="button"
            aria-label="Toggle flashlight"
            class="absolute right-4 top-4 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-2xl transition-colors duration-200"
            :class="torchEnabled ? 'bg-gold text-navy' : 'bg-navy/80 text-white'"
            @click="toggleTorch"
          >
            <Zap :size="18" :stroke-width="2" aria-hidden="true" />
          </button>

          <!-- Idle Overlay -->
          <div
            v-if="!scanning"
            class="absolute inset-0 flex flex-col items-center justify-center bg-navy-cam/80 p-6 text-center"
          >
            <Camera :size="28" :stroke-width="2" class="text-gold" aria-hidden="true" />
            <p class="mt-2 text-xs font-medium text-muted-dark">
              Point camera at student QR pass
            </p>
          </div>
        </div>

        <button
          type="button"
          :disabled="!eventId || busy || !events.length"
          class="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl text-xs font-bold transition-all duration-200 disabled:opacity-50"
          :class="scanning ? 'bg-navy-card text-white' : 'bg-gold text-navy'"
          @click="scanning ? stopScanner() : startScanner()"
        >
          <Camera :size="16" :stroke-width="2" aria-hidden="true" />
          <span>{{ scanning ? 'Stop camera' : 'Start scanner' }}</span>
        </button>
      </section>

      <!-- Mode 2: Manual Student ID -->
      <section v-else aria-label="Manual Student ID Check-in">
        <form
          class="space-y-3 rounded-[28px] bg-navy-card p-5"
          @submit.prevent="submitAttendance({ method: 'manual', studentNumber: studentNumber.trim() })"
        >
          <label for="manual-student-id" class="block text-xs font-bold uppercase tracking-wider text-muted-dark">
            Student ID
          </label>
          <input
            id="manual-student-id"
            v-model="studentNumber"
            required
            autocomplete="off"
            placeholder="e.g. 1LAG-00001"
            class="h-14 w-full rounded-2xl bg-navy-cam px-4 font-mono text-lg font-bold uppercase tracking-wider text-white placeholder:text-muted-dark/50 focus:outline-2 focus:outline-gold"
          />
          <button
            type="submit"
            :disabled="busy || !eventId || !studentNumber.trim()"
            class="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gold px-5 text-sm font-bold text-navy transition-opacity duration-200 hover:opacity-90 disabled:opacity-50"
          >
            <Check :size="18" :stroke-width="2" aria-hidden="true" />
            <span>{{ busy ? 'Recording…' : 'Record attendance' }}</span>
          </button>
        </form>
      </section>
        </div>

        <!-- Recent 10 Records -->
        <section aria-label="Recent check-ins">
          <p class="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-dark">RECENT</p>

        <div v-if="recentRecords.length" class="mt-2.5 space-y-2">
          <div
            v-for="entry in recentRecords"
            :key="entry.id"
            class="flex items-center justify-between gap-3 rounded-xl bg-navy-card px-3 py-2.5 text-[13px]"
          >
            <div class="flex min-w-0 items-center gap-2.5">
              <Check
                v-if="entry.status === 'present'"
                :size="16"
                :stroke-width="2"
                class="shrink-0 text-success-soft"
                aria-hidden="true"
              />
              <AlertCircle
                v-else
                :size="16"
                :stroke-width="2"
                class="shrink-0 text-warn-soft"
                aria-hidden="true"
              />
              <p class="truncate font-medium text-white">
                {{ entry.name }}
                <span class="font-mono text-xs text-muted-dark"> · {{ entry.studentId }}</span>
              </p>
            </div>
            <span class="shrink-0 text-xs text-muted-dark">{{ entry.time }}</span>
          </div>
        </div>

        <div v-else class="mt-2.5">
          <AppEmptyState
            :icon="ScanLine"
            tone="neutral"
            :dark="true"
            message="No check-ins recorded in this session yet."
          />
        </div>
        </section>
      </div>
    </div>

    <AppToast :message="toastError" variant="error" @close="toastError = null" />
  </main>
</template>
