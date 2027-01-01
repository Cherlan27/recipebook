<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import AutoComplete from 'primevue/autocomplete'
import InputNumber from 'primevue/inputnumber'
import SelectButton from 'primevue/selectbutton'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import {
  BackendUnavailableError,
  ConflictError,
  NotFoundError,
  PhotoRefusedError,
  UnauthenticatedError,
  ValidationError,
  createRecipe,
  fetchRecipe,
  fetchRecipes,
  fetchTags,
  removePhoto,
  replaceRecipe,
  uploadPhoto,
  type RecipeDetail,
  type RecipeListItem,
  type TagUse,
} from '../api/recipes'
import FieldError from '../components/FieldError.vue'
import LoginDialog from '../components/LoginDialog.vue'
import SwitchField from '../components/SwitchField.vue'
import RecipePhotoField, { type PhotoChoice } from '../components/RecipePhotoField.vue'
import { expiredLoginTarget, markLoggedIn } from '../auth'
import {
  countLines,
  emptyForm,
  fieldFromLoc,
  formFromRecipe,
  nextNumber,
  stepKids,
  toWriteBody,
  validate,
  type RecipeForm,
} from '../recipeForm'

/** A chip or a suggestion row; `create` marks the "Add new tag" row (design D5). */
interface TagSuggestion {
  label: string
  uses: number | null
  create: boolean
}

const route = useRoute()
const router = useRouter()
const confirm = useConfirm()
const toast = useToast()

// The route decides the mode (design D1). After the first save of a new recipe
// the form remembers the id and becomes an edit form without a route change
// (design D6): a route change would re-create the view and lose the chosen file.
const editing = route.name === 'recipe-form-edit'
const id = Number(route.params.id)
const recipeId = ref(editing && Number.isInteger(id) && id > 0 ? id : 0)
const isEdit = computed(() => recipeId.value > 0)

const form = ref<RecipeForm>(emptyForm())
const snapshot = ref<string | null>(null)
const recipes = ref<RecipeListItem[]>([])
const tagList = ref<TagUse[]>([])
const ready = ref(false)
const notFound = ref(false)
const backendUnavailable = ref(false)
const storedNr = ref(0)
const saving = ref(false)
const savedOk = ref(false)
// The photo (design D6, D7): the choice of this form, the stored token, and
// the state of a photo that failed after the recipe was saved.
const photoChoice = ref<PhotoChoice>({ kind: 'keep' })
const storedPhoto = ref<string | null>(null)
const uploading = ref(false)
const photoFailure = ref<{ message: string; retryable: boolean } | null>(null)
const photoAlertBox = ref<HTMLElement | null>(null)
// Set while "Leave without photo" navigates: then only changed fields ask.
const leavingWithoutPhoto = ref(false)
// True once the recipe of this form was saved; a repeated save then sends the
// recipe only when a field changed (design D6).
const recipeSaved = ref(false)
const fieldErrors = ref<Record<string, string>>({})
const saveError = ref<{ title: string; message: string } | null>(null)
const alertBox = ref<HTMLElement | null>(null)
// The login dialog above the form when the session ends while saving (design D8).
const loginDialogVisible = ref(false)
// The save button is the focus return target of the dialog:
// while the save runs the button is disabled, so the dialog must not rely on
// the remembered document.activeElement, which would be <body> in a browser.
const saveButtonRef = ref<HTMLButtonElement | null>(null)

const fieldLabels: Record<string, string> = {
  name: 'Name',
  tags: 'Tags',
  time: 'Time',
  servings: 'Serves',
  kids: "Kids' favorite",
  effort: 'Effort',
  ingredients: 'Ingredients',
  steps: 'Steps',
  source: 'Source',
}

const hasErrors = computed(
  () => saveError.value !== null || Object.keys(fieldErrors.value).length > 0,
)

// "Dirty" means the current form differs from the loaded snapshot (design D7);
// a changed photo counts as an unsaved change (photo spec).
const fieldsDirty = computed(
  () => snapshot.value !== null && JSON.stringify(form.value) !== snapshot.value,
)
const photoDirty = computed(() => photoChoice.value.kind !== 'keep')
const dirty = computed(() => fieldsDirty.value || photoDirty.value)

