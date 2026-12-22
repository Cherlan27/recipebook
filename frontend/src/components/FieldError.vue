<script setup lang="ts">
/**
 * The error message under a form field. Every field the API can reject uses
 * this one markup, so a 422 looks the same on all of them (review R1).
 */
defineProps<{ id: string; message: string | undefined }>()
</script>

<template>
  <p v-if="message" class="field-error" :id="id">
    <span>{{ message }}</span>
  </p>
</template>