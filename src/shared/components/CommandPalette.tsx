import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  CreditCard,
  Tags,
  Target,
  BarChart3,
  RefreshCw,
  Sparkles,
  Users,
  Settings,
  Plus,
  Search,
} from 'lucide-react'

const COMMANDS = [
  { label: 'Go to Dashboard', to: '/', icon: LayoutDashboard, keywords: 'home overview' },
  { label: 'Add New Expense', to: '/expenses/new', icon: Plus, keywords: 'create log spend' },
  { label: 'View Expenses', to: '/expenses', icon: CreditCard, keywords: 'list transactions csv' },
  { label: 'Manage Categories', to: '/categories', icon: Tags, keywords: 'tags' },
  { label: 'Manage Budgets', to: '/budgets', icon: Target, keywords: 'limits alerts' },
  { label: 'View Reports & Analytics', to: '/reports', icon: BarChart3, keywords: 'charts export' },
  { label: 'Recurring Expenses', to: '/recurring', icon: RefreshCw, keywords: 'subscriptions bills' },
  { label: 'AI Financial Intelligence', to: '/ai-insights', icon: Sparkles, keywords: 'coach forecast anomalies' },
  { label: 'Household & Members', to: '/household', icon: Users, keywords: 'family invite' },
  { label: 'Settings', to: '/settings', icon: Settings, keywords: 'profile currency password' },
]

export function CommandPalette() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((prev) => !prev)
      } else if (e.key === 'Escape') {
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  if (!open) return null

  const filtered = COMMANDS.filter((c) => {
    const q = query.toLowerCase().trim()
    if (!q) return true
    return c.label.toLowerCase().includes(q) || c.keywords.includes(q)
  })

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 p-4 pt-24 backdrop-blur-xs"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command or search... (Esc to close)"
            className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
          />
          <kbd className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">ESC</kbd>
        </div>
        <div className="max-h-80 overflow-y-auto p-2">
          {filtered.map((cmd) => (
            <button
              key={cmd.to}
              type="button"
              onClick={() => {
                navigate(cmd.to)
                setOpen(false)
                setQuery('')
              }}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-slate-700 transition-colors hover:bg-teal-50 hover:text-teal-800"
            >
              <cmd.icon className="h-4 w-4 shrink-0" />
              <span className="font-medium">{cmd.label}</span>
            </button>
          ))}
          {filtered.length === 0 && (
            <p className="py-6 text-center text-sm text-slate-400">No matching commands</p>
          )}
        </div>
      </div>
    </div>
  )
}
