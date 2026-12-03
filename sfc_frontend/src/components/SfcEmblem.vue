<script setup lang="ts">
interface Props {
  variant?: 'light' | 'dark'
  size?: 'sm' | 'md' | 'lg'
}

withDefaults(defineProps<Props>(), {
  variant: 'dark',
  size: 'md',
})

const sizeClass: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
  lg: 'h-12 w-12',
}
</script>

<template>
  <svg
    :class="sizeClass[size]"
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <!-- Subtle architectural shield/arch -->
    <path
      d="M24 3L41 9.5V22.5C41 33.4 33.6 41.6 24 45C14.4 41.6 7 33.4 7 22.5V9.5L24 3Z"
      :stroke="variant === 'light' ? '#E4C982' : '#C8A24E'"
      stroke-width="1.6"
      :fill="variant === 'light' ? 'rgba(200, 162, 78, 0.10)' : 'rgba(11, 22, 44, 0.04)'"
    />
    <!-- Inner Cross -->
    <path
      d="M24 11V31M17 18.5H31"
      :stroke="variant === 'light' ? '#FAF7F0' : '#0B162C'"
      stroke-width="2"
      stroke-linecap="square"
    />
    <!-- Open Scripture pages at base -->
    <path
      d="M14.5 31.5C17.5 30 21 30.5 24 32.5C27 30.5 30.5 30 33.5 31.5"
      :stroke="variant === 'light' ? '#E4C982' : '#C8A24E'"
      stroke-width="1.75"
      stroke-linecap="round"
    />
  </svg>
</template>
