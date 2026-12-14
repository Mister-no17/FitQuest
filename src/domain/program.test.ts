import { describe, expect, it } from 'vitest'
import { buildProgramPlan, lockSession, moveToTomorrow, PROGRAM_START, scheduleFrom, sessionFromTemplate, templateAt } from './program'
import { lastPerformance, todayTarget, weekStreak, weekSummary } from './habits'
import { buildInsights, renderAiMarkdown, renderReportHtml } from '../services/insights'
import type { ActualSet, DayDecision, PlanVersion, Workout } from './types'

const stored:PlanVersion = { id:'p', createdAt:'2026-12-08T00:00:00.000Z', trigger:'restart', sessions:[{ id:'restart-old-2026-12-10', localDate:'2026-12-10', title:'Old', kind:'strength', muscles:[], durationMin:60, prescriptions:[], state:'planned', rationale:[] }, { id:'restart-gym-16-2026-12-16', localDate:'2026-12-16', title:'Stale', kind:'strength', muscles:[], durationMin:60, prescriptions:[], state:'planned', rationale:[] }], explanations:[] }
const schedule = scheduleFrom(null) // Tue, Thu, Sat
const set = (exerciseId:string, setIndex:number, loadKg:number|null, reps:number, rpe = 7):ActualSet => ({ id:`${exerciseId}-${setIndex}-${loadKg}-${reps}`, exerciseId, setIndex, reps, durationSec:null, loadKg, loadBasis:'each', rir:10 - rpe, rpe, completed:true, setKind:'working', revision:1 })
const workout = (localDate:string, sets:ActualSet[], source?:string, state:Workout['state'] = 'completed'):Workout => ({ id:`w-${localDate}`, planSessionId:`program-${localDate}`, sourceSessionId:source, localDate, startedAt:`${localDate}T12:00:00.000Z`, state, actualSets:sets, notes:'' })
const plan = (today:string, workouts:Workout[] = [], decisions:DayDecision[] = [], s = schedule) => buildProgramPlan(stored, { today, schedule:s, workouts, decisions })
const on = (p:PlanVersion, date:string) => p.sessions.find(x => x.localDate === date)!

describe('Season 2 queue', () => {
  it('starts on Tuesday 15 December with the first workout and keeps older history', () => {
    const p = plan('2026-12-15')
    expect(PROGRAM_START).toBe('2026-12-15')
    expect(on(p, '2026-12-15')).toMatchObject({ kind:'strength', title:templateAt(0).title, sourceSessionId:'program:A1:0' })
    expect(on(p, '2026-12-16').kind).toBe('rest')
    expect(on(p, '2026-12-17').sourceSessionId).toBe('program:B1:1')
    expect(on(p, '2026-12-10').title).toBe('Old')
    expect(p.sessions.some(s => s.title === 'Stale')).toBe(false)
    expect(p.sessions.at(-1)!.localDate > '2027-01-20').toBe(true)
  })

  it('does not skip a workout you missed: the next gym day gets the same one', () => {
    const p = plan('2026-12-17')
    expect(on(p, '2026-12-15').sourceSessionId).toBe('program:A1:0')
    expect(on(p, '2026-12-17').sourceSessionId).toBe('program:A1:0')
    expect(on(p, '2026-12-19').sourceSessionId).toBe('program:B1:1')
  })

  it('advances after a finished workout and keeps the finished day as it was', () => {
    const done = [workout('2026-12-15', [set('incline-db-press', 0, 12.5, 12)], 'program:A1:0')]
    const p = plan('2026-12-17', done)
    expect(on(p, '2026-12-15').sourceSessionId).toBe('program:A1:0')
    expect(on(p, '2026-12-17').sourceSessionId).toBe('program:B1:1')
  })

  it('moves a workout to tomorrow, even when tomorrow is a rest day', () => {
    const decisions:DayDecision[] = [{ id:'day-2026-12-15', localDate:'2026-12-15', createdAt:'', kind:'deferred', notes:'Moved to Wed, 16 Dec', durationMin:null, checkInMissing:true, source:'manual' }]
    const moved = { ...schedule, extraGymDates:moveToTomorrow('2026-12-15', schedule) }
    const p = plan('2026-12-15', [], decisions, moved)
    expect(on(p, '2026-12-15').title).toBe('Workout moved')
    expect(on(p, '2026-12-16').sourceSessionId).toBe('program:A1:0')
    expect(on(p, '2026-12-17').sourceSessionId).toBe('program:B1:1')
    expect(moveToTomorrow('2026-12-16', schedule)).toEqual([]) // Thursday is already a gym day
  })

  it('lets you train on a rest day', () => {
    const p = plan('2026-12-16', [], [], { ...schedule, extraGymDates:['2026-12-16'] })
    expect(on(p, '2026-12-16').sourceSessionId).toBe('program:A1:0')
  })

  it('locks a started session and drops stale calendar entries', () => {
    const session = sessionFromTemplate(templateAt(0), '2026-12-15', 0)
    const locked = lockSession(stored, session, '2026-12-15T10:00:00.000Z', [])
    expect(locked.sessions.map(s => s.id)).toEqual(['restart-old-2026-12-10', 'program-2026-12-15'])
    expect(locked.createdAt > stored.createdAt).toBe(true)
  })
})

