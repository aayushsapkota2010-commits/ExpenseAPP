import { useEffect, useState } from 'react'
import { AlertTriangle, X } from 'lucide-react'

type AppAlert = {
  id: string
  title: string
  description: string
}

const APP_ALERT_EVENT = 'app-alert'
const recentAlerts = new Map<string, number>()
let nextId = 0

export function AppAlertBanner() {
  const [alerts, setAlerts] = useState<AppAlert[]>([])

  useEffect(() => {
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<{ title?: string; description?: string }>).detail
      const title = String(detail?.title || 'Something went wrong')
      const description = String(detail?.description || '').slice(0, 300)
      const key = `${title}|${description}`
      const now = Date.now()
      if (now - (recentAlerts.get(key) || 0) < 2_000) return
      recentAlerts.set(key, now)
      setAlerts((current) => [...current, { id: `alert-${Date.now()}-${nextId++}`, title, description }].slice(-3))
    }
    window.addEventListener(APP_ALERT_EVENT, listener)
    return () => window.removeEventListener(APP_ALERT_EVENT, listener)
  }, [])

  const dismiss = (id: string) => {
    setAlerts((current) => current.filter((alert) => alert.id !== id))
  }

  if (!alerts.length) return null

  return (
    <div className="fixed inset-x-0 top-0 z-[100] flex flex-col gap-2 p-4" role="alert" aria-live="assertive">
      {alerts.map((alert) => (
        <div key={alert.id} className="mx-auto flex w-full max-w-3xl items-start gap-4 rounded-xl border border-red-300 bg-red-50 px-5 py-4 text-red-950 shadow-[0_12px_32px_rgba(120,20,20,0.18)]">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-700">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-label text-label-lg font-semibold">{alert.title}</p>
            <p className="mt-1 font-body text-body-md text-red-900">{alert.description}</p>
          </div>
          <button
            type="button"
            onClick={() => dismiss(alert.id)}
            aria-label="Dismiss error"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-red-700 transition-colors duration-150 hover:bg-red-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  )
}
