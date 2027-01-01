<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch, type Ref } from 'vue'
import AutoComplete from 'primevue/autocomplete'
import Drawer from 'primevue/drawer'
import Slider from 'primevue/slider'
import { type TagUse } from '../api/recipes'
import {
  barClickMove,
  effortText,
  kidsText,
  moveThumb,
  timeText,
  type FieldRange,
  type Filters,
  type ThumbGesture,
} from '../recipeFilter'
import SwitchField from './SwitchField.vue'
import { useMinWidth } from '../useMinWidth'

const props = defineProps<{
  visible: boolean
  filters: Filters
  tags: TagUse[]
  resultCount: number
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'change', filters: Filters): void
}>()

// Bottom sheet on the phone, right side panel from 640 px (design D9).
const wide = useMinWidth(640)

// Working copy of the filters; every change is emitted at once.
const local = ref<Filters>({ ...props.filters, tags: [...props.filters.tags] })
// The filters we emitted last; an echo of them back through the address must
// not reset the panel (R9: the panel stays mounted while the address changes).
let lastEmitted: Filters | null = null

function emitChange(patch: Partial<Filters>) {
  const next = { ...local.value, ...patch }
  local.value = next
  lastEmitted = next
  emit('change', next)
}

function sameFilters(a: Filters, b: Filters | null): boolean {
  if (b === null) return false
  const sameRange = (x: FieldRange | null, y: FieldRange | null) =>
    x === y || (x !== null && y !== null && x.lo === y.lo && x.hi === y.hi)
  return (
    a.q === b.q &&
    a.tags.length === b.tags.length &&
    a.tags.every((tag, index) => tag === b.tags[index]) &&
    sameRange(a.time, b.time) &&
    sameRange(a.effort, b.effort) &&
    sameRange(a.kids, b.kids) &&
    a.mealPrep === b.mealPrep
  )
}

// --- Tags: six quick picks plus a search for the rest (design D9) ---

const quickPicks = computed(() => props.tags.slice(0, 6))
const quickKeys = computed(
  () => new Set(quickPicks.value.map((tag) => tag.name.toLocaleLowerCase())),
)
const otherTags = computed(() => props.tags.slice(6))

function isChosen(name: string): boolean {
  const key = name.toLocaleLowerCase()
  return local.value.tags.some((tag) => tag.toLocaleLowerCase() === key)
}

function toggleTag(name: string) {
  const key = name.toLocaleLowerCase()
  const tags = isChosen(name)
    ? local.value.tags.filter((tag) => tag.toLocaleLowerCase() !== key)
    : [...local.value.tags, name]
  emitChange({ tags })
}

/** Rare tags as chips in the "Other tags" field; the setter writes them back. */
const otherModel = computed<{ label: string; uses: number | null }[]>({
  get: () =>
    local.value.tags
      .filter((name) => !quickKeys.value.has(name.toLocaleLowerCase()))
      .map((name) => {
        const known = props.tags.find(
          (tag) => tag.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
        )
        return { label: name, uses: known?.recipes ?? null }
      }),
  set: (selection) => {
    const quick = local.value.tags.filter((name) =>
      quickKeys.value.has(name.toLocaleLowerCase()),
    )
    emitChange({ tags: [...quick, ...selection.map((entry) => entry.label)] })
  },
})

const tagSuggestions = ref<{ label: string; uses: number }[]>([])

function onTagComplete(event: { query: string }) {
  const needle = event.query.trim().toLocaleLowerCase()
  if (needle === '') {
    tagSuggestions.value = []
    return
  }
  const chosen = new Set(local.value.tags.map((tag) => tag.toLocaleLowerCase()))
  // Suggestions never contain a tag from "Most used" (design D9).
  tagSuggestions.value = otherTags.value
    .filter((tag) => {
      const key = tag.name.toLocaleLowerCase()
      return key.includes(needle) && !chosen.has(key)
    })
    .map((tag) => ({ label: tag.name, uses: tag.recipes }))
}

// --- Range sliders over stop indexes (design D8) ---

// Time stops [0, 15, 30, 45, 60, 90, 120, open]; index 7 is the "120+" top stop.
const TIME_STOPS = [0, 15, 30, 45, 60, 90, 120, 120]
const TIME_TOP = 7

type RangeField = 'time' | 'effort' | 'kids'

