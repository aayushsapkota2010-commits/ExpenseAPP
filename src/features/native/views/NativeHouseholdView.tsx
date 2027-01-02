import { NatSkeleton, NatSymbol } from '../components'
import type { HouseholdInvitation, HouseholdMember } from '../../households/householdService'

type Household = { id?: string; name?: string | null; currency_code?: string | null } | null

export interface NativeHouseholdProps {
  isLoading: boolean
  isError: boolean
  errorMessage?: string
  onRetry: () => void
  household: Household
  householdId: string | null
  role: string | null
  canManage: boolean
  isViewingShared: boolean
  sharedMonth?: string | null
  onBackToMyHousehold: () => void
  householdName: string
  onHouseholdNameChange: (v: string) => void
  onCreateHousehold: () => void
  createPending: boolean
  createError?: string
  joinCode: string
  onJoinCodeChange: (v: string) => void
  viewMonth: string
  onViewMonthChange: (v: string) => void
  onJoin: () => void
  joinPending: boolean
  joinError?: string
  editingDetails: boolean
  onStartEdit: () => void
  onCancelEdit: () => void
  detailName: string
  onDetailNameChange: (v: string) => void
  detailCurrency: string
  onDetailCurrencyChange: (v: string) => void
  onSaveDetails: () => void
  saveDetailsPending: boolean
  inviteEmail: string
  onInviteEmailChange: (v: string) => void
  inviteRole: string
  onInviteRoleChange: (v: string) => void
  onInvite: () => void
  invitePending: boolean
  copiedHouseholdId: boolean
  onCopyHouseholdId: () => void
  onShareHousehold: () => void
  showJoin: boolean
  onToggleJoin: () => void
  members: HouseholdMember[]
  membersLoading: boolean
  membersError?: string
  onUpdateRole: (userId: string, role: string) => void
  onTransferOwnership: (member: HouseholdMember) => void
  onRemoveMember: (member: HouseholdMember) => void
  onLeave: () => void
  leavePending: boolean
  invitations: HouseholdInvitation[]
  onCancelInvitation: (inv: HouseholdInvitation) => void
  cancelInvitePending: boolean
  sharedSpend?: number
  memberSpend?: Record<string, number>
  currencyCode?: string
}

const card = 'bg-[var(--nat-surface)] border border-[var(--nat-border)] rounded-[16px]'
const btnPrimary = 'inline-flex items-center justify-center gap-1.5 rounded-full bg-[var(--nat-primary)] text-[var(--nat-on-primary)] px-4 py-2.5 font-semibold text-[14px] leading-[20px] disabled:opacity-60'
const btnSecondary = 'inline-flex items-center justify-center gap-1.5 rounded-full bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] text-[var(--nat-text)] px-4 py-2.5 font-semibold text-[14px] leading-[20px] disabled:opacity-60'
const input = 'w-full rounded-[12px] bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] px-3.5 py-2.5 text-[14px] leading-[20px] text-[var(--nat-text)] placeholder:text-[var(--nat-muted)] focus:bg-[var(--nat-surface)] focus:border-[var(--nat-primary)] focus:ring-1 focus:ring-[var(--nat-primary)] focus:outline-none'
const label = 'font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-text)]'
const iconBtn = 'w-9 h-9 rounded-full bg-[var(--nat-surface)] border border-[var(--nat-border)] text-[var(--nat-muted)] flex items-center justify-center shrink-0'

function roleBadge(role: string) {
  if (role === 'owner') return 'bg-[var(--nat-secondary-container)]/50 text-[var(--nat-on-secondary-container)]'
  if (role === 'admin') return 'bg-[var(--nat-surface-alt)] text-[var(--nat-text)]'
  return 'bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] text-[var(--nat-muted)]'
}
function roleLabel(role: string) { return role === 'owner' ? 'Owner' : role === 'admin' ? 'Admin' : role === 'viewer' ? 'Viewer' : 'Member' }

function formatMoney(amount: number, currency: string, decimals = 0) {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(amount)
  } catch {
    return `${currency} ${amount.toFixed(decimals)}`
  }
}

