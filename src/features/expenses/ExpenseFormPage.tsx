import { lazy, Suspense, useState, useEffect } from 'react'
import { useNavigate, useParams, useSearchParams, Link } from 'react-router-dom'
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
import { Plus, Sparkles, Camera as CameraIcon, X } from 'lucide-react'
import { toast } from 'sonner'
import { isNativeApp, pickReceiptFromCamera } from '../../lib/native/platform'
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

const NativeExpenseFormView = lazy(() => import('../native/views/NativeExpenseFormView'))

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

export interface ExpenseFormData {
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
  const [searchParams] = useSearchParams()
  const preselectedCategoryId = searchParams.get('category_id') || searchParams.get('categoryId') || ''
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
          const validPreset = preselectedCategoryId && (cats || []).some((c: any) => c.id === preselectedCategoryId)
            ? preselectedCategoryId
            : ''
          reset((prev) => ({ ...prev, bank_account_id: accounts[0]?.id || '', category_id: validPreset }))
        }
      } catch {
        setCategories([])
        setNoCategories(true)
      } finally {
        setDataLoading(false)
      }
    }
    void loadData()
  }, [authLoading, householdId, household?.currency_code, householdLoading, id, preselectedCategoryId, reset, userId])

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

  const handleCameraCapture = async () => {
    try {
      const file = await pickReceiptFromCamera()
      if (!file) return
      setReceiptFile(file)
      void scanReceipt(file)
    } catch (error: any) {
      toast.error(error?.message || 'Could not open camera')
    }
  }

  const pageLoading = authLoading || householdLoading || dataLoading

  if (isNativeApp()) {
    return (
      <Suspense fallback={<div className="nat-stack"><div className="nat-skeleton h-40" /></div>}>
        <NativeExpenseFormView
          isEdit={Boolean(id)}
          pageLoading={pageLoading}
          householdId={householdId}
          noCategories={noCategories}
          bankAccounts={bankAccounts}
          categories={categories}
          register={register}
          setValue={setValue}
          errors={errors}
          handleSubmit={handleSubmit}
          onSubmit={onSubmit}
          currency={currency}
          selectedBankId={selectedBankId}
          selectedCategoryId={selectedCategoryId}
          aiSuggestion={aiSuggestion}
          receiptFile={receiptFile}
          setReceiptFile={setReceiptFile}
          isScanning={isScanning}
          onCameraCapture={() => void handleCameraCapture()}
          onScanReceipt={(file) => void scanReceipt(file)}
          loading={loading}
          onCancel={() => navigate('/expenses')}
        />
      </Suspense>
    )
  }

  return (
    <div className="mx-auto max-w-2xl px-0 pb-28 pt-0 sm:px-4 lg:p-4">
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
            <Link to="/household">Create Household</Link>
          </Button>
        </div>
      ) : (
        <Card className="rounded-none border-x-0 shadow-none sm:rounded-xl sm:border-x lg:shadow-sm">
          <CardHeader className="px-4 pb-3 pt-4 sm:p-6">
            <CardTitle>{id ? 'Edit Expense' : 'Add New Expense'}</CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-6 pt-0 sm:px-6 lg:p-6 lg:pt-0">
            {noCategories ? (
              <div className="text-center py-12">
                <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
                  <Plus className="h-6 w-6 text-muted-foreground" />
                </div>
                <h3 className="text-lg font-medium text-foreground mb-2">No categories yet</h3>
                <p className="text-muted-foreground mb-6">Create categories first in the Categories page</p>
                <Button variant="outline" asChild>
                  <Link to="/categories">Create Categories</Link>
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
                      <SelectTrigger className="h-12 text-base sm:h-10 sm:text-sm">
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
                <div className="grid grid-cols-1 gap-5 sm:gap-6 md:grid-cols-2">
                  <div className="space-y-2 md:order-2">
                    <Label className="text-base font-semibold md:text-sm">Amount</Label>
                    <div className="flex items-center gap-3">
                      <Input
                        {...register('amount')}
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.01"
                        placeholder="0.00"
                        className={`h-14 flex-1 text-2xl font-semibold tabular-nums md:h-10 md:text-sm ${errors.amount ? 'border-destructive' : ''}`}
                      />
                      <span className="shrink-0 font-label text-label-lg text-muted-foreground">{currency}</span>
                    </div>
                    {errors.amount && <p className="text-sm text-destructive">{errors.amount.message}</p>}
                  </div>

                  <div className="space-y-2 md:order-1">
                    <Label>Category</Label>
                    <Select value={selectedCategoryId} onValueChange={(val: string) => setValue('category_id', val)}>
                      <SelectTrigger className="h-12 text-base sm:h-10 sm:text-sm">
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
                </div>

                <div className="grid grid-cols-1 gap-5 sm:gap-6 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Currency</Label>
                    <Select value={currency} onValueChange={(val: string) => setValue('currency_code', val)}>
                      <SelectTrigger className="h-12 text-base sm:h-10 sm:text-sm">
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
                    <Input {...register('expense_date')} type="date" className="h-12 text-base sm:h-10 sm:text-sm" />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Description</Label>
                  <Input
                    {...register('description')}
                    placeholder="e.g. Grocery shopping"
                    className="h-12 text-base sm:h-10 sm:text-sm"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="receipt">Receipt (optional)</Label>
                  {isNativeApp() && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isScanning}
                      onClick={() => void handleCameraCapture()}
                      className="h-12 w-full justify-center gap-2 text-base sm:h-10 sm:w-auto sm:text-sm"
                    >
                      <CameraIcon className="h-4 w-4" aria-hidden="true" />
                      {isScanning ? 'Scanning receipt...' : 'Take receipt photo'}
                    </Button>
                  )}
                  <Input
                    id="receipt"
                    type="file"
                    accept="image/*,.pdf"
                    onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                    className="h-12 text-base sm:h-10 sm:text-sm"
                  />
                  {receiptFile && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs text-foreground">
                        <span className="max-w-[200px] truncate">{receiptFile.name}</span>
                        <button
                          type="button"
                          aria-label="Remove selected receipt"
                          onClick={() => setReceiptFile(null)}
                          className="inline-flex h-5 w-5 items-center justify-center rounded-full hover:bg-muted-foreground/20"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isScanning}
                        onClick={() => scanReceipt(receiptFile)}
                      >
                        {isScanning ? 'Scanning receipt...' : 'Scan receipt with AI'}
                      </Button>
                    </div>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Uploads to Supabase Storage. AI scan fills amount, merchant, date, and currency from receipt images.
                  </p>
                </div>

                <CardFooter className="hidden gap-2 lg:flex">
                  <Button type="submit" className="w-full" disabled={loading || bankAccounts.length === 0}>
                    {loading ? 'Saving...' : id ? 'Update Expense' : 'Add Expense'}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => navigate('/expenses')}>
                    Cancel
                  </Button>
                </CardFooter>

                <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 flex items-center justify-between gap-3 border-t border-light-outline-variant bg-light-surface-container-lowest/95 px-4 py-3 backdrop-blur-sm lg:hidden">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 flex-1"
                    onClick={() => navigate('/expenses')}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    className="h-11 flex-[2]"
                    disabled={loading || bankAccounts.length === 0}
                  >
                    {loading ? 'Saving...' : id ? 'Update Expense' : 'Add Expense'}
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}