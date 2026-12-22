<script setup lang="ts">
import { ref } from 'vue'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import { BackendUnavailableError, fetchRecipes, type RecipeListItem } from '../api/recipes'
import { effortWord, tileValue } from '../display'

const recipes = ref<RecipeListItem[] | null>(null)
const backendUnavailable = ref(false)

function load() {
  backendUnavailable.value = false
  fetchRecipes()
    .then((list) => {
      recipes.value = list
    })
    .catch((error) => {
      if (!(error instanceof BackendUnavailableError)) throw error
      backendUnavailable.value = true
    })
}

load()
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
    <div v-else-if="recipes?.length === 0" class="message">
      <div class="box">
        <h2>No recipes yet</h2>
        <p>Add your first recipe to see it here.</p>
        <RouterLink class="btn" to="/recipes/new">New recipe</RouterLink>
      </div>
    </div>
    <ul v-else-if="recipes" class="cards">
      <li v-for="recipe in recipes" :key="recipe.id">
        <RouterLink class="card" :to="`/recipes/${recipe.id}`">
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
  </main>
</template>