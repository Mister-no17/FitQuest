export const BACK_EVENT = 'fitquest:navigate-back'

/** Let the visible sheet or nested screen consume Back before changing tabs. */
export function requestInAppBack(): boolean {
  const event = new Event(BACK_EVENT, { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}
