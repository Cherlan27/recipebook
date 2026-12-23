<script setup lang="ts">
/**
 * The header of every page after login (login-ui spec, design D10).
 *
 * "Log out" first navigates to /login, so the "Discard your changes?" question
 * of a dirty form applies; only if that navigation happened, the session ends
 * on the server. A failed logout goes back and says so; the user stays logged in.
 */
import { useRouter } from 'vue-router'
import { useToast } from 'primevue/usetoast'
import { logout as sendLogout } from '../api/auth'
import { BackendUnavailableError } from '../api/client'
import { currentUser, markLoggedOut } from '../auth'

const router = useRouter()
const toast = useToast()

async function onLogout() {
  await router.push('/login')
  // The form's guard can stop the navigation: then nothing is sent (design D10).
  if (router.currentRoute.value.name !== 'login') return
  try {
    await sendLogout()
    markLoggedOut()
  } catch (error) {
    if (error instanceof BackendUnavailableError) {
      await router.back()
      toast.add({
        severity: 'error',
        summary: 'Logout failed.',
        detail: 'You are still logged in.',
        life: 5000,
      })
      return
    }
    // Any other answer (also a 401) means the session is gone: logged out.
    markLoggedOut()
  }
}
</script>

<template>
  <header class="app-header">
    <div class="inner">
      <RouterLink class="brand" to="/">
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M4 19.5V5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2z" />
          <path d="M8 7h8M8 11h6" />
        </svg>
        Recipebook
      </RouterLink>
      <div class="account">
        <span class="account-name" :title="currentUser ?? ''">
          <span class="visually-hidden">Logged in as </span>{{ currentUser }}
        </span>
        <button type="button" class="logout" @click="onLogout">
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
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
          </svg>
          Log out
        </button>
      </div>
    </div>
  </header>
</template>