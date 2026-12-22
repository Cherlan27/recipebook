import { ref, type Ref } from 'vue'

/**
 * True when the window is at least `px` wide; updates on `change` (design D3).
 * The detail view uses it to switch between tabs (narrow) and side by side (wide).
 */
export function useMinWidth(px: number): Ref<boolean> {
  const query = window.matchMedia(`(min-width: ${px}px)`)
  const matches = ref(query.matches)
  query.addEventListener('change', (event) => {
    matches.value = event.matches
  })
  return matches
}