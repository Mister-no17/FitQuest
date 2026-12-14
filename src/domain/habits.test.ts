import { describe, expect, it } from 'vitest'
import { buildProgramPlan, isGymDay, plannedTime, planningWeek, scheduleFrom, usualDaysFrom } from './program'
import { comebackFor, exerciseHistory, feelRecord, personalRecords, todayTarget, waistGoal, workoutVolume } from './habits'
import { clockLabel } from '../services/reminders'
import type { ActualSet, CheckIn, MetricObservation, PlanVersion, Workout } from './types'

const set = (exerciseId:string, setIndex:number, loadKg:number|null, reps:number, rpe = 7):ActualSet => ({ id:`${exerciseId}-${setIndex}-${loadKg}-${reps}`, exerciseId, setIndex, reps, durationSec:null, loadKg, loadBasis:'each', rir:10 - rpe, rpe, completed:true, setKind:'working', revision:1 })
const workout = (localDate:string, sets:ActualSet[], extra:Partial<Workout> = {}):Workout => ({ id:`w-${localDate}`, planSessionId:`program-${localDate}`, localDate, startedAt:`${localDate}T12:00:00.000Z`, state:'completed', actualSets:sets, notes:'', ...extra })
const checkIn = (localDate:string, energy:number):CheckIn => ({ id:`c-${localDate}`, localDate, createdAt:`${localDate}T10:00:00.000Z`, sleepHours:7, energy, fatigue:2, soreness:{}, pain:false, painMuscles:[], availableMinutes:60, weightKg:null, notes:'' })
const waist = (localDate:string, value:number):MetricObservation => ({ id:`m-${localDate}`, localDate, createdAt:`${localDate}T08:00:00.000Z`, type:'waist', value, unit:'cm', source:'manual', notes:'' })
const stored:PlanVersion = { id:'p', createdAt:'2026-12-08T00:00:00.000Z', trigger:'restart', sessions:[], explanations:[] }

describe('planning your week', () => {
  const plan = { from:'2026-12-15', sessions:[{ date:'2026-12-16', time:'07:00' }, { date:'2026-12-18', time:'18:30' }, { date:'2026-12-20', time:'09:00' }], ifThen:'Do the 30-minute version', createdAt:'2026-12-15T05:00:00.000Z' }
  const schedule = scheduleFrom({ weekPlans:{ '2026-12-14':plan } })

  it('uses the days you planned instead of your usual days, from the day you planned', () => {
    expect(isGymDay('2026-12-15', schedule)).toBe(false) // usual Tuesday, not in the plan
    expect(isGymDay('2026-12-16', schedule)).toBe(true)
    expect(isGymDay('2026-12-17', schedule)).toBe(false)
    expect(isGymDay('2026-12-20', schedule)).toBe(true)
    expect(isGymDay('2026-12-22', schedule)).toBe(true) // next week falls back to Tue/Thu/Sat
    expect(plannedTime('2026-12-18', schedule)).toBe('18:30')
    const p = buildProgramPlan(stored, { today:'2026-12-15', schedule, workouts:[], decisions:[] })
    expect(p.sessions.find(s => s.localDate === '2026-12-16')!.sourceSessionId).toBe('program:A1:0')
    expect(p.sessions.find(s => s.localDate === '2026-12-15')!.kind).toBe('rest')
  })

  it('plans next week on Sundays and suggests your usual days', () => {
    expect(planningWeek('2026-12-20')).toBe('2026-12-21')
    expect(planningWeek('2026-12-16')).toBe('2026-12-14')
    expect(usualDaysFrom('2026-12-16', scheduleFrom(null))).toEqual(['2026-12-17', '2026-12-19'])
    expect(clockLabel('18:30')).toBe('6:30 pm')
    expect(clockLabel('07:00')).toBe('7 am')
  })
})

describe('never miss twice', () => {
  const schedule = scheduleFrom(null)
  it('marks the next session a comeback after a missed gym day', () => {
    const w = [workout('2026-12-15', [set('incline-db-press', 1, 15, 10)])]
    expect(comebackFor('2026-12-17', schedule, w, [])).toBeNull() // Thursday right after training Tuesday
    expect(comebackFor('2026-12-19', schedule, w, [])).toMatchObject({ missedDate:'2026-12-17', daysAway:4 })
  })
  it('does not count a day you moved on purpose, and the first workout is never a comeback', () => {
    const w = [workout('2026-12-15', [set('incline-db-press', 1, 15, 10)])]
    const moved = [{ id:'day-2026-12-17', localDate:'2026-12-17', createdAt:'x', kind:'deferred' as const, notes:'Moved to Fri', durationMin:null, checkInMissing:false }]
    expect(comebackFor('2026-12-19', schedule, w, moved)).toBeNull()
    expect(comebackFor('2026-12-15', schedule, [], [])).toBeNull()
  })
})

describe('rewards', () => {
  it('compares how you felt before and after workouts', () => {
    const w = [workout('2026-12-15', [], { feelAfter:4 }), workout('2026-12-17', [], { feelAfter:3 }), workout('2026-12-19', [])]
    expect(feelRecord(w, [checkIn('2026-12-15', 2), checkIn('2026-12-17', 3), checkIn('2026-12-19', 2)])).toEqual({ count:2, better:1, avgBefore:2.5, avgAfter:3.5 })
  })

  it('finds weight and rep records against everything before', () => {
    const before = workout('2026-12-15', [set('incline-db-press', 1, 15, 10), set('lateral-raise', 1, 5, 12)])
    const after = workout('2026-12-17', [set('incline-db-press', 1, 17.5, 8), set('lateral-raise', 1, 5, 14), set('db-shoulder-press', 1, 10, 10)])
    const records = personalRecords(after, [before, after])
    expect(records.map(r => [r.exerciseId, r.kind])).toEqual([['incline-db-press', 'weight'], ['lateral-raise', 'reps']])
    expect(records[0].text).toContain('heaviest ever (was 15 kg)')
    expect(workoutVolume(after)).toBe((17.5 * 8 + 5 * 14 + 10 * 10) * 2)
  })

  it('keeps a heavier weight you handled well instead of dropping back', () => {
    const w = [workout('2026-12-15', [set('incline-db-press', 1, 15, 10, 7), set('incline-db-press', 2, 15, 10, 7)])]
    expect(todayTarget('incline-db-press', w, 12, '2026-12-17')).toMatchObject({ loadKg:15, reps:11, action:'hold' })
    expect(exerciseHistory('incline-db-press', w)[0]).toMatchObject({ date:'2026-12-15', top:{ loadKg:15 } })
  })

  it('tracks the waist goal as half your height', () => {
    const goal = waistGoal({ heightCm:177.8, waistCm:null }, [waist('2026-11-10', 100), waist('2026-12-13', 97)], '2026-12-15')
    expect(goal).toMatchObject({ current:97, first:100, target:88.9, ratio:0.55, band:'increased', change28:-3 })
    expect(goal.progress).toBeCloseTo(3 / 11.1, 2)
    expect(waistGoal({ heightCm:177.8, waistCm:null }, [], '2026-12-15')).toMatchObject({ current:null, band:null })
  })
})
