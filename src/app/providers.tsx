import type { Session, User } from '@supabase/supabase-js'
import type { ReactNode } from 'react'
import { createContext, useContext, useEffect, useState } from 'react'
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase/client'

interface AuthContextType {
  user: User | null
  session: Session | null
  loading: boolean
  isConfigured: boolean
  signIn: (email: string, password: string) => Promise<void>
  signUp: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
  resetPassword: (email: string) => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [isConfigured, setIsConfigured] = useState(false)

  useEffect(() => {
    const checkConfig = () => {
      const url = import.meta.env.VITE_SUPABASE_URL
      const key = import.meta.env.VITE_SUPABASE_ANON_KEY
      setIsConfigured(Boolean(url && key && !url.includes('your-project-ref')))
    }
    checkConfig()

    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s)
      setUser(s?.user ?? null)
      setLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event: string, session: Session | null) => {
      setSession(session)
      setUser(session?.user ?? null)
    })

    return () => subscription.unsubscribe()
  }, [])

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
  }

  const signUp = async (email: string, password: string) => {
    const { error } = await supabase.auth.signUp({ email, password })
    if (error) throw error
  }

  const signOut = async () => {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
    setSession(null)
    setUser(null)
  }

  const resetPassword = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email)
    if (error) throw error
  }

  const value = {
    user,
    session,
    loading,
    isConfigured,
    signIn,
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

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    },
  },
})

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
        <RealtimeSync />
        {children}
      </AuthProvider>
    </QueryClientProvider>
  )
}