import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { NatSkeleton, NatSymbol } from '../components'
import { NativeBottomSheet } from '../NativeBottomSheet'

export interface NativeCategoriesProps {
  isLoading: boolean
  hasHousehold: boolean
  categories: any[]
  newName: string
  setNewName: (value: string) => void
  createPending: boolean
  onCreate: () => void
  deletePending: boolean
  onDelete: (id: string) => void
}

const iconByKeyword: Array<[string, string]> = [
  ['pizza', 'local_pizza'],
  ['rent', 'home'],
  ['home', 'home'],
  ['food', 'restaurant'],
  ['dining', 'restaurant'],
  ['transport', 'directions_car'],
  ['car', 'directions_car'],
  ['shop', 'shopping_bag'],
  ['bill', 'receipt'],
  ['utilit', 'receipt'],
  ['entertain', 'movie'],
  ['movie', 'movie'],
  ['health', 'medical_services'],
  ['medical', 'medical_services'],
  ['income', 'payments'],
  ['salary', 'payments'],
  ['other', 'category'],
]

const iconByLucideName: Record<string, string> = {
  Utensils: 'restaurant',
  Car: 'directions_car',
  ShoppingBag: 'shopping_bag',
  FileText: 'receipt',
  GameController2: 'sports_esports',
  Heart: 'medical_services',
  ArrowUpRight: 'payments',
  MoreHorizontal: 'category',
}

function iconForCategory(cat: any): string {
  const name = String(cat?.name || '').toLowerCase()
  for (const [keyword, icon] of iconByKeyword) {
    if (name.includes(keyword)) return icon
  }
  const rawIcon = String(cat?.icon || '')
  if (iconByLucideName[rawIcon]) return iconByLucideName[rawIcon]
  if (/^[a-z][a-z0-9_]*$/.test(rawIcon)) return rawIcon
  return 'category'
}