describe('weekly target and streaks', () => {
  const weeks = [workout('2026-12-01', [set('a', 0, 5, 10)]), workout('2026-12-03', [set('a', 0, 5, 10)]), workout('2026-12-05', [set('a', 0, 5, 10)]), workout('2026-12-08', [set('a', 0, 5, 10)]), workout('2026-12-09', [set('a', 0, 5, 10)]), workout('2026-12-11', [set('a', 0, 5, 10)])]
  it('counts sessions this week and builds a streak', () => {
    const week = weekSummary('2026-12-15', 3, [...weeks, workout('2026-12-15', [set('a', 0, 5, 10)])], [])
    expect(week.count).toBe(1)
    expect(week.remaining).toBe(2)
    expect(weekStreak('2026-12-15', 3, weeks, []).streak).toBe(2)
  })
  it('counts other training but not empty workouts', () => {
    const other:DayDecision = { id:'d', localDate:'2026-12-16', createdAt:'', kind:'trained_other', notes:'Football', durationMin:60, checkInMissing:true }
    const empty = workout('2026-12-17', [], undefined, 'partial')
    expect(weekSummary('2026-12-17', 3, [empty], [other]).count).toBe(1)
  })
  it('nudges after several days away', () => {
    expect(weekSummary('2026-12-15', 3, weeks, []).message).toContain('4 days')
  })
})

describe('last time and next time', () => {
  it('shows last time and steps up after every set hits the target', () => {
    const history = [workout('2026-12-08', [set('incline-db-press', 0, 12.5, 12, 7), set('incline-db-press', 1, 12.5, 12, 8)])]
    expect(lastPerformance('incline-db-press', history)?.summary).toBe('12.5 kg × 12 · 12.5 kg × 12')
    expect(todayTarget('incline-db-press', history, 12, '2026-12-15')).toMatchObject({ loadKg:15, action:'increase' })
  })
  it('adds a rep at the same weight when the target was missed', () => {
    const history = [workout('2026-12-08', [set('incline-db-press', 0, 12.5, 9, 8), set('incline-db-press', 1, 12.5, 8, 8)])]
    expect(todayTarget('incline-db-press', history, 12, '2026-12-15')).toMatchObject({ loadKg:12.5, reps:10, action:'hold' })
  })
  it('does not step up after a near-maximum set', () => {
    const history = [workout('2026-12-08', [set('incline-db-press', 0, 12.5, 12, 9)])]
    expect(todayTarget('incline-db-press', history, 12, '2026-12-15').loadKg).toBeLessThanOrEqual(12.5)
  })
  it('asks for a starting weight the first time', () => {
    expect(todayTarget('incline-db-press', [], 12, '2026-12-15')).toMatchObject({ loadKg:null, action:'start' })
  })
})

describe('progress report', () => {
  it('builds a visual report and an AI summary from logs', () => {
    const workouts = [workout('2026-12-08', [set('incline-db-press', 0, 12.5, 12, 7)]), workout('2026-12-15', [set('incline-db-press', 0, 15, 10, 8)], 'program:A1:0')]
    const insights = buildInsights({ today:'2026-12-15', profile:null, workouts, checkIns:[], decisions:[], meals:[], activities:[], metrics:[{ id:'m', localDate:'2026-12-13', createdAt:'2026-12-13T00:00:00Z', type:'waist', value:98, unit:'cm', source:'manual', notes:'' }], sessions:[], weeklyTarget:3 })
    expect(insights.exercises[0].history).toHaveLength(2)
    expect(insights.recommendations.length).toBeGreaterThan(0)
    const html = renderReportHtml(insights)
    expect(html).toContain('<svg')
    expect(html).toContain('Incline dumbbell press')
    const md = renderAiMarkdown(insights)
    expect(md).toContain('## Lifts')
    expect(md).toContain('2026-12-15: 15 kg × 10')
  })
})
