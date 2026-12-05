<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import QRCode from 'qrcode'

interface Props { token: string; size?: number }
const props = withDefaults(defineProps<Props>(), { size: 132 })
const canvas = ref<HTMLCanvasElement | null>(null)
const failed = ref(false)

async function renderQr() {
  await nextTick()
  if (!canvas.value || !props.token) { failed.value = true; return }
  try {
    await QRCode.toCanvas(canvas.value, props.token, {
      width: props.size, margin: 2,
      color: { dark: '#0B162C', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    })
    failed.value = false
  } catch {
    failed.value = true
  }
}

onMounted(renderQr)
watch(() => [props.token, props.size], renderQr)
</script>

<template>
  <div class="inline-flex min-h-[132px] min-w-[132px] items-center justify-center border border-[#E6DCC8] bg-white p-2.5">
    <canvas ref="canvas" :width="size" :height="size" role="img" :aria-label="`QR pass code for ${token}`" />
    <span v-if="failed" class="sr-only">QR code could not be generated.</span>
  </div>
</template>