const RANGE_FIELDS: RangeField[] = ['time', 'effort', 'kids']

// Field bounds of the stop indexes, per slider.
const FIELD_BOUNDS: Record<RangeField, [number, number]> = {
  time: [0, TIME_TOP],
  effort: [1, 3],
  kids: [0, 10],
}

const timeStops = ref<[number, number]>([0, TIME_TOP])
const effortStops = ref<[number, number]>([1, 3])
const kidsStops = ref<[number, number]>([0, 10])

const STOP_REFS: Record<RangeField, Ref<[number, number]>> = {
  time: timeStops,
  effort: effortStops,
  kids: kidsStops,
}

// The app decides which bound a slider gesture moves; the component does not
// (learning 2026-12-23, R6). The choice holds until the gesture ends.
const gestures: Record<RangeField, ThumbGesture> = {
  time: { bound: null, handle: null },
  effort: { bound: null, handle: null },
  kids: { bound: null, handle: null },
}

function resetGesture(field: RangeField) {
  gestures[field] = { bound: null, handle: null }
}

/** The stop index nearest to a value, for address ranges between the stops (R8). */
function nearestStop(value: number): number {
  let best = 0
  for (let index = 1; index < TIME_STOPS.length; index += 1) {
    if (Math.abs(TIME_STOPS[index]! - value) < Math.abs(TIME_STOPS[best]! - value)) best = index
  }
  return best
}

function timeRangeToStops(range: FieldRange | null): [number, number] {
  if (range === null) return [0, TIME_TOP]
  return [nearestStop(range.lo), range.hi === null ? TIME_TOP : nearestStop(range.hi)]
}

function timeStopsToRange(stops: [number, number]): FieldRange | null {
  const [lo, hi] = stops
  if (lo === 0 && hi === TIME_TOP) return null
  return { lo: TIME_STOPS[lo], hi: hi === TIME_TOP ? null : TIME_STOPS[hi] }
}

function plainRangeToStops(range: FieldRange | null, lo: number, hi: number): [number, number] {
  return range === null ? [lo, hi] : [range.lo, range.hi ?? hi]
}

function rangeOf(field: RangeField): FieldRange | null {
  if (field === 'time') return timeStopsToRange(timeStops.value)
  if (field === 'effort') return stopsToPlainRange(effortStops.value, 1, 3)
  return stopsToPlainRange(kidsStops.value, 0, 10)
}

function stopsToPlainRange(stops: [number, number], lo: number, hi: number): FieldRange | null {
  const [from, to] = stops
  if (from === lo && to === hi) return null
  return { lo: from, hi: to }
}

// A pointer drag requests the list when the thumb is released; a keyboard
// change requests it 300 ms after the last key (design D8, R5). A commit
// carries only the ranges that changed, so one slider never alters another
// range in the address (R8).
let commitTimer: ReturnType<typeof setTimeout> | undefined
const pendingFields = new Set<RangeField>()
let pointerActive = false
let touchedField: RangeField | null = null

function flushCommit() {
  clearTimeout(commitTimer)
  commitTimer = undefined
  if (pendingFields.size === 0) return
  const patch: Partial<Filters> = {}
  for (const field of pendingFields) {
    patch[field] = rangeOf(field)
    resetGesture(field)
  }
  pendingFields.clear()
  emitChange(patch)
}

function scheduleCommit(field: RangeField) {
  clearTimeout(commitTimer)
  pendingFields.add(field)
  commitTimer = setTimeout(flushCommit, 300)
}

function onStopsInput(field: RangeField) {
  return (value: number[]) => {
    const stops = STOP_REFS[field]
    const [min, max] = FIELD_BOUNDS[field]
    // The state holds whole stop indexes, whatever the component passes
    // (a bar click used to deliver a value between the stops, R13).
    const proposed: [number, number] = [
      Math.round(value[0] as number),
      Math.round(value[1] as number),
    ]
    // The moved bound stops at the other one; from equal thumbs the direction
    // chooses it (R6). A drag follows the dragged position, a key steps by one.
    const result = moveThumb(
      stops.value,
      proposed,
      gestures[field],
      min,
      max,
      pointerActive ? 'drag' : 'step',
    )
    stops.value = result.stops
    gestures[field] = result.gesture
    touchedField = field
    // During a pointer drag the list is requested on release, not on every move (R5).
    if (!pointerActive) scheduleCommit(field)
  }
}

