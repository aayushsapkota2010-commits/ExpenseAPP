import { Capacitor } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'
import { Browser } from '@capacitor/browser'
import { StatusBar, Style } from '@capacitor/status-bar'
import { Camera, EncodingType } from '@capacitor/camera'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

export const APP_ID = 'com.expensemanager.app'
export const APP_SCHEME = APP_ID
export const AUTH_CALLBACK_URL = `${APP_SCHEME}://auth-callback`
export const RESET_CALLBACK_URL = `${APP_SCHEME}://reset-password`

export function isNativeApp(): boolean {
  if (Capacitor.isNativePlatform()) return true
  const platform = Capacitor.getPlatform()
  if (platform === 'android' || platform === 'ios') return true
  if (typeof window !== 'undefined') {
    const proto = window.location?.protocol || ''
    if (proto === 'capacitor:' || proto === 'file:' || proto === 'ionic:') return true
    if ((window as any).Capacitor?.isNativePlatform?.()) return true
  }
  return false
}

export function getWebBaseUrl(): string {
  const configured = (import.meta.env.VITE_PUBLIC_WEB_URL as string | undefined)?.trim()
  if (configured) return configured.replace(/\/+$/, '')
  return window.location.origin
}

export const nativeAuthStorage = {
  async getItem(key: string): Promise<string | null> {
    const { value } = await Preferences.get({ key })
    return value
  },
  async setItem(key: string, value: string): Promise<void> {
    await Preferences.set({ key, value })
  },
  async removeItem(key: string): Promise<void> {
    await Preferences.remove({ key })
  },
}

export async function configureNativeChrome(): Promise<void> {
  if (!isNativeApp()) return
  try {
    await StatusBar.setOverlaysWebView({ overlay: false })
  } catch {
    // Not supported on all platforms.
  }
  try {
    await StatusBar.setStyle({ style: Style.Dark })
  } catch {
    // Ignore styling failures on unsupported webviews.
  }
  if (Capacitor.getPlatform() === 'android') {
    try {
      await StatusBar.setBackgroundColor({ color: '#F5F8F6' })
    } catch {
      // Ignore background color failures.
    }
  }
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isNativeApp()) {
    await Browser.open({ url })
    return
  }
  window.location.href = url
}

export async function closeExternalBrowser(): Promise<void> {
  if (!isNativeApp()) return
  try {
    await Browser.close()
  } catch {
    // Browser may not be open.
  }
}

export async function pickReceiptFromCamera(): Promise<File | null> {
  if (!isNativeApp()) return null
  try {
    const photo = await Camera.takePhoto({
      quality: 85,
      targetWidth: 1800,
      targetHeight: 1800,
      correctOrientation: true,
      encodingType: EncodingType.JPEG,
      saveToGallery: false,
    })
    const src = photo.webPath || (photo.uri ? Capacitor.convertFileSrc(photo.uri) : undefined)
    if (!src) throw new Error('Camera did not return an image.')
    const response = await fetch(src)
    if (!response.ok) throw new Error('Could not read the captured photo.')
    const blob = await response.blob()
    return new File([blob], `receipt-${Date.now()}.jpg`, { type: blob.type || 'image/jpeg' })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (/cancel|cancelled|canceled/i.test(message)) return null
    throw error
  }
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

export async function shareExportFile(options: {
  filename: string
  data: string
  base64?: boolean
  dialogTitle?: string
}): Promise<void> {
  const safeName = options.filename.replace(/[^a-zA-Z0-9._-]/g, '_')
  const path = `exports/${Date.now()}-${safeName}`
  await Filesystem.writeFile({
    path,
    data: options.data,
    directory: Directory.Cache,
    recursive: true,
    ...(options.base64 ? {} : { encoding: Encoding.UTF8 }),
  })
  const { uri } = await Filesystem.getUri({ path, directory: Directory.Cache })
  await Share.share({
    title: safeName,
    text: safeName,
    url: uri,
    dialogTitle: options.dialogTitle || 'Save or share file',
  })
}
