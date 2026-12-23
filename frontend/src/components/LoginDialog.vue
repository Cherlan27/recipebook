<script setup lang="ts">
/**
 * The login dialog above the recipe form (design D8, task 9.2). The form keeps
 * its input behind the dialog; "Log in and save" logs in and repeats the save.
 * The username of the expired session is filled in, the focus starts in the
 * password field, Escape works like "Not now", and the focus returns to the
 * save button (corrections A8).
 */
import { nextTick, onBeforeUnmount, watch } from 'vue'
import Dialog from 'primevue/dialog'
import LoginForm from './LoginForm.vue'
import { currentUser } from '../auth'

const props = defineProps<{
  visible: boolean
  /**
   * The element the focus returns to when the dialog closes. The form passes
   * the save button: while the save runs the button is disabled, so the
   * remembered `document.activeElement` would be `<body>` in a real browser.
   */
  returnFocusTo?: HTMLElement | null
}>()

const emit = defineEmits<{
  'update:visible': [visible: boolean]
  'logged-in': [username: string]
}>()

// Escape and the focus return are handled here, not only by the PrimeVue
// dialog, so the behaviour does not depend on its transition hooks.
let previouslyFocused: HTMLElement | null = null

function onKeydown(event: KeyboardEvent) {
  if (event.code === 'Escape' && props.visible) emit('update:visible', false)
}

function restoreFocus() {
  const target = props.returnFocusTo ?? previouslyFocused
  target?.focus()
}

watch(
  () => props.visible,
  (visible) => {
    if (visible) {
      previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
      document.addEventListener('keydown', onKeydown)
    } else {
      document.removeEventListener('keydown', onKeydown)
      nextTick(restoreFocus)
    }
  },
)

onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Dialog
    :visible="visible"
    modal
    header="Log in to save your recipe"
    aria-describedby="login-dialog-text"
    :style="{ width: 'min(432px, calc(100vw - 32px))' }"
    class="login-dialog"
    @update:visible="emit('update:visible', $event)"
    @after-hide="restoreFocus"
  >
    <p id="login-dialog-text" class="login-dialog-text">
      Your login has expired. Your input is still here and will be saved after you log in.
    </p>
    <LoginForm
      id-prefix="dialog-login"
      :initial-username="currentUser ?? ''"
      focus-target="password"
      submit-label="Log in and save"
      @logged-in="emit('logged-in', $event)"
    >
      <template #secondary>
        <button type="button" class="btn btn-secondary" @click="emit('update:visible', false)">
          Not now
        </button>
      </template>
    </LoginForm>
  </Dialog>
</template>