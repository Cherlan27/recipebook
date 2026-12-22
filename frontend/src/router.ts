import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'
import RecipeDetailView from './views/RecipeDetailView.vue'
import RecipeFormView from './views/RecipeFormView.vue'
import RecipeListView from './views/RecipeListView.vue'

// Hash mode: the server only ever sees "/", so deep links work with the static mount (ADR-9).
// "/recipes/new" is declared before "/recipes/:id", so "new" is never read as an id (design D1).
export const routes: RouteRecordRaw[] = [
  { path: '/', name: 'recipe-list', component: RecipeListView },
  { path: '/recipes/new', name: 'recipe-form-new', component: RecipeFormView },
  { path: '/recipes/:id', name: 'recipe-detail', component: RecipeDetailView },
  { path: '/recipes/:id/edit', name: 'recipe-form-edit', component: RecipeFormView },
]

export const router = createRouter({ history: createWebHashHistory(), routes })
