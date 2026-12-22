<template>
  <!-- The key re-creates the view when the route changes: the router would
       otherwise reuse the component between /recipes/new and /recipes/:id/edit
       and keep the old form (review R4). -->
  <RouterView :key="route.fullPath" />
  <Toast />
  <ConfirmDialog />
</template>

<script setup lang="ts">
import { useRoute } from 'vue-router'
import ConfirmDialog from 'primevue/confirmdialog'
import Toast from 'primevue/toast'

const route = useRoute()
</script>