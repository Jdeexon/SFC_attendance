<script setup lang="ts">
import Navbar from '@/components/Navbar.vue'
import HeroSection from '@/components/HeroSection.vue'
import AboutSection from '@/components/AboutSection.vue'
import ThreeFoldMotto from '@/components/ThreeFoldMotto.vue'
import VisionSection from '@/components/VisionSection.vue'
import MissionSection from '@/components/MissionSection.vue'
import LocationSection from '@/components/LocationSection.vue'
import SiteFooter from '@/components/SiteFooter.vue'
</script>

<template>
  <div class="min-h-screen bg-[#FDFCF9] text-[#0B162C]">
    <Navbar />

    <main>
      <HeroSection />
      <AboutSection />
      <ThreeFoldMotto />
      <VisionSection />
      <MissionSection />
      <LocationSection />
    </main>

    <SiteFooter />
  </div>
</template>
