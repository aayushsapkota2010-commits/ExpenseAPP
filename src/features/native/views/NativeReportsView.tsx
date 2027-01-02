import { Link } from 'react-router-dom'
import { NatSkeleton, NatSymbol } from '../components'
import { formatCurrency } from '../../../shared/utils/currency'

export type ReportPeriod = 'month' | '3m' | '6m' | 'all'

export interface NativeReportsProps {
  isLoading: boolean
  hasHousehold: boolean
  period: ReportPeriod
  onPeriodChange: (period: ReportPeriod) => void
  currency: string
  totalFiltered: number
  thisMonthTotal: number
  transactionCount: number
  periodLabel: string
  pieData: Array<{ name: string; value: number }>
  pieTotal: number
  monthly: Array<{ month: string; expenses: number }>
  maxMonthly: number
  hasFilteredExpenses: boolean
  onExportCsv: () => void
  onExportPdf: () => void
  exportingPdf: boolean
}

const DONUT_COLORS = ['#006C49', '#0F766E', '#6CF8BB', '#A6F2D1', '#6F7973', '#B45309', '#823F3A']

const cardClass = 'bg-[var(--nat-surface)] border border-[var(--nat-border)] rounded-[16px]'
const h1Class =
  "font-['Space_Grotesk',sans-serif] font-semibold text-[22px] leading-[28px] tracking-[-0.25px] text-[var(--nat-text)]"
const headlineSmClass =
  "font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[var(--nat-text)]"
const kpiValueClass =
  "font-['Space_Grotesk',sans-serif] font-semibold text-[22px] leading-[28px] tracking-[-0.25px] text-[var(--nat-text)] tabular-nums"
const labelMdClass = 'font-semibold text-[12px] leading-[16px] tracking-[0.2px]'
const labelLgClass = 'font-semibold text-[14px] leading-[20px]'
const bodySmClass = 'text-[13px] leading-[18px] text-[var(--nat-muted)]'

const pillSecondaryClass =
  'inline-flex items-center justify-center gap-1.5 rounded-full bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] text-[var(--nat-text)] px-3.5 py-2 font-semibold text-[12px] leading-[16px] tracking-[0.2px] transition-colors duration-state-change hover:bg-[var(--nat-surface-alt)] disabled:opacity-50 disabled:cursor-not-allowed shrink-0'

function compactCurrencyShort(value: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    notation: 'compact',
    maximumFractionDigits: 1,
  })
    .format(value)
    .replace(/K$/, 'k')
}

function compactAxisNumber(value: number): string {
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 1,
  })
    .format(value)
    .replace(/K$/, 'k')
}

function buildSmoothPath(points: Array<{ x: number; y: number }>, minY: number, maxY: number): string {
  if (points.length === 0) return ''
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`
  const clampY = (v: number) => Math.min(maxY, Math.max(minY, v))
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[Math.min(points.length - 1, i + 2)]
    const cp1x = p1.x + (p2.x - p0.x) / 6
    const cp1y = clampY(p1.y + (p2.y - p0.y) / 6)
    const cp2x = p2.x - (p3.x - p1.x) / 6
    const cp2y = clampY(p2.y - (p3.y - p1.y) / 6)
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`
  }
  return d
}

