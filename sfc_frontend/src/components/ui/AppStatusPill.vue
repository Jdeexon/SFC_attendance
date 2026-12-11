<script setup lang="ts">
export type PillStatus =
  | 'live'
  | 'active'
  | 'checked-in'
  | 'pending'
  | 'draft'
  | 'closed'
  | 'disabled'
  | 'published'
  | 'cancelled'
  | 'completed'

interface Props {
  status: PillStatus
  label?: string
}

const props = defineProps<Props>()

const STATUS_STYLE: Record<PillStatus, { classes: string; text: string }> = {
  live: { classes: 'bg-success-tint text-success', text: 'Live' },
  active: { classes: 'bg-success-tint text-success', text: 'Active' },
  published: { classes: 'bg-success-tint text-success', text: 'Published' },
  'checked-in': { classes: 'bg-success-tint text-success', text: 'Checked in' },
  pending: { classes: 'bg-warn-tint text-warn', text: 'Pending' },
  draft: { classes: 'bg-warn-tint text-warn', text: 'Draft' },
  closed: { classes: 'bg-cream text-muted', text: 'Closed' },
  completed: { classes: 'bg-cream text-muted', text: 'Completed' },
  disabled: { classes: 'bg-cream text-muted', text: 'Disabled' },
  cancelled: { classes: 'bg-danger/12 text-danger', text: 'Cancelled' },
}
</script>

<template>
  <span
    class="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold leading-none"
    :class="STATUS_STYLE[props.status].classes"
  >
    <span
      v-if="props.status === 'live'"
      class="h-1.5 w-1.5 rounded-full bg-success animate-pulse"
      aria-hidden="true"
    />
    {{ props.label ?? STATUS_STYLE[props.status].text }}
  </span>
</template>
