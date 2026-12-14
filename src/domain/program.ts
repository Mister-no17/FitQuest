import { addDays } from './dates'
import { exerciseById } from './catalog'
import type { AppSettings, DayDecision, Muscle, PlannedSession, PlanVersion, Prescription, WeekPlan, Workout } from './types'

/**
 * Season 2: a flexible queue of workouts instead of a fixed calendar.
 * You pick your usual gym days; the next unfinished workout waits for whichever day you actually show up.
 */
export const PROGRAM_START = '2026-12-15'
export const DEFAULT_GYM_DAYS = [2, 4, 6] // Tue, Thu, Sat
export const DEFAULT_WEEKLY_TARGET = 3
const HORIZON_DAYS = 42

export interface ScheduleSettings { gymDays:number[]; extraGymDates:string[]; weeklyTarget:number; weekPlans?:Record<string,WeekPlan> }
export const scheduleFrom = (settings?:Partial<AppSettings>|null):ScheduleSettings => ({
  gymDays: settings?.gymDays?.length ? [...settings.gymDays] : [...DEFAULT_GYM_DAYS],
  extraGymDates: [...(settings?.extraGymDates ?? [])],
  weeklyTarget: settings?.weeklyTarget ?? DEFAULT_WEEKLY_TARGET,
  weekPlans: { ...(settings?.weekPlans ?? {}) },
})

interface TemplateItem { id:string; sets:number; role?:'anchor'|'rotation'; why:string }
export interface ProgramTemplate { id:string; title:string; focus:string; muscles:Muscle[]; cardio:string; items:TemplateItem[] }

const item = (id:string, sets:number, why:string, role:'anchor'|'rotation'='rotation'):TemplateItem => ({ id, sets, why, role })

export const programTemplates:ProgramTemplate[] = [
  { id:'A1', title:'Upper · Chest & shoulders', focus:'Press strength and wider shoulders', muscles:['chest','shoulders','back','triceps','core'], cardio:'12 min incline treadmill walk (brisk, can still talk)', items:[
    item('incline-db-press',3,'Main press: builds the upper chest','anchor'), item('one-arm-db-row',3,'Balances pressing with a pull','anchor'), item('db-shoulder-press',3,'Shoulder strength for a broader frame','anchor'), item('lateral-raise',3,'Side delts create the V-taper look'), item('barbell-triceps-extension',2,'Arms finisher'), item('captains-chair-leg-raise',2,'Lower-belly core control') ] },
  { id:'B1', title:'Lower body & core', focus:'Big muscles burn the most energy', muscles:['legs','calves','core'], cardio:'15 min spin bike: 1 min faster, 1 min easy', items:[
    item('goblet-squat',3,'Main squat pattern','anchor'), item('romanian-deadlift',3,'Hamstrings and glutes; protects your back','anchor'), item('db-step-up',2,'Single-leg strength and balance'), item('barbell-glute-bridge',2,'Glute strength'), item('db-standing-calf-raise',2,'Calves'), item('plank',2,'Bracing for a flatter-looking midsection') ] },
  { id:'C1', title:'Upper · Back & arms', focus:'Wide back and posture', muscles:['back','biceps','shoulders','chest','core'], cardio:'12 min elliptical at a steady pace', items:[
    item('barbell-bent-row',3,'Main row: thicker, wider back','anchor'), item('flat-db-press',3,'Chest press to balance the pull'), item('db-rear-delt-raise',3,'Rear delts square the shoulders'), item('lateral-raise',2,'More side delts for the V-taper'), item('db-curl',2,'Biceps'), item('reverse-crunch',2,'Lower-belly core control') ] },
  { id:'A2', title:'Upper · Bench & shoulders', focus:'Heavier pressing day', muscles:['chest','shoulders','back','triceps','core'], cardio:'12 min incline treadmill walk', items:[
    item('barbell-bench-press',3,'Main press: use the rack safeties','anchor'), item('one-arm-db-row',3,'Pull to balance the press','anchor'), item('db-shoulder-press',3,'Shoulder strength','anchor'), item('lateral-raise',3,'Side delts for width'), item('db-fly',2,'Chest stretch under control'), item('side-plank',2,'Obliques and waist control') ] },
  { id:'B2', title:'Lower body & conditioning', focus:'Squat strength plus a sweat', muscles:['legs','calves','core'], cardio:'15 min elliptical: 30 s push, 90 s easy', items:[
    item('barbell-back-squat',3,'Main squat: set the safeties','anchor'), item('romanian-deadlift',3,'Hinge strength','anchor'), item('db-step-up',2,'Single-leg work'), item('barbell-glute-bridge',2,'Glutes'), item('db-standing-calf-raise',2,'Calves'), item('dead-bug',2,'Deep core') ] },
  { id:'C2', title:'Upper · Pull & V-taper', focus:'Back width and shoulder caps', muscles:['back','biceps','shoulders','chest','core'], cardio:'12 min spin bike at a steady pace', items:[
    item('one-arm-db-row',3,'Main row','anchor'), item('incline-db-press',3,'Upper chest','anchor'), item('db-rear-delt-raise',3,'Rear delts'), item('lateral-raise',3,'Side delts'), item('hammer-curl',2,'Arms and grip'), item('captains-chair-leg-raise',2,'Lower-belly core control') ] },
]
export const templateById = Object.fromEntries(programTemplates.map(t => [t.id, t])) as Record<string, ProgramTemplate>

