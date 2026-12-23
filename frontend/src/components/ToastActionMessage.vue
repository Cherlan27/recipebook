<script setup lang="ts">
/**
 * The content of a toast message (design D7): the default icon and text, plus
 * an action button with its own timer for toasts that carry one.
 *
 * PrimeVue pauses `life` only under the pointer, not on focus, and the app
 * needs at least ten seconds for messages like "Undo". So a toast with an
 * action is sent without `life`; this component counts 10 seconds, stops the
 * time while the pointer or the focus is on it, and closes the toast itself.
 * A toast without an action renders the default content and no timer, so it
 * keeps its look and its duration.
 */
import { computed, onBeforeUnmount, onMounted } from 'vue'
// The severity icons of the PrimeVue toast itself, so a message without an
// action keeps its default look (the proposal adds no dependency: these ship
// with the pinned primevue 4.x).
import CheckIcon from '@primevue/icons/check'
import ExclamationTriangleIcon from '@primevue/icons/exclamationtriangle'
import InfoCircleIcon from '@primevue/icons/infocircle'
import TimesCircleIcon from '@primevue/icons/timescircle'
import { useToast } from 'primevue/usetoast'

export interface ToastAction {
  label: string
  callback?: () => void
}

const props = defineProps<{
  message: {
    severity?: string
    summary?: string
    detail?: string
    action?: ToastAction
  }
}>()

const toast = useToast()

/** At least ten seconds for a message with an action (UX review U2). */
const ACTION_LIFE_MS = 10_000
const TICK_MS = 250

const action = computed(() => props.message.action ?? null)

const icon = computed(() => {
  switch (props.message.severity) {
    case 'success':
      return CheckIcon
    case 'info':
      return InfoCircleIcon
    case 'warn':
      return ExclamationTriangleIcon
    case 'error':
      return TimesCircleIcon
    default:
      return null
  }
})

let remaining = ACTION_LIFE_MS
let lastTick = 0
let timer: ReturnType<typeof setInterval> | undefined
// Pointer and focus pause the time on their own (review R9): the toast stays
// while either of them is set, so the pointer leaving does not close it under
// the focus.
let pointerPaused = false
let focusPaused = false

function close() {
  if (timer !== undefined) clearInterval(timer)
  timer = undefined
  toast.remove(props.message)
}

function tick() {
  const now = Date.now()
  if (!pointerPaused && !focusPaused) remaining -= now - lastTick
  lastTick = now
  if (remaining <= 0) close()
}

function onAction() {
  action.value?.callback?.()
  close()
}

function onPointerEnter() {
  pointerPaused = true
}

function onPointerLeave() {
  pointerPaused = false
  lastTick = Date.now()
}

function onFocusIn() {
  focusPaused = true
}

function onFocusOut() {
  focusPaused = false
  lastTick = Date.now()
}

onMounted(() => {
  if (action.value === null) return
  lastTick = Date.now()
  timer = setInterval(tick, TICK_MS)
})

onBeforeUnmount(() => {
  if (timer !== undefined) clearInterval(timer)
})
</script>

<template>
  <div
    class="toast-content"
    @mouseenter="onPointerEnter"
    @mouseleave="onPointerLeave"
    @focusin="onFocusIn"
    @focusout="onFocusOut"
  >
    <!-- display: contents keeps the PrimeVue layout of the message content. -->
    <component v-if="icon" :is="icon" class="p-toast-message-icon" />
    <div class="p-toast-message-text">
      <span class="p-toast-summary">{{ message.summary }}</span>
      <div v-if="message.detail" class="p-toast-detail">{{ message.detail }}</div>
    </div>
    <button v-if="action" type="button" class="toast-action" @click="onAction">
      {{ action.label }}
    </button>
  </div>
</template>