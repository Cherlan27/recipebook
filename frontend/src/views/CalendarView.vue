<script lang="ts">
/**
 * Module scope, so the memory survives the re-created view (design D6): when
 * the calendar leaves for a recipe it remembers week and scroll position, and
 * the next time the same week is shown, it restores that position instead of
 * scrolling to today.
 */
let rememberedVisit: { monday: string; scrollY: number } | null = null

/** Remembers week and scroll position before a recipe is opened. */
export function rememberCalendarVisit(monday: string, scrollY: number): void {
  rememberedVisit = { monday, scrollY }
}

/** The remembered scroll position of this week, once (design D6). */
export function takeRememberedCalendarVisit(monday: string): number | null {
  if (rememberedVisit !== null && rememberedVisit.monday === monday) {
    const { scrollY } = rememberedVisit
    rememberedVisit = null
    return scrollY
  }
  return null
}

/** Drops the memory; the tests use it so visits never leak between them. */
export function resetRememberedCalendarVisit(): void {
  rememberedVisit = null
}

/**
 * Counts plan changes made by a view that is already gone (review R16):
 * "Undo" or "Try again" of its toast changes the plan, and the calendar
 * shown now reloads its week. Every mounted view watches the count.
 */
const planVersion = ref(0)

/** Notes a plan change of a gone view; the open calendar reloads. */
export function notePlanChange(): void {
  planVersion.value += 1
}
</script>

<script setup lang="ts">
/**
 * The week calendar (calendar-ui spec, design D5–D8). The week is in the
 * address (`/calendar?week=YYYY-MM-DD`); any date means its week, an invalid
 * value the current week. Paging uses replace, so the browser back button
 * leaves the calendar. The latest request wins, as in the overview.
 */
import type { ToastMessageOptions } from 'primevue/toast'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import RecipePickerDialog from '../components/RecipePickerDialog.vue'
import {
  UnauthenticatedError,
  addPlanEntry,
  fetchPlan,
  removePlanEntry,
  type PlannedRecipeEntry,
} from '../api/plan'
import { isAbortError } from '../api/client'
import type { RecipeListItem } from '../api/recipes'
import { expiredLoginTarget } from '../auth'
import {
  dayMonth,
  dayText,
  daysOfWeek,
  mondayOf,
  parseWeekQuery,
  rangeText,
  shiftWeeks,
  today,
  weekdayLong,
  weekdayShort,
} from '../week'

const route = useRoute()
const router = useRouter()
const confirm = useConfirm()
const toast = useToast()

/**
 * A toast with an action button (design D7): sent without `life`, the message
 * component in `<Toast>` owns the ten second timer. PrimeVue does not know the
 * `action` field; the message component reads it.
 */
function addActionToast(
  severity: 'success' | 'error',
  summary: string,
  action: { label: string; callback: () => void },
) {
  toast.add({ severity, summary, action } as ToastMessageOptions)
}

/** The day in a toast, with "today" in lowercase as in the delete dialog. */
function dayInToast(day: string): string {
  const text = dayText(day, todayValue.value)
  return text === 'Today' ? 'today' : text
}

/** The local date of the device; it updates when the page becomes visible. */
const todayValue = ref(today())

const monday = computed(() => parseWeekQuery(route.query.week) ?? mondayOf(todayValue.value))
const days = computed(() => daysOfWeek(monday.value))
const rangeLabel = computed(() => rangeText(days.value))

const entries = ref<PlannedRecipeEntry[] | null>(null)
/** The week the entries belong to; another week shows the loading state. */
const shownWeek = ref<string | null>(null)
const loading = ref(false)
const loadError = ref(false)
const announcement = ref('')

/** The loaded entries of the shown week; false while a week has no data yet. */
const weekReady = computed(() => entries.value !== null && shownWeek.value === monday.value)

function entriesFor(day: string): PlannedRecipeEntry[] {
  if (!weekReady.value) return []
  return (entries.value ?? []).filter((entry) => entry.date === day)
}

// --- Loading: the latest request wins (design D5) ---

