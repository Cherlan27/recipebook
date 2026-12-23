<script setup lang="ts">
/**
 * The login form of the login page and of the login dialog (task 7.1, 7.2).
 * It owns the fields, the three error states and the wait countdown; the
 * parent decides where a successful login goes (`logged-in`).
 */
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { ThrottledError, login } from '../api/auth'
import { BackendUnavailableError, UnauthenticatedError } from '../api/client'
import FieldError from './FieldError.vue'

const props = withDefaults(
  defineProps<{
    /** Prefix of the field ids, so page and dialog do not collide. */
    idPrefix?: string
    /** The username of the expired session, pre-filled in the dialog. */
    initialUsername?: string
    submitLabel?: string
    /** Where the focus starts: the password when the username is filled in (design D9 mockups). */
    focusTarget?: 'username' | 'password'
  }>(),
  { idPrefix: 'login', submitLabel: 'Log in', focusTarget: 'username' },
)

const emit = defineEmits<{ 'logged-in': [username: string] }>()

const username = ref(props.initialUsername ?? '')
const password = ref('')
const showPassword = ref(false)
const busy = ref(false)
const fieldErrors = ref<{ username?: string; password?: string }>({})
const alertKind = ref<'failed' | 'throttled' | 'unreachable' | null>(null)

// The wait countdown (task 7.2): the visible text counts down, screen readers
// hear only the start text and the end.
const waitSeconds = ref(0)
const waitStart = ref(0)
let waitTimer: ReturnType<typeof setInterval> | undefined

const waiting = computed(() => waitSeconds.value > 0)

const alertTitle: Record<'failed' | 'throttled' | 'unreachable', string> = {
  failed: 'Login failed',
  throttled: 'Too many failed attempts',
  unreachable: 'Login is not possible right now',
}

const alertMessage: Record<'failed' | 'unreachable', string> = {
  failed: 'The username or password is wrong.',
  unreachable: 'The server is not reachable. Try again later.',
}

function startWait(seconds: number) {
  waitSeconds.value = seconds
  waitStart.value = seconds
  clearInterval(waitTimer)
  waitTimer = setInterval(() => {
    waitSeconds.value -= 1
    if (waitSeconds.value <= 0) clearInterval(waitTimer)
  }, 1000)
}

// The timer must not run on after the form is gone (task 7.2).
onUnmounted(() => clearInterval(waitTimer))

const usernameInput = ref<HTMLInputElement | null>(null)
const passwordInput = ref<HTMLInputElement | null>(null)

onMounted(() => {
  const target =
    props.focusTarget === 'password' && username.value !== '' ? passwordInput.value : usernameInput.value
  target?.focus()
})

async function submit() {
  if (busy.value || waiting.value) return
  fieldErrors.value = {
    username: username.value.trim() === '' ? 'Enter your username.' : undefined,
    password: password.value === '' ? 'Enter your password.' : undefined,
  }
  if (fieldErrors.value.username !== undefined || fieldErrors.value.password !== undefined) return

  busy.value = true
  alertKind.value = null
  let success = false
  try {
    const name = await login(username.value, password.value)
    emit('logged-in', name)
    success = true
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      alertKind.value = 'failed'
      password.value = ''
    } else if (error instanceof ThrottledError) {
      alertKind.value = 'throttled'
      startWait(error.retryAfter)
    } else if (error instanceof BackendUnavailableError) {
      alertKind.value = 'unreachable'
    } else {
      throw error
    }
  } finally {
    // After a success the busy state stays until the parent navigates away.
    if (!success) busy.value = false
  }
}
</script>

<template>
  <form class="login-form" novalidate :aria-busy="busy ? 'true' : undefined" @submit.prevent="submit">
    <div v-if="alertKind !== null" class="alert" role="alert" tabindex="-1">
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v6M12 16.5v.5" />
      </svg>
      <div>
        <strong>{{ alertTitle[alertKind] }}</strong>
        <template v-if="alertKind === 'throttled'">
          <p class="visually-hidden">
            {{ waiting ? `Try again in ${waitStart} seconds.` : 'You can try again now.' }}
          </p>
          <p v-if="waiting" aria-hidden="true">Try again in {{ waitSeconds }} seconds.</p>
        </template>
        <p v-else>{{ alertMessage[alertKind as 'failed' | 'unreachable'] }}</p>
      </div>
    </div>

    <div class="field" :class="{ 'has-error': fieldErrors.username }">
      <label :for="`${idPrefix}-username`">Username</label>
      <input
        ref="usernameInput"
        class="input"
        :id="`${idPrefix}-username`"
        v-model="username"
        name="username"
        type="text"
        autocomplete="username"
        autocapitalize="none"
        spellcheck="false"
        :autofocus="focusTarget === 'username'"
        :disabled="busy"
        :aria-invalid="fieldErrors.username ? 'true' : undefined"
        :aria-describedby="fieldErrors.username ? `${idPrefix}-username-error` : undefined"
        required
      />
      <FieldError :id="`${idPrefix}-username-error`" :message="fieldErrors.username" />
    </div>

    <div class="field" :class="{ 'has-error': fieldErrors.password }">
      <label :for="`${idPrefix}-password`">Password</label>
      <div class="password">
        <input
          ref="passwordInput"
          class="input"
          :id="`${idPrefix}-password`"
          v-model="password"
          name="password"
          :type="showPassword ? 'text' : 'password'"
          autocomplete="current-password"
          :autofocus="focusTarget === 'password'"
          :disabled="busy"
          :aria-invalid="fieldErrors.password ? 'true' : undefined"
          :aria-describedby="fieldErrors.password ? `${idPrefix}-password-error` : undefined"
          required
        />
        <button
          type="button"
          :aria-label="showPassword ? 'Hide password' : 'Show password'"
          :disabled="busy"
          @click="showPassword = !showPassword"
        >
          {{ showPassword ? 'Hide' : 'Show' }}
        </button>
      </div>
      <FieldError :id="`${idPrefix}-password-error`" :message="fieldErrors.password" />
    </div>

    <div class="buttons">
      <button class="btn" type="submit" :disabled="busy || waiting">
        <span v-if="busy" class="spinner" aria-hidden="true"></span>
        {{ busy ? 'Logging in …' : submitLabel }}
      </button>
      <slot name="secondary"></slot>
    </div>

    <p v-if="busy" class="visually-hidden" role="status">Logging in …</p>
  </form>
</template>