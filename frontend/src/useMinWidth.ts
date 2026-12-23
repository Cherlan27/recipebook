import { onUnmounted, ref } from 'vue'

/** True when the viewport is at least `width` px wide (design D9). */
export function useMinWidth(width: number) {
  const query = `(min-width: ${width}px)`
  const list = window.matchMedia(query)
  const matches = ref(list.matches)
  const onChange = (event: MediaQueryListEvent) => {
    matches.value = event.matches
  }
  list.addEventListener('change', onChange)
  onUnmounted(() => list.removeEventListener('change', onChange))
  return matches
}