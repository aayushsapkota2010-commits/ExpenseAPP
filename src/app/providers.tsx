import type { Session, User } from '@supabase/supabase-js'
import type { ReactNode } from 'react'
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query'
import { App as CapApp } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { toast } from 'sonner'
import { supabase } from '../lib/supabase/client'
import {
  APP_SCHEME,
  AUTH_CALLBACK_URL,
  NATIVE_OAUTH_DONE_EVENT,
  RESET_CALLBACK_URL,
  isNativeApp,
} from '../lib/native/platform'

let nativeOAuthInProgress = false

function notifyNativeOAuthDone() {
  window.dispatchEvent(new Event(NATIVE_OAUTH_DONE_EVENT))
}

interface AuthContextType {
  user: User | null
  session: Session | null
  loading: boolean
  isConfigured: boolean
  signIn: (email: string, password: string) => Promise<void>
  signInWithGoogle: () => Promise<void>
  signUp: (email: string, password: string, fullName?: string) => Promise<void>
  signOut: () => Promise<void>
  resetPassword: (email: string) => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [isConfigured, setIsConfigured] = useState(false)
  const handledDeepLinks = useRef<Set<string>>(new Set())

  useEffect(() => {
    const checkConfig = () => {
      const url = import.meta.env.VITE_SUPABASE_URL
      const key = import.meta.env.VITE_SUPABASE_ANON_KEY
      setIsConfigured(Boolean(url && key && !url.includes('your-project-ref')))
    }
    checkConfig()

    const clearOAuthCallbackParams = (includeCode: boolean) => {
      const url = new URL(window.location.href)
      const search = new URLSearchParams(url.search)
      const hash = new URLSearchParams(url.hash.replace(/^#/, ''))
      const error = search.get('error') || hash.get('error')
      const errorDescription = search.get('error_description') || hash.get('error_description')
      if (error || errorDescription) {
        toast.error('Google sign-in failed', {
          description: decodeURIComponent(errorDescription || error || 'Authentication was cancelled.').slice(0, 300),
        })
      }
      const keys = ['error', 'error_description', 'error_code', 'code', 'state', 'flowState']
      for (const key of keys) {
        if (includeCode || !['code', 'state', 'flowState'].includes(key)) {
          search.delete(key)
          hash.delete(key)
        }
      }
      const nextUrl = `${url.pathname}${search.toString() ? `?${search.toString()}` : ''}${hash.toString() ? `#${hash.toString()}` : ''}`
      if (nextUrl !== `${url.pathname}${url.search}${url.hash}`) {
        window.history.replaceState(window.history.state, '', nextUrl)
      }
    }

    clearOAuthCallbackParams(false)

    supabase.auth
      .getSession()
      .then(({ data: { session: s } }) => {
        setSession(s)
        setUser(s?.user ?? null)
        setLoading(false)
        clearOAuthCallbackParams(true)
      })
      .catch(() => {
        setLoading(false)
        clearOAuthCallbackParams(true)
      })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event: string, session: Session | null) => {
      setSession(session)
      setUser(session?.user ?? null)
    })

    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!isNativeApp()) return

    const handleDeepLink = async (rawUrl: string) => {
      if (!rawUrl || handledDeepLinks.current.has(rawUrl)) return
      let url: URL
      try {
        url = new URL(rawUrl)
        if (url.protocol !== `${APP_SCHEME}:`) return
      } catch {
        return
      }
      handledDeepLinks.current.add(rawUrl)
      nativeOAuthInProgress = false

      try {
        await Browser.close()
      } catch {
        // Browser may already be closed.
      }

      const hashParams = new URLSearchParams(url.hash.replace(/^#/, ''))
      const isReset =
        url.host === 'reset-password' ||
        url.pathname.includes('reset-password') ||
        hashParams.get('type') === 'recovery' ||
        url.searchParams.get('type') === 'recovery'

      const oauthError = url.searchParams.get('error') || hashParams.get('error')
      const errorDescription =
        url.searchParams.get('error_description') || hashParams.get('error_description')
      if (oauthError || errorDescription) {
        toast.error('Sign-in failed', {
          description: decodeURIComponent(errorDescription || oauthError || 'Authentication was cancelled.').slice(0, 300),
        })
        notifyNativeOAuthDone()
        return
      }

      const code = url.searchParams.get('code')
      const accessToken = url.searchParams.get('access_token') || hashParams.get('access_token')
      const refreshToken = url.searchParams.get('refresh_token') || hashParams.get('refresh_token')

      try {
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code)
          if (error) throw error
        } else if (accessToken && refreshToken) {
          const { error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          })
          if (error) throw error
        } else {
          notifyNativeOAuthDone()
          return
        }

        window.location.hash = isReset ? '#/reset-password' : '#/'
      } catch (err) {
        toast.error('Could not complete sign-in', {
          description: (err instanceof Error ? err.message : 'Authentication failed.').slice(0, 300),
        })
      } finally {
        notifyNativeOAuthDone()
      }
    }

