<script setup lang="ts">
/**
 * The photo section of the recipe form (design D7, issue #4).
 *
 * The model is `{ kind: 'keep' } | { kind: 'new', file } | { kind: 'remove' }`;
 * nothing is sent before the form is saved. The preview of a chosen file uses an
 * object URL, which is released when the file changes or the field goes away.
 * Type and size are checked in the browser (spec "Unsuitable files are refused");
 * the message is announced and connected to the choose button, which keeps the
 * focus (review U6).
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { photoUrl } from '../api/recipes'

export type PhotoChoice =
  | { kind: 'keep' }
  | { kind: 'new'; file: File }
  | { kind: 'remove' }

const props = defineProps<{
  modelValue: PhotoChoice
  /** The id of the recipe, for the address of the stored photo. */
  recipeId: number
  /** The token of the stored photo, or null without one. */
  storedPhoto: string | null
  /** True while the photo is being sent: no buttons, status "Uploading photo …". */
  uploading?: boolean
}>()

const emit = defineEmits<{ 'update:modelValue': [choice: PhotoChoice] }>()

// The choice lives here and is announced to the parent; a reset from outside
// (the form drops a refused file) arrives through the prop watch.
const choice = ref<PhotoChoice>(props.modelValue)
watch(
  () => props.modelValue,
  (value) => {
    choice.value = value
  },
)

function setChoice(value: PhotoChoice) {
  choice.value = value
  // The error of a refused file does not belong to a new choice (review N2).
  photoError.value = null
  emit('update:modelValue', value)
}

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp']

const fileInput = ref<HTMLInputElement | null>(null)
const chooseButton = ref<HTMLButtonElement | null>(null)
const photoError = ref<string | null>(null)
const previewUrl = ref<string | null>(null)

const storedUrl = computed(() =>
  props.storedPhoto === null ? null : photoUrl({ id: props.recipeId, photo: props.storedPhoto }, 'small'),
)

const preview = computed(() => {
  if (choice.value.kind === 'new') return previewUrl.value
  if (choice.value.kind === 'remove') return null
  return storedUrl.value
})

const statusText = computed(() => {
  if (props.uploading) return 'Uploading photo …'
  switch (choice.value.kind) {
    case 'new':
      return 'New photo, not saved yet'
    case 'remove':
      return 'The photo will be removed when you save'
    default:
      return props.storedPhoto === null ? 'No photo yet' : 'Current photo'
  }
})

/** The label of the button that opens the file dialog (mockups, states). */
const chooseLabel = computed(() => {
  if (choice.value.kind === 'new') return 'Choose another'
  if (choice.value.kind === 'remove') return 'Choose photo'
  return props.storedPhoto === null ? 'Choose photo' : 'Replace photo'
})

const chooseDescribedBy = computed(() =>
  [photoError.value !== null ? 'photo-error' : null, 'photo-hint'].filter(Boolean).join(' '),
)

function releasePreview() {
  if (previewUrl.value !== null) {
    URL.revokeObjectURL(previewUrl.value)
    previewUrl.value = null
  }
}

// The preview follows the chosen file; the old address is released first (D7).
watch(
  () => (choice.value.kind === 'new' ? choice.value.file : null),
  (file) => {
    releasePreview()
    if (file !== null) previewUrl.value = URL.createObjectURL(file)
  },
  { immediate: true },
)

onBeforeUnmount(releasePreview)

function refuse(message: string) {
  photoError.value = message
  // The focus stays on the choose button (review U6).
  chooseButton.value?.focus()
}

function sizeInMb(bytes: number): number {
  return Math.max(1, Math.ceil(bytes / (1024 * 1024)))
}

function onFileChosen() {
  const input = fileInput.value
  const file = input?.files?.[0]
  // Clear the input so the same file can be chosen again after a refusal.
  if (input !== null) input.value = ''
  if (file === undefined || props.uploading) return

  if (!ACCEPTED_TYPES.includes(file.type)) {
    refuse('This file type does not work. Choose a JPEG, PNG or WebP photo.')
    return
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    refuse(`This photo is ${sizeInMb(file.size)} MB. Choose one up to 15 MB.`)
    return
  }
  photoError.value = null
  setChoice({ kind: 'new', file })
}

function undo() {
  setChoice({ kind: 'keep' })
}
</script>

<template>
  <section class="form-card wide" aria-labelledby="photo-section">
    <h2 id="photo-section">Photo</h2>
    <div class="photo-field">
      <div class="photo-preview" :class="{ 'is-empty': preview === null }">
        <img v-if="preview !== null" class="photo" :src="preview" alt="Preview of the photo" />
        <span v-else class="no-photo">
          <svg
            width="48"
            height="48"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M3 13h18a9 7 0 0 1-18 0zM8 9c0-2 2-2 2-4M13 9c0-2 2-2 2-4" />
          </svg>
        </span>
      </div>
      <div class="photo-side">
        <p key="status" class="photo-status" role="status">{{ statusText }}</p>
        <p v-if="photoError !== null" key="error" class="field-error" id="photo-error" role="alert">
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
          <span>{{ photoError }}</span>
        </p>
        <div v-if="!uploading" key="buttons" class="photo-buttons">
          <template v-if="choice.kind === 'remove'">
            <button type="button" class="btn btn-secondary" @click="setChoice({ kind: 'keep' })">
              Keep photo
            </button>
            <button
              ref="chooseButton"
              type="button"
              class="btn btn-secondary"
              :aria-describedby="chooseDescribedBy"
              @click="fileInput?.click()"
            >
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
                <path d="M4 7h3l2-3h6l2 3h3v13H4z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
              {{ chooseLabel }}
            </button>
          </template>
          <template v-else>
            <button
              ref="chooseButton"
              type="button"
              class="btn btn-secondary"
              :aria-describedby="chooseDescribedBy"
              @click="fileInput?.click()"
            >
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
                <path d="M4 7h3l2-3h6l2 3h3v13H4z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
              {{ chooseLabel }}
            </button>
            <button
              v-if="choice.kind === 'new'"
              type="button"
              class="btn btn-text"
              @click="undo"
            >
              Undo
            </button>
            <button
              v-if="choice.kind === 'keep' && storedPhoto !== null"
              type="button"
              class="btn btn-remove"
              @click="setChoice({ kind: 'remove' })"
            >
              Remove photo
            </button>
          </template>
        </div>
        <p key="hint" class="hint" id="photo-hint">
          JPEG, PNG or WebP, up to 15 MB. Saved in a smaller size and without location data.
        </p>
      </div>
    </div>
    <input
      ref="fileInput"
      type="file"
      class="visually-hidden"
      accept="image/jpeg,image/png,image/webp"
      tabindex="-1"
      aria-hidden="true"
      @change="onFileChosen"
    />
  </section>
</template>