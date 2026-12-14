import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'

const native = () => Capacitor.isNativePlatform()
const buzz = (pattern:number|number[]) => { try { navigator.vibrate?.(pattern) } catch { /* not supported */ } }

/** A light tick when a set is logged. */
export function tap() { if (native()) void Haptics.impact({ style:ImpactStyle.Light }).catch(() => {}); else buzz(12) }
/** A success buzz for a record or a finished week. */
export function success() { if (native()) void Haptics.notification({ type:NotificationType.Success }).catch(() => {}); else buzz([20, 50, 20]) }
/** The finish-line rumble. */
export async function celebrate() {
  if (!native()) { buzz([30, 70, 30, 70, 90]); return }
  for (const style of [ImpactStyle.Medium, ImpactStyle.Heavy, ImpactStyle.Heavy]) { await Haptics.impact({ style }).catch(() => {}); await new Promise(r => setTimeout(r, 110)) }
  await Haptics.notification({ type:NotificationType.Success }).catch(() => {})
}