    const urlHandles = [
      CapApp.addListener('appUrlOpen', (event) => {
        void handleDeepLink(event.url)
      }),
      CapApp.getLaunchUrl().then((launch) => {
        if (launch?.url) void handleDeepLink(launch.url)
      }),
      CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          void supabase.auth.startAutoRefresh()
          void queryClient.invalidateQueries({ queryKey: ['my-plan'] })
          void queryClient.invalidateQueries({ queryKey: ['my-usage'] })
          if (nativeOAuthInProgress) {
            nativeOAuthInProgress = false
            notifyNativeOAuthDone()
          }
        } else {
          void supabase.auth.stopAutoRefresh()
        }
      }),
    ]

    return () => {
      for (const entry of urlHandles) {
        if (entry instanceof Promise) {
          void entry.then((handle) => {
            if (handle && typeof handle.remove === 'function') void handle.remove()
          })
        }
      }
      void supabase.auth.startAutoRefresh()
    }
  }, [])

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
  }

  const signInWithGoogle = async () => {
    const native = isNativeApp()
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: native ? AUTH_CALLBACK_URL : `${window.location.origin}/`,
        skipBrowserRedirect: native,
        queryParams: { prompt: 'select_account' },
      },
    })
    if (error) {
      if (/provider.*not enabled|unsupported provider/i.test(error.message)) {
        throw new Error('Google sign-in is not enabled yet. Enable the Google provider in Supabase Dashboard → Authentication → Providers.')
      }
      throw error
    }
    if (native) {
      if (!data.url) throw new Error('Could not start Google sign-in.')
      nativeOAuthInProgress = true
      try {
        await Browser.open({ url: data.url })
      } catch (openError) {
        nativeOAuthInProgress = false
        throw openError
      }
    }
  }

  const signUp = async (email: string, password: string, fullName?: string) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        ...(fullName?.trim() ? { data: { full_name: fullName.trim() } } : {}),
        ...(isNativeApp() ? { emailRedirectTo: AUTH_CALLBACK_URL } : {}),
      },
    })
    if (error) throw error
  }

  const signOut = async () => {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
    setSession(null)
    setUser(null)
  }

  const resetPassword = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(
      email,
      isNativeApp() ? { redirectTo: RESET_CALLBACK_URL } : undefined,
    )
    if (error) throw error
  }

  const value = {
    user,
    session,
    loading,
    isConfigured,
    signIn,
    signInWithGoogle,
    signUp,
    signOut,
    resetPassword,
  }

  return (
    <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
  )
}

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

function showTopAlert(title: string, description: string) {
  window.dispatchEvent(new CustomEvent('app-alert', { detail: { title, description } }))
}