export default function NativeCategoriesView({
  isLoading,
  hasHousehold,
  categories,
  newName,
  setNewName,
  createPending,
  onCreate,
  deletePending,
  onDelete,
}: NativeCategoriesProps) {
  const navigate = useNavigate()
  const [categoryToDelete, setCategoryToDelete] = useState<any | null>(null)

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!newName.trim() || createPending) return
    onCreate()
  }

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4" aria-label="Loading categories">
        <NatSkeleton className="h-12 w-full rounded-[12px]" />
        <NatSkeleton className="h-16 w-full rounded-[16px]" />
        <NatSkeleton className="h-72 w-full rounded-[16px]" />
      </div>
    )
  }

  if (!hasHousehold) {
    return (
      <section className="bg-[var(--nat-surface)] border border-[var(--nat-border)] rounded-[16px] px-6 py-12 flex flex-col items-center text-center gap-3">
        <span className="w-12 h-12 rounded-full bg-[var(--nat-surface-soft)] text-[var(--nat-muted)] flex items-center justify-center">
          <NatSymbol name="sell" size={24} />
        </span>
        <h2 className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[var(--nat-text)]">
          No household yet
        </h2>
        <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">Create a household first to manage categories</p>
        <Link
          to="/household"
          className="mt-1 inline-flex items-center justify-center rounded-full bg-[var(--nat-primary)] text-[var(--nat-on-primary)] px-6 py-2.5 font-semibold text-[14px] leading-[20px]"
        >
          Create Household
        </Link>
      </section>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-['Space_Grotesk',sans-serif] font-semibold text-[22px] leading-[28px] tracking-[-0.25px] text-[var(--nat-text)]">
            Categories
          </h1>
          <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">Organize expenses &amp; sort order</p>
        </div>
        <span className="inline-flex items-center rounded-full bg-[var(--nat-surface)] border border-[var(--nat-border)] px-3 py-1 font-['Space_Mono',monospace] text-[13px] leading-[18px] text-[var(--nat-muted)] tabular-nums shrink-0">
          {categories.length} total
        </span>
      </div>

      <section
        aria-label="Create new category"
        className="bg-[var(--nat-surface)] border border-[var(--nat-border)] rounded-[16px] p-3.5"
      >
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            type="text"
            placeholder="New category name"
            aria-label="New category name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="flex-1 min-w-0 rounded-full bg-[var(--nat-surface-soft)] border border-[rgba(190,201,194,0.6)] px-4 py-2 text-[14px] leading-[20px] text-[var(--nat-text)] placeholder:text-[rgba(63,73,68,0.6)] focus:bg-[var(--nat-surface)] focus:border-[var(--nat-primary)] focus:ring-1 focus:ring-[var(--nat-primary)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!newName.trim() || createPending}
            className="inline-flex items-center justify-center gap-1 rounded-full bg-[var(--nat-primary)] text-[var(--nat-on-primary)] px-4 py-2 font-semibold text-[12px] leading-[16px] tracking-[0.2px] hover:bg-[var(--nat-primary-deep)] transition-colors duration-state-change shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <NatSymbol name="add" size={16} />
            <span>Add</span>
          </button>
        </form>
      </section>

      <section
        aria-label="Expense categories"
        className="bg-[var(--nat-surface)] border border-[var(--nat-border)] rounded-[16px] divide-y divide-[rgba(190,201,194,0.25)] overflow-hidden"
      >
        {categories.map((cat: any) => (
          <article key={cat.id} className="p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-[12px] bg-[var(--nat-surface-soft)] text-[var(--nat-primary)] flex items-center justify-center shrink-0">
                <NatSymbol name={iconForCategory(cat)} size={18} />
              </span>
              <div className="min-w-0">
                <h2 className="font-semibold text-[14px] leading-[20px] text-[var(--nat-text)] truncate">{cat.name}</h2>
                <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">Sort order: {cat.sort_order}</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                aria-label={`Add expense to ${cat.name}`}
                onClick={() => navigate(`/expenses/new?category_id=${encodeURIComponent(cat.id)}`)}
                className="w-8 h-8 rounded-full text-[var(--nat-muted)] hover:bg-[var(--nat-surface-alt)] flex items-center justify-center"
              >
                <NatSymbol name="add" size={18} />
              </button>
              <button
                type="button"
                aria-label={`Delete ${cat.name}`}
                onClick={() => setCategoryToDelete(cat)}
                className="w-8 h-8 rounded-full bg-[var(--nat-surface-soft)] text-[var(--nat-muted)] hover:bg-[var(--nat-danger-soft)] hover:text-[var(--nat-danger)] flex items-center justify-center"
              >
                <NatSymbol name="delete" size={18} />
              </button>
            </div>
          </article>
        ))}
        {categories.length === 0 && (
          <div className="px-6 py-12 flex flex-col items-center text-center gap-2">
            <span className="w-10 h-10 rounded-full bg-[var(--nat-surface-soft)] text-[var(--nat-muted)] flex items-center justify-center mb-1">
              <NatSymbol name="sell" size={20} />
            </span>
            <p className="text-[14px] leading-[20px] text-[var(--nat-muted)]">
              No categories yet. Create your first category above.
            </p>
          </div>
        )}
      </section>

      <NativeBottomSheet
        open={!!categoryToDelete}
        onOpenChange={(open) => {
          if (!open) setCategoryToDelete(null)
        }}
        title={categoryToDelete ? `Delete ${categoryToDelete.name}?` : 'Delete category?'}
        description="Expenses in this category are kept and become uncategorized."
        footer={
          <>
            <button
              type="button"
              className="nat-btn"
              data-variant="secondary"
              onClick={() => setCategoryToDelete(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="nat-btn"
              data-variant="danger"
              disabled={deletePending}
              onClick={() => {
                if (categoryToDelete) onDelete(categoryToDelete.id)
                setCategoryToDelete(null)
              }}
            >
              {deletePending ? 'Deleting...' : 'Delete'}
            </button>
          </>
        }
      >
        <p className="text-[14px] leading-[20px] text-[var(--nat-muted)]">This action cannot be undone.</p>
      </NativeBottomSheet>
    </div>
  )
}
