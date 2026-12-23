<template>
  <!-- The key re-creates the view when the path changes: the router would
       otherwise reuse the component between /recipes/new and /recipes/:id/edit
       and keep the old form (review R4). Query changes stay in the same view:
       the filters are part of the address and must not re-create it (R9). -->
  <AppHeader v-if="showHeader" />
  <RouterView :key="route.path" />
  <Toast>
    <!-- Every message goes through the component: toasts with an action own
         their timer, toasts without one keep the default content (design D7). -->
    <template #message="slotProps">
      <ToastActionMessage :message="slotProps.message" />
    </template>
  </Toast>
  <ConfirmDialog />
  <ChristmasGreeting v-if="greeting && route.name !== 'login'" @closed="greeting = false" />
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import ConfirmDialog from 'primevue/confirmdialog'
import Toast from 'primevue/toast'
import AppHeader from './components/AppHeader.vue'
import ChristmasGreeting from './components/ChristmasGreeting.vue'
import ToastActionMessage from './components/ToastActionMessage.vue'
import { currentUser } from './auth'
import { isChristmas, isGreetingMutedToday } from './christmas'

const route = useRoute()

// The header belongs to the pages after login, never to the login page (login-ui spec).
const showHeader = computed(() => route.name !== 'login' && currentUser.value !== null)

// Decided once per load of the app, at its first page that is not the login page,
// so it never opens in the middle of someone's work (design D2 of #38). Before
// the first navigation the route has no name.
const greeting = ref(false)
let decided = false
watch(
  () => route.name,
  (name) => {
    if (decided || !name || name === 'login') return
    decided = true
    greeting.value = currentUser.value !== null && isChristmas(new Date()) && !isGreetingMutedToday()
  },
  { immediate: true },
)
</script>