<script setup lang="ts">
/**
 * The date dialog of a recipe (recipe-ui spec, design D9): a month view in
 * which the user chooses a day, also a past one. The days that already have
 * this recipe carry a dot; the dialog opens on the first day from today on
 * without this recipe and names the recipes already planned on the chosen
 * day. Planning closes the dialog; a failure keeps it open with the day.
 */
import { computed, nextTick, ref, watch } from 'vue'
import Dialog from 'primevue/dialog'
import DatePicker from 'primevue/datepicker'
import { addPlanEntry, fetchPlan, UnauthenticatedError, type PlannedRecipeEntry } from '../api/plan'
import { dayMonth, dayText, firstFreeDayOnOrAfter, today } from '../week'

const props = defineProps<{
  visible: boolean
  recipeId: number
  recipeName: string
  /** The days this recipe is planned for, ascending. */
  plannedDates: string[]
}>()

const emit = defineEmits<{
  'update:visible': [visible: boolean]
  /** The recipe was planned for `date`; the parent tells and updates. */
  planned: [date: string]
  /** The session ended; the parent leads to the login page. */
  unauthenticated: []
}>()

const pad = (value: number) => String(value).padStart(2, '0')

function toDate(day: string): Date {
  const [year, month, dayOfMonth] = day.split('-').map(Number)
  return new Date(year!, month! - 1, dayOfMonth!)
}

function toDay(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// --- The chosen day ---

const busy = ref(false)
const failure = ref('')

const chosen = ref(toDay(new Date()))
const chosenDate = ref<Date>(toDate(chosen.value))

watch(chosenDate, (date) => {
  if (date instanceof Date) {
    chosen.value = toDay(date)
    // Choosing another day clears an earlier failure (review R5).
    failure.value = ''
  }
})

watch(
  () => props.visible,
  (visible) => {
    if (!visible) return
    failure.value = ''
    // The dialog opens on the first day from today on without this recipe
    // (scenario "Suggested day"), so nobody plans a recipe twice.
    const suggested = firstFreeDayOnOrAfter(today(), props.plannedDates)
    chosen.value = suggested
    chosenDate.value = toDate(suggested)
  },
  { immediate: true },
)

// The keyboard starts on the chosen day (task 10.1). The dialog renders its
// content a tick later, so the focus follows the calendar when it appears.
const calendarWrap = ref<HTMLElement | null>(null)
watch(calendarWrap, (element) => {
  if (element === null || !props.visible) return
  nextTick(() => {
    const selected = document.querySelector<HTMLElement>('.plan-dialog .p-datepicker-day-selected')
    if (selected === null) return
    // The day cells of the inline DatePicker are not focusable, so the chosen
    // day becomes the starting point of the keyboard (README "Keyboard"). The
    // dialog's focus trap prefers [autofocus] elements, so it keeps the day.
    selected.setAttribute('tabindex', '0')
    selected.setAttribute('autofocus', '')
    selected.focus()
  })
})

// --- The recipes of the chosen day ---

const dayEntries = ref<PlannedRecipeEntry[] | null>(null)
let daySequence = 0

watch(
  [() => props.visible, chosen],
  async ([visible]) => {
    if (!visible) return
    const sequence = ++daySequence
    dayEntries.value = null
    try {
      const list = await fetchPlan(chosen.value, chosen.value)
      if (sequence === daySequence) dayEntries.value = list
    } catch {
      // A day that cannot be loaded simply names no recipes; planning stays possible.
    }
  },
  { immediate: true },
)

const thisRecipeOnDay = computed(() => (dayEntries.value ?? []).some((entry) => entry.recipe_id === props.recipeId))

const dayInfoText = computed(() => {
  if (dayEntries.value === null) return ''
  if (thisRecipeOnDay.value) return 'this recipe is already planned.'
  const names = (dayEntries.value ?? [])
    .filter((entry) => entry.recipe_id !== props.recipeId)
    .map((entry) => entry.name)
  if (names.length === 0) return ''
  if (names.length === 1) return `${names[0]} is planned too.`
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)} are planned too.`
})

function isPlannedDate(slot: { day: number; month: number; year: number }): boolean {
  const key = `${slot.year}-${pad(slot.month + 1)}-${pad(slot.day)}`
  return props.plannedDates.includes(key)
}

// --- Planning ---

async function plan() {
  if (busy.value || thisRecipeOnDay.value) return
  busy.value = true
  try {
    await addPlanEntry(chosen.value, props.recipeId)
    emit('planned', chosen.value)
    emit('update:visible', false)
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      emit('update:visible', false)
      emit('unauthenticated')
      return
    }
    // The dialog stays open with the chosen day and says so (spec).
    failure.value = 'Could not plan the recipe.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Dialog
    :visible="props.visible"
    modal
    :pt="{ root: { class: 'plan-dialog', 'aria-label': `Plan “${props.recipeName}”` } }"
    @update:visible="emit('update:visible', $event)"
  >
    <template #header>
      <h2>Plan “{{ props.recipeName }}”</h2>
    </template>

    <div ref="calendarWrap" class="plan-calendar">
      <DatePicker v-model="chosenDate" inline>
        <template #date="slot">
          <span class="day-number">{{ slot.date.day }}</span>
          <span v-if="isPlannedDate(slot.date)" class="dot" aria-hidden="true"></span>
          <span v-if="isPlannedDate(slot.date)" class="visually-hidden">, already planned</span>
        </template>
      </DatePicker>
    </div>

    <p v-if="dayInfoText" class="day-info" role="status">
      <strong>{{ dayText(chosen, today()) }}:</strong> {{ dayInfoText }}
    </p>
    <!-- The failure has its own element, so a day with another recipe still
         shows it (review R5, mockup state 11). -->
    <p v-if="failure" class="day-info plan-error" role="alert">
      <strong>{{ failure }}</strong>
    </p>

    <div class="buttons">
      <button type="button" class="btn btn-secondary" @click="emit('update:visible', false)">Cancel</button>
      <button type="button" class="btn" :disabled="busy || thisRecipeOnDay" @click="plan">
        Plan for {{ dayMonth(chosen) }}
      </button>
    </div>
  </Dialog>
</template>