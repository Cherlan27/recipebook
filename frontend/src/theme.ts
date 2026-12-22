import Aura from '@primeuix/themes/aura'
import { definePreset } from '@primeuix/themes'

/**
 * Aura preset with the app's orange primary palette (design D1, ADR-11).
 * `primary.color` is orange-700 #c2410c; white text on it has 5.2:1 contrast.
 */
export const preset = definePreset(Aura, {
  semantic: {
    primary: {
      50: '#fff7ed',
      100: '#ffedd5',
      200: '#fed7aa',
      300: '#fdba74',
      400: '#fb923c',
      500: '#f97316',
      600: '#ea580c',
      700: '#c2410c',
      800: '#9a3412',
      900: '#7c2d12',
      950: '#431407',
      color: '#c2410c',
      contrastColor: '#ffffff',
      hoverColor: '#9a3412',
      activeColor: '#9a3412',
    },
  },
})