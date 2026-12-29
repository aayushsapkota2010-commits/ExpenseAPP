import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'
import { isNativeApp } from './platform'

export type NativeHapticKind = 'light' | 'medium' | 'success' | 'warning'

export async function nativeHaptic(kind: NativeHapticKind = 'light'): Promise<void> {
  if (!isNativeApp()) return
  try {
    if (kind === 'success') {
      await Haptics.notification({ type: NotificationType.Success })
    } else if (kind === 'warning') {
      await Haptics.notification({ type: NotificationType.Warning })
    } else {
      await Haptics.impact({ style: kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light })
    }
  } catch {
    // Haptics are unavailable on some devices.
  }
}
