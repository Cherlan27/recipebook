import { createApp } from 'vue'
import PrimeVue from 'primevue/config'
import ConfirmationService from 'primevue/confirmationservice'
import ToastService from 'primevue/toastservice'
import '@fontsource/inter/400.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import './style.css'
import App from './App.vue'
import { router } from './router'
import { preset } from './theme'

// Light mode only: darkModeSelector false ignores the system setting (ADR-11).
// The month view starts on Monday, as the mockups and the calendar do (R10).
createApp(App)
  .use(router)
  .use(PrimeVue, {
    locale: { firstDayOfWeek: 1 },
    theme: { preset, options: { darkModeSelector: false } },
  })
  .use(ToastService)
  .use(ConfirmationService)
  .mount('#app')
