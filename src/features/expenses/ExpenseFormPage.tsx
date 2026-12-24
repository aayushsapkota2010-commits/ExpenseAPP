import { useState, useEffect } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase/client'
import { useAuth } from '../../app/providers'
import { useHousehold } from '../../shared/hooks/useHousehold'
import { Button } from '../../shared/components/ui/button'
import { Input } from '../../shared/components/ui/input'
import { Label } from '../../shared/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../shared/components/ui/select'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '../../shared/components/ui/card'
import { Plus, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { suggestCategory } from '../../shared/utils/aiExpenseParser'
import { demoBankProvider } from '../../lib/banking/demoBankProvider'
import { syncBankTransactionToExpense } from '../../lib/banking/sync'
import { checkBudgetAlerts } from '../../lib/notifications/budgetAlerts'
import type { BankAccount } from '../../lib/banking/types'
import { getBankLogo } from '../../shared/utils/brandLogos'
import { CURRENCIES } from '../../shared/constants/currencies'
import { useExchangeRate } from '../../shared/hooks/useExchangeRate'
import { resolveExchangeRate } from '../../lib/exchange/rates'
import { extractReceipt } from '../../lib/ai/assistant'

function BankLogo({ name }: { name: string }) {
  const logo = getBankLogo(name)
  if (logo) return <img src={logo.src} alt={logo.alt} loading="lazy" className="h-7 w-7 shrink-0 rounded-md bg-white object-contain p-0.5 ring-1 ring-slate-200" />
  const map: Record<string, { short: string; bg: string; fg: string }> = {
    'HDFC Demo Bank': { short: 'H', bg: '#E6EEF7', fg: '#004C8F' },
    'SBI Demo Bank': { short: 'SBI', bg: '#EAF1FC', fg: '#2A6AC8' },
    'ICICI Demo Bank': { short: 'I', bg: '#FDEEE6', fg: '#E35F18' },
    'Axis Demo Bank': { short: 'A', bg: '#F5E9EE', fg: '#7A1F45' },
    'Kotak Demo Bank': { short: 'K', bg: '#FCEBEC', fg: '#D83A3F' },
  }
  const b = map[name] || { short: (name || 'B').slice(0, 1).toUpperCase(), bg: '#EEF2F6', fg: '#344054' }
  return <span aria-hidden="true" className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-label font-semibold" style={{ backgroundColor: b.bg, color: b.fg, fontSize: b.short.length > 2 ? 9 : 11 }}>{b.short}</span>
}

const schema = z.object({
  bank_account_id: z.string().min(1, 'Bank account is required'),
  category_id: z.string().min(1, 'Category is required'),
  amount: z.string().min(1, 'Amount is required').refine((val) => !isNaN(Number(val)) && Number(val) > 0, 'Valid amount required'),
  currency_code: z.string().min(1, 'Currency is required'),
  description: z.string().optional(),
  expense_date: z.string().min(1, 'Date is required'),
})

interface ExpenseFormData {
  bank_account_id: string
  category_id: string
  amount: string
  currency_code: string
  description?: string
  expense_date: string
}

export default function ExpenseFormPage() {
  const { user, loading: authLoading } = useAuth()
  const { myHouseholdId: householdId, household, isLoading: householdLoading } = useHousehold()
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const queryClient = useQueryClient()
  const userId = user?.id
  const [loading, setLoading] = useState(false)
  const [dataLoading, setDataLoading] = useState(true)
  const [categories, setCategories] = useState<any[]>([])
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([])
  const [noCategories, setNoCategories] = useState(false)
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const [isScanning, setIsScanning] = useState(false)

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<ExpenseFormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      bank_account_id: '',
      category_id: '',
      amount: '',
      currency_code: household?.currency_code || 'USD',
      description: '',
      expense_date: new Date().toISOString().split('T')[0],
    },
  })

  const currency = watch('currency_code')
  const rateQuery = useExchangeRate(currency, household?.currency_code)
  const descriptionValue = watch('description') || ''
  const selectedCategoryId = watch('category_id')
  const selectedBankId = watch('bank_account_id')
  const aiSuggestion = descriptionValue.trim().length >= 3 ? suggestCategory(descriptionValue, categories) : null

  useEffect(() => {
    if (!id && household?.currency_code) {
      setValue('currency_code', household.currency_code)
    }
  }, [household?.currency_code, id, setValue])

  useEffect(() => {
    const loadData = async () => {
      if (authLoading || householdLoading) return
      setDataLoading(true)
      try {
        if (!userId || !householdId) {
          setCategories([])
          setBankAccounts([])
          setNoCategories(true)
          return
        }

        const accounts = (await demoBankProvider.listAccounts(userId).catch(() => [] as BankAccount[]))
          .filter((a) => a.bank_name !== 'UPI Imports')
        setBankAccounts(accounts)

        const { data: cats } = await supabase
          .from('categories')
          .select('id, name')
          .eq('household_id', householdId)
          .order('sort_order')
        setCategories(cats || [])
        setNoCategories(!cats || cats.length === 0)

        if (id) {
          const { data: existing } = await (supabase as any)
            .from('expenses')
            .select('*')
            .eq('id', id)
            .maybeSingle()
          if (existing) {
            let bankAccountId = ''
            if (existing.bank_transaction_id) {
              const { data: linkedTxn } = await (supabase as any)
                .from('bank_transactions')
                .select('bank_account_id')
                .eq('id', existing.bank_transaction_id)
                .maybeSingle()
              bankAccountId = linkedTxn?.bank_account_id || ''
            }
            reset({
              bank_account_id: bankAccountId || accounts[0]?.id || '',
              category_id: existing.category_id || '',
              amount: String(existing.amount),
              currency_code: existing.currency_code || household?.currency_code || 'USD',
              description: existing.description || '',
              expense_date: existing.expense_date,
            })
          } else {
            reset((prev) => ({ ...prev, bank_account_id: accounts[0]?.id || '' }))
          }
        } else {
          reset((prev) => ({ ...prev, bank_account_id: accounts[0]?.id || '' }))
        }
      } catch {
        setCategories([])
        setNoCategories(true)
      } finally {
        setDataLoading(false)
      }
    }
    void loadData()
  }, [authLoading, householdId, household?.currency_code, householdLoading, id, reset, userId])

  const scanReceipt = async (file: File) => {
    if (!/^image\//i.test(file.type)) {
      toast.error('OCR works with receipt images (JPG, PNG, WEBP). PDFs can still be uploaded.')
      return
    }
    setIsScanning(true)
    try {
      const result = await extractReceipt(file)
      if (result.amount != null) setValue('amount', String(result.amount))
      if (result.merchant) setValue('description', result.merchant)
      if (result.date) setValue('expense_date', result.date)
      if (result.currency && CURRENCIES.some((option) => option.code === result.currency)) {
        setValue('currency_code', result.currency)
      }
      toast.success('Receipt scanned — review the details before saving')
    } catch (error: any) {
      toast.error(error?.message || 'Could not scan this receipt')
    } finally {
      setIsScanning(false)
    }
  }

  const onSubmit = async (data: ExpenseFormData) => {
    if (!householdId || !user) return
    if (!data.bank_account_id) {
      toast.error('Select a bank account first')
      return
    }

    setLoading(true)
    try {
      const amount = Number(data.amount)
      const baseCurrency = household?.currency_code || 'USD'
      const fromCurrency = data.currency_code || currency || baseCurrency
      const resolved = await resolveExchangeRate(fromCurrency, baseCurrency, rateQuery.data)
      const rate = resolved.rate
      if (resolved.source === 'fallback') {
        toast.warning('Live rate unavailable; saved at 1:1 — check the amount before submitting again')
      }

      let receipt_url: string | undefined
      if (receiptFile) {
        const ext = receiptFile.name.split('.').pop() || 'jpg'
        const path = `${householdId}/${Date.now()}.${ext}`
        const { error: uploadErr } = await supabase.storage.from('receipts').upload(path, receiptFile, { upsert: false })
        if (uploadErr) {
          toast.error(`Receipt upload failed: ${uploadErr.message}`)
        } else {
          const { data: urlData } = supabase.storage.from('receipts').getPublicUrl(path)
          receipt_url = urlData.publicUrl
        }
      }

      const selectedCategory = categories.find((c) => c.id === data.category_id)
      const description = data.description?.trim() || 'Manual expense'

      if (id) {
        const { data: existing } = await (supabase as any).from('expenses').select('bank_transaction_id').eq('id', id).maybeSingle()
        const bankTxnId = existing?.bank_transaction_id
        if (!bankTxnId) {
          throw new Error('This older expense is not linked to a bank account. Add a new expense from a bank account.')
        }
        const updatedTxn = await demoBankProvider.updateTransaction(user.id, bankTxnId, {
          description,
          amount,
          txnType: 'DEBIT',
          categoryName: selectedCategory?.name || 'Other',
          txnDate: data.expense_date,
          merchantName: undefined,
        })
        await syncBankTransactionToExpense(user.id, updatedTxn)
        const { error } = await (supabase.from('expenses') as any).update({
          category_id: data.category_id,
          amount,
          currency_code: fromCurrency,
          amount_base: amount * rate,
          exchange_rate: rate,
          description,
          expense_date: data.expense_date,
          ...(receipt_url ? { receipt_url } : {}),
        }).eq('id', id)
        if (error) throw error
      } else {
        const txn = await demoBankProvider.createTransaction({
          userId: user.id,
          bankAccountId: data.bank_account_id,
          description,
          amount,
          txnType: 'DEBIT',
          categoryName: selectedCategory?.name || 'Other',
          txnDate: data.expense_date,
        })
        const syncRes = await syncBankTransactionToExpense(user.id, txn)
        if (syncRes.status !== 'imported' || !syncRes.expenseId) {
          throw new Error(syncRes.error || 'Expense was recorded in bank but not synced to expenses')
        }
        if (receipt_url || fromCurrency !== baseCurrency) {
          await (supabase.from('expenses') as any).update({
            currency_code: fromCurrency,
            amount_base: amount * rate,
            exchange_rate: rate,
            ...(receipt_url ? { receipt_url } : {}),
          }).eq('id', syncRes.expenseId)
        }
      }

      await checkBudgetAlerts(householdId)

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['expenses'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['budgets'] }),
        queryClient.invalidateQueries({ queryKey: ['bank-accounts'] }),
        queryClient.invalidateQueries({ queryKey: ['bank-transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['bank-imports'] }),
        queryClient.invalidateQueries({ queryKey: ['reports'] }),
      ])

      toast.success('Expense saved and bank balance updated')
      navigate('/expenses')
    } catch (error: any) {
      toast.error(error.message || 'Failed to save expense')
    } finally {
      setLoading(false)
    }
  }

  const pageLoading = authLoading || householdLoading || dataLoading

  return (
    <div className="max-w-2xl mx-auto p-4">
      {pageLoading ? (
        <Card>
          <CardHeader>
            <CardTitle>{id ? 'Edit Expense' : 'Add New Expense'}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="py-12 text-center text-sm text-muted-foreground">Loading expense details...</p>
          </CardContent>
        </Card>
      ) : !householdId ? (
        <div className="text-center py-20">
          <h3 className="text-lg font-medium text-foreground mb-2">No household</h3>
          <p className="text-muted-foreground mb-6">Create a household first to add expenses</p>
          <Button asChild>
            <a href="/household">Create Household</a>
          </Button>
        </div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{id ? 'Edit Expense' : 'Add New Expense'}</CardTitle>
          </CardHeader>
          <CardContent>
            {noCategories ? (
              <div className="text-center py-12">
                <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
                  <Plus className="h-6 w-6 text-muted-foreground" />
                </div>
                <h3 className="text-lg font-medium text-foreground mb-2">No categories yet</h3>
                <p className="text-muted-foreground mb-6">Create categories first in the Categories page</p>
                <Button variant="outline" asChild>
                  <a href="/categories">Create Categories</a>
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
                {bankAccounts.length === 0 ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                    <p className="font-medium">Add a bank account before adding expenses.</p>
                    <p className="mt-1 text-amber-800">Every expense must be linked to a bank transaction so balances and history stay accurate.</p>
                    <Button asChild size="sm" className="mt-3"><Link to="/bank-accounts">Go to Bank Accounts</Link></Button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Label>Bank account</Label>
                    <Select value={selectedBankId} onValueChange={(val: string) => setValue('bank_account_id', val, { shouldValidate: true })}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select bank account" />
                      </SelectTrigger>
                      <SelectContent>
                        {bankAccounts.map((a) => (
                          <SelectItem key={a.id} value={a.id}>
                            <span className="flex items-center gap-2">
                              <BankLogo name={a.bank_name} />
                              <span className="truncate">{a.display_name}</span>
                              <span className="truncate text-slate-500">({a.bank_name})</span>
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {errors.bank_account_id && <p className="text-sm text-destructive">{errors.bank_account_id.message}</p>}
                    <p className="text-xs text-slate-500">This expense will be recorded in the selected account's transaction history and deducted from its balance.</p>
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label>Category</Label>
                    <Select value={selectedCategoryId} onValueChange={(val: string) => setValue('category_id', val)}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        {categories.map((cat) => (
                          <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {errors.category_id && <p className="text-sm text-destructive">{errors.category_id.message}</p>}
                    {aiSuggestion?.id && aiSuggestion.id !== selectedCategoryId && (
                      <button
                        type="button"
                        onClick={() => setValue('category_id', aiSuggestion.id!)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800 hover:bg-teal-100"
                      >
                        <Sparkles className="h-3 w-3" />
                        AI suggests: {aiSuggestion.name} (Apply)
                      </button>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label>Amount</Label>
                    <Input
                      {...register('amount')}
                      type="number"
                      placeholder="0.00"
                      className={errors.amount ? 'border-destructive' : ''}
                    />
                    {errors.amount && <p className="text-sm text-destructive">{errors.amount.message}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label>Currency</Label>
                    <Select value={currency} onValueChange={(val: string) => setValue('currency_code', val)}>
                      <SelectTrigger>
                        <SelectValue placeholder={currency} />
                      </SelectTrigger>
                      <SelectContent>
                        {CURRENCIES.map((option) => (
                          <SelectItem key={option.code} value={option.code}>
                            {option.code} - {option.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>Date</Label>
                    <Input {...register('expense_date')} type="date" />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Description</Label>
                  <Input
                    {...register('description')}
                    placeholder="e.g. Grocery shopping"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="receipt">Receipt (optional)</Label>
                  <Input
                    id="receipt"
                    type="file"
                    accept="image/*,.pdf"
                    onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                  />
                  {receiptFile && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isScanning}
                      onClick={() => scanReceipt(receiptFile)}
                    >
                      {isScanning ? 'Scanning receipt...' : 'Scan receipt with AI'}
                    </Button>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Uploads to Supabase Storage. AI scan fills amount, merchant, date, and currency from receipt images.
                  </p>
                </div>

                <CardFooter className="gap-2">
                  <Button type="submit" className="w-full" disabled={loading || bankAccounts.length === 0}>
                    {loading ? 'Saving...' : id ? 'Update Expense' : 'Add Expense'}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => navigate('/expenses')}>
                    Cancel
                  </Button>
                </CardFooter>
              </form>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}