// --- Pointer gestures: release commits, and only release (R5) ---

// Native, delegated listeners: the slider markup may mount late (the Drawer),
// and Vue's own listeners would do (a native listener has no such timing guard).
function onDocumentPointerDown(event: Event) {
  const target = event.target as Element | null
  if (target !== null && target.closest('.p-slider') !== null) onSliderPointerDown()
}

function onSliderPointerDown() {
  pointerActive = true
  touchedField = null
  cancelPendingSwallow()
  document.addEventListener('mouseup', onPointerRelease)
  document.addEventListener('touchend', onPointerRelease)
}

// The browser fires a click on the slider after a drag's mouseup. PrimeVue's
// root reads that click as a bar click and jumps the thumb it last touched,
// which would move the bound past the point the drag stopped at; the click
// belongs to the drag and must not change anything (R6).
let pendingSwallow: ((event: Event) => void) | null = null

function cancelPendingSwallow() {
  if (pendingSwallow !== null) {
    document.removeEventListener('click', pendingSwallow, true)
    pendingSwallow = null
  }
}

function swallowNextClick() {
  cancelPendingSwallow()
  pendingSwallow = (event: Event) => {
    // Only the drag's own click on the slider is swallowed; any other click
    // passes through and consumes the swallow.
    const target = event.target as Element | null
    if (target !== null && target.closest('.p-slider') !== null) {
      event.stopPropagation()
    }
    cancelPendingSwallow()
  }
  document.addEventListener('click', pendingSwallow, true)
}

function onPointerRelease() {
  document.removeEventListener('mouseup', onPointerRelease)
  document.removeEventListener('touchend', onPointerRelease)
  if (!pointerActive) return
  pointerActive = false
  if (touchedField === null) return // a press without a move; the click does the work (R13)
  pendingFields.add(touchedField)
  touchedField = null
  swallowNextClick()
  flushCommit()
}

// `slideend` ends a gesture: the bound choice does not carry over (R6). The
// mouse path commits in onPointerRelease, which runs first; the touch path
// commits here.
function onSlideEnd(field: RangeField) {
  resetGesture(field)
  if (!pointerActive) return
  pointerActive = false
  if (touchedField === null) return
  pendingFields.add(touchedField)
  touchedField = null
  swallowNextClick()
  flushCommit()
}

// --- Bar clicks: the nearest thumb moves to the nearest stop (R13) ---

// PrimeVue reads a click on its root as a bar click and moves the handle it
// touched last, or writes a value between the stops when no handle is active
// (R13). The panel takes every click on a slider itself: it stops the event
// before it reaches the component and moves the nearest thumb to the nearest
// stop. The click a drag leaves on the slider belongs to the drag (R6).
function onDocumentClick(event: Event) {
  const target = event.target as Element | null
  if (target === null) return
  const slider = target.closest('[data-slider]')
  if (slider === null) return
  if (pendingSwallow !== null) return // the drag's own click (R6)
  if (target.closest('[role="slider"]') !== null) return // a click on a thumb is no bar click
  event.stopPropagation()
  const field = (slider as HTMLElement).getAttribute('data-slider')
  if (field !== 'time' && field !== 'effort' && field !== 'kids') return
  applyBarClick(field, slider as HTMLElement, event as MouseEvent)
}

function applyBarClick(field: RangeField, slider: HTMLElement, event: MouseEvent) {
  const [min, max] = FIELD_BOUNDS[field]
  const rect = slider.getBoundingClientRect()
  const width = rect.width > 0 ? rect.width : slider.offsetWidth
  if (!(width > 0)) return
  const raw = min + ((max - min) * (event.clientX - rect.left)) / width
  const stops = STOP_REFS[field].value
  const { bound, stop } = barClickMove(stops, raw, min, max)
  const next: [number, number] = bound === 'lo' ? [stop, stops[1]] : [stops[0], stop]
  if (next[0] === stops[0] && next[1] === stops[1]) return // the click changed nothing
  STOP_REFS[field].value = next
  scheduleCommit(field)
}

const timeModel = computed({
  get: () => timeStops.value,
  set: onStopsInput('time'),
})
const effortModel = computed({
  get: () => effortStops.value,
  set: onStopsInput('effort'),
})
const kidsModel = computed({
  get: () => kidsStops.value,
  set: onStopsInput('kids'),
})

