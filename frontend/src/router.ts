import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'
import { authGuard } from './auth'
import CalendarView from './views/CalendarView.vue'
import LoginView from './views/LoginView.vue'
import RecipeDetailView from './views/RecipeDetailView.vue'
import RecipeFormView from './views/RecipeFormView.vue'
import RecipeListView from './views/RecipeListView.vue'

// Hash mode: the server only ever sees "/", so deep links work with the static mount (ADR-9).
// "/recipes/new" is declared before "/recipes/:id", so "new" is never read as an id (design D1).
export const routes: RouteRecordRaw[] = [
  { path: '/', name: 'recipe-list', component: RecipeListView },
  { path: '/login', name: 'login', component: LoginView },
  { path: '/recipes/new', name: 'recipe-form-new', component: RecipeFormView },
  { path: '/recipes/:id', name: 'recipe-detail', component: RecipeDetailView },
  { path: '/recipes/:id/edit', name: 'recipe-form-edit', component: RecipeFormView },
  { path: '/calendar', name: 'calendar', component: CalendarView },
]

export const router = createRouter({ history: createWebHashHistory(), routes })

// Every page needs a session; the guard asks the backend once (design D9).
router.beforeEach(authGuard)
