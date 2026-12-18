import { Landmark } from 'lucide-react'
import { getBankLogo } from '../utils/brandLogos'
import { formatMaskedAccountNumber } from '../utils/bankAccounts'

export type BankAccountSummary = {
  id?: string
  display_name?: string | null
  bank_name?: string | null
  account_number_masked?: string | null
}

export default function BankAccountLabel({ account, linked = false }: { account?: BankAccountSummary | null; linked?: boolean }) {
  if (!account) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-light-outline-variant/40 bg-light-surface-container-low px-2.5 py-1 font-label text-label-md text-light-on-surface-variant">
        <Landmark className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {linked ? 'Linked account unavailable' : 'Manual · no bank debit'}
      </span>
    )
  }

  const bankName = account.bank_name || 'Bank account'
  const displayName = account.display_name || bankName
  const masked = formatMaskedAccountNumber(account.account_number_masked)
  const logo = getBankLogo(bankName)
  const detail = masked ? `${bankName} · ${masked}` : bankName

  return (
    <span
      className="inline-flex max-w-full items-center gap-2 rounded-full border border-light-outline-variant/40 bg-light-surface-container-low px-2.5 py-1"
      title={`${displayName} · ${detail}`}
    >
      {logo ? (
        <img src={logo.src} alt={logo.alt} loading="lazy" className="h-5 w-5 shrink-0 rounded-sm bg-white object-contain ring-1 ring-light-outline-variant/30" />
      ) : (
        <Landmark className="h-4 w-4 shrink-0 text-light-primary" aria-hidden="true" />
      )}
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate font-label text-label-md text-light-on-surface">{displayName}</span>
        <span className="truncate font-body text-body-sm text-light-on-surface-variant">{detail}</span>
      </span>
    </span>
  )
}
