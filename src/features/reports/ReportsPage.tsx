import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase/client'
import { BarChart3, Download, FileText } from 'lucide-react'
import { PieChart, Pie, Cell, AreaChart, Area, CartesianGrid, ResponsiveContainer, XAxis, YAxis, Tooltip } from 'recharts'
import { formatCurrency } from '../../shared/utils/currency'
import { useHousehold } from '../../shared/hooks/useHousehold'
import { toast } from 'sonner'
import { arrayBufferToBase64, isNativeApp, shareExportFile } from '../../lib/native/platform'

const NativeReportsView = lazy(() => import('../native/views/NativeReportsView'))

const COLORS = ['#0F766E', '#006C49', '#6CF8BB', '#A6F2D1', '#6F7973', '#B45309', '#823F3A']

const tooltipStyle = {
  borderRadius: 12,
  border: '1px solid #BEC9C2',
  boxShadow: '0 4px 12px rgba(15,23,42,0.06)',
  fontSize: 13,
}

const axisTick = { fill: '#3F4944', fontSize: 11, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace' }
const formatTick = (value: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value)
const compactCurrency = (value: number, currencyCode = 'USD') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: currencyCode, notation: 'compact', maximumFractionDigits: 1 }).format(value)

const pillSecondary =
  'inline-flex cursor-pointer items-center justify-center gap-gutter-sm rounded-full border border-light-outline-variant/40 bg-light-surface-container-low px-gutter-lg py-2.5 font-label text-label-lg text-light-on-surface transition-colors duration-150 hover:bg-light-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary disabled:cursor-not-allowed disabled:opacity-60'

const PERIOD_LABEL: Record<string, string> = {
  all: 'All time',
  month: 'This month',
  '3m': 'Last 3 months',
  '6m': 'Last 6 months',
}

function dominantCurrency(expenses: any[]) {
  const counts: Record<string, number> = {}
  for (const e of expenses) {
    const c = (e.currency_code || '').toUpperCase()
    if (!c) continue
    counts[c] = (counts[c] || 0) + 1
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0]
}

function baseAmount(expense: any) {
  const value = Number(expense?.amount_base ?? expense?.amount)
  return Number.isFinite(value) ? value : 0
}

