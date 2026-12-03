<script setup lang="ts">
import { Heart, MapPin } from 'lucide-vue-next'
import SfcEmblem from './SfcEmblem.vue'

const currentYear = new Date().getFullYear()

const quickLinks = [
  { label: 'Home', hash: '#home' },
  { label: 'About SFC', hash: '#about' },
  { label: 'Motto', hash: '#motto' },
  { label: 'Vision', hash: '#vision' },
  { label: 'Mission', hash: '#mission' },
  { label: 'Mother Church', hash: '#location' },
]
</script>

<template>
  <footer class="border-t border-[#1B3159] bg-[#070F1F] text-[#FAF7F0]">
    <div class="mx-auto max-w-7xl px-6 pb-12 pt-16 lg:px-10">
      <div class="grid gap-12 border-b border-[#1B3159] pb-12 md:grid-cols-12">
        <!-- SFC Branding & Description -->
        <div class="md:col-span-5">
          <RouterLink :to="{ name: 'home', hash: '#home' }" class="inline-flex items-center gap-3">
            <SfcEmblem variant="light" size="md" />
            <div>
              <p class="font-serif text-xl font-semibold text-[#FAF7F0]">Students for Christ</p>
              <p class="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#E4C982]">
                Student member portal
              </p>
            </div>
          </RouterLink>

          <p class="mt-5 max-w-sm text-sm leading-relaxed text-[#FAF7F0]/75">
            A shared member space for students from local churches to connect with SFC events and community updates.
          </p>

        </div>

        <!-- Quick Navigation Links -->
        <div class="md:col-span-3">
          <h4 class="text-xs font-bold uppercase tracking-[0.22em] text-[#E4C982]">
            Explore
          </h4>
          <ul class="mt-5 grid grid-cols-2 gap-y-3 text-sm text-[#FAF7F0]/80 md:grid-cols-1">
            <li v-for="link in quickLinks" :key="link.hash">
              <RouterLink
                :to="{ name: 'home', hash: link.hash }"
                class="transition-colors hover:text-[#E4C982]"
              >
                {{ link.label }}
              </RouterLink>
            </li>
            <li>
              <RouterLink :to="{ name: 'signin' }" class="font-semibold text-[#E4C982] hover:text-white">
                Sign In &rarr;
              </RouterLink>
            </li>
          </ul>
        </div>

        <!-- Church Location -->
        <div class="md:col-span-4">
          <h4 class="text-xs font-bold uppercase tracking-[0.22em] text-[#E4C982]">
            Church Location
          </h4>
          <div class="mt-5 flex items-start gap-3 text-sm leading-relaxed text-[#FAF7F0]/80">
            <MapPin class="mt-1 h-4 w-4 shrink-0 text-[#E4C982]" />
            <div>
              <p class="font-semibold text-[#FAF7F0]">
                Tuguegarao Presbyterian Church
              </p>
              <p class="mt-1">
                1 Puritan Street, San Gabriel<br />
                Tuguegarao City, Cagayan, Philippines
              </p>
              <a
                href="https://www.google.com/maps/dir/?api=1&destination=Tuguegarao+Presbyterian+Church,+1+Puritan+Street,+San+Gabriel,+Tuguegarao+City,+Cagayan,+Philippines"
                target="_blank"
                rel="noopener noreferrer"
                class="mt-3 inline-block text-xs font-bold uppercase tracking-[0.16em] text-[#E4C982] underline decoration-[#E4C982]/40 underline-offset-4 hover:text-white"
              >
                Get Directions
              </a>
            </div>
          </div>
        </div>
      </div>

      <!-- Closing Statement & Copyright -->
      <div
        class="mt-8 flex flex-col items-start justify-between gap-4 text-xs text-[#FAF7F0]/65 sm:flex-row sm:items-center"
      >
        <p class="flex items-center gap-2 font-serif text-sm italic text-[#FAF7F0]/85">
          <Heart class="h-3.5 w-3.5 shrink-0 text-[#E4C982]" />
          <span>
            “Rooted in Christ, grounded in Scripture, and united in His Church.” — Colossians 3:17
          </span>
        </p>
        <p>&copy; {{ currentYear }} Students for Christ (SFC). All rights reserved.</p>
      </div>
    </div>
  </footer>
</template>
