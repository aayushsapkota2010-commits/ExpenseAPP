import { createClient } from '@supabase/supabase-js'
import type { Database } from '../../types/database'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = createClient<Database>(
  supabaseUrl || '',
  supabaseAnonKey || ''
)

export type Tables = Database[keyof Database]['Tables']
export type Views = Database[keyof Database]['Views']
export type Enums = Database[keyof Database]['Enums']