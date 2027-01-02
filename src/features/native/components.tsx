import type { CSSProperties, ReactNode } from 'react'
import { cn } from '../../shared/components/ui/button'

export function NatSymbol({
  name,
  size = 20,
  filled = false,
  className,
}: {
  name: string
  size?: number
  filled?: boolean
  className?: string
}) {
  return (
    <span
      className={cn('material-symbols-outlined', className)}
      style={{
        fontSize: `${size}px`,
        lineHeight: 1,
        fontVariationSettings: filled ? "'FILL' 1" : "'FILL' 0",
      }}
      aria-hidden="true"
    >
      {name}
    </span>
  )
}

export function NatCard({
  children,
  tone,
  className,
  style,
}: {
  children: ReactNode
  tone?: 'hero' | 'soft'
  className?: string
  style?: CSSProperties
}) {
  return (
    <section className={cn('nat-card', className)} data-tone={tone} style={style}>
      {children}
    </section>
  )
}

export function NatProgress({
  pct,
  tone,
}: {
  pct: number
  tone?: 'warning' | 'danger' | 'hero'
}) {
  return (
    <div
      className="nat-progress"
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className="nat-progress-fill" data-tone={tone} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
    </div>
  )
}

export function NatBadge({
  children,
  tone,
  dot,
}: {
  children: ReactNode
  tone?: 'warning' | 'danger' | 'success' | 'hero'
  dot?: boolean
}) {
  return (
    <span className="nat-badge" data-tone={tone}>
      {dot && <span className="nat-dot" />}
      {children}
    </span>
  )
}

export function NatEmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: string
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="nat-empty nat-card">
      <span className="nat-empty-icon">
        <NatSymbol name={icon} size={28} />
      </span>
      <h3 className="nat-h2">{title}</h3>
      {description && <p className="nat-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function NatSkeleton({ className, style }: { className?: string; style?: CSSProperties }) {
  return <div className={cn('nat-skeleton', className)} style={style} aria-hidden="true" />
}

export function NatField({
  label,
  children,
  hint,
  error,
}: {
  label: string
  children: ReactNode
  hint?: string
  error?: string
}) {
  return (
    <div className="nat-field">
      <label className="nat-label">{label}</label>
      {children}
      {error ? <p className="nat-faint" style={{ color: 'var(--nat-danger)' }}>{error}</p> : hint ? <p className="nat-faint">{hint}</p> : null}
    </div>
  )
}

export function NatSectionHead({
  title,
  action,
}: {
  title: string
  action?: ReactNode
}) {
  return (
    <div className="nat-section-head">
      <h2 className="nat-h2">{title}</h2>
      {action}
    </div>
  )
}
