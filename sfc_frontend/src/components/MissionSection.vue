<script setup lang="ts">
import { BookOpen, Church, HandHeart, Heart } from 'lucide-vue-next'
import { useSfcStore } from '@/stores/sfcStore'
import type { MissionPillar } from '@/types/sfc'

const store = useSfcStore()

function getMissionIcon(iconName: MissionPillar['iconName']) {
  if (iconName === 'heart') return Heart
  if (iconName === 'book') return BookOpen
  if (iconName === 'church') return Church
  return HandHeart
}
</script>

<template>
  <section id="mission" class="border-t border-[#1B3159] bg-[#0B162C] py-24 text-[#FAF7F0] lg:py-32">
    <div class="mx-auto max-w-7xl px-6 lg:px-10">
      <div class="grid gap-14 lg:grid-cols-12 lg:gap-16">
        <!-- Left Intro Column -->
        <div v-reveal class="lg:col-span-5">
          <div class="lg:sticky lg:top-28">
            <div class="mb-4 flex items-center gap-3">
              <span class="h-px w-10 bg-[#E4C982]" aria-hidden="true" />
              <span class="text-xs font-bold uppercase tracking-[0.26em] text-[#E4C982]">
                Our Mission
              </span>
            </div>

            <h2 class="font-serif text-3xl font-semibold leading-tight text-[#FAF7F0] sm:text-4xl lg:text-[2.65rem]">
              Walking Together in Faith, Truth, and Service
            </h2>

            <p class="mt-6 text-base leading-relaxed text-[#FAF7F0]/75 sm:text-lg">
              Our calling as a Christian student organization is simple yet lifelong: to nurture
              faithful disciples of Jesus Christ who love God’s Word, cherish His Church, and
              serve others with humility.
            </p>
          </div>
        </div>

        <!-- Right 4 Minimalist Editorial Commitments -->
        <div class="lg:col-span-7">
          <div class="divide-y divide-[#1B3159] border-y border-[#1B3159]">
            <div
              v-for="(item, idx) in store.missionPillars"
              :key="item.number"
              v-reveal="idx * 90"
              class="group flex flex-col gap-5 py-8 transition-colors duration-300 hover:bg-[#112240]/45 sm:flex-row sm:items-start sm:px-5"
            >
              <div class="flex items-center gap-4 sm:w-28 sm:shrink-0">
                <span class="font-serif text-2xl font-medium text-[#E4C982]/60 transition-colors group-hover:text-[#E4C982]">
                  {{ item.number }}
                </span>
                <div
                  class="flex h-10 w-10 items-center justify-center border border-[#C8A24E]/40 bg-[#112240] text-[#E4C982] transition-all duration-300 group-hover:border-[#E4C982] group-hover:bg-[#C8A24E] group-hover:text-[#0B162C]"
                >
                  <component :is="getMissionIcon(item.iconName)" class="h-4.5 w-4.5" />
                </div>
              </div>

              <div class="flex-1">
                <h3 class="font-serif text-xl font-semibold text-[#FAF7F0] sm:text-2xl">
                  {{ item.title }}
                </h3>
                <p class="mt-2 text-base leading-relaxed text-[#FAF7F0]/80">
                  {{ item.description }}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
