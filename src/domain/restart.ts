import { campaignSessions } from './catalog'
import { addDays } from './dates'
import type { PlannedSession, PlanVersion, Workout } from './types'

export const RESTART_DATE = '2026-12-08'
export const BREAK_START = '2026-11-27'
export const BREAK_END = '2026-12-05'
export const RESTART_MARKER = 'restart_2026_12_08'

const copy = (session: PlannedSession): PlannedSession => ({
  ...session,
  muscles: [...session.muscles],
  prescriptions: session.prescriptions.map(p => ({ ...p })),
  rationale: [...session.rationale],
})

const restDay = (date: string, sourceSeedDay?: number): PlannedSession => ({
  id: `restart-rest-${date}`,
  localDate: date,
  title: 'Rest & reset',
  kind: 'rest',
  muscles: [],
  durationMin: 0,
  prescriptions: [],
  cardio: 'Rest from the gym. Optional gentle walking or mobility.',
  state: 'scheduled_rest',
  rationale: ['Planned rest before training resumes on Tuesday, 8 December.'],
  sourceSeedDay,
})

export function isRestartPlan(plan: PlanVersion): boolean {
  return plan.sessions.some(session => session.id.startsWith('restart-rest-') || session.id.startsWith('restart-'))
}

/** Leave the unlogged gap blank and move the remaining original workout order to 8 December. */
export function restartAfterBreak(current: PlanVersion, workouts: Workout[], nowIso: string): PlanVersion {
  if (isRestartPlan(current)) return current

  const loggedDates = new Set(workouts.map(workout => workout.localDate))
  const history = current.sessions
    .filter(session => session.localDate < BREAK_START || loggedDates.has(session.localDate))
    .map(copy)
  const remaining = campaignSessions
    .filter(session => session.localDate > BREAK_START)
    .map((session, index) => ({
      ...copy(session),
      id: `restart-${session.id}-${addDays(RESTART_DATE, index)}`,
      localDate: addDays(RESTART_DATE, index),
      sourceSessionId: session.id,
      deferredFrom: session.localDate,
      state: session.kind === 'rest' ? 'scheduled_rest' as const : 'planned' as const,
      rationale: [`Rescheduled from ${session.localDate} after the planned break.`, ...session.rationale],
    }))
    .filter(session => !loggedDates.has(session.localDate))
  const rests = [restDay('2026-12-06'), restDay('2026-12-07', 7)]
    .filter(session => !loggedDates.has(session.localDate))
  const sessions = [...history, ...rests, ...remaining]
    .sort((a, b) => a.localDate.localeCompare(b.localDate))
  return {
    id: `plan-${RESTART_MARKER}`,
    createdAt: nowIso,
    trigger: RESTART_MARKER,
    previousId: current.id,
    sessions,
    explanations: [
      'Existing workout logs through 26 November remain unchanged.',
      '27 November–5 December is an unlogged break; 6–7 December are rest days.',
      'The remaining workout sequence begins on Tuesday, 8 December.',
    ],
  }
}