export default function NativeReportsView({
  isLoading,
  hasHousehold,
  period,
  onPeriodChange,
  currency,
  totalFiltered,
  thisMonthTotal,
  transactionCount,
  periodLabel,
  pieData,
  pieTotal,
  monthly,
  maxMonthly,
  hasFilteredExpenses,
  onExportCsv,
  onExportPdf,
  exportingPdf,
}: NativeReportsProps) {
  if (isLoading) {
    return (
      <div className="flex flex-col gap-4" aria-label="Loading reports">
        <div className="flex flex-col gap-3">
          <NatSkeleton className="h-7 w-28 rounded-[8px]" />
          <NatSkeleton className="h-9 w-full rounded-full" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <NatSkeleton className="h-24 rounded-[16px]" />
          <NatSkeleton className="h-24 rounded-[16px]" />
        </div>
        <NatSkeleton className="h-56 w-full rounded-[16px]" />
        <NatSkeleton className="h-56 w-full rounded-[16px]" />
        <NatSkeleton className="h-56 w-full rounded-[16px]" />
      </div>
    )
  }

  if (!hasHousehold) {
    return (
      <section className={`${cardClass} px-6 py-12 flex flex-col items-center text-center gap-3`}>
        <span className="w-12 h-12 rounded-full bg-[var(--nat-surface-soft)] text-[var(--nat-muted)] flex items-center justify-center">
          <NatSymbol name="bar_chart" size={24} />
        </span>
        <h2 className={headlineSmClass}>No household yet</h2>
        <p className={bodySmClass}>Create a household first to view reports</p>
        <Link
          to="/household"
          className="mt-1 inline-flex items-center justify-center rounded-full bg-[var(--nat-primary)] text-[var(--nat-on-primary)] px-6 py-2.5 font-semibold text-[14px] leading-[20px]"
        >
          Create Household
        </Link>
      </section>
    )
  }

  const donutRadius = 56
  const circumference = 2 * Math.PI * donutRadius
  const positiveSlices = pieTotal > 0 ? pieData.filter((slice) => slice.value > 0) : []
  const donutSegments = positiveSlices.map((slice, index) => {
    const priorValue = positiveSlices.slice(0, index).reduce((sum, s) => sum + s.value, 0)
    const length = (slice.value / pieTotal) * circumference
    const gap = positiveSlices.length > 1 ? Math.min(2, length * 0.2) : 0
    return {
      key: `${slice.name}-${index}`,
      dash: Math.max(length - gap, 0.5),
      offset: -((priorValue / pieTotal) * circumference),
      color: DONUT_COLORS[index % DONUT_COLORS.length],
    }
  })

  const donutAria =
    pieData.length > 0 && pieTotal > 0
      ? `Donut chart showing ${pieData
          .slice(0, 3)
          .map((c) => `${c.name} ${((c.value / pieTotal) * 100).toFixed(1)}%`)
          .join(' and ')}`
      : 'Donut chart showing no expense data'

  const points = monthly.map((m, i) => ({ x: 52 + i * 58, y: 0, month: m.month }))
  const chartMax = Math.max(maxMonthly, 0)
  const yFor = (value: number) => (chartMax > 0 ? 108 - (value / chartMax) * (108 - 16) : 108)
  const linePoints = points.map((p, i) => ({ x: p.x, y: yFor(monthly[i]?.expenses ?? 0) }))
  const linePath = buildSmoothPath(linePoints, 16, 108)
  const areaPath =
    linePoints.length > 0 && chartMax > 0
      ? `${linePath} L ${linePoints[linePoints.length - 1].x.toFixed(1)} 108 L ${linePoints[0].x.toFixed(1)} 108 Z`
      : ''

  const lastMonthLabel = monthly[monthly.length - 1]?.month || ''
  const lastMonthTotal = monthly[monthly.length - 1]?.expenses ?? 0
  const lastMonthShort = formatCurrency(lastMonthTotal, currency).replace(/\.00$/, '')

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className={h1Class}>Reports</h1>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onExportCsv}
              disabled={!hasFilteredExpenses}
              className={pillSecondaryClass}
            >
              <NatSymbol name="download" size={16} />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={onExportPdf}
              disabled={!hasFilteredExpenses || exportingPdf}
              aria-busy={exportingPdf}
              aria-label="Export PDF"
              className={pillSecondaryClass}
            >
              <NatSymbol name="description" size={16} />
              <span>{exportingPdf ? '...' : 'PDF'}</span>
            </button>
          </div>
        </div>

        <select
          aria-label="Report timeframe"
          value={period}
          onChange={(e) => onPeriodChange(e.target.value as ReportPeriod)}
          className="w-full rounded-full bg-[var(--nat-surface)] border border-[rgba(190,201,194,0.5)] px-4 py-2 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-text)] focus:border-[var(--nat-primary)] focus:ring-1 focus:ring-[var(--nat-primary)] focus:outline-none"
        >
          <option value="all">All Time</option>
          <option value="6m">Last 6 Months</option>
          <option value="3m">Last 3 Months</option>
          <option value="month">This Month</option>
        </select>
      </div>

      <section aria-label="Report summary" className="grid grid-cols-2 gap-3">
        <article className={`${cardClass} p-3.5 flex flex-col gap-1`}>
          <h2 className={`${labelMdClass} text-[var(--nat-muted)]`}>Total spending</h2>
          <p className={kpiValueClass}>{formatCurrency(totalFiltered, currency)}</p>
          <p className={bodySmClass}>{periodLabel}</p>
        </article>
        <article className={`${cardClass} p-3.5 flex flex-col gap-1`}>
          <h2 className={`${labelMdClass} text-[var(--nat-muted)]`}>This month</h2>
          <p className={kpiValueClass}>{formatCurrency(thisMonthTotal, currency)}</p>
          <p className={bodySmClass}>Current month</p>
        </article>
        <article className={`${cardClass} col-span-2 px-3.5 py-3 flex items-center justify-between gap-3`}>
          <div>
            <h2 className={`${labelMdClass} text-[var(--nat-muted)]`}>Transactions</h2>
            <p className={bodySmClass}>In selected period</p>
          </div>
          <p className={kpiValueClass}>{transactionCount}</p>
        </article>
      </section>

      <section aria-label="Spending by category" className={`${cardClass} p-4 flex flex-col gap-4`}>
        <div>
          <h2 className={headlineSmClass}>Spending by category</h2>
        </div>

        {pieData.length > 0 && pieTotal > 0 ? (
          <div className="flex items-center justify-between gap-4">
            <svg viewBox="0 0 160 160" className="w-32 h-32 shrink-0" role="img" aria-label={donutAria}>
              <circle cx="80" cy="80" r={donutRadius} fill="none" stroke="var(--nat-surface-soft)" strokeWidth="22" />
              {donutSegments.map((seg) => (
                <circle
                  key={seg.key}
                  cx="80"
                  cy="80"
                  r={donutRadius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="22"
                  strokeDasharray={`${seg.dash} ${circumference}`}
                  strokeDashoffset={seg.offset}
                  transform="rotate(-90 80 80)"
                />
              ))}
            </svg>
            <div className="flex-1 flex flex-col gap-3 min-w-0 max-h-48 overflow-y-auto pr-0.5">
              {pieData.map((c, index) => (
                <div key={c.name} className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: DONUT_COLORS[index % DONUT_COLORS.length] }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className={`${labelLgClass} text-[var(--nat-text)] truncate`}>{c.name}</p>
                    <p className={`${bodySmClass} tabular-nums`}>
                      {formatCurrency(c.value, currency)} ({pieTotal ? ((c.value / pieTotal) * 100).toFixed(1) : '0'}%)
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex h-44 items-center justify-center rounded-[12px] bg-[var(--nat-surface-soft)] px-4 text-center text-[13px] leading-[18px] text-[var(--nat-muted)]">
            No expense data available
          </div>
        )}
      </section>

      <section aria-label="Monthly trend" className={`${cardClass} p-4 flex flex-col gap-3`}>
        <div>
          <h2 className={headlineSmClass}>Monthly trend</h2>
          <p className={bodySmClass}>6-month spending comparison</p>
        </div>

        <div className="flex items-end justify-between gap-2 h-40 pt-4 px-1 border-b border-[var(--nat-border)]">
          {monthly.map((m) => {
            const hasData = m.expenses > 0
            const isMax = chartMax > 0 && m.expenses === chartMax
            const barHeight = hasData ? Math.max(Math.round((m.expenses / chartMax) * 88), 8) : 4
            return (
              <div
                key={m.month}
                className="flex-1 flex flex-col items-center justify-end gap-1.5 h-full"
                title={`${m.month}: ${formatCurrency(m.expenses, currency)}`}
              >
                {isMax && (
                  <span className="font-['Space_Mono',monospace] text-[12px] leading-[16px] text-[var(--nat-primary)] tabular-nums whitespace-nowrap">
                    {compactCurrencyShort(m.expenses, currency)}
                  </span>
                )}
                <div
                  className={`w-7 rounded-t-[12px] ${hasData ? 'bg-[var(--nat-primary)]' : 'bg-[var(--nat-surface-alt)]'}`}
                  style={{ height: `${barHeight}px` }}
                />
                <span
                  className={`${labelMdClass} pb-1.5 ${isMax ? 'text-[var(--nat-text)]' : 'text-[var(--nat-muted)]'}`}
                >
                  {m.month}
                </span>
              </div>
            )
          })}
        </div>
      </section>

      <section aria-label="Spending trend over 6 months" className={`${cardClass} p-4 flex flex-col gap-3`}>
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className={headlineSmClass}>Spending trajectory</h2>
            <p className={bodySmClass}>
              {monthly[0]?.month} to {lastMonthLabel} pace
            </p>
          </div>
          <span className={`inline-flex items-center gap-1.5 ${labelMdClass} text-[var(--nat-primary)] shrink-0`}>
            <span className="w-2 h-2 rounded-full bg-[var(--nat-primary)]" aria-hidden="true" />
            <span className="tabular-nums">{lastMonthShort} {lastMonthLabel}</span>
          </span>
        </div>

        <svg
          viewBox="0 0 360 140"
          className="w-full h-36 overflow-visible"
          role="img"
          aria-label={`Line chart showing spending trend over 6 months, ${formatCurrency(lastMonthTotal, currency)} in ${lastMonthLabel}`}
        >
          <defs>
            <linearGradient id="natMobileSpendingFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--nat-primary)" stopOpacity="0.16" />
              <stop offset="100%" stopColor="var(--nat-primary)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <g fontFamily="'Space Mono', monospace" fontSize="10" fill="var(--nat-muted)" textAnchor="end">
            <text x="34" y="18">{chartMax > 0 ? compactAxisNumber(chartMax) : '0'}</text>
            <line x1="42" y1="14" x2="348" y2="14" stroke="#BEC9C2" strokeOpacity="0.45" strokeDasharray="3 3" />
            <text x="34" y="65">{chartMax > 0 ? compactAxisNumber(chartMax / 2) : '0'}</text>
            <line x1="42" y1="61" x2="348" y2="61" stroke="#BEC9C2" strokeOpacity="0.45" strokeDasharray="3 3" />
            <text x="34" y="112">0</text>
            <line x1="42" y1="108" x2="348" y2="108" stroke="#BEC9C2" strokeOpacity="0.65" />
          </g>
          {areaPath && <path d={areaPath} fill="url(#natMobileSpendingFill)" />}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke="var(--nat-primary)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          <g fill="var(--nat-primary)" stroke="var(--nat-surface)" strokeWidth="2">
            {linePoints.map((p, i) => (
              <circle key={p.x} cx={p.x} cy={p.y} r={i === linePoints.length - 1 ? 4.5 : 3.5}>
                <title>{`${monthly[i]?.month}: ${formatCurrency(monthly[i]?.expenses ?? 0, currency)}`}</title>
              </circle>
            ))}
          </g>
          <g fontFamily="'Geist', sans-serif" fontSize="11" textAnchor="middle">
            {points.map((p, i) => (
              <text
                key={p.x}
                x={p.x}
                y="128"
                fill={i === points.length - 1 ? 'var(--nat-text)' : 'var(--nat-muted)'}
                fontWeight={i === points.length - 1 ? 500 : 400}
              >
                {p.month}
              </text>
            ))}
          </g>
        </svg>
      </section>
    </div>
  )
}
