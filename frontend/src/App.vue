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
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import ConfirmDialog from 'primevue/confirmdialog'
import Toast from 'primevue/toast'
import AppHeader from './components/AppHeader.vue'
import ToastActionMessage from './components/ToastActionMessage.vue'
import { currentUser } from './auth'

const route = useRoute()

// The header belongs to the pages after login, never to the login page (login-ui spec).
const showHeader = computed(() => route.name !== 'login' && currentUser.value !== null)
</script>