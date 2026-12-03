<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  token: string
  size?: number
}

const props = withDefaults(defineProps<Props>(), {
  size: 132,
})

// Deterministic 21x21 QR-style matrix generated from token string for visual fidelity
const modules = computed(() => {
  const gridSize = 21
  const cells: { x: number; y: number }[] = []

  const isFinder = (r: number, c: number) => {
    const inTopLeft = r < 7 && c < 7
    const inTopRight = r < 7 && c >= gridSize - 7
    const inBottomLeft = r >= gridSize - 7 && c < 7
    return inTopLeft || inTopRight || inBottomLeft
  }

  const isFinderFilled = (r: number, c: number) => {
    const lr = r >= gridSize - 7 ? r - (gridSize - 7) : r
    const lc = c >= gridSize - 7 ? c - (gridSize - 7) : c
    if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true
    if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true
    return false
  }

  let hash = 2166136261
  for (let i = 0; i < props.token.length; i++) {
    hash ^= props.token.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }

  for (let r = 0; r < gridSize; r++) {
    for (let c = 0; c < gridSize; c++) {
      // Leave quiet separator around finder patterns
      if (
        (r === 7 && c <= 7) ||
        (c === 7 && r <= 7) ||
        (r === 7 && c >= gridSize - 8) ||
        (c === gridSize - 8 && r <= 7) ||
        (r === gridSize - 8 && c <= 7) ||
        (c === 7 && r >= gridSize - 8)
      ) {
        continue
      }

      if (isFinder(r, c)) {
        if (isFinderFilled(r, c)) {
          cells.push({ x: c, y: r })
        }
        continue
      }

      // Center tiny cross clearance
      if (r >= 9 && r <= 11 && c >= 9 && c <= 11) {
        if (r === 10 || c === 10) {
          cells.push({ x: c, y: r })
        }
        continue
      }

      const seed = (hash ^ (r * 31 + c * 17)) >>> 0
      if (seed % 11 < 5) {
        cells.push({ x: c, y: r })
      }
    }
  }

  return cells
})
</script>

<template>
  <div class="inline-flex items-center justify-center bg-white p-2.5 border border-[#E6DCC8]">
    <svg
      :width="size"
      :height="size"
      viewBox="0 0 21 21"
      shape-rendering="crispEdges"
      role="img"
      :aria-label="`QR pass code for ${token}`"
    >
      <rect width="21" height="21" fill="#FFFFFF" />
      <rect
        v-for="(cell, index) in modules"
        :key="index"
        :x="cell.x"
        :y="cell.y"
        width="0.92"
        height="0.92"
        fill="#0B162C"
      />
    </svg>
  </div>
</template>