let controller: AbortController | null = null
let sequence = 0
let forceScrollToday = false
// The weeks this view has positioned already: the page is positioned once
// when a week opens and on "Today", and reloads keep the position (review R1).
const positionedWeeks = new Set<string>()
// Whether this view has placed itself once; later placements never use the
// remembered position, paging must not jump back (review R17).
let placedOnce = false
// Set when the session ended: the redirect changes the route, and no later
// request may follow it (the view is on its way out). Also set when the view
// is gone, so an unmounted view neither loads, scrolls nor redirects (R8).
let leaving = false

async function load() {
  if (leaving) return
  const seq = ++sequence
  controller?.abort()
  controller = new AbortController()
  loading.value = true
  loadError.value = false
  let loaded = false
  try {
    const list = await fetchPlan(days.value[0]!, days.value[6]!, controller.signal)
    if (seq !== sequence) return // a newer week is shown; a late answer never replaces it
    entries.value = list
    shownWeek.value = days.value[0]!
    loaded = true
  } catch (error) {
    if (isAbortError(error)) return
    if (error instanceof UnauthenticatedError) {
      if (leaving) return
      // The session ended: the login page, and back to the same week (D5).
      leaving = true
      await router.replace(expiredLoginTarget(route))
      return
    }
    // Any other failure (backend unreachable, unexpected answer) shows the
    // hint with "Try again"; a rejected load must never run unhandled.
    if (seq === sequence) loadError.value = true
  } finally {
    if (seq === sequence) loading.value = false
  }
  if (!loaded) return
  // Positioning the page is not part of the load (review R13): its errors
  // are logged, never shown as an unreachable backend.
  try {
    await afterLoad()
  } catch (error) {
    console.error('The calendar could not place itself after loading:', error)
  }
}

watch(monday, load, { immediate: true })

// The plan is shared: a visible page loads the week and today again (U12).
function onVisibilityChange() {
  if (document.visibilityState !== 'visible') return
  todayValue.value = today()
  load()
}

onMounted(() => document.addEventListener('visibilitychange', onVisibilityChange))
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onVisibilityChange)
  // Requests and the placement end with the view (review R8); "Undo" in a
  // toast still works, it only adds the recipe again.
  leaving = true
  controller?.abort()
})

// --- Paging and the way back (design D5, D6) ---

function shiftWeek(weeks: number) {
  return router.replace({ query: { week: shiftWeeks(monday.value, weeks) } })
}

async function goToToday() {
  todayValue.value = today()
  forceScrollToday = true
  const current = mondayOf(todayValue.value)
  if (monday.value !== current) {
    await router.replace({ query: { week: current } })
    // The week change loads the week; afterLoad honours the flag.
  } else {
    await nextTick()
    scrollToToday()
    forceScrollToday = false
  }
}

const addButtons: Record<string, HTMLElement | null> = {}
function setAddButton(day: string, element: unknown) {
  addButtons[day] = element instanceof HTMLElement ? element : null
}

function scrollToToday() {
  const element = addButtons[todayValue.value]?.closest('.day')
  if (element === null || element === undefined) return
  if (typeof element.scrollIntoView !== 'function') return
  if (element.getBoundingClientRect().bottom > window.innerHeight) {
    element.scrollIntoView({ block: 'start' })
  }
}

/** Where the page goes after a week is loaded (design D6, review R1).
 *  The page is positioned once when a week opens and on "Today"; a reload
 *  of the same week keeps the position. */
async function afterLoad() {
  if (leaving) return
  await nextTick()
  if (leaving) return
  const week = monday.value
  if (forceScrollToday) {
    forceScrollToday = false
    placedOnce = true // the "Today" path counts as a placement (review R17)
    positionedWeeks.add(week)
    scrollToToday()
    return
  }
  if (positionedWeeks.has(week)) return // a reload keeps the position
  positionedWeeks.add(week)
  // The remembered position belongs to the first placement of a view or is
  // dropped; paging must never use it (review R17).
  if (!placedOnce) {
    placedOnce = true
    const restored = takeRememberedCalendarVisit(week)
    if (restored !== null) {
      window.scrollTo(0, restored)
      return
    }
    // A week that is not the remembered one is no way back (review R17).
    resetRememberedCalendarVisit()
  }
  // The current week always reaches today on its first load, also when the
  // user pages to it later (review R17).
  if (week === mondayOf(todayValue.value)) scrollToToday()
}