function describeUiError(error: unknown) {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  if (error && typeof error === 'object') {
    const value = error as { message?: unknown; error?: unknown; error_description?: unknown }
    return String(value.message || value.error || value.error_description || 'An unexpected error occurred.')
  }
  return 'An unexpected error occurred.'
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    },
    mutations: {
      onError: (error) => {
        const message = describeUiError(error).slice(0, 300)
        console.warn('Mutation failed:', error)
        toast.error('Could not complete the action', { description: message })
        showTopAlert('Could not complete the action', message)
      },
    },
  },
})

function GlobalErrorHandler() {
  useEffect(() => {
    const notificationTimestamps = new Map<string, number>()
    const notifyOnce = (detail: string) => {
      const message = describeUiError(detail).slice(0, 300)
      const now = Date.now()
      const previous = notificationTimestamps.get(message) || 0
      if (now - previous < 2_000) return
      notificationTimestamps.set(message, now)
      toast.error('Something went wrong', { description: message })
      showTopAlert('Something went wrong', message)
    }
    const onError = (event: ErrorEvent) => {
      const detail = event.message || 'An unexpected error occurred.'
      console.error('Uncaught error:', event.error || detail)
      notifyOnce(detail)
    }
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const detail = describeUiError(event.reason)
      console.error('Unhandled promise rejection:', event.reason)
      notifyOnce(detail)
    }

    window.addEventListener('error', onError)
    window.addEventListener('unhandledrejection', onUnhandledRejection)
    return () => {
      window.removeEventListener('error', onError)
      window.removeEventListener('unhandledrejection', onUnhandledRejection)
    }
  }, [])
  return null
}

function ReferralCapture() {
  const { user } = useAuth()
  useEffect(() => {
    if (!user) return
    const code = localStorage.getItem('pending-referral-code')
    if (!code) return
    void (async () => {
      try {
        await (supabase as any).rpc('apply_referral_code', { code })
      } finally {
        localStorage.removeItem('pending-referral-code')
      }
    })()
  }, [user])
  return null
}

function RealtimeSync() {
  const qc = useQueryClient()
  useEffect(() => {
    const invalidateAll = () => {
      void qc.invalidateQueries({ queryKey: ['dashboard'] })
      void qc.invalidateQueries({ queryKey: ['household'] })
      void qc.invalidateQueries({ queryKey: ['household-members'] })
      void qc.invalidateQueries({ queryKey: ['household-invitations'] })
      void qc.invalidateQueries({ queryKey: ['expenses'] })
      void qc.invalidateQueries({ queryKey: ['budgets'] })
      void qc.invalidateQueries({ queryKey: ['bank-accounts'] })
      void qc.invalidateQueries({ queryKey: ['bank-transactions'] })
      void qc.invalidateQueries({ queryKey: ['bank-imports'] })
      void qc.invalidateQueries({ queryKey: ['categories'] })
      void qc.invalidateQueries({ queryKey: ['reports'] })
      void qc.invalidateQueries({ queryKey: ['recurring'] })
      void qc.invalidateQueries({ queryKey: ['my-plan'] })
      void qc.invalidateQueries({ queryKey: ['my-usage'] })
    }

    const channel = supabase
      .channel('app-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses' }, invalidateAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bank_transactions' }, invalidateAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bank_accounts' }, invalidateAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bank_transaction_imports' }, invalidateAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'household_members' }, invalidateAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'household_invitations' }, invalidateAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'budgets' }, invalidateAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, invalidateAll)
      .subscribe()

    const onFocus = () => invalidateAll()
    const onOnline = () => invalidateAll()
    window.addEventListener('focus', onFocus)
    window.addEventListener('online', onOnline)
    return () => {
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('online', onOnline)
      void supabase.removeChannel(channel)
    }
  }, [qc])
  return null
}

export const Providers = ({ children }: { children: ReactNode }) => {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <GlobalErrorHandler />
        <ReferralCapture />
        <RealtimeSync />
        {children}
      </AuthProvider>
    </QueryClientProvider>
  )
}