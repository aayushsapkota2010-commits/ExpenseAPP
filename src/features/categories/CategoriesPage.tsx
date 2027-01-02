import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase/client'
import { useHousehold } from '../../shared/hooks/useHousehold'
import { Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { isNativeApp } from '../../lib/native/platform'

const NativeCategoriesView = lazy(() => import('../native/views/NativeCategoriesView'))

const pillPrimary =
  'inline-flex cursor-pointer items-center justify-center gap-gutter-sm rounded-full bg-light-primary px-gutter-lg py-2.5 font-label text-label-lg text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60'
const iconButton =
  'flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-light-on-surface-variant transition-colors duration-150 hover:bg-light-surface-container-high hover:text-light-on-surface'

export default function CategoriesPage() {
  const queryClient = useQueryClient()
  const { householdId, isLoading: householdLoading } = useHousehold()
  const [newName, setNewName] = useState('')

  const { data: categories = [], isLoading: categoriesLoading } = useQuery({
    queryKey: ['categories', householdId],
    enabled: !!householdId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('categories')
        .select('*')
        .eq('household_id', householdId as string)
        .order('sort_order')
      if (error) throw error
      return (data as any[]) || []
    },
  })

  const createMutation = useMutation({
    mutationFn: async (name: string) => {
      if (!householdId) throw new Error('No household')
      const { error } = await (supabase.from('categories') as any).insert({
        household_id: householdId,
        name,
        sort_order: (categories as any[]).length,
      })
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] })
      setNewName('')
      toast.success('Category created')
    },
    onError: (error: any) => toast.error(error.message || 'Failed to create category'),
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase.from('categories') as any).delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] })
      toast.success('Category deleted')
    },
    onError: (error: any) => toast.error(error.message || 'Failed to delete category'),
  })

  const isLoading = householdLoading || (!!householdId && categoriesLoading)

  if (isNativeApp()) {
    return (
      <Suspense fallback={<div className="h-40 animate-pulse rounded-[16px] bg-[var(--nat-surface-soft)]" />}>
        <NativeCategoriesView
          isLoading={isLoading}
          hasHousehold={Boolean(householdId)}
          categories={categories}
          newName={newName}
          setNewName={setNewName}
          createPending={createMutation.isPending}
          onCreate={() => {
            const name = newName.trim()
            if (!name || createMutation.isPending) return
            createMutation.mutate(name)
          }}
          deletePending={deleteMutation.isPending}
          onDelete={(id) => deleteMutation.mutate(id)}
        />
      </Suspense>
    )
  }

  if (isLoading) return <CategoriesSkeleton />

  if (!householdId) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl bg-light-surface-container-lowest px-6 py-20 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-light-surface-container-low text-light-on-surface-variant">
          <Plus className="h-8 w-8" aria-hidden="true" />
        </div>
        <h3 className="font-headline text-headline-sm text-light-on-surface">No household yet</h3>
        <p className="mb-gutter-lg mt-gutter-xs font-body text-body-md text-light-on-surface-variant">
          Create a household first to manage categories
        </p>
        <Link to="/household" className={pillPrimary}>
          Create Household
        </Link>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Categories</h1>
          <p className="mt-gutter-xs font-body text-body-md text-light-on-surface-variant">
            Organize your expenses and customize sort order.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-md">
          <span className="font-mono text-mono-md tabular-nums text-light-on-surface-variant">
            {categories.length} categories
          </span>
          <Link to="/expenses/new" className={pillPrimary}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add expense
          </Link>
        </div>
      </div>

      {/* Add Category Bar */}
      <section aria-label="Create new category" className="rounded-2xl bg-light-surface-container-lowest p-gutter-lg">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!newName.trim() || !householdId) return
            createMutation.mutate(newName)
          }}
          className="flex flex-col items-stretch gap-gutter-md sm:flex-row sm:items-center"
        >
          <input
            type="text"
            placeholder="New category name"
            aria-label="New category name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="flex-1 rounded-full border border-light-outline-variant/50 bg-light-surface-container-low px-gutter-lg py-2.5 font-body text-body-md text-light-on-surface transition-colors duration-150 placeholder:text-light-on-surface-variant/60 focus:border-light-primary focus:bg-light-surface-container-lowest focus:outline-none focus:ring-1 focus:ring-light-primary"
          />
          <button
            type="submit"
            disabled={!newName.trim() || !householdId || createMutation.isPending}
            className={`${pillPrimary} shrink-0`}
          >
            {createMutation.isPending ? 'Adding...' : 'Add category'}
          </button>
        </form>
      </section>

      {/* Categories Grid */}
      <section
        aria-label="Expense categories"
        className="grid grid-cols-1 items-stretch gap-gutter-lg md:grid-cols-2 lg:grid-cols-3"
      >
        {categories.map((cat: any) => (
          <article
            key={cat.id}
            className="flex items-center justify-between gap-gutter-md rounded-2xl bg-light-surface-container-lowest p-gutter-lg"
          >
            <div>
              <h2 className="font-title text-title-md text-light-on-surface">{cat.name}</h2>
              <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">Sort order: {cat.sort_order}</p>
            </div>
            <div className="flex items-center gap-gutter-xs">
              <button
                type="button"
                className={iconButton}
                onClick={() => toast.info('Add expense to ' + cat.name)}
                aria-label={`Add expense to ${cat.name}`}
              >
                <Plus className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-light-surface-container-low text-light-on-surface-variant transition-colors duration-150 hover:bg-light-error-container hover:text-light-on-error-container"
                onClick={() => {
                  if (window.confirm('Delete this category?')) {
                    deleteMutation.mutate(cat.id)
                  }
                }}
                aria-label={`Delete ${cat.name}`}
              >
                <Trash2 className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
            </div>
          </article>
        ))}
      </section>

      {categories.length === 0 && (
        <div className="rounded-2xl bg-light-surface-container-lowest px-6 py-16 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-light-surface-container-low text-light-on-surface-variant">
            <Plus className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="font-body text-body-md text-light-on-surface-variant">No categories yet. Create your first category above.</p>
        </div>
      )}
    </div>
  )
}

function CategoriesSkeleton() {
  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-col gap-gutter-sm">
        <div className="h-8 w-48 animate-pulse rounded-xl bg-light-surface-container-high" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded-lg bg-light-surface-container-high" />
      </div>
      <div className="h-20 animate-pulse rounded-2xl bg-light-surface-container-lowest" />
      <div className="grid grid-cols-1 gap-gutter-lg md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-24 animate-pulse rounded-2xl bg-light-surface-container-lowest" />
        ))}
      </div>
    </div>
  )
}
