import { supabase } from '../../lib/supabase/client'
import { checkBudgetAlerts } from '../notifications/budgetAlerts'
import {
  getOfflineExpenses,
  saveOfflineExpense,
  addToSyncQueue,
  getSyncQueue,
  removeFromSyncQueue,
} from '../../lib/pwa/offlineDB'

export const queueExpenseSync = async (expense: any) => {
  const id = `offline-${Date.now()}-${Math.random().toString(36).slice(2)}`
  await saveOfflineExpense({
    ...expense,
    id,
    status: 'pending',
    createdAt: Date.now(),
  })
  await addToSyncQueue({
    id,
    type: 'create',
    entity: 'expense',
    data: expense,
    timestamp: Date.now(),
    retries: 0,
  })
}

export const processSyncQueue = async () => {
  const queue = await getSyncQueue()
  for (const item of queue) {
    try {
      if (item.type === 'create' && item.entity === 'expense') {
        const { data, error } = await supabase
          .from('expenses')
          .insert(item.data as any)
          .select()
          .single() as any

        if (error) throw error

        await saveOfflineExpense({
          ...item.data,
          id: item.id,
          serverId: data.id,
          status: 'synced',
          createdAt: Date.now(),
        })
        await removeFromSyncQueue(item.id)
        await checkBudgetAlerts((item.data as any)?.household_id)
      }
    } catch (err) {
      console.error('Sync failed for item', item.id, err)
    }
  }
}