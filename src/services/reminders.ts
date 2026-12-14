import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { addDays, displayDate } from '../domain/dates'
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

/** "18:30" → "6:30 pm" */
export function clockLabel(time:string) {
  const [h, m] = time.split(':').map(Number)
  return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`
}

const minus = (time:string, minutes:number) => {
  const [h, m] = time.split(':').map(Number), total = Math.max(0, h * 60 + m - minutes)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

export interface ReminderPlan {
  today:string; time:string; sessions:PlannedSession[]; weekCount:(date:string)=>number; target:number
  /** The time you planned for a date, if you planned that week. */
  timeFor?:(date:string)=>string|null
  /** Whether you already trained on a date (no follow-up needed). */
  trained?:(date:string)=>boolean
  /** Whether next week already has a plan (no Sunday planning nudge needed). */
  weekPlanned?:(mondayDate:string)=>boolean
  ifThen?:string; treat?:string
}

/**
 * Replace FitQuest's scheduled reminders for the next two weeks:
 * - gym days: 30 minutes before the time you planned (or at your default reminder time),
 * - the morning after a gym day you haven't logged: "never miss twice",
 * - Sunday morning: measure your waist; Sunday evening: plan next week.
 */
export async function scheduleGymReminders({ today, time, sessions, weekCount, target, timeFor, trained, weekPlanned, ifThen, treat }:ReminderPlan) {
  if (!remindersAvailable() || (await reminderPermission()) !== 'granted') return 0
  await cancelGymReminders()
  const now = Date.now(), notifications = [] as Parameters<typeof LocalNotifications.schedule>[0]['notifications']
  let id = FIRST_ID
  const add = (at:Date, title:string, body:string) => { if (at.getTime() > now && id <= LAST_ID) notifications.push({ id:id++, title, body, schedule:{ at, allowWhileIdle:true } }) }
  const nextStrength = (date:string) => sessions.find(s => s.localDate > date && s.kind === 'strength')
  for (let i = -1; i <= 14; i++) {
    const date = addDays(today, i)
    const session = sessions.find(s => s.localDate === date)
    if (session?.kind === 'strength' && !trained?.(date)) {
      if (i >= 0) {
        const planned = timeFor?.(date) ?? null
        const at = new Date(`${date}T${planned ? minus(planned, 30) : time}:00+05:30`)
        const done = weekCount(date)
        const extra = ifThen ? `If you don’t feel like it: ${ifThen.charAt(0).toLowerCase()}${ifThen.slice(1)}.` : 'Just show up — the app adjusts the rest.'
        add(at, planned ? `Gym at ${clockLabel(planned)}: ${session.title}` : `Gym day: ${session.title}`, `${done}/${target} this week. ${extra}${treat ? ` 🎧 ${treat} is waiting.` : ''}`)
      }
      const next = nextStrength(date)
      add(new Date(`${addDays(date, 1)}T08:30:00+05:30`), 'Never miss twice', `Yesterday slipped — no guilt, it happens. ${session.title} is still next${next ? `, ready for ${displayDate(next.localDate)}` : ''}. Coming back earns double XP.`)
    }
    if (i >= 0 && new Date(`${date}T12:00:00Z`).getUTCDay() === 0) {
      add(new Date(`${date}T09:00:00+05:30`), 'Sunday check: measure your waist', '30 seconds with a tape at belly-button height. It’s the best sign that belly fat is going down.')
      if (!weekPlanned?.(addDays(date, 1))) add(new Date(`${date}T19:00:00+05:30`), 'Plan next week in 30 seconds', 'Pick your gym days and times now. People who decide exactly when they’ll train show up more often.')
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