// SelectButton never matches a null option value (review R5), so 0 stands
// for "Not set" on screen and maps back to null in the form.
const effortOptions = [
  { label: 'Not set', value: 0 },
  { label: 'Easy', value: 1 },
  { label: 'Medium', value: 2 },
  { label: 'Elaborate', value: 3 },
]

const effortModel = computed<number>({
  get: () => form.value.effort ?? 0,
  set: (value) => {
    form.value.effort = value === 0 ? null : value
  },
})

// The pt passthrough puts aria-invalid on the InputNumber input itself (review R1).
const kidsPt = computed(() =>
  fieldErrors.value.kids === undefined
    ? {}
    : { pcInputText: { root: { 'aria-invalid': 'true' } } },
)

function numberOrNull(text: string): number | null {
  const trimmed = text.trim()
  if (trimmed === '') return null
  const value = Number(trimmed)
  return Number.isNaN(value) ? null : value
}

// --- Tags: chips with suggestions of existing tags (design D5) ---

const selectedTags = ref<TagSuggestion[]>([])
const tagSuggestions = ref<TagSuggestion[]>([])
let lastTagQuery = ''

watch(selectedTags, (tags) => {
  form.value.tags = tags.map((tag) => tag.label)
})

// Suggestions and counts come from the tag list endpoint, not from the recipe list (design D5).
const tagUses = computed(() => {
  const uses = new Map<string, { name: string; count: number }>()
  for (const tag of tagList.value) {
    uses.set(tag.name.toLocaleLowerCase(), { name: tag.name, count: tag.recipes })
  }
  return uses
})

function onTagComplete(event: { query: string }) {
  const query = event.query.trim()
  lastTagQuery = query
  tagSuggestions.value = suggestTags(query)
}

function suggestTags(query: string): TagSuggestion[] {
  if (query === '') return []
  const needle = query.toLocaleLowerCase()
  const suggestions: TagSuggestion[] = []
  for (const { name, count } of tagUses.value.values()) {
    if (name.toLocaleLowerCase().includes(needle)) {
      suggestions.push({ label: name, uses: count, create: false })
    }
  }
  const chosen = form.value.tags.some((tag) => tag.toLocaleLowerCase() === needle)
  const known = tagUses.value.has(needle)
  if (!chosen && !known) {
    suggestions.push({ label: `Add new tag “${query}”`, uses: null, create: true })
  }
  return suggestions
}

function onTagSelect(event: { value: TagSuggestion }) {
  const option = event.value
  if (!option || !option.create) return
  // AutoComplete added the "Add new tag" row itself; replace it with the typed text.
  selectedTags.value = selectedTags.value.filter((tag) => !tag.create)
  addTag(lastTagQuery)
}

function addTag(label: string) {
  const needle = label.toLocaleLowerCase()
  if (needle === '') return
  if (form.value.tags.some((tag) => tag.toLocaleLowerCase() === needle)) return
  selectedTags.value = [...selectedTags.value, { label, uses: null, create: false }]
}

// --- Loading ---

function takeSnapshot() {
  snapshot.value = JSON.stringify(form.value)
}

async function load() {
  if (editing) {
    if (!Number.isInteger(id) || id <= 0) {
      notFound.value = true
      return
    }
    // The tag list only feeds the suggestions; a missing list must not block editing.
    fetchTags().then(
      (tags) => {
        tagList.value = tags
      },
      () => undefined,
    )
    try {
      const detail = await fetchRecipe(id)
      form.value = formFromRecipe(detail)
      selectedTags.value = detail.tags.map((label) => ({ label, uses: null, create: false }))
      storedNr.value = detail.nr
      storedPhoto.value = detail.photo
      takeSnapshot()
      ready.value = true
    } catch (error) {
      if (error instanceof NotFoundError) notFound.value = true
      else if (error instanceof BackendUnavailableError) backendUnavailable.value = true
      else if (error instanceof UnauthenticatedError) router.replace(expiredLoginTarget(route))
      else throw error
    }
  } else {
    // The tag list only feeds the suggestions; a missing list must not block the form.
    fetchTags().then(
      (tags) => {
        tagList.value = tags
      },
      () => undefined,
    )
    // The number of a new recipe comes from the list (design D4).
    try {
      recipes.value = (await fetchRecipes()).items
      takeSnapshot()
      ready.value = true
    } catch (error) {
      if (error instanceof BackendUnavailableError) backendUnavailable.value = true
      else if (error instanceof UnauthenticatedError) router.replace(expiredLoginTarget(route))
      else throw error
    }
  }
}