export default function ReportsPage() {
  const { householdId, household, isLoading: householdLoading } = useHousehold()
  const [period, setPeriod] = useState<'month' | '3m' | '6m' | 'all'>('all')
  const [exportingPdf, setExportingPdf] = useState(false)

  const { data: expenses = [], isLoading: expensesLoading } = useQuery({
    queryKey: ['reports', 'expenses', householdId],
    enabled: !!householdId,
    queryFn: async () => {
      const { data: e } = await supabase
        .from('expenses')
        .select('description, amount, amount_base, currency_code, expense_date, categories(name)')
        .eq('household_id', householdId!)
      return (e as any[]) || []
    },
  })

  const isLoading = householdLoading || expensesLoading

  if (!isNativeApp() && isLoading) return <ReportsSkeleton />

  const currency = household?.currency_code || dominantCurrency(expenses) || 'INR'

  if (!isNativeApp() && !householdId) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl bg-light-surface-container-lowest px-6 py-20 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-light-surface-container-low text-light-on-surface-variant">
          <BarChart3 className="h-8 w-8" aria-hidden="true" />
        </div>
        <h3 className="font-headline text-headline-sm text-light-on-surface">No household yet</h3>
        <p className="mb-gutter-lg mt-gutter-xs font-body text-body-md text-light-on-surface-variant">
          Create a household first to view reports
        </p>
        <Link
          to="/household"
          className="inline-flex cursor-pointer items-center justify-center rounded-full bg-light-primary px-gutter-lg py-2.5 font-label text-label-lg text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2"
        >
          Create Household
        </Link>
      </div>
    )
  }

  const now = new Date()
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`

  const filteredExpenses = expenses.filter((e: any) => {
    if (period === 'all') return true
    const d = e.expense_date || ''
    if (period === 'month') return d.startsWith(currentMonthKey)
    const monthsBack = period === '3m' ? 3 : 6
    const cutoff = new Date(now.getFullYear(), now.getMonth() - monthsBack + 1, 1).toISOString().split('T')[0]
    return d >= cutoff
  })

  const categoryTotals: Record<string, number> = {}
  filteredExpenses.forEach((e: any) => {
    const cat = e.categories?.name || 'Uncategorized'
    categoryTotals[cat] = (categoryTotals[cat] || 0) + baseAmount(e)
  })

  const pieData = Object.entries(categoryTotals)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
  const pieTotal = pieData.reduce((sum, d) => sum + d.value, 0)

  const thisMonthTotal = expenses
    .filter((e: any) => (e.expense_date || '').startsWith(currentMonthKey))
    .reduce((sum: number, e: any) => sum + baseAmount(e), 0)

  const totalFiltered = filteredExpenses.reduce((sum: number, e: any) => sum + baseAmount(e), 0)

  const monthlyMap: Record<string, number> = {}
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    monthlyMap[key] = 0
  }
  expenses.forEach((e: any) => {
    const key = (e.expense_date || '').slice(0, 7)
    if (key in monthlyMap) {
      monthlyMap[key] += baseAmount(e)
    }
  })

  const monthly = Object.entries(monthlyMap).map(([key, total]) => {
    const [year, month] = key.split('-')
    const label = new Date(Number(year), Number(month) - 1, 1).toLocaleString('en-US', { month: 'short' })
    return { month: label, expenses: Number(total.toFixed(2)) }
  })

  const maxMonthly = Math.max(...monthly.map((m) => m.expenses), 0)

  const exportToCSV = async () => {
    const headers = ['Date', 'Category', 'Amount', 'Currency']
    const rows = filteredExpenses.map((e: any) => [
      e.expense_date || '',
      `"${(e.categories?.name || 'Uncategorized').replace(/"/g, '""')}"`,
      baseAmount(e).toFixed(2),
      currency,
    ])
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    if (isNativeApp()) {
      try {
        await shareExportFile({ filename: `expenses-report-${currentMonthKey}.csv`, data: csv })
      } catch (error: any) {
        if (!/cancel/i.test(error?.message || '')) {
          toast.error(error?.message || 'Could not share CSV export')
        }
      }
      return
    }
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `expenses-report-${currentMonthKey}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  const exportToPDF = async () => {
    const { jsPDF } = await import('jspdf')
    const doc = new jsPDF({ unit: 'pt', format: 'a4' })
    const pageHeight = doc.internal.pageSize.getHeight()
    const pageWidth = doc.internal.pageSize.getWidth()
    const margin = 40
    let y = margin
    const generated = new Date().toISOString().split('T')[0]
    const pdfAmount = (value: number) => `${currency} ${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    const ensureSpace = (needed: number) => {
      if (y + needed > pageHeight - margin) {
        doc.addPage()
        y = margin
      }
    }

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(18)
    doc.text('Expense Report', margin, y)
    y += 22
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    doc.setTextColor(100, 110, 105)
    doc.text(`${PERIOD_LABEL[period]} | Generated ${generated} | Currency ${currency}`, margin, y)
    doc.setTextColor(30, 40, 35)
    y += 28

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.text('Summary', margin, y)
    y += 17
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    ;[
      `Total spending: ${pdfAmount(totalFiltered)}`,
      `This month: ${pdfAmount(thisMonthTotal)}`,
      `Daily burn rate this month: ${pdfAmount(thisMonthTotal / Math.max(1, now.getDate()))}`,
      `Average per transaction: ${pdfAmount(filteredExpenses.length ? totalFiltered / filteredExpenses.length : 0)}`,
    ].forEach((line) => {
      ensureSpace(16)
      doc.text(line, margin, y)
      y += 14
    })
    y += 10

    ensureSpace(40)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.text('Category breakdown', margin, y)
    y += 17
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    doc.text('Category', margin, y)
    doc.text('Amount', pageWidth - margin, y, { align: 'right' })
    y += 14
    pieData.slice(0, 12).forEach((item: any) => {
      ensureSpace(14)
      const label = item.name.length > 48 ? `${item.name.slice(0, 45)}...` : item.name
      doc.text(label, margin, y)
      doc.text(pdfAmount(item.value), pageWidth - margin, y, { align: 'right' })
      y += 14
    })
    y += 10

    ensureSpace(40)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.text('Monthly trend', margin, y)
    y += 17
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    monthly.forEach((item: any) => {
      ensureSpace(14)
      doc.text(item.month, margin, y)
      doc.text(pdfAmount(item.expenses), pageWidth - margin, y, { align: 'right' })
      y += 14
    })

    doc.addPage()
    y = margin
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.text('Transactions', margin, y)
    y += 20
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    ;['Date', 'Description', 'Category', 'Amount'].forEach((heading, index) => {
      if (index === 0) doc.text(heading, margin, y)
      if (index === 1) doc.text(heading, margin + 90, y)
      if (index === 2) doc.text(heading, margin + 270, y)
      if (index === 3) doc.text(heading, pageWidth - margin, y, { align: 'right' })
    })
    y += 14

    filteredExpenses.forEach((e: any) => {
      ensureSpace(16)
      const description = String(e.description || e.categories?.name || 'Expense')
      const category = String(e.categories?.name || 'Uncategorized')
      doc.text(String(e.expense_date || ''), margin, y)
      doc.text(description.length > 30 ? `${description.slice(0, 27)}...` : description, margin + 90, y)
      doc.text(category.length > 22 ? `${category.slice(0, 19)}...` : category, margin + 270, y)
      doc.text(pdfAmount(baseAmount(e)), pageWidth - margin, y, { align: 'right' })
      y += 13
    })

    const pdfFilename = `expenses-report-${generated}.pdf`
    if (isNativeApp()) {
      try {
        await shareExportFile({
          filename: pdfFilename,
          data: arrayBufferToBase64(doc.output('arraybuffer')),
          base64: true,
        })
      } catch (error: any) {
        if (!/cancel/i.test(error?.message || '')) {
          toast.error(error?.message || 'Could not share PDF export')
        }
      }
      return
    }
    doc.save(pdfFilename)
  }

  if (isNativeApp()) {
    return (
      <Suspense
        fallback={
          <div className="flex flex-col gap-4">
            <div className="h-9 animate-pulse rounded-full bg-[var(--nat-surface-soft)]" />
            <div className="grid grid-cols-2 gap-3">
              <div className="h-24 animate-pulse rounded-[16px] bg-[var(--nat-surface-soft)]" />
              <div className="h-24 animate-pulse rounded-[16px] bg-[var(--nat-surface-soft)]" />
            </div>
          </div>
        }
      >
        <NativeReportsView
          isLoading={isLoading}
          hasHousehold={Boolean(householdId)}
          period={period}
          onPeriodChange={setPeriod}
          currency={currency}
          totalFiltered={totalFiltered}
          thisMonthTotal={thisMonthTotal}
          transactionCount={filteredExpenses.length}
          periodLabel={PERIOD_LABEL[period]}
          pieData={pieData}
          pieTotal={pieTotal}
          monthly={monthly}
          maxMonthly={maxMonthly}
          hasFilteredExpenses={filteredExpenses.length > 0}
          onExportCsv={() => void exportToCSV()}
          onExportPdf={() => {
            if (exportingPdf) return
            setExportingPdf(true)
            void exportToPDF()
              .catch((error: any) => toast.error(error?.message || 'PDF export failed'))
              .finally(() => setExportingPdf(false))
          }}
          exportingPdf={exportingPdf}
        />
      </Suspense>
    )
  }

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Reports</h1>
          <p className="mt-gutter-xs font-body text-body-md text-light-on-surface-variant">
            Spending analytics, category breakdowns, and 6-month trends.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as any)}
            aria-label="Report period"
            className="cursor-pointer rounded-full border border-light-outline-variant/50 bg-light-surface-container-lowest px-gutter-md py-2 font-label text-label-md text-light-on-surface transition-colors duration-150 focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
          >
            <option value="month">This Month</option>
            <option value="3m">Last 3 Months</option>
            <option value="6m">Last 6 Months</option>
            <option value="all">All Time</option>
          </select>
          <button type="button" onClick={exportToCSV} disabled={filteredExpenses.length === 0} className={pillSecondary}>
            <Download className="h-4 w-4" aria-hidden="true" />
            Export CSV
          </button>
          <button type="button" onClick={() => void exportToPDF().catch((error: any) => toast.error(error?.message || 'PDF export failed'))} disabled={filteredExpenses.length === 0} className={pillSecondary}>
            <FileText className="h-4 w-4" aria-hidden="true" />
            Export PDF
          </button>
        </div>
      </div>

      {/* 3-Column Summary KPIs */}
      <section aria-label="Report summary" className="grid grid-cols-1 items-stretch gap-gutter-lg md:grid-cols-3">
        <article className="flex h-full flex-col justify-between gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-gutter-lg">
          <h2 className="font-label text-label-md text-light-on-surface-variant">Total spending</h2>
          <div>
            <p className="font-headline text-display-md tabular-nums text-light-on-surface">{formatCurrency(totalFiltered, currency)}</p>
            <p className="mt-gutter-xs font-body text-body-sm text-light-on-surface-variant">{PERIOD_LABEL[period]}</p>
          </div>
        </article>

        <article className="flex h-full flex-col justify-between gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-gutter-lg">
          <h2 className="font-label text-label-md text-light-on-surface-variant">This month</h2>
          <div>
            <p className="font-headline text-display-md tabular-nums text-light-on-surface">{formatCurrency(thisMonthTotal, currency)}</p>
            <p className="mt-gutter-xs font-body text-body-sm text-light-on-surface-variant">Current month</p>
          </div>
        </article>

        <article className="flex h-full flex-col justify-between gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-gutter-lg">
          <h2 className="font-label text-label-md text-light-on-surface-variant">Transactions</h2>
          <div>
            <p className="font-headline text-display-md tabular-nums text-light-on-surface">{filteredExpenses.length}</p>
            <p className="mt-gutter-xs font-body text-body-sm text-light-on-surface-variant">In selected period</p>
          </div>
        </article>
      </section>

      {/* Charts Grid */}
      <section aria-label="Spending charts" className="grid grid-cols-1 items-stretch gap-gutter-lg lg:grid-cols-2">
        {/* Spending by Category */}
        <div className="flex flex-col gap-gutter-lg rounded-2xl bg-light-surface-container-lowest p-gutter-lg">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">Spending by category</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">Share of total tracked spend</p>
          </div>

          {pieData.length > 0 ? (
            <div className="flex flex-col items-center justify-center gap-gutter-xl py-gutter-md sm:flex-row">
              <div className="h-44 w-44 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={3}
                      stroke="#FFFFFF"
                      strokeWidth={2}
                    >
                      {pieData.map((_, index: number) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} formatter={(value: any) => formatCurrency(Number(value), currency)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex w-full flex-col gap-gutter-md">
                {pieData.map((c, index: number) => (
                  <div key={c.name} className="flex items-center gap-gutter-sm">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: COLORS[index % COLORS.length] }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="truncate font-label text-label-lg text-light-on-surface">{c.name}</p>
                      <p className="font-body text-body-sm tabular-nums text-light-on-surface-variant">
                        {formatCurrency(c.value, currency)} ({pieTotal ? ((c.value / pieTotal) * 100).toFixed(1) : '0'}%)
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex h-52 items-center justify-center font-body text-body-sm text-light-on-surface-variant">
              No expense data available
            </div>
          )}
        </div>

        {/* Monthly Trend */}
        <div className="flex flex-col gap-gutter-lg rounded-2xl bg-light-surface-container-lowest p-gutter-lg">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">Monthly trend</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">Spending trend (6 months)</p>
          </div>
          <div className="flex h-52 items-end justify-between gap-gutter-md border-b border-light-outline-variant/40 px-gutter-sm">
            {monthly.map((m) => {
              const hasData = m.expenses > 0
              const isMax = maxMonthly > 0 && m.expenses === maxMonthly
              const barHeight = hasData ? Math.max((m.expenses / (maxMonthly || 1)) * 132, 6) : 4
              return (
                <div
                  key={m.month}
                  className="flex h-full flex-1 flex-col items-center justify-end gap-gutter-sm"
                  title={`${m.month}: ${formatCurrency(m.expenses, currency)}`}
                >
                  {isMax && (
                    <span className="font-mono text-mono-md tabular-nums text-light-primary">
                      {compactCurrency(m.expenses, currency)}
                    </span>
                  )}
                  <div
                    className={`w-10 rounded-t-md ${hasData ? 'bg-light-primary' : 'bg-light-surface-container'}`}
                    style={{ height: `${barHeight}px` }}
                  />
                  <span
                    className={`pb-2 font-label text-label-md ${isMax ? 'text-light-on-surface' : 'text-light-on-surface-variant'}`}
                  >
                    {m.month}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* Spending Trend (6 Months) */}
      <section
        aria-label="Spending trend over 6 months"
        className="flex flex-col gap-gutter-md rounded-2xl border border-light-outline-variant/40 bg-light-surface-container-lowest p-gutter-lg"
      >
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">Spending Trend (6 Months)</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Month-over-month spend trajectory from {monthly[0]?.month} to {monthly[monthly.length - 1]?.month}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-light-primary" aria-hidden="true" />
            <span className="font-label text-label-md text-light-on-surface-variant">
              Monthly spend ({formatCurrency(monthly[monthly.length - 1]?.expenses ?? 0, currency)} in {monthly[monthly.length - 1]?.month})
            </span>
          </div>
        </div>

        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={monthly} margin={{ top: 16, right: 20, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="spendingTrendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0F766E" stopOpacity={0.18} />
                  <stop offset="100%" stopColor="#0F766E" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="4 4" stroke="#BEC9C2" strokeOpacity={0.45} vertical={false} />
              <XAxis dataKey="month" axisLine={false} tickLine={false} tick={axisTick} tickMargin={8} />
              <YAxis axisLine={false} tickLine={false} tick={axisTick} width={56} tickFormatter={formatTick} />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(value: any) => formatCurrency(Number(value), currency)}
              />
              <Area
                type="monotone"
                dataKey="expenses"
                stroke="#0F766E"
                strokeWidth={2.5}
                fill="url(#spendingTrendFill)"
                dot={{ r: 4, fill: '#0F766E', stroke: '#FFFFFF', strokeWidth: 2 }}
                activeDot={{ r: 6 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  )
}

function ReportsSkeleton() {
  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-col gap-gutter-sm">
        <div className="h-8 w-40 animate-pulse rounded-xl bg-light-surface-container-high" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded-lg bg-light-surface-container-high" />
      </div>
      <div className="grid grid-cols-1 gap-gutter-lg md:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-32 animate-pulse rounded-2xl bg-light-surface-container-lowest" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-gutter-lg lg:grid-cols-2">
        <div className="h-72 animate-pulse rounded-2xl bg-light-surface-container-lowest" />
        <div className="h-72 animate-pulse rounded-2xl bg-light-surface-container-lowest" />
      </div>
      <div className="h-72 animate-pulse rounded-2xl bg-light-surface-container-lowest" />
    </div>
  )
}
