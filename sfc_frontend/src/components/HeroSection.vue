<script setup lang="ts">
import { ArrowDownRight, ArrowRight, BookOpen, Church, Heart, LogIn, UserPlus } from 'lucide-vue-next'

const highlights = [
  { icon: Church, label: 'Church centered' },
  { icon: BookOpen, label: 'Bible grounded' },
  { icon: Heart, label: 'Christ focused' },
]
</script>

<template>
  <section
    id="home"
    class="hero-shell relative isolate flex min-h-[94svh] items-center overflow-hidden bg-[#070F1F] pb-16 pt-28 text-[#FAF7F0]"
  >
    <img
      src="/images/hero-worship.jpg"
      alt="Christian students gathered together in worship and fellowship"
      fetchpriority="high"
      class="hero-image absolute inset-0 -z-20 h-full w-full object-cover object-center"
    />
    <div class="absolute inset-0 -z-10 bg-gradient-to-r from-[#070F1F]/95 via-[#0B162C]/78 to-[#0B162C]/45" aria-hidden="true" />
    <div class="absolute inset-0 -z-10 bg-gradient-to-t from-[#070F1F]/80 via-transparent to-[#070F1F]/35" aria-hidden="true" />
    <div class="hero-glow pointer-events-none absolute -right-48 top-1/4 -z-10 h-[34rem] w-[34rem] rounded-full bg-[#C8A24E]/10 blur-3xl" aria-hidden="true" />

    <div class="mx-auto grid w-full max-w-7xl items-center gap-14 px-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(300px,0.65fr)] lg:gap-20 lg:px-10">
      <div class="max-w-3xl">
        <p class="hero-enter hero-enter-1 mb-7 inline-flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.24em] text-[#E4C982]">
          <span class="h-px w-9 bg-[#E4C982]" aria-hidden="true" />
          For SFC members across local churches
        </p>

        <h1 class="hero-enter hero-enter-2 font-serif text-5xl font-semibold leading-[1.04] tracking-tight sm:text-6xl lg:text-7xl xl:text-[5.5rem]">
          Your SFC<br class="hidden sm:block" />
          <span class="italic text-[#E4C982]">member space.</span>
        </h1>

        <p class="hero-enter hero-enter-3 mt-7 max-w-xl text-base leading-relaxed text-[#FAF7F0]/80 sm:text-lg lg:text-xl">
          Open your event QR code, stay up to date with SFC announcements, and keep track of your attendance.
        </p>

        <div class="hero-enter hero-enter-4 mt-9 flex flex-wrap items-center gap-3">
          <RouterLink
            :to="{ name: 'home', hash: '#about' }"
            class="group inline-flex min-h-12 items-center gap-3 rounded-full bg-[#E4C982] px-6 py-3 text-sm font-bold text-[#0B162C] shadow-lg shadow-black/15 transition duration-300 hover:-translate-y-0.5 hover:bg-[#F0DCA7] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E4C982]"
          >
            <span>Explore member tools</span>
            <ArrowRight class="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
          </RouterLink>
          <RouterLink
            :to="{ name: 'signin' }"
            class="inline-flex min-h-12 items-center gap-2 rounded-full border border-white/25 bg-white/[0.06] px-6 py-3 text-sm font-semibold text-white backdrop-blur-md transition duration-300 hover:border-[#E4C982]/70 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E4C982]"
          >
            <LogIn class="h-4 w-4" />
            <span>Member sign in</span>
          </RouterLink>
          <RouterLink
            :to="{ name: 'register' }"
            class="inline-flex min-h-12 items-center gap-2 rounded-full border border-[#E4C982]/60 px-6 py-3 text-sm font-semibold text-[#E4C982] transition duration-300 hover:bg-[#E4C982] hover:text-[#0B162C] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E4C982]"
          >
            <UserPlus class="h-4 w-4" />
            <span>Register</span>
          </RouterLink>
        </div>

        <ul class="hero-enter hero-enter-4 mt-11 flex flex-wrap gap-x-6 gap-y-3 border-t border-white/15 pt-6 text-xs font-medium tracking-wide text-white/75 sm:gap-x-8">
          <li v-for="item in highlights" :key="item.label" class="inline-flex items-center gap-2">
            <component :is="item.icon" class="h-4 w-4 text-[#E4C982]" aria-hidden="true" />
            {{ item.label }}
          </li>
        </ul>
      </div>

      <aside class="hero-enter hero-enter-3 relative hidden lg:block" aria-label="A note about the SFC community">
        <div class="absolute -inset-5 rounded-[2rem] border border-white/10" aria-hidden="true" />
        <div class="relative overflow-hidden rounded-[1.6rem] border border-white/15 bg-[#0B162C]/65 p-8 shadow-2xl shadow-black/25 backdrop-blur-xl xl:p-10">
          <div class="flex items-center justify-between">
            <span class="text-[11px] font-bold uppercase tracking-[0.22em] text-[#E4C982]">Students for Christ</span>
            <span class="h-2 w-2 rounded-full bg-[#E4C982] shadow-[0_0_14px_#E4C982]" aria-hidden="true" />
          </div>
          <blockquote class="mt-12 font-serif text-2xl leading-snug text-white xl:text-3xl">
            “Connected through SFC.<br />Rooted in our local churches.”
          </blockquote>
          <p class="mt-5 max-w-xs text-sm leading-relaxed text-white/65">
            The member portal supports SFC event participation across local church communities.
          </p>
          <RouterLink
            :to="{ name: 'home', hash: '#about' }"
            class="mt-10 inline-flex items-center gap-2 text-sm font-semibold text-[#E4C982] transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E4C982]"
          >
            Learn how the site helps members
            <ArrowDownRight class="h-4 w-4" />
          </RouterLink>
          <div class="mt-8 h-px bg-gradient-to-r from-[#E4C982]/70 to-transparent" aria-hidden="true" />
          <p class="mt-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/45">Faith <span class="px-1 text-[#E4C982]">/</span> Fellowship <span class="px-1 text-[#E4C982]">/</span> Scripture</p>
        </div>
      </aside>
    </div>
  </section>
</template>