// A change of a view that is gone (review R16): the calendar shown now
// shows it, so "Undo" puts the recipe back on the day. The watcher is
// dropped with the view, so a gone view loads, scrolls or redirects nothing.
watch(planVersion, () => {
  void load()
})

function onRecipeLinkClick() {
  rememberCalendarVisit(monday.value, window.scrollY)
}

// Leaving for anything that is not a recipe ends the way back (design D6).
onBeforeRouteLeave((to) => {
  if (!to.path.startsWith('/recipes/')) resetRememberedCalendarVisit()
})

// --- Adding (design D9) ---

const pickerVisible = ref(false)
const pickerDate = ref(days.value[0]!)

const plannedRecipeIds = computed(() =>
  entriesFor(pickerDate.value)
    .filter((entry) => entry.recipe_id !== null)
    .map((entry) => entry.recipe_id as number),
)

function openPicker(day: string) {
  pickerDate.value = day
  pickerVisible.value = true
}

// The session ended in the picker: the login page, and back to this week.
function onPickerUnauthenticated() {
  leaving = true
  void router.replace(expiredLoginTarget(route))
}

async function onRecipeChosen(recipe: RecipeListItem) {
  pickerVisible.value = false
  await addPlanToDay(pickerDate.value, recipe)
}

async function addPlanToDay(day: string, recipe: RecipeListItem) {
  try {
    await addPlanEntry(day, recipe.id)
    announcement.value = `“${recipe.name}” planned for ${weekdayShort(day)} ${dayMonth(day)}.`
    // Review R16: a gone view lets the calendar shown now reload.
    if (leaving) notePlanChange()
    else await load()
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      if (leaving) return
      leaving = true
      await router.replace(expiredLoginTarget(route))
      return
    }
    addActionToast('error', `Could not add “${recipe.name}”.`, {
      label: 'Try again',
      callback: () => addPlanToDay(day, recipe),
    })
  }
}

// The keyboard returns to "Add" of the day when the picker closes.
// preventScroll keeps the page where the user works (review R1).
watch(pickerVisible, (visible) => {
  if (!visible) addButtons[pickerDate.value]?.focus({ preventScroll: true })
})

// --- Removing (design D8) ---

function removeEntry(entry: PlannedRecipeEntry) {
  if (entry.recipe_id === null) {
    askRemoveGone(entry)
    return
  }
  void doRemove(entry)
}

async function doRemove(entry: PlannedRecipeEntry) {
  const day = entry.date
  // The entry disappears at once (design D8, review R7): take it out before
  // the request and abort a week request in flight, so its older answer
  // cannot bring the entry back. Review R15: the abort voids that request,
  // so the shown week loads again after the removal.
  const voidedRunningRequest = loading.value
  controller?.abort()
  entries.value = (entries.value ?? []).filter((item) => item.id !== entry.id)
  try {
    await removePlanEntry(entry.id)
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      if (leaving) return
      leaving = true
      await router.replace(expiredLoginTarget(route))
      return
    }
    // The week shows the stored state of the server again, and the toast
    // offers the retry.
    addActionToast('error', `Could not remove “${entry.name}” from ${dayInToast(day)}.`, {
      label: 'Try again',
      callback: () => doRemove(entry),
    })
    await load()
    return
  }
  // A 404 already counts as removed (design D8): the entry is gone.
  addButtons[day]?.focus({ preventScroll: true })
  // Review R15: the abort voided a week request, or the shown week has no
  // data: it loads again. Review R16: a gone view lets the calendar shown
  // now reload, so its toast works on that calendar.
  const weekNeedsReload = voidedRunningRequest || !weekReady.value
  if (entry.recipe_id === null) {
    // A deleted recipe cannot come back: no undo.
    if (leaving) notePlanChange()
    else if (weekNeedsReload) await load()
    return
  }
  addActionToast('success', `“${entry.name}” removed from ${dayInToast(day)}.`, {
    label: 'Undo',
    callback: () => undoRemove(entry),
  })
  if (leaving) notePlanChange()
  else if (weekNeedsReload) await load()
}