load()

// --- Saving (design D3, D4) ---

async function focusAlert() {
  await nextTick()
  alertBox.value?.focus()
}

async function failSave(error: unknown) {
  if (error instanceof ValidationError) {
    fieldErrors.value = Object.fromEntries(
      Object.entries(error.fields).map(([field, message]) => [fieldFromLoc(field), message]),
    )
  } else if (error instanceof ConflictError) {
    saveError.value = { title: 'Could not save the recipe', message: error.message }
  } else if (error instanceof BackendUnavailableError) {
    saveError.value = {
      title: 'Could not save the recipe',
      message:
        'The server did not answer. Your input is still here; check the connection and save again.',
    }
  } else if (error instanceof NotFoundError) {
    saveError.value = {
      title: 'Could not save the recipe',
      message: 'The recipe does not exist anymore.',
    }
  } else {
    throw error
  }
  await focusAlert()
}

/** The photo step of the save: upload the chosen file or remove the photo (design D6). */
async function savePhoto() {
  const choice = photoChoice.value
  if (choice.kind === 'keep') return
  uploading.value = true
  try {
    if (choice.kind === 'new') {
      // The answer carries the new token; the open form must show it (R3).
      const saved = await uploadPhoto(recipeId.value, choice.file)
      storedPhoto.value = saved.photo
    } else {
      await removePhoto(recipeId.value)
      storedPhoto.value = null
    }
    // A choice the user made during the upload is not the one that was sent
    // (R3): it stays open and the next save sends it.
    if (photoChoice.value === choice) photoChoice.value = { kind: 'keep' }
  } finally {
    uploading.value = false
  }
}

/** A photo that failed after the recipe was saved (design D6, mockup states 5 and 7). */
async function failPhoto(error: unknown) {
  if (error instanceof PhotoRefusedError) {
    // The same file would fail again: drop it and ask for another one.
    photoFailure.value = { message: error.message, retryable: false }
    photoChoice.value = { kind: 'keep' }
  } else {
    // The backend is unreachable, or it answered an unexpected status, or a
    // proxy answered without JSON: every other failed answer ends in the
    // alert, and the file stays so "Try again" can repeat the upload.
    photoFailure.value = {
      message: 'The upload did not work. Try again, or leave without the photo.',
      retryable: true,
    }
  }
  await nextTick()
  photoAlertBox.value?.focus()
}

async function save() {
  if (saving.value) return
  saving.value = true
  saveError.value = null
  fieldErrors.value = validate(form.value)
  photoFailure.value = null
  if (Object.keys(fieldErrors.value).length > 0) {
    saving.value = false
    await focusAlert()
    return
  }
  // Design D6: the recipe is saved first, then the photo. A repeated save
  // sends the recipe only when a field changed, so it never makes a second
  // recipe and never loses later changes. Each step reports its own errors:
  // a failed photo never costs the recipe (spec).
  let photoStep = false
  try {
    if (recipeId.value === 0) {
      let saved: RecipeDetail
      try {
        saved = await createRecipe(toWriteBody(form.value, nextNumber(recipes.value)))
      } catch (error) {
        if (!(error instanceof ConflictError)) throw error
        // A parallel save took the number: load the list again and retry once (design D4).
        recipes.value = (await fetchRecipes()).items
        saved = await createRecipe(toWriteBody(form.value, nextNumber(recipes.value)))
      }
      recipeId.value = saved.id
      storedNr.value = saved.nr
      storedPhoto.value = saved.photo
      recipeSaved.value = true
      takeSnapshot()
    } else if (!recipeSaved.value || fieldsDirty.value) {
      // The first save of an edit form always sends the recipe (existing
      // behaviour); a repeated save sends it only when a field changed (D6).
      await replaceRecipe(recipeId.value, toWriteBody(form.value, storedNr.value))
      recipeSaved.value = true
      takeSnapshot()
    }
    photoStep = true
    await savePhoto()
    if (fieldsDirty.value || photoDirty.value) {
      // A field or a photo choice changed while the photo was sent: the form
      // stays so the change is not lost (review R3). The next save sends the
      // recipe when a field changed, and the photo step then (D6).
      toast.add({
        severity: 'info',
        summary: 'Recipe saved. You changed more; save again to store it.',
        life: 5000,
      })
      return
    }
    savedOk.value = true
    toast.add({ severity: 'success', summary: 'Recipe saved.', life: 3000 })
    await router.push(`/recipes/${recipeId.value}`)
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      // The session ended while saving or uploading: the dialog opens above the
      // form and the input stays (design D8, task 9.2). The repeated save then
      // skips the recipe step when nothing changed.
      loginDialogVisible.value = true
    } else if (photoStep) {
      await failPhoto(error)
    } else {
      await failSave(error)
    }
  } finally {
    saving.value = false
  }
}

