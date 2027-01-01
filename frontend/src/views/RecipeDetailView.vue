<script setup lang="ts">
import { computed, ref } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import Tab from 'primevue/tab'
import TabList from 'primevue/tablist'
import TabPanel from 'primevue/tabpanel'
import TabPanels from 'primevue/tabpanels'
import Tabs from 'primevue/tabs'
import Tag from 'primevue/tag'
import {
  BackendUnavailableError,
  NotFoundError,
  UnauthenticatedError,
  deleteRecipe,
  fetchRecipe,
  photoUrl,
  type RecipeDetail,
} from '../api/recipes'
import { fetchPlannedDates } from '../api/plan'
import { expiredLoginTarget } from '../auth'
import RecipePlanDialog from '../components/RecipePlanDialog.vue'
import { resetRememberedCalendarVisit } from './CalendarView.vue'
import { effortWord, sourceDomain, tileValue } from '../display'
import { toLines } from '../toLines'
import { useMinWidth } from '../useMinWidth'
import {
  dayText,
  lastPlannedOnOrBefore,
  nextPlannedAfter,
  parseWeekQuery,
  today,
} from '../week'

const confirm = useConfirm()
const toast = useToast()
const router = useRouter()
const route = useRoute()

const recipe = ref<RecipeDetail | null>(null)
const ingredients = computed(() => toLines(recipe.value?.ingredients ?? null))
const steps = computed(() => toLines(recipe.value?.steps ?? null))
const notFound = ref(false)
const backendUnavailable = ref(false)

// The photo of the recipe: the large version, or the failure state (spec).
const hasPhoto = computed(() => recipe.value?.photo != null)
const photoFailed = ref(false)

// Tabs below 1024 px, side by side from 1024 px; one part only means no tabs (design D3).
const wide = useMinWidth(1024)
const useTabs = computed(
  () => !wide.value && ingredients.value.length > 0 && steps.value.length > 0,
)
const activePart = ref(0)

const id = Number(route.params.id)

// --- The planned days of this recipe (recipe-ui spec, design D3) ---

/** All days the recipe is planned, ascending; null while loading or on failure. */
const plannedDates = ref<string[] | null>(null)
const lastPlanned = computed(() =>
  plannedDates.value === null ? null : lastPlannedOnOrBefore(plannedDates.value, today()),
)
const nextPlanned = computed(() =>
  plannedDates.value === null ? null : nextPlannedAfter(plannedDates.value, today()),
)

if (Number.isInteger(id) && id > 0) {
  fetchPlannedDates(id)
    .then((dates) => {
      // Days that cannot be loaded hide the values; the recipe stays (spec).
      plannedDates.value = Array.isArray(dates) ? dates : null
    })
    .catch(() => {
      plannedDates.value = null
    })
}

// --- The way back (design D6) ---

// The remembered position of the calendar is only "coming back from a
// recipe" while this page is the step before the calendar: leaving for any
// other page ends the way back (review R8).
onBeforeRouteLeave((to) => {
  if (to.path !== '/calendar' && !to.path.startsWith('/recipes/')) {
    resetRememberedCalendarVisit()
  }
})

/** "Calendar" to the same week when the address holds a valid one. */
const backTarget = computed(() => {
  const week = parseWeekQuery(route.query.week)
  return week === null
    ? { to: '/', label: 'All recipes' }
    : { to: { path: '/calendar', query: { week } }, label: 'Calendar' }
})

// --- Planning from the page (recipe-ui spec) ---

const planDialogVisible = ref(false)

async function onPlanned(date: string) {
  toast.add({ severity: 'success', summary: `Planned for ${dayText(date, today())}.`, life: 3000 })
  try {
    const dates = await fetchPlannedDates(id)
    if (Array.isArray(dates)) plannedDates.value = dates
  } catch {
    // The row keeps the days it had; the toast already names the planned day.
  }
}

