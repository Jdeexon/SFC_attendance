<script setup lang="ts">
import SfcEmblem from './SfcEmblem.vue'
import { useSfcStore } from '@/stores/sfcStore'

const store = useSfcStore()
</script>

<template>
  <section id="vision" class="relative border-t border-[#E7DECB] bg-[#FDFCF9] py-28 lg:py-36">
    <div class="mx-auto max-w-4xl px-6 text-center lg:px-10">
      <div v-reveal class="flex flex-col items-center">
        <SfcEmblem variant="dark" size="lg" />

        <div class="mt-7 flex items-center gap-3">
          <span class="h-px w-8 bg-[#C8A24E]" aria-hidden="true" />
          <span class="text-xs font-bold uppercase tracking-[0.28em] text-[#9F7C30]">
            Our Vision
          </span>
          <span class="h-px w-8 bg-[#C8A24E]" aria-hidden="true" />
        </div>

        <blockquote class="mt-9">
          <p
            class="font-serif text-2xl font-medium leading-[1.45] tracking-tight text-[#0B162C] sm:text-3xl lg:text-[2.35rem]"
          >
            “{{ store.visionStatement }}”
          </p>
        </blockquote>

        <div class="mt-10 h-10 w-px bg-[#C8A24E]/70" aria-hidden="true" />

        <p class="mt-6 text-xs font-semibold uppercase tracking-[0.22em] text-[#647087]">
          Students for Christ &bull; Rooted in Grace, Growing Together
        </p>
      </div>
    </div>
  </section>
</template>
