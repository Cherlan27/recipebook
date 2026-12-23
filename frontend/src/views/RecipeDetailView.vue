<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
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
  type RecipeDetail,
} from '../api/recipes'
import { expiredLoginTarget } from '../auth'
import { effortWord, tileValue } from '../display'
import { toLines } from '../toLines'
import { useMinWidth } from '../useMinWidth'

const confirm = useConfirm()
const toast = useToast()
const router = useRouter()
const route = useRoute()

const recipe = ref<RecipeDetail | null>(null)
const ingredients = computed(() => toLines(recipe.value?.ingredients ?? null))
const steps = computed(() => toLines(recipe.value?.steps ?? null))
const notFound = ref(false)
const backendUnavailable = ref(false)

// Tabs below 1024 px, side by side from 1024 px; one part only means no tabs (design D3).
const wide = useMinWidth(1024)
const useTabs = computed(
  () => !wide.value && ingredients.value.length > 0 && steps.value.length > 0,
)
const activePart = ref(0)

const id = Number(route.params.id)

/** Delete asks first; the safe choice "Keep recipe" has the focus (design D6). */
function askDelete() {
  const target = recipe.value
  if (target === null) return
  confirm.require({
    header: 'Delete this recipe?',
    message: `“${target.name}” (no. ${target.nr}) will be deleted for good. This cannot be undone.`,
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
          <RouterLink class="back" to="/">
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
            All recipes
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
        <div v-if="recipe.tags.length > 0" class="tags">
          <Tag v-for="tag in recipe.tags" :key="tag" :value="tag" class="tag" />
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
  </template>
</template>