/** "Log in and save": close the dialog and repeat the save with the same input. */
async function onDialogLoggedIn(username: string) {
  loginDialogVisible.value = false
  markLoggedIn(username)
  await save()
}

// --- Leaving with unsaved changes (design D7) ---

function askDiscard(): Promise<'accept' | 'reject'> {
  return new Promise((resolve) => {
    confirm.require({
      header: 'Discard your changes?',
      message:
        'You changed this recipe but did not save it. If you leave now, the changes are lost.',
      rejectLabel: 'Keep editing',
      acceptLabel: 'Discard changes',
      acceptClass: 'confirm-danger',
      defaultFocus: 'reject',
      accept: () => resolve('accept'),
      reject: () => resolve('reject'),
    })
  })
}

onBeforeRouteLeave(async () => {
  if (!dirty.value || savedOk.value) return true
  if (leavingWithoutPhoto.value) {
    // "Leave without photo" asks only when a field other than the photo changed (U2).
    if (!fieldsDirty.value) return true
    return (await askDiscard()) === 'accept'
  }
  return (await askDiscard()) === 'accept'
})

function onBeforeUnload(event: BeforeUnloadEvent) {
  if (dirty.value && !savedOk.value) event.preventDefault()
}

onMounted(() => window.addEventListener('beforeunload', onBeforeUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', onBeforeUnload))

function cancel() {
  router.push(isEdit.value ? `/recipes/${recipeId.value}` : '/')
}

/** "Leave without photo": opens the detail view of the saved recipe (design D6). */
async function leaveWithoutPhoto() {
  leavingWithoutPhoto.value = true
  try {
    await router.push(`/recipes/${recipeId.value}`)
  } finally {
    leavingWithoutPhoto.value = false
  }
}

function focusField(field: string) {
  document.getElementById(field)?.focus()
}
</script>

<template>
  <div v-if="notFound" class="container">
    <div class="message">
      <div class="box">
        <h2>Recipe not found.</h2>
        <RouterLink class="back" to="/">All recipes</RouterLink>
      </div>
    </div>
  </div>
  <div v-else-if="backendUnavailable" class="container">
    <div class="message">
      <div class="box">
        <h2>Recipes could not be loaded</h2>
        <p>The backend is not reachable. Try again later.</p>
      </div>
    </div>
  </div>
  <form v-else-if="ready" class="recipe-form" novalidate @submit.prevent="save">
    <main class="container">
      <div class="form-head">
        <RouterLink class="back" :to="isEdit ? `/recipes/${recipeId}` : '/'">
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
          {{ isEdit ? 'Recipe' : 'All recipes' }}
        </RouterLink>
        <h1>{{ isEdit ? 'Edit recipe' : 'New recipe' }}</h1>
        <p>Only the name is required. Everything else can stay empty.</p>
      </div>
      <div v-if="hasErrors" ref="alertBox" class="alert" role="alert" tabindex="-1">
        <div>
          <strong>{{ saveError ? saveError.title : 'The recipe was not saved' }}</strong>
          <p v-for="(message, field) in fieldErrors" :key="field">
            <a :href="`#${field}`" @click.prevent="focusField(field)">
              {{ fieldLabels[field] ?? field }}
            </a>
            : {{ message }}
          </p>
          <p v-if="saveError">{{ saveError.message }}</p>
        </div>
      </div>
      <div v-if="photoFailure" ref="photoAlertBox" class="alert" role="alert" tabindex="-1">
        <div>
          <strong>The recipe is saved, but the photo is not</strong>
          <p>{{ photoFailure.message }}</p>
        </div>
      </div>
      <div class="form-grid">
        <section class="form-card wide" aria-labelledby="sec-recipe">
          <h2 id="sec-recipe">Recipe</h2>
          <div class="field" :class="{ 'has-error': fieldErrors.name }">
            <label for="name">Name<span class="req" aria-hidden="true">*</span></label>
            <input
              v-model="form.name"
              class="input"
              id="name"
              placeholder="e.g. Lentil soup"
              required
              :aria-invalid="fieldErrors.name ? 'true' : undefined"
              :aria-describedby="fieldErrors.name ? 'name-error' : undefined"
            />
            <FieldError id="name-error" :message="fieldErrors.name" />
          </div>
          <div class="field" :class="{ 'has-error': fieldErrors.tags }">
            <label for="tags">Tags</label>
            <AutoComplete
              :invalid="fieldErrors.tags !== undefined"
              v-model="selectedTags"
              inputId="tags"
              :suggestions="tagSuggestions"
              :delay="0"
              multiple
              optionLabel="label"
              placeholder="e.g. soup, quick"
              aria-describedby="tags-hint"
              class="tag-input"
              @complete="onTagComplete"
              @item-select="onTagSelect"
            >
              <template #option="slotProps">
                <span>{{ slotProps.option.label }}</span>
                <span v-if="slotProps.option.uses !== null" class="uses">
                  {{ slotProps.option.uses }}
                  {{ slotProps.option.uses === 1 ? 'recipe' : 'recipes' }}
                </span>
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
            <span class="hint" id="tags-hint"
              >Type to see existing tags. Enter or comma adds the highlighted tag; "Add new tag
              …" creates the typed text.</span
            >
            <FieldError id="tags-error" :message="fieldErrors.tags" />
          </div>
          <div class="field" :class="{ 'has-error': fieldErrors.source }">
            <label for="source">Source</label>
            <input
              v-model="form.source"
              class="input"
              id="source"
              type="url"
              inputmode="url"
              autocomplete="off"
              placeholder="e.g. www.example.com/soup"
              :aria-invalid="fieldErrors.source ? 'true' : undefined"
              :aria-describedby="fieldErrors.source ? 'source-hint source-error' : 'source-hint'"
            />
            <span class="hint" id="source-hint"
              >Web address of the original recipe. Leave it empty if there is none.</span
            >
            <FieldError id="source-error" :message="fieldErrors.source" />
          </div>
        </section>
        <RecipePhotoField
          v-model="photoChoice"
          :recipe-id="recipeId"
          :stored-photo="storedPhoto"
          :uploading="uploading"
        />
        <section class="form-card wide" aria-labelledby="sec-details">
          <h2 id="sec-details">Details</h2>
          <div class="row three">
            <div class="field" :class="{ 'has-error': fieldErrors.time }">
              <label for="time">Time</label>
              <div class="suffix">
                <input
                  class="input"
                  id="time"
                  inputmode="numeric"
                  :value="form.time_minutes ?? ''"
                  :aria-invalid="fieldErrors.time ? 'true' : undefined"
                  :aria-describedby="fieldErrors.time ? 'time-error' : undefined"
                  @input="
                    form.time_minutes = numberOrNull(($event.target as HTMLInputElement).value)
                  "
                />
                <span>min</span>
              </div>
              <FieldError id="time-error" :message="fieldErrors.time" />
            </div>
            <div class="field" :class="{ 'has-error': fieldErrors.servings }">
              <label for="servings">Serves</label>
              <div class="suffix">
                <input
                  class="input"
                  id="servings"
                  inputmode="numeric"
                  :value="form.servings ?? ''"
                  :aria-invalid="fieldErrors.servings ? 'true' : undefined"
                  :aria-describedby="fieldErrors.servings ? 'servings-error' : undefined"
                  @input="
                    form.servings = numberOrNull(($event.target as HTMLInputElement).value)
                  "
                />
                <span>people</span>
              </div>
              <FieldError id="servings-error" :message="fieldErrors.servings" />
            </div>
            <div class="field" :class="{ 'has-error': fieldErrors.kids }">
              <label for="kids" id="kids-label">Kids' favorite</label>
              <div class="stepper">
                <InputNumber
                  v-model="form.kids_favorite"
                  :pt="kidsPt"
                  inputId="kids"
                  :min="0"
                  :max="10"
                  placeholder="0–10"
                  aria-describedby="kids-hint"
                  :showButtons="true"
                  buttonLayout="horizontal"
                  class="kids-number"
                >
                  <template #decrementbutton>
                    <button
                      type="button"
                      aria-label="Less"
                      :disabled="form.kids_favorite === 0"
                      @click="form.kids_favorite = stepKids(form.kids_favorite, -1)"
                    >
                      −
                    </button>
                  </template>
                  <template #incrementbutton>
                    <button
                      type="button"
                      aria-label="More"
                      :disabled="form.kids_favorite !== null && form.kids_favorite >= 10"
                      @click="form.kids_favorite = stepKids(form.kids_favorite, 1)"
                    >
                      +
                    </button>
                  </template>
                </InputNumber>
                <span class="of">/ 10</span>
              </div>
              <span class="hint" id="kids-hint">0 = not liked, 10 = favorite</span>
              <FieldError id="kids-error" :message="fieldErrors.kids" />
            </div>
          </div>
          <div class="field" :class="{ 'has-error': fieldErrors.effort }">
            <span class="label" id="effort-label">Effort</span>
            <SelectButton
              v-model="effortModel"
              :options="effortOptions"
              optionLabel="label"
              optionValue="value"
              :allowEmpty="false"
              :invalid="fieldErrors.effort !== undefined"
              :aria-invalid="fieldErrors.effort ? 'true' : undefined"
              aria-labelledby="effort-label"
              class="effort-select"
            />
            <FieldError id="effort-error" :message="fieldErrors.effort" />
          </div>
          <SwitchField
            id="meal-prep"
            label="Meal prep"
            hint="Turn on if the dish is good to cook ahead."
            v-model="form.meal_prep"
          />
        </section>
        <section class="form-card" aria-labelledby="sec-ingredients">
          <h2 id="sec-ingredients">Ingredients</h2>
          <div class="field">
            <label for="ingredients" class="visually-hidden">Ingredients</label>
            <textarea
              v-model="form.ingredients"
              class="textarea"
              id="ingredients"
              rows="10"
              placeholder="500 g ground beef&#10;1 onion"
              aria-describedby="ingredients-hint"
            ></textarea>
            <div class="count-line">
              <span class="hint" id="ingredients-hint">One ingredient per line.</span>
              <span><strong>{{ countLines(form.ingredients) }}</strong> ingredients</span>
            </div>
          </div>
        </section>
        <section class="form-card" aria-labelledby="sec-steps">
          <h2 id="sec-steps">Steps</h2>
          <div class="field">
            <label for="steps" class="visually-hidden">Steps</label>
            <textarea
              v-model="form.steps"
              class="textarea"
              id="steps"
              rows="10"
              placeholder="Chop the onion.&#10;Brown the beef."
              aria-describedby="steps-hint"
            ></textarea>
            <div class="count-line">
              <span class="hint" id="steps-hint">One step per line. Numbers are added for you.</span>
              <span><strong>{{ countLines(form.steps) }}</strong> steps</span>
            </div>
          </div>
        </section>
      </div>
    </main>
    <div class="action-bar">
      <div class="inner">
        <template v-if="photoFailure">
          <button type="button" class="btn btn-text" @click="leaveWithoutPhoto">
            Leave without photo
          </button>
          <button v-if="photoFailure.retryable" type="button" class="btn" @click="save">
            Try again
          </button>
          <button v-else type="submit" class="btn" :disabled="saving">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.4"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M5 12l5 5L20 7" />
            </svg>
            Save changes
          </button>
        </template>
        <template v-else>
          <button type="button" class="btn btn-text" :disabled="uploading" @click="cancel">
            Cancel
          </button>
          <button
            ref="saveButtonRef"
            type="submit"
            class="btn"
            :disabled="saving"
            :aria-describedby="saving ? 'save-status' : undefined"
          >
            <span v-if="saving" class="spinner" aria-hidden="true"></span>
            <svg
              v-else
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.4"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M5 12l5 5L20 7" />
            </svg>
            {{ saving ? (uploading ? 'Uploading photo …' : 'Saving …') : isEdit ? 'Save changes' : 'Create recipe' }}
          </button>
        </template>
      </div>
      <span v-if="saving" id="save-status" class="visually-hidden" role="status"
        >{{ uploading ? 'Uploading photo, please wait.' : 'Saving, please wait.' }}</span
      >
    </div>
  </form>
  <LoginDialog
    v-model:visible="loginDialogVisible"
    :return-focus-to="saveButtonRef"
    @logged-in="onDialogLoggedIn"
  />
</template>