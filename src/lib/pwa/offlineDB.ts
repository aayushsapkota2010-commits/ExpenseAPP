import { openDB } from 'idb'
import type { DBSchema, IDBPDatabase } from 'idb'

interface ExpenseDB extends DBSchema {
  expenses: {
    key: string
    value: {
      id: string
      serverId?: string
      householdId: string
      categoryId: string | null
      amount: number
      currencyCode: string
      description: string | null
      expenseDate: string
      tags: string[]
      receiptBlob?: Blob
      createdAt: number
      status: 'pending' | 'synced' | 'failed'
    }
    indexes: { 'by-status': string; 'by-household': string }
  }
  syncQueue: {
    key: string
    value: {
      id: string
      type: 'create' | 'update' | 'delete'
      entity: 'expense' | 'category' | 'budget' | 'recurring_rule'
      data: any
      timestamp: number
      retries: number
    }
    indexes: { 'by-timestamp': number }
  }
}

let dbPromise: Promise<IDBPDatabase<ExpenseDB>> | null = null

export const getDB = async (): Promise<IDBPDatabase<ExpenseDB>> => {
  if (!dbPromise) {
    dbPromise = openDB<ExpenseDB>('expense-offline-db', 1, {
      upgrade(db) {
        const expenseStore = db.createObjectStore('expenses', { keyPath: 'id' })
        expenseStore.createIndex('by-status', 'status')
        expenseStore.createIndex('by-household', 'householdId')

        const syncStore = db.createObjectStore('syncQueue', { keyPath: 'id' })
        syncStore.createIndex('by-timestamp', 'timestamp')
      },
    })
  }
  return dbPromise
}

export const saveOfflineExpense = async (expense: ExpenseDB['expenses']['value']) => {
  const db = await getDB()
  await db.put('expenses', expense)
}

export const getOfflineExpenses = async (status?: string) => {
  const db = await getDB()
  if (status) {
    return db.getAllFromIndex('expenses', 'by-status', status)
  }
  return db.getAll('expenses')
}

export const addToSyncQueue = async (item: ExpenseDB['syncQueue']['value']) => {
  const db = await getDB()
  await db.add('syncQueue', item)
}

export const getSyncQueue = async () => {
  const db = await getDB()
  return db.getAllFromIndex('syncQueue', 'by-timestamp', null)
}

export const removeFromSyncQueue = async (id: string) => {
  const db = await getDB()
  await db.delete('syncQueue', id)
}