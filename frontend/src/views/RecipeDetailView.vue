<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import Tab from 'primevue/tab'
import TabList from 'primevue/tablist'
import TabPanel from 'primevue/tabpanel'
import TabPanels from 'primevue/tabpanels'
import Tabs from 'primevue/tabs'
import Tag from 'primevue/tag'
import {
  BackendUnavailableError,
  NotFoundError,
  fetchRecipe,
  type RecipeDetail,
} from '../api/recipes'
import { effortWord, tileValue } from '../display'
import { toLines } from '../toLines'
import { useMinWidth } from '../useMinWidth'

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

const id = Number(useRoute().params.id)

if (Number.isInteger(id) && id > 0) {
  fetchRecipe(id)
    .then((loaded) => {
      recipe.value = loaded
    })
    .catch((error) => {
      if (error instanceof NotFoundError) notFound.value = true
      else if (error instanceof BackendUnavailableError) backendUnavailable.value = true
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