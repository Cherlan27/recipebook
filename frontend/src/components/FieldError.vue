<script setup lang="ts">
/**
 * The error message under a form field. Every field the API can reject uses
 * this one markup, so a 422 looks the same on all of them (review R1).
 */
defineProps<{ id: string; message: string | undefined }>()
</script>

<template>
  <p v-if="message" class="field-error" :id="id">
    <!-- The icon of the mockups (errors.html): an error does not depend on color alone. -->
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M12 7v6M12 17h.01" />
    </svg>
    <span>{{ message }}</span>
  </p>
</template>