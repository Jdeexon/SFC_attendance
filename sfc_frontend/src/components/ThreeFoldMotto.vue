<script setup lang="ts">
import { BookOpen, Church, Cross, Quote } from 'lucide-vue-next'
import { useSfcStore } from '@/stores/sfcStore'
import type { MottoPillar } from '@/types/sfc'

const store = useSfcStore()

function getPillarIcon(id: MottoPillar['id']) {
  if (id === 'church') return Church
  if (id === 'bible') return BookOpen
  return Cross
}
</script>

<template>
  <section id="motto" class="relative overflow-hidden bg-[#FDFCF9]">
    <!-- Centerpiece Section Header -->
    <div v-reveal class="mx-auto max-w-7xl px-6 pb-16 pt-24 lg:px-10 lg:pt-28">
      <div class="grid gap-10 lg:grid-cols-12 lg:items-end">
        <div class="lg:col-span-7">
          <div class="mb-4 flex items-center gap-3">
            <span class="h-px w-10 bg-[#C8A24E]" aria-hidden="true" />
            <span class="text-xs font-bold uppercase tracking-[0.26em] text-[#9F7C30]">
              Our Three-Fold Motto
            </span>
          </div>
          <h2 class="font-serif text-3xl font-semibold leading-tight text-[#0B162C] sm:text-4xl lg:text-5xl">
            The Central Identity of<br />
            <span class="font-medium italic text-[#9F7C30]">Students for Christ</span>
          </h2>
        </div>

        <div class="lg:col-span-5">
          <p class="text-base leading-relaxed text-[#3A465E] sm:text-lg">
            Everything we do flows from three enduring convictions that shape how we worship, study
            Scripture, and walk with Christ together.
          </p>

          <div class="mt-6 flex flex-wrap gap-2.5">
            <a
              v-for="pillar in store.mottoPillars"
              :key="pillar.id"
              :href="`#motto-${pillar.id}`"
              class="inline-flex items-center gap-2 border border-[#E7DECB] bg-[#FAF7F0] px-3.5 py-2 text-[11px] font-bold uppercase tracking-[0.15em] text-[#0B162C] transition-all duration-200 hover:border-[#C8A24E] hover:bg-[#0B162C] hover:text-[#FAF7F0]"
            >
              <span class="text-[#9F7C30]">{{ pillar.number }}</span>
              <span>{{ pillar.title.replace(' Centered Life', '') }}</span>
            </a>
          </div>
        </div>
      </div>
    </div>

    <!-- Three Distinct Editorial Chapters -->
    <div>
      <article
        v-for="(pillar, idx) in store.mottoPillars"
        :id="`motto-${pillar.id}`"
        :key="pillar.id"
        class="relative border-t transition-colors"
        :class="
          pillar.darkTheme
            ? 'border-[#1B3159] bg-[#0B162C] text-[#FAF7F0]'
            : idx === 2
              ? 'border-[#E7DECB] bg-[#F3EDE0] text-[#0B162C]'
              : 'border-[#E7DECB] bg-[#FDFCF9] text-[#0B162C]'
        "
      >
        <div class="mx-auto max-w-7xl px-6 py-20 lg:px-10 lg:py-24">
          <div class="grid items-center gap-12 lg:grid-cols-12 lg:gap-16">
            <!-- Visual Frame -->
            <div
              v-reveal
              class="lg:col-span-6"
              :class="idx % 2 === 1 ? 'lg:order-2' : 'lg:order-1'"
            >
              <div class="group relative">
                <div
                  class="pointer-events-none absolute -bottom-3 -right-3 h-full w-full border transition-transform duration-500 group-hover:translate-x-1 group-hover:translate-y-1 sm:-bottom-4 sm:-right-4"
                  :class="pillar.darkTheme ? 'border-[#C8A24E]/50' : 'border-[#C8A24E]/75'"
                  aria-hidden="true"
                />

                <div
                  class="relative overflow-hidden border"
                  :class="pillar.darkTheme ? 'border-[#1B3159]' : 'border-[#E7DECB]'"
                >
                  <img
                    :src="pillar.image"
                    :alt="pillar.imageAlt"
                    loading="lazy"
                    class="aspect-[4/3] w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                  />
                  <div
                    class="absolute inset-0 bg-gradient-to-t from-[#070F1F]/50 via-transparent to-transparent"
                    aria-hidden="true"
                  />
                  <div
                    class="absolute bottom-4 left-4 inline-flex items-center gap-2 bg-[#0B162C]/90 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#FAF7F0] backdrop-blur-sm"
                  >
                    <component :is="getPillarIcon(pillar.id)" class="h-3.5 w-3.5 text-[#E4C982]" />
                    <span>{{ pillar.number }} &bull; {{ pillar.subtitle }}</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Editorial Copy -->
            <div
              v-reveal="120"
              class="lg:col-span-6"
              :class="idx % 2 === 1 ? 'lg:order-1' : 'lg:order-2'"
            >
              <div class="flex items-center gap-4">
                <span
                  class="font-serif text-5xl font-semibold leading-none tracking-tight sm:text-6xl"
                  :class="pillar.darkTheme ? 'text-[#E4C982]/30' : 'text-[#C8A24E]/45'"
                >
                  {{ pillar.number }}
                </span>
                <div
                  class="flex h-11 w-11 items-center justify-center border"
                  :class="
                    pillar.darkTheme
                      ? 'border-[#C8A24E]/45 bg-[#112240] text-[#E4C982]'
                      : 'border-[#C8A24E]/55 bg-white text-[#9F7C30]'
                  "
                >
                  <component :is="getPillarIcon(pillar.id)" class="h-5 w-5" />
                </div>
              </div>

              <p
                class="mt-6 text-xs font-bold uppercase tracking-[0.26em]"
                :class="pillar.darkTheme ? 'text-[#E4C982]' : 'text-[#9F7C30]'"
              >
                {{ pillar.headingDisplay }}
              </p>

              <h3
                class="mt-2 font-serif text-3xl font-semibold tracking-tight sm:text-4xl"
                :class="pillar.darkTheme ? 'text-[#FAF7F0]' : 'text-[#0B162C]'"
              >
                {{ pillar.title }}
              </h3>

              <p
                class="mt-5 text-lg leading-relaxed"
                :class="pillar.darkTheme ? 'text-[#FAF7F0]/90' : 'text-[#0B162C]'"
              >
                {{ pillar.description }}
              </p>

              <p
                class="mt-4 text-base leading-relaxed"
                :class="pillar.darkTheme ? 'text-[#FAF7F0]/75' : 'text-[#3A465E]'"
              >
                {{ pillar.reflection }}
              </p>

              <blockquote
                class="mt-8 border-l-2 pl-5"
                :class="pillar.darkTheme ? 'border-[#E4C982]' : 'border-[#C8A24E]'"
              >
                <div class="flex items-start gap-2.5">
                  <Quote
                    class="mt-1 h-4 w-4 shrink-0"
                    :class="pillar.darkTheme ? 'text-[#E4C982]/75' : 'text-[#C8A24E]'"
                  />
                  <p
                    class="font-serif text-base italic leading-relaxed"
                    :class="pillar.darkTheme ? 'text-[#FAF7F0]/90' : 'text-[#0B162C]/90'"
                  >
                    “{{ pillar.scriptureQuote }}”
                  </p>
                </div>
                <footer
                  class="mt-2 pl-6.5 text-[11px] font-bold uppercase tracking-[0.18em]"
                  :class="pillar.darkTheme ? 'text-[#E4C982]' : 'text-[#9F7C30]'"
                >
                  — {{ pillar.scriptureReference }}
                </footer>
              </blockquote>
            </div>
          </div>
        </div>
      </article>
    </div>
  </section>
</template>
