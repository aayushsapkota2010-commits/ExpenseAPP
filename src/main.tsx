import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/instrument-sans'
import '@fontsource-variable/red-hat-display'
import '@fontsource-variable/spline-sans-mono'
import '@fontsource-variable/material-symbols-outlined/fill.css'
import './index.css'
import { Providers } from './app/providers'
import App from './app/App'
import { configureNativeChrome, isNativeApp } from './lib/native/platform'

if (isNativeApp()) {
  document.documentElement.dataset.platform = 'native'
  void import('./styles/native.css')
  void configureNativeChrome()
  if ('serviceWorker' in navigator) {
    void navigator.serviceWorker.getRegistrations().then((registrations) => {
      for (const registration of registrations) void registration.unregister()
    })
  }
} else if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void import('virtual:pwa-register').then(({ registerSW }) => {
    registerSW()
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Providers>
      <App />
    </Providers>
  </StrictMode>,
)
