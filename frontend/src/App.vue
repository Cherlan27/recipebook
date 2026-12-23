<template>
  <!-- The key re-creates the view when the path changes: the router would
       otherwise reuse the component between /recipes/new and /recipes/:id/edit
       and keep the old form (review R4). Query changes stay in the same view:
       the filters are part of the address and must not re-create it (R9). -->
  <RouterView :key="route.path" />
  <Toast />
  <ConfirmDialog />
</template>

<script setup lang="ts">
import { useRoute } from 'vue-router'
import ConfirmDialog from 'primevue/confirmdialog'
import Toast from 'primevue/toast'

const route = useRoute()
</script>