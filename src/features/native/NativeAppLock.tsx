import { useState } from 'react'
import { verifyAppLockPin } from '../../lib/native/appLock'
import { nativeHaptic } from '../../lib/native/haptics'
import { NatSymbol } from './components'

const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'backspace']

export function NativeAppLock({ onUnlock }: { onUnlock: () => void }) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState(false)
  const [verifying, setVerifying] = useState(false)

  const submit = async (value: string) => {
    if (verifying || value.length < 4) return
    setVerifying(true)
    const ok = await verifyAppLockPin(value)
    if (ok) {
      await nativeHaptic('success')
      onUnlock()
    } else {
      await nativeHaptic('warning')
      setError(true)
      setPin('')
      window.setTimeout(() => setError(false), 700)
    }
    setVerifying(false)
  }

  const press = (key: string) => {
    if (verifying || !key) return
    if (key === 'backspace') {
      setPin((current) => current.slice(0, -1))
      setError(false)
      return
    }
    const next = (pin + key).slice(0, 4)
    setPin(next)
    setError(false)
    if (next.length >= 4) void submit(next)
  }

  return (
    <div className="nat-lock" role="dialog" aria-modal="true" aria-label="App locked">
      <div className="nat-lock-inner">
        <span className="nat-lock-mark"><NatSymbol name="account_balance_wallet" size={30} /></span>
        <h1 className="nat-h1">App locked</h1>
        <p className="nat-muted">Enter your PIN to view your expenses.</p>
        <div className="nat-lock-dots" data-error={error}>
          {[0, 1, 2, 3].map((index) => (
            <span key={index} className="nat-lock-dot" data-filled={index < pin.length} />
          ))}
        </div>
        <div className="nat-lock-keypad">
          {keys.map((key, index) => (
            <button
              key={index}
              type="button"
              disabled={!key || verifying}
              aria-label={key === 'backspace' ? 'Delete digit' : key || undefined}
              className="nat-lock-key"
              onClick={() => press(key)}
            >
              {key === 'backspace' ? <NatSymbol name="backspace" size={24} /> : key}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
