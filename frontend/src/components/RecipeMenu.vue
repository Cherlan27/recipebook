<script setup lang="ts">
// The "⋯" menu of the detail view (issue #54). Its own markup, not the
// PrimeVue Menu: the popup Menu does not activate an entry after opening
// and loses the focus after the confirmation (design D1).
import { nextTick, onBeforeUnmount, ref } from 'vue'

const emit = defineEmits<{ delete: [] }>()

const open = ref(false)
const wrap = ref<HTMLElement | null>(null)
const menuButton = ref<HTMLButtonElement | null>(null)
const entry = ref<HTMLButtonElement | null>(null)

// A press outside is a pointerdown on the document: Safari on the iPhone
// does not send a click to the document for a tap on plain text (design D3).
// The listener exists only while the menu is open.
function onOutsidePress(event: PointerEvent) {
  const target = event.target
  if (target instanceof Node && wrap.value?.contains(target)) return
  close()
}

function removeOutsideListener() {
  document.removeEventListener('pointerdown', onOutsidePress)
}

function close() {
  open.value = false
  removeOutsideListener()
}

function openMenu() {
  open.value = true
  document.addEventListener('pointerdown', onOutsidePress)
  // The entry gets the focus once it is in the DOM.
  void nextTick(() => entry.value?.focus())
}

function onKeydown(event: KeyboardEvent) {
  // With the menu closed the keys belong to the page: only an open menu
  // holds the focus and stops the scroll (review R1).
  if (!open.value) return
  if (event.key === 'Escape') {
    close()
    menuButton.value?.focus()
  } else if (event.key === 'Tab') {
    // The menu closes and the Tab moves on from "⋯", so the menu never
    // stays open behind the focus.
    menuButton.value?.focus()
    close()
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
    // The menu has one entry: the focus stays on it and the page does not scroll.
    event.preventDefault()
  }
}

function onEntryPress() {
  // The focus moves to "⋯" before the menu closes and "delete" goes out,
  // because the confirmation returns the focus to the element that had it
  // when it opened (design D2).
  menuButton.value?.focus()
  close()
  // "delete" goes out once the menu is really gone from the DOM, so the
  // confirmation opens over a page without the entry (design D2).
  void nextTick(() => emit('delete'))
}

onBeforeUnmount(removeOutsideListener)
</script>

<template>
  <div ref="wrap" class="menu-wrap">
    <button
      ref="menuButton"
      type="button"
      class="icon-btn"
      aria-label="More actions"
      aria-haspopup="menu"
      :aria-expanded="open"
      @click="open ? close() : openMenu()"
      @keydown="onKeydown"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <circle cx="5" cy="12" r="2" />
        <circle cx="12" cy="12" r="2" />
        <circle cx="19" cy="12" r="2" />
      </svg>
    </button>
    <ul v-if="open" class="menu" role="menu" aria-label="More actions">
      <li role="none">
        <button ref="entry" type="button" role="menuitem" tabindex="-1" @click="onEntryPress" @keydown="onKeydown">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
          </svg>
          Delete recipe
        </button>
      </li>
    </ul>
  </div>
</template>