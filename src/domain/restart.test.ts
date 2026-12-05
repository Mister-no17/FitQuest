import { describe, expect, it } from 'vitest'
import { campaignSessions } from './catalog'
import { initialPlan, adaptPlan } from './engine'
import { restartAfterBreak } from './restart'
import { dayOutcome, queuedPlanForDate } from './schedule'
import type { Workout } from './types'

const now = '2026-12-06T08:00:00.000Z'
const completed: Workout = { id:'old-workout', planSessionId:campaignSessions.find(s=>s.localDate==='2026-11-26')!.id, localDate:'2026-11-26', startedAt:'2026-11-26T10:00:00.000Z', state:'completed', actualSets:[], notes:'Keep this workout' }

describe('8 December training restart', () => {
  it('preserves logged history, leaves the break blank, and starts with the next original session', () => {
    const plan = restartAfterBreak(initialPlan(now), [completed], now)
    expect(plan.sessions.find(s=>s.localDate==='2026-11-26')?.id).toBe(completed.planSessionId)
    expect(plan.sessions.filter(s=>s.localDate>='2026-11-27'&&s.localDate<='2026-12-05')).toHaveLength(0)
    expect(plan.sessions.filter(s=>['2026-12-06','2026-12-07'].includes(s.localDate)).map(s=>s.kind)).toEqual(['rest','rest'])
    expect(plan.sessions.find(s=>s.localDate==='2026-12-08')?.sourceSessionId).toBe(campaignSessions.find(s=>s.localDate==='2026-11-28')?.id)
    expect(plan.sessions.at(-1)?.localDate).toBe('2026-12-30')
    expect(restartAfterBreak(plan,[completed],now)).toBe(plan)
    expect(dayOutcome('2026-12-01','2026-12-06',undefined,[],[],[])).toBe('break')
  })
  it('keeps rest days and carries an unfinished workout only when training resumes', () => {
    const plan = restartAfterBreak(initialPlan(now), [completed], now)
    expect(queuedPlanForDate(plan,'2026-12-06','2026-12-06',[completed]).sessions.find(s=>s.localDate==='2026-12-06')?.kind).toBe('rest')
    expect(queuedPlanForDate(plan,'2026-12-08','2026-12-08',[completed]).sessions.find(s=>s.localDate==='2026-12-08')?.sourceSessionId).toBe(campaignSessions.find(s=>s.localDate==='2026-11-28')?.id)
    expect(queuedPlanForDate(plan,'2026-12-09','2026-12-09',[completed]).sessions.find(s=>s.localDate==='2026-12-09')?.deferredFrom).toBe('2026-12-08')
    expect(queuedPlanForDate(plan,'2026-12-09','2026-12-09',[completed],[]).sessions.find(s=>s.localDate==='2026-12-07')?.kind).toBe('rest')
    const adapted=adaptPlan({today:'2026-12-06',current:plan,workouts:[completed],checkIns:[],nowIso:now})
    expect(adapted.sessions.some(s=>s.localDate>='2026-11-27'&&s.localDate<='2026-12-05')).toBe(false)
  })
})