export const weekday = (date:string) => new Date(`${date}T12:00:00Z`).getUTCDay()
export const weekStart = (date:string) => addDays(date, -((weekday(date) + 6) % 7))
const workingSet = (kind?:string) => (kind ?? 'working') !== 'calibration' && (kind ?? 'working') !== 'warmup'

/** A workout moves the queue forward once it is finished, or partly finished with at least one working set. */
export const progressed = (w:Workout) => w.state === 'completed' || (w.state === 'partial' && w.actualSets.some(s => s.completed && workingSet(s.setKind)))

export const programSourceId = (template:ProgramTemplate, index:number) => `program:${template.id}:${index}`
export function parseProgramSource(source?:string):{template:ProgramTemplate;index:number}|null {
  const match = source?.match(/^program:([A-Z]\d):(\d+)$/)
  if (!match || !templateById[match[1]]) return null
  return { template: templateById[match[1]], index: Number(match[2]) }
}
export const templateAt = (index:number) => programTemplates[((index % programTemplates.length) + programTemplates.length) % programTemplates.length]

export function sessionFromTemplate(template:ProgramTemplate, date:string, index:number):PlannedSession {
  const prescriptions:Prescription[] = template.items.map(x => {
    const exercise = exerciseById[x.id]
    return { exerciseId:x.id, sets:x.sets, targetReps:exercise.targetReps, loadKg:null, loadBasis:exercise.defaultLoadBasis ?? null, restSec:exercise.restSec, role:x.role, selectionReason:x.why }
  })
  return {
    id:`program-${date}`, localDate:date, title:template.title, kind:'strength', muscles:[...template.muscles], durationMin:60, prescriptions,
    cardio:template.cardio, state:'planned', sourceSeedDay:index + 1, sourceSessionId:programSourceId(template, index),
    rationale:[`Session ${index + 1} of Season 2 · ${template.focus}`, `Finish with ${template.cardio.toLowerCase()} — this is where extra fat-burning happens.`],
  }
}

const restSession = (date:string, note?:string):PlannedSession => ({
  id:`program-rest-${date}`, localDate:date, title:'Active rest day', kind:'rest', muscles:[], durationMin:0, prescriptions:[], state:'scheduled_rest',
  cardio:note ?? 'Walk 8,000+ steps and stretch for 10 minutes. Feeling good? You can still train today.',
  rationale:['Muscles grow between sessions. Walking keeps fat loss going on rest days.'],
})

const decisionSession = (date:string, decision:DayDecision):PlannedSession => ({
  id:`program-day-${date}`, localDate:date, kind:'recovery', muscles:[], durationMin:0, prescriptions:[], state:'active_recovery',
  title: decision.kind === 'deferred' ? 'Workout moved' : decision.kind === 'trained_other' ? 'Trained differently' : 'Day off',
  cardio: decision.kind === 'deferred' ? 'Your next workout is waiting for your next gym day.' : decision.notes || 'Recorded.',
  rationale:[decision.kind === 'deferred' ? 'Moving a workout never skips it: the queue keeps it next in line.' : 'The workout queue has not moved.'],
})

/** A gym day is an extra date you added, a day in the week you planned, or (for unplanned weeks) one of your usual gym days. */
export const isGymDay = (date:string, schedule:ScheduleSettings) => {
  if (schedule.extraGymDates.includes(date)) return true
  const plan = schedule.weekPlans?.[weekStart(date)]
  if (plan && date >= plan.from) return plan.sessions.some(s => s.date === date)
  return schedule.gymDays.includes(weekday(date))
}
/** The time you planned to train on a date, if you planned that week. */
export const plannedTime = (date:string, schedule:ScheduleSettings) => schedule.weekPlans?.[weekStart(date)]?.sessions.find(s => s.date === date)?.time ?? null
/** On Sunday you plan next week; on any other day, the current week. */
export const planningWeek = (today:string) => weekday(today) === 0 ? addDays(today, 1) : weekStart(today)
/** The usual gym days left in a week, starting from a date. */
export function usualDaysFrom(from:string, schedule:ScheduleSettings) {
  const end = addDays(weekStart(from), 6), dates:string[] = []
  for (let d = from; d <= end; d = addDays(d, 1)) if (schedule.gymDays.includes(weekday(d))) dates.push(d)
  return dates
}

