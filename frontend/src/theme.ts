import Aura from '@primeuix/themes/aura'
import { definePreset } from '@primeuix/themes'

/**
 * The `definePreset` of `@primeuix/themes` 2 returns a generic `Preset`
 * that loses the `semantic` token types; this type restores them for reads.
 */
export interface StyledPreset {
  semantic?: {
    primary?: { [step: number]: string }
    colorScheme?: {
      light?: {
        primary?: {
          color?: string
          contrastColor?: string
          hoverColor?: string
          activeColor?: string
        }
      }
    }
  }
}

/**
 * Aura preset with the app's sage green primary palette (issue #32, ADR-14).
 * The light color scheme carries the component colors: Aura derives them from
 * `{primary.500}` and wins over `semantic.primary.color`, so a color set only
 * there never reaches the browser. `color` is sage-600 `#4f6b4a`; white text
 * on it has 5.9:1 contrast. Hover and active are sage-700 `#3d5439` (8.3:1).
 */
export const preset = definePreset(Aura, {
  semantic: {
    primary: {
      50: '#f8faf7',
      100: '#e6ede2',
      200: '#cbd9c4',
      300: '#a9bfa0',
      400: '#839e79',
      500: '#64825b',
      600: '#4f6b4a',
      700: '#3d5439',
      800: '#33452f',
      900: '#2b3928',
      950: '#151f13',
    },
    colorScheme: {
      light: {
        primary: {
          color: '#4f6b4a',
          contrastColor: '#ffffff',
          hoverColor: '#3d5439',
          activeColor: '#3d5439',
        },
      },
    },
  },
}) as typeof Aura & StyledPreset