/** Delete asks first; the safe choice "Keep recipe" has the focus (design D6). */
function askDelete() {
  const target = recipe.value
  if (target === null) return
  // Days of today and later, in the order of the answers (recipe-ui spec).
  // "today" reads lowercase inside the sentence, unlike the value "Today".
  const dayLabel = (day: string) => {
    const text = dayText(day, today())
    return text === 'Today' ? 'today' : text
  }
  const upcoming = (plannedDates.value ?? []).filter((day) => day >= today())
  let message = `“${target.name}” (no. ${target.nr}) will be deleted for good. This cannot be undone.`
  if (plannedDates.value !== null && upcoming.length > 0) {
    const first = dayLabel(upcoming[0]!)
    const days =
      upcoming.length === 1
        ? first
        : upcoming.length === 2
          ? `${first} and ${dayLabel(upcoming[1]!)}`
          : `${first}, ${dayLabel(upcoming[1]!)}`
    const extra = upcoming.length - 2
    const more = extra > 0 ? ` and ${extra} more ${extra === 1 ? 'day' : 'days'}` : ''
    message += ` It is still planned for ${days}${more}. The calendar keeps its name there, but the recipe can no longer be opened.`
  }
  confirm.require({
    header: 'Delete this recipe?',
    message,
    rejectLabel: 'Keep recipe',
    acceptLabel: 'Delete recipe',
    acceptClass: 'confirm-danger',
    defaultFocus: 'reject',
    reject: () => undefined,
    accept: async () => {
      try {
        await deleteRecipe(id)
      } catch (error) {
        if (error instanceof UnauthenticatedError) {
          // The session ended on the delete: go to the login page, do not repeat it (task 9.1).
          await router.replace(expiredLoginTarget(route))
          return
        }
        // A failed delete keeps the user here and says so (review R2).
        toast.add({ severity: 'error', summary: 'Could not delete the recipe.', life: 5000 })
        return
      }
      toast.add({ severity: 'success', summary: `“${target.name}” was deleted.`, life: 3000 })
      await router.push('/')
    },
  })
}

if (Number.isInteger(id) && id > 0) {
  fetchRecipe(id)
    .then((loaded) => {
      recipe.value = loaded
    })
    .catch((error) => {
      if (error instanceof NotFoundError) notFound.value = true
      else if (error instanceof BackendUnavailableError) backendUnavailable.value = true
      else if (error instanceof UnauthenticatedError) router.replace(expiredLoginTarget(route))
      else throw error
    })
} else {
  notFound.value = true
}
</script>

