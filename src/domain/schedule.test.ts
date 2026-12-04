import { describe,expect,it } from 'vitest'
import { campaignSessions } from './catalog'
import { initialPlan, adaptPlan } from './engine'
import { dayOutcome, nextPendingStrength, queuedPlanForDate } from './schedule'
import type { CheckIn, DayDecision, Workout } from './types'

const iso='2026-12-05T06:00:00.000Z'
const prior=campaignSessions.filter(s=>s.kind==='strength'&&s.localDate<'2026-11-26').map(s=>({id:`done-${s.id}`,planSessionId:s.id,localDate:s.localDate,startedAt:iso,state:'completed' as const,actualSets:[],notes:''}))
const decision=(date:string,kind:DayDecision['kind']):DayDecision=>({id:`day-${date}`,localDate:date,createdAt:iso,kind,notes:'Gym schedule changed',durationMin:null,checkInMissing:true})

describe('paused workout queue',()=>{
  it('carries the unfinished 26 Nov strength session onto a rest day and across a longer gap',()=>{
    const base=initialPlan(iso),onRest=queuedPlanForDate(base,'2026-11-27','2026-11-27',prior)
    const restSession=onRest.sessions.find(s=>s.localDate==='2026-11-27')!
    expect(restSession.sourceSessionId).toBe(campaignSessions.find(s=>s.localDate==='2026-11-26')!.id)
    expect(restSession.deferredFrom).toBe('2026-11-26')
    expect(restSession.kind).toBe('strength')
    const afterGap=queuedPlanForDate(base,'2026-12-05','2026-12-05',prior)
    expect(afterGap.sessions.find(s=>s.localDate==='2026-12-05')?.sourceSessionId).toBe(restSession.sourceSessionId)
    expect(base.sessions.find(s=>s.localDate==='2026-11-27')?.kind).toBe('rest')
  })
  it('counts a finished but tiring 25 Nov session with real sets before offering legs',()=>{
    const previous=prior.map(w=>w.localDate==='2026-11-25'?{...w,state:'partial' as const,actualSets:[{id:'working',exerciseId:'flat-db-press',setIndex:0,reps:8,durationSec:null,loadKg:10,loadBasis:'each' as const,rir:1,completed:true,revision:1}]}:w)
    expect(queuedPlanForDate(initialPlan(iso),'2026-12-05','2026-12-05',previous).sessions.find(s=>s.localDate==='2026-12-05')?.deferredFrom).toBe('2026-11-26')
  })
  it('advances only after the carried workout is completed',()=>{
    const base=initialPlan(iso),carry=queuedPlanForDate(base,'2026-12-05','2026-12-05',prior).sessions.find(s=>s.localDate==='2026-12-05')!
    const partial:Workout={id:'partial',planSessionId:carry.id,sourceSessionId:carry.sourceSessionId,localDate:'2026-12-05',startedAt:iso,state:'partial',actualSets:[],notes:''}
    expect(nextPendingStrength('2026-12-06',[...prior,partial])?.id).toBe(carry.sourceSessionId)
    const performed:Workout={...partial,actualSets:[{id:'set',exerciseId:carry.prescriptions[0].exerciseId,setIndex:0,reps:8,durationSec:null,loadKg:5,loadBasis:'each',rir:3,completed:true,revision:1}]}
    expect(nextPendingStrength('2026-12-06',[...prior,performed])?.id).not.toBe(carry.sourceSessionId)
    const complete:Workout={...partial,state:'completed'}
    expect(nextPendingStrength('2026-12-06',[...prior,complete])?.id).not.toBe(carry.sourceSessionId)
    expect(queuedPlanForDate(base,'2026-12-06','2026-12-06',[...prior,complete]).sessions.find(s=>s.localDate==='2026-12-06')?.sourceSessionId).toBe(nextPendingStrength('2026-12-06',[...prior,complete])?.id)
  })
  it('respects an explicit move and preserves the carried source through a check-in adjustment',()=>{
    const base=initialPlan(iso),moved=queuedPlanForDate(base,'2026-11-26','2026-11-26',prior,[decision('2026-11-26','deferred')])
    expect(moved.sessions.find(s=>s.localDate==='2026-11-26')?.kind).toBe('recovery')
    const carry=queuedPlanForDate(base,'2026-11-27','2026-11-27',prior)
    const check:CheckIn={id:'check',localDate:'2026-11-27',createdAt:iso,sleepHours:7,energy:4,fatigue:2,soreness:{},pain:false,painMuscles:[],availableMinutes:30,weightKg:null,notes:''}
    const adapted=adaptPlan({today:check.localDate,current:carry,workouts:prior,checkIns:[check],nowIso:iso})
    expect(adapted.sessions.find(s=>s.localDate===check.localDate)?.sourceSessionId).toBe(campaignSessions.find(s=>s.localDate==='2026-11-26')?.id)
    expect(adapted.sessions.find(s=>s.localDate===check.localDate)?.durationMin).toBe(30)
  })
  it('does not claim an unlogged day was a no-show',()=>{
    const session=campaignSessions.find(s=>s.localDate==='2026-11-26')!
    expect(dayOutcome('2026-11-26','2026-12-05',session,[],[],[])).toBe('unconfirmed')
    expect(dayOutcome('2026-11-26','2026-12-05',session,[],[{id:'c',localDate:'2026-11-26'} as CheckIn],[])).toBe('checked_in_unlogged')
    expect(dayOutcome('2026-11-27','2026-12-05',campaignSessions.find(s=>s.localDate==='2026-11-27'),[],[],[decision('2026-11-27','trained_other')])).toBe('trained_other')
  })
})