export interface ProgramInput { today:string; schedule:ScheduleSettings; workouts:Workout[]; decisions:DayDecision[] }

/** Number of Season 2 workouts finished before a date: the queue position for that date. */
export function queueIndexBefore(date:string, workouts:Workout[]) {
  return workouts.filter(w => w.localDate >= PROGRAM_START && w.localDate < date && progressed(w)).length
}

/**
 * Build what the app shows: stored history before Season 2, sessions you already started (locked in the stored plan),
 * and a generated schedule from 15 December onward. Generated days are never saved, so changing gym days is instant and safe.
 */
export function buildProgramPlan(stored:PlanVersion, input:ProgramInput):PlanVersion {
  const { today, schedule, workouts, decisions } = input
  const history = stored.sessions.filter(s => s.localDate < PROGRAM_START)
  const lockedById = new Map(stored.sessions.filter(s => s.localDate >= PROGRAM_START).map(s => [s.id, s]))
  const end = addDays(today > PROGRAM_START ? today : PROGRAM_START, HORIZON_DAYS)
  const sessions:PlannedSession[] = []
  let next = workouts.filter(w => w.localDate >= PROGRAM_START && w.localDate <= today && progressed(w)).length
  for (let date = PROGRAM_START; date <= end; date = addDays(date, 1)) {
    const workout = workouts.find(w => w.localDate === date && w.planSessionId)
    if (workout) {
      const locked = lockedById.get(workout.planSessionId!)
      const parsed = parseProgramSource(workout.sourceSessionId)
      sessions.push(locked ?? sessionFromTemplate(parsed?.template ?? templateAt(queueIndexBefore(date, workouts)), date, parsed?.index ?? queueIndexBefore(date, workouts)))
      continue
    }
    const decision = decisions.find(d => d.localDate === date)
    if (decision) { sessions.push(decisionSession(date, decision)); continue }
    if (!isGymDay(date, schedule)) { sessions.push(restSession(date)); continue }
    if (date < today) { const index = queueIndexBefore(date, workouts); sessions.push(sessionFromTemplate(templateAt(index), date, index)); continue }
    sessions.push(sessionFromTemplate(templateAt(next), date, next))
    next += 1
  }
  return { ...stored, sessions:[...history, ...sessions].sort((a, b) => a.localDate.localeCompare(b.localDate)) }
}

/** The next workout in the queue on or after a date, for "up next" cards on rest days. */
export function nextWorkoutAfter(plan:PlanVersion, date:string) {
  return plan.sessions.find(s => s.localDate > date && s.kind === 'strength')
}

/** Save the exact session you started so later history views never change underneath it. */
export function lockSession(stored:PlanVersion, session:PlannedSession, nowIso:string, workouts:Workout[] = []):PlanVersion {
  // Keep history and any session that already has a workout; drop old unused calendar entries from 15 December on.
  const used = new Set(workouts.map(w => w.planSessionId))
  const sessions = [...stored.sessions.filter(s => s.localDate !== session.localDate && (s.localDate < PROGRAM_START || used.has(s.id))), structuredCloneSession(session)].sort((a, b) => a.localDate.localeCompare(b.localDate))
  const createdAt = new Date(Math.max(Date.parse(nowIso), Date.parse(stored.createdAt) + 1)).toISOString()
  return { id:`plan-lock-${session.localDate}-${Date.parse(createdAt)}`, createdAt, trigger:'program_session_started', previousId:stored.id, sessions, explanations:[`Saved the ${session.title} session you started on ${session.localDate}.`, ...stored.explanations.slice(0, 3)] }
}
const structuredCloneSession = (s:PlannedSession):PlannedSession => ({ ...s, muscles:[...s.muscles], prescriptions:s.prescriptions.map(p => ({ ...p })), rationale:[...s.rationale] })

/** Moving to tomorrow: today is recorded as moved, and tomorrow becomes a gym day if it wasn't one. */
export function moveToTomorrow(date:string, schedule:ScheduleSettings):string[] {
  const tomorrow = addDays(date, 1)
  return isGymDay(tomorrow, schedule) ? schedule.extraGymDates : [...schedule.extraGymDates, tomorrow].sort()
}
