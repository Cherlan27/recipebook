<script setup lang="ts">
import { computed, ref, watch, type Ref } from 'vue'
import AutoComplete from 'primevue/autocomplete'
import Drawer from 'primevue/drawer'
import Slider from 'primevue/slider'
import { type TagUse } from '../api/recipes'
import {
  effortText,
  kidsText,
  normalizeRange,
  timeText,
  type FieldRange,
  type Filters,
} from '../recipeFilter'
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

function emitChange(patch: Partial<Filters>) {
  const next = { ...local.value, ...patch }
  local.value = next
  emit('change', next)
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

const timeStops = ref<[number, number]>([0, TIME_TOP])
const effortStops = ref<[number, number]>([1, 3])
const kidsStops = ref<[number, number]>([0, 10])

function timeRangeToStops(range: FieldRange | null): [number, number] {
  if (range === null) return [0, TIME_TOP]
  const lo = TIME_STOPS.indexOf(range.lo)
  const hi = range.hi === null ? TIME_TOP : TIME_STOPS.indexOf(range.hi)
  return [Math.max(lo, 0), Math.max(hi, 0)]
}

function timeStopsToRange(stops: [number, number]): FieldRange | null {
  const [lo, hi] = stops
  if (lo === 0 && hi === TIME_TOP) return null
  return { lo: TIME_STOPS[lo], hi: hi === TIME_TOP ? null : TIME_STOPS[hi] }
}

function plainRangeToStops(range: FieldRange | null, lo: number, hi: number): [number, number] {
  return range === null ? [lo, hi] : [range.lo, range.hi ?? hi]
}

function stopsToPlainRange(stops: [number, number], lo: number, hi: number): FieldRange | null {
  const [from, to] = stops
  if (from === lo && to === hi) return null
  return { lo: from, hi: to }
}

// A pointer drag commits on `slideend`; a keyboard change commits 300 ms after
// the last key (design D8).
let commitTimer: ReturnType<typeof setTimeout> | undefined

function commit() {
  clearTimeout(commitTimer)
  emitChange({
    time: timeStopsToRange(timeStops.value),
    effort: stopsToPlainRange(effortStops.value, 1, 3),
    kids: stopsToPlainRange(kidsStops.value, 0, 10),
  })
}

function scheduleCommit() {
  clearTimeout(commitTimer)
  commitTimer = setTimeout(commit, 300)
}

function onStopsInput(stops: Ref<[number, number]>) {
  return (value: number[]) => {
    // Sorting keeps the thumbs from passing and splits equal thumbs by direction.
    stops.value = normalizeRange(value[0], value[1])
    scheduleCommit()
  }
}

const timeModel = computed({
  get: () => timeStops.value,
  set: onStopsInput(timeStops),
})
const effortModel = computed({
  get: () => effortStops.value,
  set: onStopsInput(effortStops),
})
const kidsModel = computed({
  get: () => kidsStops.value,
  set: onStopsInput(kidsStops),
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
    local.value = { ...filters, tags: [...filters.tags] }
    timeStops.value = timeRangeToStops(filters.time)
    effortStops.value = plainRangeToStops(filters.effort, 1, 3)
    kidsStops.value = plainRangeToStops(filters.kids, 0, 10)
  },
  { immediate: true },
)

function clearAll() {
  timeStops.value = [0, TIME_TOP]
  effortStops.value = [1, 3]
  kidsStops.value = [0, 10]
  emitChange({ tags: [], time: null, effort: null, kids: null })
}

function close() {
  clearTimeout(commitTimer)
  emit('update:visible', false)
}
</script>

<template>
  <Drawer
    :visible="props.visible"
    :position="wide ? 'right' : 'bottom'"
    modal
    class="filter-drawer"
    @update:visible="emit('update:visible', $event)"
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
        field="label"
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
      <div class="slider-head">
        <span class="group-label" id="time-label">Time</span>
        <output class="slider-value">{{ timeValueText }}</output>
      </div>
      <Slider
        v-model="timeModel"
        :min="0"
        :max="7"
        :step="1"
        range
        :pt="timePt"
        aria-labelledby="time-label"
        class="range-slider"
        @slideend="commit"
      />
      <div class="ticks" aria-hidden="true">
        <span>0</span><span>15</span><span>30</span><span>45</span><span>60</span><span>90</span><span>120</span><span>120+</span>
      </div>
    </div>

    <div class="filter-group">
      <div class="slider-head">
        <span class="group-label" id="effort-label">Effort</span>
        <output class="slider-value">{{ effortValueText }}</output>
      </div>
      <Slider
        v-model="effortModel"
        :min="1"
        :max="3"
        :step="1"
        range
        :pt="effortPt"
        aria-labelledby="effort-label"
        class="range-slider"
        @slideend="commit"
      />
      <div class="ticks" aria-hidden="true">
        <span>Easy</span><span>Medium</span><span>Elaborate</span>
      </div>
    </div>

    <div class="filter-group">
      <div class="slider-head">
        <span class="group-label" id="kids-label">Kids' favorite</span>
        <output class="slider-value">{{ kidsValueText }}</output>
      </div>
      <Slider
        v-model="kidsModel"
        :min="0"
        :max="10"
        :step="1"
        range
        :pt="kidsPt"
        aria-labelledby="kids-label"
        class="range-slider"
        @slideend="commit"
      />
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