const timeValueText = computed(() => timeText(timeStopsToRange(timeStops.value)))
const effortValueText = computed(() =>
  effortText(stopsToPlainRange(effortStops.value, 1, 3)),
)
const kidsValueText = computed(() => kidsText(stopsToPlainRange(kidsStops.value, 0, 10)))

const EFFORT_WORDS = ['', 'Easy', 'Medium', 'Elaborate']

function timeStopWord(stop: number): string {
  return stop === TIME_TOP ? '120+ min' : `${TIME_STOPS[stop]} min`
}

// Per-thumb labels and value texts through the pass-through options (design D8).
const timePt = computed(() => ({
  startHandler: {
    'aria-label': 'Time, from',
    'aria-valuetext': `from ${timeStopWord(timeStops.value[0])}`,
  },
  endHandler: {
    'aria-label': 'Time, to',
    'aria-valuetext': `to ${timeStopWord(timeStops.value[1])}`,
  },
}))
const effortPt = computed(() => ({
  startHandler: {
    'aria-label': 'Effort, from',
    'aria-valuetext': `from ${EFFORT_WORDS[effortStops.value[0]]}`,
  },
  endHandler: {
    'aria-label': 'Effort, to',
    'aria-valuetext': `to ${EFFORT_WORDS[effortStops.value[1]]}`,
  },
}))
const kidsPt = computed(() => ({
  startHandler: {
    'aria-label': "Kids' favorite, from",
    'aria-valuetext': `from ${kidsStops.value[0]}`,
  },
  endHandler: {
    'aria-label': "Kids' favorite, to",
    'aria-valuetext': `to ${kidsStops.value[1]}`,
  },
}))

// --- External changes (address, chips, "Clear all") reset the panel ---

watch(
  () => props.filters,
  (filters) => {
    // An echo of our own change must not disturb a pending commit (R9).
    if (sameFilters(filters, lastEmitted)) {
      local.value = { ...filters, tags: [...filters.tags] }
      return
    }
    // A running pointer drag owns the sliders until it ends (R6, R9).
    if (pointerActive) {
      local.value = { ...filters, tags: [...filters.tags] }
      return
    }
    // An external change (address, chip) resets the panel; a pending commit
    // would compute from the new stops, so it is dropped.
    lastEmitted = null
    clearTimeout(commitTimer)
    commitTimer = undefined
    pendingFields.clear()
    for (const field of RANGE_FIELDS) resetGesture(field)
    local.value = { ...filters, tags: [...filters.tags] }
    timeStops.value = timeRangeToStops(filters.time)
    effortStops.value = plainRangeToStops(filters.effort, 1, 3)
    kidsStops.value = plainRangeToStops(filters.kids, 0, 10)
  },
  { immediate: true },
)

function clearAll() {
  clearTimeout(commitTimer)
  commitTimer = undefined
  pendingFields.clear()
  for (const field of RANGE_FIELDS) resetGesture(field)
  timeStops.value = [0, TIME_TOP]
  effortStops.value = [1, 3]
  kidsStops.value = [0, 10]
  emitChange({ tags: [], time: null, effort: null, kids: null, mealPrep: false })
}

// Every way to close the panel applies a pending keyboard change (R3): the
// main button flushes here, "×", Escape and the backdrop through the Drawer's
// `update:visible`.
function close() {
  flushCommit()
  emit('update:visible', false)
}

function onDrawerVisible(value: boolean) {
  if (!value) flushCommit()
  emit('update:visible', value)
}

onMounted(() => {
  document.addEventListener('mousedown', onDocumentPointerDown)
  document.addEventListener('touchstart', onDocumentPointerDown)
  document.addEventListener('click', onDocumentClick, true)
})

onUnmounted(() => {
  clearTimeout(commitTimer)
  cancelPendingSwallow()
  document.removeEventListener('mousedown', onDocumentPointerDown)
  document.removeEventListener('touchstart', onDocumentPointerDown)
  document.removeEventListener('click', onDocumentClick, true)
  document.removeEventListener('mouseup', onPointerRelease)
  document.removeEventListener('touchend', onPointerRelease)
})
</script>

