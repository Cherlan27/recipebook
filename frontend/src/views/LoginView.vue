<script setup lang="ts">
/**
 * The login page (login-ui spec): no header, the brand, the card with the form
 * and the hint for a forgotten password. After a login the wanted page opens;
 * `expired=1` shows the neutral notice (mockups of issue #5).
 */
import { useRoute, useRouter } from 'vue-router'
import LoginForm from '../components/LoginForm.vue'
import { markLoggedIn, safeNext } from '../auth'

const route = useRoute()
const router = useRouter()

const expired = route.query.expired === '1'

function onLoggedIn(username: string) {
  markLoggedIn(username)
  return router.replace(safeNext(route.query.next))
}
</script>

<template>
  <main class="login-page">
    <div class="login-brand">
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
    </div>
    <section class="login-card" aria-labelledby="login-title">
      <h1 id="login-title">Log in</h1>
      <div v-if="expired" class="notice" role="status">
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
          <path d="M12 11v6M12 7v.5" />
        </svg>
        <div>
          <strong>Please log in again</strong>
          <p>Your login has expired. After you log in, you return to the page you were on.</p>
        </div>
      </div>
      <LoginForm @logged-in="onLoggedIn" />
      <p class="login-help">
        Forgot your password? The person who runs this Recipebook can set a new one.
      </p>
    </section>
  </main>
</template>