<script setup lang="ts">
import { computed, onUnmounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import {
  BackendUnavailableError,
  UnauthenticatedError,
  fetchRecipes,
  fetchTags,
  photoUrl,
  type RecipeListItem,
  type RecipeListParams,
  type TagUse,
} from '../api/recipes'
import FilterPanel from '../components/FilterPanel.vue'
import { expiredLoginTarget } from '../auth'
import { activeCount, chipLabel, parseQuery, toApiParams, toQuery, type Filters } from '../recipeFilter'
import { effortWord, tileValue } from '../display'

const route = useRoute()
const router = useRouter()

// The address is the source of truth (design D6); invalid values are dropped.
const filters = computed(() => parseQuery(route.query))

const items = ref<RecipeListItem[] | null>(null)
const total = ref(0)
const loading = ref(false)
const backendUnavailable = ref(false)
const panelVisible = ref(false)
const tagList = ref<TagUse[]>([])

const searchText = ref(filters.value.q)

// The photo area only exists when at least one listed recipe has a photo (U4):
// below 640 px the CSS hides the empty banners anyway, so the list stays short.
const anyPhoto = computed(() => (items.value ?? []).some((recipe) => Boolean(recipe.photo)))
// Recipes whose photo image failed to load show the placeholder instead (spec).
const failedPhotos = reactive(new Set<number>())

const active = computed(() => activeCount(filters.value))
const filterActive = computed(() => active.value > 0 || filters.value.q !== '')

const countText = computed(() => {
  if (loading.value) return 'Searching …'
  if (filterActive.value) return `${items.value?.length ?? 0} of ${total.value} recipes`
  return `${total.value} recipes`
})

interface Chip {
  key: string
  label: string
  clear: () => void
}

const chips = computed<Chip[]>(() => {
  const current = filters.value
  const list: Chip[] = []
  for (const tag of current.tags) {
    list.push({
      key: `tag:${tag}`,
      label: tag,
      clear: () => applyFilters({ ...current, tags: current.tags.filter((t) => t !== tag) }),
    })
  }
  if (current.mealPrep) {
    list.push({
      key: 'meal_prep',
      label: 'Meal prep',
      clear: () => applyFilters({ ...current, mealPrep: false }),
    })
  }
  for (const field of ['time', 'effort', 'kids'] as const) {
    const range = current[field]
    if (range === null) continue
    list.push({
      key: field,
      label: chipLabel(field, range),
      clear: () => applyFilters({ ...current, [field]: null }),
    })
  }
  return list
})

function replaceFilters(next: Filters) {
  return router.replace({ query: toQuery(next) })
}

// A filter change that lands while a search is pending keeps the typed text
// and applies both (R2); the pending search is then applied, so the timer is cancelled.
function applyFilters(next: Filters) {
  if (pendingSearch !== null) {
    clearTimeout(searchTimer)
    searchTimer = undefined
    next = { ...next, q: pendingSearch }
    pendingSearch = null
  }
  return replaceFilters(next)
}

function clearFilters() {
  return applyFilters({
    ...filters.value,
    tags: [],
    time: null,
    effort: null,
    kids: null,
    mealPrep: false,
  })
}

// --- Search: the list is requested 300 ms after the last keystroke (design D7) ---

let searchTimer: ReturnType<typeof setTimeout> | undefined
// The text typed but not committed yet; it survives filter changes (R2).
let pendingSearch: string | null = null

function setSearch(q: string) {
  return replaceFilters({ ...filters.value, q })
}

function commitPendingSearch() {
  searchTimer = undefined
  if (pendingSearch === null) return
  const q = pendingSearch
  pendingSearch = null
  setSearch(q)
}

function onSearchInput() {
  clearTimeout(searchTimer)
  pendingSearch = searchText.value
  searchTimer = setTimeout(commitPendingSearch, 300)
}

function clearSearch() {
  clearTimeout(searchTimer)
  searchTimer = undefined
  pendingSearch = null
  searchText.value = ''
  setSearch('')
}

function clearSearchAndFilters() {
  clearTimeout(searchTimer)
  searchTimer = undefined
  pendingSearch = null
  return router.replace({ query: {} })
}

// Leaving the overview ends the search gesture: no timer may change the address after (R1).
onUnmounted(() => {
  clearTimeout(searchTimer)
  searchTimer = undefined
})

// --- Requests: the latest one wins (design D7) ---

let controller: AbortController | null = null
let sequence = 0

async function load() {
  const seq = ++sequence
  controller?.abort()
  controller = new AbortController()
  loading.value = true
  backendUnavailable.value = false
  try {
    const list = await fetchRecipes(
      toApiParams(filters.value) as RecipeListParams,
      controller.signal,
    )
    if (seq !== sequence) return // a newer request started; a late answer never replaces it
    items.value = list.items
    total.value = list.total
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') return
    if (error instanceof BackendUnavailableError) {
      if (seq === sequence) backendUnavailable.value = true
    } else if (error instanceof UnauthenticatedError) {
      // The session ended while reading: the login page with the notice (task 9.1).
      await router.replace(expiredLoginTarget(route))
    } else throw error
  } finally {
    if (seq === sequence) loading.value = false
  }
}

// The tag list is loaded once when the overview opens (design D9); a failure
// only means no suggestions.
fetchTags().then(
  (tags) => {
    tagList.value = tags
  },
  () => undefined,
)

// React to the address, keyed by its content so an identical replace does not
// start a new request.
watch(
  () => JSON.stringify(filters.value),
  () => {
    searchText.value = filters.value.q
    load()
  },
  { immediate: true },
)

function onFilterChange(next: Filters) {
  return applyFilters(next)
}
</script>

<template>
  <main class="container">
    <div class="page-title">
      <h1>Recipes</h1>
      <RouterLink class="btn" to="/recipes/new">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.4"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
        New recipe
      </RouterLink>
    </div>

    <div v-if="backendUnavailable" class="message">
      <div class="box">
        <h2>Recipes could not be loaded</h2>
        <p>The backend is not reachable. Try again later.</p>
        <Button label="Try again" @click="load" />
      </div>
    </div>

    <div v-else-if="items !== null && total === 0" class="message">
      <div class="box">
        <h2>No recipes yet</h2>
        <p>Add your first recipe to see it here.</p>
        <RouterLink class="btn" to="/recipes/new">New recipe</RouterLink>
      </div>
    </div>

    <template v-else>
      <div v-if="items !== null" class="toolbar" role="search">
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
            type="search"
            v-model="searchText"
            placeholder="Search recipes"
            aria-label="Search recipes by name"
            @input="onSearchInput"
          />
          <button
            v-if="searchText !== ''"
            class="clear"
            type="button"
            aria-label="Clear search"
            @click="clearSearch"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.6"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <button
          class="btn btn-secondary filter-btn"
          type="button"
          :aria-label="active > 0 ? `Filters, ${active} active` : 'Filters'"
          aria-haspopup="dialog"
          @click="panelVisible = true"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
            <circle cx="16" cy="6" r="2" />
            <circle cx="10" cy="12" r="2" />
            <circle cx="18" cy="18" r="2" />
          </svg>
          Filters<span v-if="active > 0" class="count" aria-hidden="true">{{ active }}</span>
        </button>
      </div>

      <div v-if="chips.length > 0" class="active-filters" aria-label="Active filters">
        <span v-for="chip in chips" :key="chip.key" class="chip">
          {{ chip.label }}
          <button type="button" :aria-label="`Remove filter ${chip.label}`" @click="chip.clear">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.6"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </span>
        <button class="link-btn" type="button" @click="clearFilters">Clear all</button>
      </div>

      <p class="result-count" role="status">{{ countText }}</p>

      <div
        v-if="items !== null && items.length === 0 && total > 0"
        class="message"
      >
        <div class="box">
          <h2>No recipes match</h2>
          <p>Try fewer filters or another search word.</p>
          <Button label="Clear search and filters" @click="clearSearchAndFilters" />
        </div>
      </div>

      <ul v-else-if="items !== null" class="cards" :class="{ busy: loading }">
        <li v-for="recipe in items" :key="recipe.id">
          <RouterLink
            class="card"
            :class="{ 'banner-card': anyPhoto }"
            :to="`/recipes/${recipe.id}`"
          >
            <div v-if="anyPhoto" class="banner" :class="{ 'is-empty': !recipe.photo }">
              <img
                v-if="recipe.photo && !failedPhotos.has(recipe.id)"
                class="photo"
                :src="photoUrl(recipe, 'small')"
                alt=""
                loading="lazy"
                @error="failedPhotos.add(recipe.id)"
              />
              <span v-else class="no-photo">
                <svg
                  width="32"
                  height="32"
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
            <div class="head">
              <span class="badge">{{ recipe.nr }}</span>
              <span class="name">{{ recipe.name }}</span>
            </div>
            <div class="stats">
              <div class="stat">
                <span class="label">Time</span>
                <span class="value">{{ tileValue(recipe.time_minutes, (n) => `${n} min`) }}</span>
              </div>
              <div class="stat">
                <span class="label">Effort</span>
                <span class="value">{{ effortWord(recipe.effort) }}</span>
              </div>
              <div class="stat">
                <span class="label">Kids</span>
                <span class="value">{{ tileValue(recipe.kids_favorite, (n) => `${n}/10`) }}</span>
              </div>
            </div>
            <div v-if="recipe.tags.length > 0" class="tags">
              <Tag v-for="tag in recipe.tags" :key="tag" :value="tag" class="tag" />
            </div>
          </RouterLink>
        </li>
      </ul>
    </template>

    <FilterPanel
      v-model:visible="panelVisible"
      :filters="filters"
      :tags="tagList"
      :result-count="items?.length ?? 0"
      @change="onFilterChange"
    />
  </main>
</template>