<template>
  <Drawer
    :visible="props.visible"
    :position="wide ? 'right' : 'bottom'"
    modal
    class="filter-drawer"
    @update:visible="onDrawerVisible"
  >
    <template #header>
      <h2 id="filters-title">Filters</h2>
    </template>
    <template #closebutton="{ closeCallback }">
      <button class="close" type="button" aria-label="Close filters" @click="closeCallback()">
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
    </template>

    <div class="filter-group">
      <span class="group-label" id="tags-label">Tags</span>
      <p class="hint">Shows recipes that have all chosen tags.</p>
      <span class="sub-label" id="top-label">Most used</span>
      <div class="options" role="group" aria-labelledby="top-label">
        <button
          v-for="tag in quickPicks"
          :key="tag.name"
          class="opt"
          type="button"
          :aria-pressed="isChosen(tag.name)"
          @click="toggleTag(tag.name)"
        >
          {{ tag.name }} <span class="uses">{{ tag.recipes }}</span>
        </button>
      </div>
      <label class="sub-label" for="tag-search">Other tags</label>
      <AutoComplete
        v-model="otherModel"
        inputId="tag-search"
        :suggestions="tagSuggestions"
        :delay="0"
        multiple
        optionLabel="label"
        placeholder="Type to find a tag"
        class="tag-input"
        @complete="onTagComplete"
      >
        <template #option="slotProps">
          <span>{{ slotProps.option.label }}</span>
          <span class="uses">{{ slotProps.option.uses }}</span>
        </template>
        <template #chip="slotProps">
          <span class="chip">
            {{ slotProps.value.label }}
            <button
              type="button"
              :aria-label="`Remove tag ${slotProps.value.label}`"
              @click="slotProps.removeCallback($event)"
            >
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
        </template>
      </AutoComplete>
    </div>

    <div class="filter-group">
      <SwitchField
        id="filter-meal-prep"
        label="Meal prep"
        hint="Show only recipes to cook ahead."
        at-end
        :model-value="local.mealPrep"
        @update:model-value="emitChange({ mealPrep: $event })"
      />
    </div>

    <div class="filter-group">
      <div class="slider-head">
        <span class="group-label" id="time-label">Time</span>
        <output class="slider-value">{{ timeValueText }}</output>
      </div>
      <div class="slider-wrap">
        <Slider
          v-model="timeModel"
          :min="0"
          :max="7"
          :step="1"
          range
          :pt="timePt"
          class="range-slider"
          data-slider="time"
          @slideend="onSlideEnd('time')"
        />
      </div>
      <div class="ticks" aria-hidden="true">
        <span>0</span><span>15</span><span>30</span><span>45</span><span>60</span><span>90</span><span>120</span><span>120+</span>
      </div>
    </div>

    <div class="filter-group">
      <div class="slider-head">
        <span class="group-label" id="effort-label">Effort</span>
        <output class="slider-value">{{ effortValueText }}</output>
      </div>
      <div class="slider-wrap">
        <Slider
          v-model="effortModel"
          :min="1"
          :max="3"
          :step="1"
          range
          :pt="effortPt"
          class="range-slider"
          data-slider="effort"
          @slideend="onSlideEnd('effort')"
        />
      </div>
      <div class="ticks" aria-hidden="true">
        <span>Easy</span><span>Medium</span><span>Elaborate</span>
      </div>
    </div>

    <div class="filter-group">
      <div class="slider-head">
        <span class="group-label" id="kids-label">Kids' favorite</span>
        <output class="slider-value">{{ kidsValueText }}</output>
      </div>
      <div class="slider-wrap">
        <Slider
          v-model="kidsModel"
          :min="0"
          :max="10"
          :step="1"
          range
          :pt="kidsPt"
          class="range-slider"
          data-slider="kids"
          @slideend="onSlideEnd('kids')"
        />
      </div>
      <div class="ticks" aria-hidden="true">
        <span>0</span><span></span><span></span><span></span><span></span><span>5</span><span></span><span></span><span></span><span></span><span>10</span>
      </div>
    </div>

    <p class="note">A narrowed range leaves out recipes without a value for it.</p>

    <template #footer>
      <button type="button" class="btn btn-text" @click="clearAll">Clear all</button>
      <button type="button" class="btn" @click="close">Show {{ props.resultCount }} recipes</button>
    </template>
  </Drawer>
</template>