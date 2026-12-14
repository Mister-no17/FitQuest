import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { addDays } from '../domain/dates'
import type { PlannedSession } from '../domain/types'

const FIRST_ID = 4100, LAST_ID = 4199

export const remindersAvailable = () => Capacitor.isNativePlatform()

export async function reminderPermission():Promise<'granted'|'denied'|'prompt'> {
  if (!remindersAvailable()) return 'denied'
  const status = await LocalNotifications.checkPermissions()
  return status.display === 'granted' ? 'granted' : status.display === 'denied' ? 'denied' : 'prompt'
}

export async function requestReminderPermission() {
  if (!remindersAvailable()) return false
  const status = await LocalNotifications.requestPermissions()
  return status.display === 'granted'
}

export interface ReminderPlan { today:string; time:string; sessions:PlannedSession[]; weekCount:(date:string)=>number; target:number }

/** Replace FitQuest's scheduled gym-day reminders with the next two weeks of gym days, plus a Sunday waist check. */
export async function scheduleGymReminders({ today, time, sessions, weekCount, target }:ReminderPlan) {
  if (!remindersAvailable() || (await reminderPermission()) !== 'granted') return 0
  const pending = await LocalNotifications.getPending()
  const ours = pending.notifications.filter(n => n.id >= FIRST_ID && n.id <= LAST_ID)
  if (ours.length) await LocalNotifications.cancel({ notifications:ours.map(n => ({ id:n.id })) })
  const now = Date.now(), notifications = [] as Parameters<typeof LocalNotifications.schedule>[0]['notifications']
  let id = FIRST_ID
  for (let i = 0; i <= 14; i++) {
    const date = addDays(today, i)
    const at = new Date(`${date}T${time}:00+05:30`)
    const session = sessions.find(s => s.localDate === date)
    if (session?.kind === 'strength' && at.getTime() > now) {
      const done = weekCount(date)
      notifications.push({ id:id++, title:`Gym day: ${session.title}`, body:`${done}/${target} sessions this week · about ${session.durationMin} min. Just show up — the app will adjust the rest.`, schedule:{ at, allowWhileIdle:true } })
    }
    if (new Date(`${date}T12:00:00Z`).getUTCDay() === 0) {
      const sunday = new Date(`${date}T09:00:00+05:30`)
      if (sunday.getTime() > now) notifications.push({ id:id++, title:'Sunday check: measure your waist', body:'30 seconds with a tape at belly-button height. It’s the best sign that belly fat is going down.', schedule:{ at:sunday, allowWhileIdle:true } })
    }
  }
  if (notifications.length) await LocalNotifications.schedule({ notifications })
  return notifications.length
}

export async function cancelGymReminders() {
  if (!remindersAvailable()) return
  const pending = await LocalNotifications.getPending()
  const ours = pending.notifications.filter(n => n.id >= FIRST_ID && n.id <= LAST_ID)
  if (ours.length) await LocalNotifications.cancel({ notifications:ours.map(n => ({ id:n.id })) })
}
