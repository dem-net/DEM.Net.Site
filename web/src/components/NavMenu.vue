<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { ChevronDown } from '@lucide/vue'
import NewBadge from '@/components/NewBadge.vue'

/**
 * A header dropdown of links: opens on click, closes on Escape, an outside click, leaving it with Tab, or a
 * navigation. Arrow keys move between the links.
 */
const props = defineProps<{ label: string; items: { to: string; label: string; isNew?: boolean }[] }>()

const route = useRoute()
const open = ref(false)
const root = ref<HTMLElement>()
const button = ref<HTMLButtonElement>()
const menuId = useId()

const active = computed(() => props.items.some((i) => route.path === i.to || route.path.startsWith(`${i.to}/`)))
const hasNew = computed(() => props.items.some((i) => i.isNew))

watch(() => route.fullPath, () => (open.value = false))

function links(): HTMLElement[] {
  return [...(root.value?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
}

async function toggle(focusFirst = false) {
  open.value = !open.value
  if (open.value && focusFirst) {
    await nextTick()
    links()[0]?.focus()
  }
}

function close(refocus = false) {
  open.value = false
  if (refocus) button.value?.focus()
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value) {
    e.preventDefault()
    close(true)
    return
  }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
  e.preventDefault()
  if (!open.value) {
    void toggle(true)
    return
  }
  const all = links()
  const i = all.indexOf(document.activeElement as HTMLElement)
  const next = e.key === 'ArrowDown' ? (i + 1) % all.length : (i - 1 + all.length) % all.length
  all[next]?.focus()
}

function onFocusOut(e: FocusEvent) {
  if (!root.value?.contains(e.relatedTarget as Node | null)) open.value = false
}

function onDocumentPointer(e: PointerEvent) {
  if (!root.value?.contains(e.target as Node)) open.value = false
}
watch(open, (o) => {
  if (o) document.addEventListener('pointerdown', onDocumentPointer)
  else document.removeEventListener('pointerdown', onDocumentPointer)
})
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocumentPointer))
</script>

<template>
  <div ref="root" class="relative" @keydown="onKeydown" @focusout="onFocusOut">
    <button
      ref="button"
      type="button"
      class="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm whitespace-nowrap hover:bg-subtle hover:text-ink"
      :class="active ? 'bg-accent-soft font-medium text-accent' : 'text-ink-2'"
      aria-haspopup="true"
      :aria-expanded="open"
      :aria-controls="menuId"
      @click="toggle()"
    >
      {{ label }}
      <NewBadge v-if="hasNew" />
      <ChevronDown class="size-3.5 transition-transform" :class="open ? 'rotate-180' : ''" aria-hidden="true" />
    </button>
    <div
      v-show="open"
      :id="menuId"
      role="menu"
      :aria-label="label"
      class="card absolute top-full left-0 z-40 mt-1 min-w-48 p-1 shadow-lg"
    >
      <RouterLink
        v-for="i in items"
        :key="i.to"
        :to="i.to"
        role="menuitem"
        class="flex items-center gap-2 rounded-md px-3 py-2 text-sm whitespace-nowrap text-ink-2 outline-none hover:bg-subtle hover:text-ink focus-visible:bg-subtle focus-visible:text-ink"
        active-class="!bg-accent-soft !text-accent font-medium"
        @click="close()"
      >
        {{ i.label }}
        <NewBadge v-if="i.isNew" />
      </RouterLink>
    </div>
  </div>
</template>