<template>
  <div v-if="backendUnavailable" class="container">
    <div class="message">
      <div class="box">
        <p>The backend is not reachable. Try again later.</p>
      </div>
    </div>
  </div>
  <div v-else-if="notFound" class="container">
    <div class="message">
      <div class="box">
        <h2>Recipe not found.</h2>
        <RouterLink class="back" to="/">All recipes</RouterLink>
      </div>
    </div>
  </div>
  <template v-else-if="recipe">
    <section class="hero">
      <div class="inner">
        <div class="hero-bar">
          <RouterLink class="back" :to="backTarget.to">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              aria-hidden="true"
            >
              <path d="M15 6l-6 6 6 6" />
            </svg>
            {{ backTarget.label }}
          </RouterLink>
          <div class="detail-actions">
            <RouterLink class="btn btn-secondary" :to="`/recipes/${recipe.id}/edit`">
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
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
              </svg>
              Edit
            </RouterLink>
            <button type="button" class="btn btn-danger-outline" @click="askDelete">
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
                <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
              </svg>
              Delete
            </button>
          </div>
        </div>
        <div class="hero-main" :class="{ 'has-photo': hasPhoto }">
          <div v-if="hasPhoto" class="hero-photo">
            <img
              v-if="!photoFailed"
              class="photo"
              :src="photoUrl(recipe, 'large')"
              :alt="`Photo of ${recipe.name}`"
              @error="photoFailed = true"
            />
            <span v-else class="no-photo failed">
              <svg
                width="40"
                height="40"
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
              Photo could not be loaded
            </span>
          </div>
          <div class="hero-text">
            <div class="top">
              <div class="title">
                <span class="badge">{{ recipe.nr }}</span>
                <h1>{{ recipe.name }}</h1>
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
                  <span class="label">Serves</span>
                  <span class="value">{{ tileValue(recipe.servings) }}</span>
                </div>
                <div class="stat">
                  <span class="label">Kids</span>
                  <span class="value">{{ tileValue(recipe.kids_favorite, (n) => `${n}/10`) }}</span>
                </div>
              </div>
            </div>
            <div
              v-if="recipe.tags.length > 0 || recipe.source_url || recipe.meal_prep"
              class="meta-row"
            >
              <div v-if="recipe.tags.length > 0 || recipe.meal_prep" class="tags">
                <span v-if="recipe.meal_prep" class="mark">
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M3 5h18v4H3zM5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4" />
                  </svg>
                  Meal prep
                </span>
                <Tag v-for="tag in recipe.tags" :key="tag" :value="tag" class="tag" />
              </div>
              <p v-if="recipe.source_url" class="source">
                <span class="source-label">Source</span>
                <a :href="recipe.source_url" target="_blank" rel="noopener noreferrer">
                  <span class="domain">{{ sourceDomain(recipe.source_url) }}</span>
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
                    <path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" />
                  </svg>
                  <span class="visually-hidden"> (opens in a new tab)</span>
                </a>
              </p>
            </div>
            <div class="plan-row">
              <dl>
                <div v-if="lastPlanned !== null">
                  <dt>Last <span>planned</span></dt>
                  <dd>{{ dayText(lastPlanned, today()) }}</dd>
                </div>
                <div v-if="nextPlanned !== null">
                  <dt>Next <span>planned</span></dt>
                  <dd>{{ dayText(nextPlanned, today()) }}</dd>
                </div>
              </dl>
              <button type="button" class="btn plan-btn" @click="planDialogVisible = true">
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
                  <path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />
                </svg>
                Plan
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
    <Tabs v-if="useTabs" v-model:value="activePart" class="recipe-tabs">
      <TabList>
        <Tab :value="0">Ingredients ({{ ingredients.length }})</Tab>
        <Tab :value="1">Steps ({{ steps.length }})</Tab>
      </TabList>
      <TabPanels>
        <TabPanel :value="0">
          <ul class="ingredients">
            <li v-for="(line, index) in ingredients" :key="index">{{ line }}</li>
          </ul>
        </TabPanel>
        <TabPanel :value="1">
          <ol class="steps">
            <li v-for="(line, index) in steps" :key="index">
              <span class="num">{{ index + 1 }}</span>{{ line }}
            </li>
          </ol>
        </TabPanel>
      </TabPanels>
    </Tabs>
    <main v-else class="parts">
      <section v-if="ingredients.length > 0" class="panel">
        <h2>Ingredients</h2>
        <ul class="ingredients">
          <li v-for="(line, index) in ingredients" :key="index">{{ line }}</li>
        </ul>
      </section>
      <section v-if="steps.length > 0" class="panel">
        <h2>Steps</h2>
        <ol class="steps">
          <li v-for="(line, index) in steps" :key="index">
            <span class="num">{{ index + 1 }}</span>{{ line }}
          </li>
        </ol>
      </section>
    </main>
    <RecipePlanDialog
      :visible="planDialogVisible"
      :recipe-id="recipe.id"
      :recipe-name="recipe.name"
      :planned-dates="plannedDates ?? []"
      @update:visible="planDialogVisible = $event"
      @planned="onPlanned"
      @unauthenticated="router.replace(expiredLoginTarget(route))"
    />
  </template>
</template>