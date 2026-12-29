import { Preferences } from '@capacitor/preferences'
import { isNativeApp } from './platform'

const PIN_KEY = 'expense_app_lock_pin'
const SALT_KEY = 'expense_app_lock_salt'

async function digest(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value)
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

export async function isAppLockEnabled(): Promise<boolean> {
  if (!isNativeApp()) return false
  try {
    const { value } = await Preferences.get({ key: PIN_KEY })
    return Boolean(value)
  } catch {
    return false
  }
}

export async function setAppLockPin(pin: string): Promise<void> {
  if (!isNativeApp()) return
  if (!/^\d{4}$/.test(pin)) throw new Error('Enter a 4-digit PIN')
  const saltBytes = crypto.getRandomValues(new Uint8Array(16))
  const salt = Array.from(saltBytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
  const hash = await digest(`${salt}:${pin}`)
  await Preferences.set({ key: SALT_KEY, value: salt })
  await Preferences.set({ key: PIN_KEY, value: hash })
}

export async function verifyAppLockPin(pin: string): Promise<boolean> {
  if (!isNativeApp()) return true
  try {
    const [{ value: hash }, { value: salt }] = await Promise.all([
      Preferences.get({ key: PIN_KEY }),
      Preferences.get({ key: SALT_KEY }),
    ])
    if (!hash || !salt) return true
    const candidate = await digest(`${salt}:${pin}`)
    return candidate === hash
  } catch {
    return false
  }
}

export async function disableAppLock(): Promise<void> {
  if (!isNativeApp()) return
  await Promise.all([
    Preferences.remove({ key: PIN_KEY }),
    Preferences.remove({ key: SALT_KEY }),
  ])
}
