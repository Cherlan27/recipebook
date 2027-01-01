import type { VueWrapper } from '@vue/test-utils'

/**
 * Reaches the delete confirmation the way the page does (issue #54): the
 * menu "⋯" opens and its entry "Delete recipe" is pressed. The entry emits
 * `delete`, which opens the confirmation of the detail view.
 */
export async function pressDelete(wrapper: VueWrapper) {
  await wrapper.get('button[aria-label="More actions"]').trigger('click')
  await wrapper.get('[role="menuitem"]').trigger('click')
}