export default function NativeHouseholdView(p: NativeHouseholdProps) {
  if (p.isLoading) {
    return <div className="flex flex-col gap-4"><NatSkeleton className="h-10 w-40" /><NatSkeleton className="h-44" /><NatSkeleton className="h-44" /></div>
  }

  if (p.isError) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="font-['Space_Grotesk',sans-serif] font-semibold text-[22px] leading-[28px] tracking-[-0.25px] text-[var(--nat-text)]">Household</h1>
        <div className={`${card} p-5 flex flex-col items-center gap-3 text-center`}>
          <span className="w-11 h-11 rounded-full bg-[var(--nat-danger-soft)] text-[var(--nat-danger)] flex items-center justify-center"><NatSymbol name="error" size={22} /></span>
          <p className="font-semibold text-[16px] leading-[22px] text-[var(--nat-text)]">Could not load your household</p>
          <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">{p.errorMessage || 'Please check your connection and try again.'}</p>
          <button type="button" onClick={p.onRetry} className={btnSecondary}>Try again</button>
        </div>
      </div>
    )
  }

  if (!p.household) {
    return (
      <div className="flex flex-col gap-4">
        <div>
          <h1 className="font-['Space_Grotesk',sans-serif] font-semibold text-[22px] leading-[28px] tracking-[-0.25px] text-[var(--nat-text)]">Household</h1>
          <p className="text-[13px] leading-[18px] text-[var(--nat-muted)] mt-0.5">Manage your household and members</p>
        </div>

        <section className={`${card} p-4 flex flex-col gap-3.5`}>
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-[12px] bg-[var(--nat-surface-soft)] text-[var(--nat-muted)] flex items-center justify-center"><NatSymbol name="group" size={22} /></span>
            <div>
              <h2 className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[var(--nat-text)]">Create a household</h2>
              <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">Set up a shared space to track expenses together.</p>
            </div>
          </div>
          <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); p.onCreateHousehold() }}>
            <label className="flex flex-col gap-1">
              <span className={label}>Household name</span>
              <input value={p.householdName} onChange={(e) => p.onHouseholdNameChange(e.target.value)} placeholder="The Smith Family" className={input} />
            </label>
            <p className="text-[12px] leading-[16px] text-[var(--nat-muted)]">Default categories (Food, Transport, Shopping, Bills) are created automatically.</p>
            {p.createError && <p className="text-[13px] leading-[18px] text-[var(--nat-danger)]">{p.createError}</p>}
            <button type="submit" disabled={!p.householdName.trim() || p.createPending} className={btnPrimary}>
              <NatSymbol name="add" size={18} />{p.createPending ? 'Creating...' : 'Create household'}
            </button>
          </form>
        </section>

        <section className={`${card} p-4 flex flex-col gap-3.5`}>
          <div>
            <h2 className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[var(--nat-text)]">View a shared household</h2>
            <p className="text-[13px] leading-[18px] text-[var(--nat-muted)] mt-0.5">Enter a household ID to temporarily view its expenses for a selected month.</p>
          </div>
          <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); p.onJoin() }}>
            <label className="flex flex-col gap-1">
              <span className={label}>Household ID</span>
              <input value={p.joinCode} onChange={(e) => p.onJoinCodeChange(e.target.value)} placeholder="Household ID" className={input} />
            </label>
            <label className="flex flex-col gap-1">
              <span className={label}>Month to view</span>
              <input type="month" value={p.viewMonth} onChange={(e) => p.onViewMonthChange(e.target.value)} className={input} />
            </label>
            <p className="text-[12px] leading-[16px] text-[var(--nat-muted)]">Temporary view only. Your own household and data stay unchanged.</p>
            {p.joinError && <p className="text-[13px] leading-[18px] text-[var(--nat-danger)]">{p.joinError}</p>}
            <button type="submit" disabled={!p.joinCode.trim() || p.joinPending} className={btnSecondary}>
              <NatSymbol name="visibility" size={18} />{p.joinPending ? 'Opening...' : 'View shared household'}
            </button>
          </form>
        </section>
      </div>
    )
  }

  const currency = p.currencyCode || p.household.currency_code || 'USD'
  const memberCount = p.members.length
  const pendingCount = p.invitations.length

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-['Space_Grotesk',sans-serif] font-semibold text-[22px] leading-[28px] tracking-[-0.25px] text-[var(--nat-text)]">Household</h1>
          <p className="text-[13px] leading-[18px] text-[var(--nat-muted)] truncate">{p.household.name} · {memberCount} active members</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {p.isViewingShared ? (
            <button type="button" onClick={p.onBackToMyHousehold} className={iconBtn} aria-label="Back to my household">
              <NatSymbol name="close" size={18} />
            </button>
          ) : (
            <button type="button" onClick={p.onToggleJoin} className={iconBtn} aria-label={p.showJoin ? 'Hide view form' : 'View shared household'}>
              <NatSymbol name={p.showJoin ? 'visibility_off' : 'visibility'} size={18} />
            </button>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--nat-surface)] border border-[var(--nat-border)] px-2.5 py-1 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-muted)]">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--nat-primary)]" aria-hidden="true" />
            <span>Synced</span>
          </span>
        </div>
      </div>

      {p.isViewingShared && (
        <div className="flex items-start gap-2.5 rounded-[14px] bg-[var(--nat-primary-soft)] border border-[var(--nat-border)] p-3">
          <NatSymbol name="visibility" size={18} className="text-[var(--nat-primary)] mt-0.5" />
          <p className="text-[13px] leading-[18px] text-[var(--nat-text)]">
            Viewing <span className="font-semibold">{p.household.name || 'shared household'}</span>{p.sharedMonth ? ` for ${p.sharedMonth}` : ''}. Your own household is unchanged.
          </p>
        </div>
      )}

      {p.showJoin && (
        <section className={`${card} p-4 flex flex-col gap-3`}>
          <h2 className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[var(--nat-text)]">View a shared household</h2>
          <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">Enter a household ID to temporarily view its expenses for a selected month.</p>
          <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); p.onJoin() }}>
            <input value={p.joinCode} onChange={(e) => p.onJoinCodeChange(e.target.value)} placeholder="Household ID" aria-label="Household ID" className={input} />
            <input type="month" value={p.viewMonth} onChange={(e) => p.onViewMonthChange(e.target.value)} aria-label="Month to view" className={input} />
            {p.joinError && <p className="text-[13px] leading-[18px] text-[var(--nat-danger)]">{p.joinError}</p>}
            <button type="submit" disabled={!p.joinCode.trim() || p.joinPending} className={btnSecondary}>{p.joinPending ? 'Opening...' : 'View shared household'}</button>
          </form>
        </section>
      )}

      {p.editingDetails && (
        <section className={`${card} p-4 flex flex-col gap-3`}>
          <h2 className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[var(--nat-text)]">Edit household</h2>
          <label className="flex flex-col gap-1"><span className={label}>Household name</span><input value={p.detailName} onChange={(e) => p.onDetailNameChange(e.target.value)} className={input} /></label>
          <label className="flex flex-col gap-1"><span className={label}>Currency code</span><input value={p.detailCurrency} onChange={(e) => p.onDetailCurrencyChange(e.target.value.toUpperCase().slice(0, 3))} maxLength={3} className={input} /></label>
          <div className="flex gap-2">
            <button type="button" onClick={p.onSaveDetails} disabled={p.saveDetailsPending || !p.detailName.trim() || p.detailCurrency.length !== 3} className={`${btnPrimary} flex-1`}>{p.saveDetailsPending ? 'Saving...' : 'Save'}</button>
            <button type="button" onClick={p.onCancelEdit} className={`${btnSecondary} flex-1`}>Cancel</button>
          </div>
        </section>
      )}

      <section aria-label="Household summary" className="grid grid-cols-2 gap-3">
        <article className={`${card} p-3.5 flex flex-col gap-1`}>
          <span className="font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-muted)]">Shared spend</span>
          <p className="font-['Space_Grotesk',sans-serif] font-semibold text-[22px] leading-[28px] tracking-[-0.25px] text-[var(--nat-text)] tabular-nums">{formatMoney(p.sharedSpend || 0, currency, 2)}</p>
          <span className="text-[13px] leading-[18px] text-[var(--nat-muted)]">This month</span>
        </article>
        <article className={`${card} p-3.5 flex flex-col gap-1`}>
          <span className="font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-muted)]">Members</span>
          <p className="font-['Space_Grotesk',sans-serif] font-semibold text-[22px] leading-[28px] tracking-[-0.25px] text-[var(--nat-text)] tabular-nums">{memberCount} active</p>
          <span className="text-[13px] leading-[18px] text-[var(--nat-muted)]">{pendingCount > 0 ? `${pendingCount} invite pending` : 'No invites pending'}</span>
        </article>
      </section>

      <section aria-label="Invite household member" className={`${card} p-4 flex flex-col gap-3`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[var(--nat-text)]">Invite member</h2>
          <div className="flex items-center gap-2 shrink-0">
            {p.role === 'owner' && !p.editingDetails && (
              <button type="button" onClick={p.onStartEdit} className={iconBtn} aria-label="Edit household details">
                <NatSymbol name="edit" size={17} />
              </button>
            )}
          </div>
        </div>

        {p.canManage ? (
          <form className="flex flex-col gap-2.5" onSubmit={(e) => { e.preventDefault(); p.onInvite() }}>
            <input placeholder="member@gmail.com" aria-label="Member email address" type="email" value={p.inviteEmail} onChange={(e) => p.onInviteEmailChange(e.target.value)} className={input} />
            <div className="flex items-center gap-2">
              <select aria-label="Member role" value={p.inviteRole} onChange={(e) => p.onInviteRoleChange(e.target.value)} className="rounded-full bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] pl-3.5 pr-7 py-2 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-text)]">
                <option value="member">Member</option>
                <option value="admin">Admin</option>
              </select>
              <button type="submit" disabled={!p.inviteEmail.trim() || p.invitePending} className={`${btnPrimary} flex-1 !py-2`}>
                <NatSymbol name="person_add" size={16} />
                <span>{p.invitePending ? '...' : 'Send Invite'}</span>
              </button>
            </div>
          </form>
        ) : (
          <p className="rounded-[12px] bg-[var(--nat-surface-soft)] p-3 text-[13px] leading-[18px] text-[var(--nat-muted)]">Only owners and admins can invite by email. You can still share the household ID.</p>
        )}

        <div className="pt-2 border-t border-[var(--nat-border)] flex flex-col gap-2">
          <p className={label}>Household ID</p>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-[10px] bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] px-3 py-2 font-['Space_Mono',monospace] text-[12px] leading-[16px] text-[var(--nat-text)]">{p.householdId}</code>
            <button type="button" onClick={p.onCopyHouseholdId} className={iconBtn} aria-label="Copy household ID">
              <NatSymbol name={p.copiedHouseholdId ? 'check' : 'content_copy'} size={17} />
            </button>
            <button type="button" onClick={p.onShareHousehold} className={`${btnSecondary} !py-2 !px-3`} aria-label="Share household ID">
              <NatSymbol name="share" size={17} />
              <span>Share</span>
            </button>
          </div>
          <p className="text-[12px] leading-[16px] text-[var(--nat-muted)]">Share this ID so family members can join and see shared expenses.</p>
        </div>
      </section>

      <section aria-label="Household members" className={`${card} p-4 flex flex-col gap-3`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-['Space_Grotesk',sans-serif] font-semibold text-[18px] leading-[24px] tracking-[-0.1px] text-[var(--nat-text)]">Members</h2>
          <div className="flex items-center gap-2">
            <span className="font-['Space_Mono',monospace] text-[13px] leading-[18px] text-[var(--nat-muted)]">{memberCount} total</span>
            {p.role !== 'owner' && !p.isViewingShared && (
              <button type="button" onClick={p.onLeave} disabled={p.leavePending} className="w-8 h-8 rounded-full text-[var(--nat-danger)] flex items-center justify-center disabled:opacity-60" aria-label="Leave household">
                <NatSymbol name="logout" size={16} />
              </button>
            )}
          </div>
        </div>

        {p.membersLoading ? (
          <div className="flex flex-col gap-2">{[1, 2].map((i) => <NatSkeleton key={i} className="h-16" />)}</div>
        ) : p.membersError ? (
          <p className="text-[13px] leading-[18px] text-[var(--nat-danger)]">{p.membersError}</p>
        ) : p.members.length === 0 ? (
          <p className="rounded-[12px] bg-[var(--nat-surface-soft)] p-3 text-center text-[13px] leading-[18px] text-[var(--nat-muted)]">No members found.</p>
        ) : (
          <ul className="divide-y divide-[rgba(190,201,194,0.25)]">
            {p.members.map((m) => {
              const isOwner = m.role === 'owner'
              const canEdit = p.role === 'owner' && !m.is_current_user && !isOwner
              return (
                <li key={m.id} className="py-3 flex flex-col gap-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`w-9 h-9 rounded-full flex items-center justify-center font-semibold text-[12px] leading-[16px] tracking-[0.2px] shrink-0 ${isOwner ? 'bg-[var(--nat-primary)] text-[var(--nat-on-primary)]' : 'bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] text-[var(--nat-text)]'}`}>
                        {(m.display_name || m.email || 'M').charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-semibold text-[14px] leading-[20px] text-[var(--nat-text)] truncate">{m.display_name || 'Member'}</p>
                          <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-semibold text-[12px] leading-[16px] tracking-[0.2px] shrink-0 ${roleBadge(m.role)}`}>
                            {isOwner && <NatSymbol name="crown" size={12} />}{roleLabel(m.role)}
                          </span>
                        </div>
                        <p className="text-[13px] leading-[18px] text-[var(--nat-muted)] truncate">{m.email || 'Email unavailable'}</p>
                      </div>
                    </div>
                    <span className="font-['Space_Grotesk',sans-serif] font-semibold text-[16px] leading-[22px] text-[var(--nat-text)] tabular-nums shrink-0">
                      {formatMoney((p.memberSpend || {})[m.user_id] || 0, currency)}
                    </span>
                  </div>
                  {canEdit && (
                    <div className="flex items-center gap-2 pt-1 border-t border-[var(--nat-border)]">
                      <select value={m.role} onChange={(e) => p.onUpdateRole(m.user_id, e.target.value)} aria-label={`Role for ${m.display_name || m.email}`} className={`${input} !py-2 flex-1`}>
                        <option value="member">Member</option>
                        <option value="admin">Admin</option>
                      </select>
                      <button type="button" onClick={() => p.onTransferOwnership(m)} className="w-9 h-9 rounded-full border border-[var(--nat-border)] bg-[var(--nat-surface)] text-[var(--nat-muted)] flex items-center justify-center shrink-0" aria-label={`Transfer ownership to ${m.display_name || m.email}`}>
                        <NatSymbol name="crown" size={16} />
                      </button>
                      <button type="button" onClick={() => p.onRemoveMember(m)} className="w-9 h-9 rounded-full border border-[rgba(184,74,74,0.2)] bg-[var(--nat-danger-soft)] text-[var(--nat-danger)] flex items-center justify-center shrink-0" aria-label={`Remove ${m.display_name || m.email}`}>
                        <NatSymbol name="person_remove" size={16} />
                      </button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {p.canManage && p.invitations.length > 0 && (
        <section aria-label="Pending invitations" className={`${card} p-4 flex items-center justify-between gap-3`}>
          {p.invitations.map((inv) => (
            <div key={inv.id} className="flex items-center justify-between gap-3 w-full">
              <div className="min-w-0">
                <p className="font-semibold text-[14px] leading-[20px] text-[var(--nat-text)] truncate">{inv.email}</p>
                <p className="text-[13px] leading-[18px] text-[var(--nat-muted)]">Invited {new Date(inv.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · {roleLabel(inv.role)}</p>
              </div>
              <button type="button" onClick={() => p.onCancelInvitation(inv)} disabled={p.cancelInvitePending} className="rounded-full bg-[var(--nat-surface-soft)] border border-[var(--nat-border)] px-3 py-1.5 font-semibold text-[12px] leading-[16px] tracking-[0.2px] text-[var(--nat-muted)] hover:bg-[var(--nat-danger-soft)] hover:text-[var(--nat-danger)] transition-colors duration-[120ms] disabled:opacity-60 shrink-0">
                Revoke
              </button>
            </div>
          ))}
        </section>
      )}
    </div>
  )
}
