<script setup lang="ts">
import { ExternalLink, MapPin, Navigation } from 'lucide-vue-next'
import { useSfcStore } from '@/stores/sfcStore'

const store = useSfcStore()
</script>

<template>
  <section id="location" class="border-t border-[#E7DECB] bg-[#FDFCF9] py-24 lg:py-28">
    <div class="mx-auto max-w-7xl px-6 lg:px-10">
      <div class="grid items-stretch gap-12 lg:grid-cols-12 lg:gap-14">
        <!-- Location Details -->
        <div v-reveal class="flex flex-col justify-center lg:col-span-5">
          <div class="mb-4 flex items-center gap-3">
            <span class="h-px w-10 bg-[#C8A24E]" aria-hidden="true" />
            <span class="text-xs font-bold uppercase tracking-[0.26em] text-[#9F7C30]">
              Location &bull; Find Us
            </span>
          </div>

          <h2 class="font-serif text-3xl font-semibold leading-tight text-[#0B162C] sm:text-4xl">
            Gather With Us in Fellowship
          </h2>

          <p class="mt-4 text-base leading-relaxed text-[#3A465E]">
            We warmly welcome students to join us in worship, Scripture study, and Christian
            community at our church home.
          </p>

          <!-- Clean Address Block -->
          <div class="mt-8 border-l-2 border-[#C8A24E] bg-[#FAF7F0] p-6">
            <div class="flex items-start gap-3">
              <MapPin class="mt-1 h-5 w-5 shrink-0 text-[#9F7C30]" />
              <div>
                <h3 class="font-serif text-xl font-semibold text-[#0B162C]">
                  {{ store.churchLocation.churchName }}
                </h3>
                <p class="mt-1.5 text-sm leading-relaxed text-[#3A465E]">
                  {{ store.churchLocation.streetAddress }}<br />
                  {{ store.churchLocation.cityProvince }}
                </p>
              </div>
            </div>
          </div>

          <div class="mt-8 flex flex-wrap items-center gap-4">
            <a
              :href="store.churchLocation.googleMapsDirectionsUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="group inline-flex items-center gap-2.5 bg-[#0B162C] px-7 py-4 text-xs font-bold uppercase tracking-[0.16em] text-[#FAF7F0] transition-colors duration-200 hover:bg-[#112240]"
            >
              <Navigation class="h-4 w-4 text-[#E4C982]" />
              <span>Get Directions</span>
              <ExternalLink class="h-3.5 w-3.5 opacity-70 transition-transform group-hover:translate-x-0.5" />
            </a>
          </div>
        </div>

        <!-- Embedded Interactive Map -->
        <div v-reveal="120" class="lg:col-span-7">
          <div class="h-full min-h-[360px] overflow-hidden border border-[#E7DECB] bg-[#F3EDE0] p-2 sm:min-h-[430px]">
            <iframe
              :src="store.churchLocation.googleMapsEmbedUrl"
              title="Map showing Tuguegarao Presbyterian Church, 1 Puritan Street, San Gabriel, Tuguegarao City, Cagayan, Philippines"
              class="h-full min-h-[344px] w-full border-0 sm:min-h-[414px]"
              loading="lazy"
              referrerpolicy="no-referrer-when-downgrade"
              allowfullscreen
            />
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