async function undoRemove(entry: PlannedRecipeEntry) {
  const day = entry.date
  try {
    await addPlanEntry(day, entry.recipe_id as number)
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      if (leaving) return
      leaving = true
      await router.replace(expiredLoginTarget(route))
      return
    }
    addActionToast('error', `Could not add “${entry.name}” to ${dayInToast(day)} again.`, {
      label: 'Try again',
      callback: () => undoRemove(entry),
    })
    return
  }
  // The calendar that is open now shows the recipe again, also when this
  // view is gone and another one was created in between (review R16).
  if (leaving) notePlanChange()
  else await load()
  addButtons[day]?.focus({ preventScroll: true })
}

/** An entry of a deleted recipe cannot come back; removing asks first. */
function askRemoveGone(entry: PlannedRecipeEntry) {
  confirm.require({
    header: 'Remove this entry?',
    message: `“${entry.name}” is planned for ${dayText(entry.date, todayValue.value)}. The recipe no longer exists, so this cannot be undone.`,
    rejectLabel: 'Keep',
    acceptLabel: 'Remove',
    acceptClass: 'confirm-danger',
    defaultFocus: 'reject',
    reject: () => undefined,
    accept: () => doRemove(entry),
  })
}
</script>

<template>
  <main class="container">
    <div class="page-title">
      <h1>Calendar</h1>
    </div>

    <div class="week-bar">
      <button class="icon-btn" type="button" aria-label="Previous week" @click="shiftWeek(-1)">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M15 6l-6 6 6 6" />
        </svg>
      </button>
      <h2 aria-live="polite">{{ rangeLabel }}</h2>
      <button class="icon-btn" type="button" aria-label="Next week" @click="shiftWeek(1)">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M9 6l6 6-6 6" />
        </svg>
      </button>
      <button class="btn btn-secondary today-btn" type="button" @click="goToToday">Today</button>
    </div>

    <div v-if="loadError" class="message">
      <div class="box">
        <h2>Calendar could not be loaded</h2>
        <p>The backend is not reachable. Try again later.</p>
        <Button label="Try again" @click="load" />
      </div>
    </div>

    <!-- While the shown week has no data yet, every day carries a skeleton
         and the week is busy (mockup states.html, review R3). -->
    <ol v-else class="week" :aria-busy="!weekReady">
      <li
        v-for="day in days"
        :key="day"
        class="day"
        :class="{ today: day === todayValue }"
        :aria-current="day === todayValue ? 'date' : undefined"
      >
        <div class="day-head">
          <div class="label">
            <h3>{{ weekdayShort(day) }} <span class="date">{{ dayMonth(day) }}</span></h3>
            <span v-if="day === todayValue" class="today-mark">Today</span>
          </div>
          <button
            type="button"
            class="add"
            :ref="(element) => setAddButton(day, element)"
            :disabled="loading"
            :aria-label="`Add recipe on ${weekdayLong(day)} ${dayMonth(day)}`"
            @click="openPicker(day)"
          >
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
            Add
          </button>
        </div>
        <div v-if="!weekReady" class="skeleton"></div>
        <ul v-else class="meals">
          <li
            v-for="entry in entriesFor(day)"
            :key="entry.id"
            class="meal"
            :class="{ gone: entry.recipe_id === null }"
          >
            <RouterLink
              v-if="entry.recipe_id !== null"
              class="open"
              :to="{ path: `/recipes/${entry.recipe_id}`, query: { week: monday } }"
              @click="onRecipeLinkClick"
            >
              <span class="name">{{ entry.name }}</span>
              <span class="time" v-if="entry.time_minutes !== null">{{ entry.time_minutes }} min</span>
              <span class="time" v-else>–</span>
            </RouterLink>
            <span v-else class="open">
              <span class="name">{{ entry.name }}</span>
              <span class="time">Recipe deleted</span>
            </span>
            <button
              type="button"
              class="remove"
              :aria-label="`Remove ${entry.name} from ${weekdayLong(day)} ${dayMonth(day)}`"
              @click="removeEntry(entry)"
            >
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
          </li>
        </ul>
      </li>
    </ol>

    <!-- The new entry is the message on the calendar; screen readers hear it (U7). -->
    <p v-if="announcement" class="visually-hidden" role="status">{{ announcement }}</p>

    <RecipePickerDialog
      v-model:visible="pickerVisible"
      :date="pickerDate"
      :planned-recipe-ids="plannedRecipeIds"
      @added="onRecipeChosen"
      @unauthenticated="onPickerUnauthenticated"
    />
  </main>
</template>