<script setup lang="ts">
/**
 * The picker that adds a recipe to a day (task 7.4, design D9).
 *
 * A PrimeVue dialog: full screen on the phone, a dialog from 640 px. The
 * search follows the rules of the overview (the same API and the 300 ms
 * delay), the list is sorted by name, and the recipes the day already holds
 * are shown as "Already planned" and cannot be chosen. Loading, load error,
 * no match and an empty book each have their own state.
 */
import { ref, watch } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import { fetchRecipes, type RecipeListItem } from '../api/recipes'
import { isAbortError, UnauthenticatedError } from '../api/client'
import { dayMonth, dayMonthLong, weekdayLong, weekdayShort } from '../week'
import { effortWord, tileValue } from '../display'

const props = defineProps<{
  visible: boolean
  /** The day the recipes are added to, `YYYY-MM-DD`. */
  date: string
  /** The recipe ids the day already holds. */
  plannedRecipeIds: number[]
}>()

const emit = defineEmits<{
  'update:visible': [visible: boolean]
  added: [recipe: RecipeListItem]
  /** The session ended; the parent leads to the login page (review R2). */
  unauthenticated: []
}>()

const searchInput = ref<HTMLInputElement | null>(null)
const search = ref('')
const results = ref<RecipeListItem[] | null>(null)
const loading = ref(false)
const loadError = ref(false)

// The latest request wins, as in the overview (design D7).
let controller: AbortController | null = null
let sequence = 0
let timer: ReturnType<typeof setTimeout> | undefined

async function load() {
  const seq = ++sequence
  controller?.abort()
  controller = new AbortController()
  loading.value = true
  loadError.value = false
  try {
    const list = await fetchRecipes({ q: search.value }, controller.signal)
    if (seq !== sequence) return
    results.value = [...list.items].sort((a, b) => a.name.localeCompare(b.name))
  } catch (error) {
    if (isAbortError(error)) return
    if (error instanceof UnauthenticatedError) {
      // The session ended: the parent shows the login page (review R2).
      if (seq === sequence) emit('unauthenticated')
      return
    }
    // Every other failure shows the load error with "Try again" (review R2).
    if (seq === sequence) loadError.value = true
  } finally {
    if (seq === sequence) loading.value = false
  }
}

/** The search runs 300 ms after the last keystroke, as in the overview. */
function onSearchInput() {
  clearTimeout(timer)
  timer = setTimeout(load, 300)
}

function isPlanned(recipe: RecipeListItem): boolean {
  return props.plannedRecipeIds.includes(recipe.id)
}

function pickMeta(recipe: RecipeListItem): string {
  const time = tileValue(recipe.time_minutes, (n) => `${n} min`)
  const kids = tileValue(recipe.kids_favorite, (n) => `${n}/10`)
  return `${time} · ${effortWord(recipe.effort)} · Kids ${kids}`
}

watch(
  () => props.visible,
  (visible) => {
    if (!visible) return
    search.value = ''
    load()
  },
  { immediate: true },
)

// The dialog renders its content a tick later, so the keyboard focus starts
// in the search field when the field appears (UX review, "Keyboard").
watch(searchInput, (input) => {
  if (input !== null && props.visible) input.focus()
})
</script>

<template>
  <!-- No PrimeVue header: the picker brings its own, with one close button
       (mockup add.html, review R6). -->
  <Dialog
    :visible="props.visible"
    modal
    :show-header="false"
    :pt="{ root: { class: 'picker-back', 'aria-label': `Add recipe on ${weekdayLong(date)} ${dayMonthLong(date)}` } }"
    @update:visible="emit('update:visible', $event)"
  >
    <div class="picker">
      <header>
        <h2>Add to {{ weekdayShort(date) }} {{ dayMonth(date) }}</h2>
        <button class="icon-btn" type="button" aria-label="Close" @click="emit('update:visible', false)">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.4"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </header>
      <div class="search">
        <svg
          class="lens"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-4-4" />
        </svg>
        <input
          ref="searchInput"
          type="search"
          v-model="search"
          placeholder="Search recipes"
          aria-label="Search recipes by name"
          @input="onSearchInput"
        />
      </div>
      <div v-if="loadError" class="none">
        <p>Recipes could not be loaded.</p>
        <Button label="Try again" @click="load" />
      </div>
      <div v-else-if="loading && results === null" class="picks" aria-busy="true">
        <div class="skeleton"></div>
        <div class="skeleton"></div>
        <div class="skeleton"></div>
        <div class="skeleton"></div>
      </div>
      <ul v-else-if="results !== null && results.length > 0" class="picks">
        <li v-for="recipe in results" :key="recipe.id">
          <button
            class="pick"
            type="button"
            :disabled="isPlanned(recipe)"
            @click="emit('added', recipe)"
          >
            {{ recipe.name }}
            <small v-if="isPlanned(recipe)">Already planned</small>
            <small v-else>{{ pickMeta(recipe) }}</small>
          </button>
        </li>
      </ul>
      <p v-else-if="search !== ''" class="none" role="status">No recipe matches “{{ search }}”.</p>
      <div v-else class="none">
        <p>There are no recipes yet. Create one first, then plan it here.</p>
        <RouterLink class="btn" to="/recipes/new">New recipe</RouterLink>
      </div>
    </div>
  </Dialog>
</template>