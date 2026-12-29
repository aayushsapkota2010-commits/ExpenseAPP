import { createClient } from '@supabase/supabase-js'
import type { Database } from '../../types/database'
import { isNativeApp, nativeAuthStorage } from '../native/platform'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY environment variables.')
}

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    flowType: 'pkce',
    detectSessionInUrl: !isNativeApp(),
    persistSession: true,
    autoRefreshToken: true,
    ...(isNativeApp() ? { storage: nativeAuthStorage } : {}),
  },
})

export type Tables = Database[keyof Database]['Tables']
export type Views = Database[keyof Database]['Views']
export type Enums = Database[keyof Database]['Enums']