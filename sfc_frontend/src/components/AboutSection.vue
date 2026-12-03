<script setup lang="ts">
import { Bell, ClipboardCheck, QrCode } from 'lucide-vue-next'

const memberTools = [
  {
    icon: QrCode,
    title: 'Event check-in',
    description: 'Open your personal QR code when you attend an SFC event.',
  },
  {
    icon: Bell,
    title: 'Announcements',
    description: 'Keep up with updates and information shared with the SFC community.',
  },
  {
    icon: ClipboardCheck,
    title: 'Attendance record',
    description: 'Review your SFC event attendance in one place.',
  },
]
</script>

<template>
  <section id="about" class="border-t border-[#E7DECB] bg-[#FAF7F0] py-20 lg:py-24">
    <div class="mx-auto max-w-7xl px-6 lg:px-10">
      <div class="grid gap-12 lg:grid-cols-12 lg:items-start lg:gap-16">
        <div v-reveal class="lg:col-span-5">
          <div class="mb-4 flex items-center gap-3">
            <span class="h-px w-10 bg-[#C8A24E]" aria-hidden="true" />
            <span class="text-xs font-bold uppercase tracking-[0.26em] text-[#9F7C30]">
              About this site
            </span>
          </div>

          <h2 class="font-serif text-3xl font-semibold leading-tight text-[#0B162C] sm:text-4xl">
            One SFC community, connected across local churches.
          </h2>

          <p class="mt-5 text-base leading-relaxed text-[#3A465E] sm:text-lg">
            Students for Christ brings together students who are already part of local churches.
            Tuguegarao Presbyterian Church is the mother church, welcoming students from other
            congregations into the wider SFC fellowship.
          </p>

          <p class="mt-4 text-base leading-relaxed text-[#3A465E]">
            This site is a shared member space for SFC events and community updates. It supports
            student participation while each student remains part of their own local church.
          </p>

        </div>

        <div v-reveal="120" class="lg:col-span-7">
          <h3 class="font-serif text-2xl font-semibold text-[#0B162C]">What members can use it for</h3>
          <p class="mt-2 text-sm leading-relaxed text-[#647087]">
            The member portal is designed to bring these SFC tools together.
          </p>

          <div class="mt-7 divide-y divide-[#E7DECB] border-y border-[#E7DECB]">
            <article
              v-for="(tool, index) in memberTools"
              :key="tool.title"
              class="flex gap-4 py-5 sm:gap-5"
            >
              <span class="font-serif text-lg font-semibold text-[#C8A24E]">0{{ index + 1 }}</span>
              <component
                :is="tool.icon"
                class="mt-0.5 h-5 w-5 shrink-0 text-[#9F7C30]"
                aria-hidden="true"
              />
              <div>
                <h4 class="font-semibold text-[#0B162C]">{{ tool.title }}</h4>
                <p class="mt-1 text-sm leading-relaxed text-[#3A465E]">{{ tool.description }}</p>
              </div>
            </article>
          </div>

          <div class="mt-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <p class="text-sm leading-relaxed text-[#647087]">
              SFC member? Sign in to open the student portal.
            </p>
            <RouterLink
              :to="{ name: 'signin' }"
              class="inline-flex shrink-0 items-center justify-center rounded-full bg-[#0B162C] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#112240] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C8A24E]"
            >
              Member sign in <span aria-hidden="true" class="ml-2">&rarr;</span>
            </RouterLink>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
