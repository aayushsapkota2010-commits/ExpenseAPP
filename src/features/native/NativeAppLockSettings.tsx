import { useState } from 'react'
import { disableAppLock, setAppLockPin } from '../../lib/native/appLock'
import { nativeHaptic } from '../../lib/native/haptics'
import { NatField, NatSymbol } from './components'
import { NativeBottomSheet } from './NativeBottomSheet'

export function NativeAppLockSettings({
  open,
  onOpenChange,
  enabled,
  onChanged,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  enabled: boolean
  onChanged: (enabled: boolean) => void
}) {
  const [pin, setPin] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const handleOpenChange = (next: boolean) => {
    onOpenChange(next)
    if (!next) {
      setPin('')
      setConfirm('')
      setError(null)
    }
  }

  const save = async () => {
    if (!/^\d{4}$/.test(pin)) {
      setError('Enter a 4-digit PIN.')
      await nativeHaptic('warning')
      return
    }
    if (pin !== confirm) {
      setError('PINs do not match.')
      await nativeHaptic('warning')
      return
    }
    setBusy(true)
    try {
      await setAppLockPin(pin)
      await nativeHaptic('success')
      onChanged(true)
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not enable app lock.')
    } finally {
      setBusy(false)
    }
  }

  const turnOff = async () => {
    setBusy(true)
    try {
      await disableAppLock()
      await nativeHaptic('medium')
      onChanged(false)
      onOpenChange(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <NativeBottomSheet
      open={open}
      onOpenChange={handleOpenChange}
      title="App lock"
      description={enabled ? 'A PIN is required when returning to the app.' : 'Protect your expenses with a 4-digit PIN.'}
      footer={
        enabled ? (
          <button
            type="button"
            className="nat-btn"
            data-variant="danger"
            disabled={busy}
            style={{ width: '100%' }}
            onClick={() => void turnOff()}
          >
            <NatSymbol name="lock_open" size={19} />
            Turn off app lock
          </button>
        ) : (
          <button
            type="button"
            className="nat-btn"
            data-variant="primary"
            disabled={busy}
            style={{ width: '100%' }}
            onClick={() => void save()}
          >
            <NatSymbol name="lock" size={19} />
            Enable app lock
          </button>
        )
      }
    >
      {enabled ? (
        <p className="nat-muted">
          Your PIN is stored as a salted hash on this device. Turn it off to open the app without a PIN.
        </p>
      ) : (
        <div className="nat-stack">
          <NatField label="Choose a 4-digit PIN">
            <input
              className="nat-input"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              pattern="[0-9]*"
              maxLength={4}
              value={pin}
              onChange={(event) => {
                setPin(event.target.value.replace(/\D/g, '').slice(0, 4))
                setError(null)
              }}
              placeholder="••••"
            />
          </NatField>
          <NatField label="Confirm PIN" error={error ?? undefined}>
            <input
              className="nat-input"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              pattern="[0-9]*"
              maxLength={4}
              value={confirm}
              onChange={(event) => {
                setConfirm(event.target.value.replace(/\D/g, '').slice(0, 4))
                setError(null)
              }}
              placeholder="••••"
            />
          </NatField>
        </div>
      )}
    </NativeBottomSheet>
  )
}
