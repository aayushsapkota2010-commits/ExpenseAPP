import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase/client'
import { useAuth } from '../../app/providers'

export function useHousehold() {
  const { user } = useAuth()

  const query = useQuery({
    queryKey: ['household', user?.id],
    enabled: !!user?.id,
    staleTime: 1000 * 60 * 5,
    queryFn: async () => {
      const { data: member, error } = (await supabase
        .from('household_members')
        .select('household_id, role, households(*)')
        .eq('user_id', user!.id)
        .order('joined_at', { ascending: true })
        .limit(1)
        .maybeSingle()) as any

      if (error) throw error
      return {
        householdId: member?.household_id ? String(member.household_id) : null,
        household: member?.households ?? null,
        role: member?.role ?? null,
      }
    },
  })

  return {
    householdId: query.data?.householdId ?? null,
    household: query.data?.household ?? null,
    role: query.data?.role ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}
