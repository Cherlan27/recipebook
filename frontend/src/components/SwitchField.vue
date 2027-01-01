<script setup lang="ts">
import { useId } from 'vue'

/**
 * The yes/no switch of the recipe form and of the filter panel (design D1, #50).
 * A native checkbox with the role switch: the knob moves, so the state does not
 * depend on the color alone. Name and hint are one label, so a tap on either
 * toggles; the name alone is the accessible name, the hint the description.
 */
const props = defineProps<{
  id: string
  label: string
  hint: string
  /** Name left, switch at the right edge, as in the filter panel. */
  atEnd?: boolean
  modelValue: boolean
}>()

const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

// Element ids stay unique when the component is used more than once.
const uid = useId()
const nameId = `${props.id}-${uid}-name`
const hintId = `${props.id}-${uid}-hint`
</script>

<template>
  <div class="switch-field" :class="{ 'at-end': atEnd }">
    <label v-if="atEnd" class="switch-text" :for="id">
      <span class="switch-name" :id="nameId">{{ label }}</span>
      <span class="hint" :id="hintId">{{ hint }}</span>
    </label>
    <input
      :id="id"
      class="switch"
      type="checkbox"
      role="switch"
      :checked="modelValue"
      :aria-labelledby="nameId"
      :aria-describedby="hintId"
      @change="emit('update:modelValue', ($event.target as HTMLInputElement).checked)"
    />
    <label v-if="!atEnd" class="switch-text" :for="id">
      <span class="switch-name" :id="nameId">{{ label }}</span>
      <span class="hint" :id="hintId">{{ hint }}</span>
    </label>
  </div>
</template>
