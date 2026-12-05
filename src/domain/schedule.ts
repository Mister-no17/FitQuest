import { campaignSessions } from './catalog'
import { CAMPAIGN_START } from './dates'
import { BREAK_END, BREAK_START, isRestartPlan, RESTART_DATE } from './restart'
import type { CheckIn, DayDecision, PlannedSession, PlanVersion, Workout } from './types'

const copy=(session:PlannedSession):PlannedSession=>({...session,muscles:[...session.muscles],prescriptions:session.prescriptions.map(p=>({...p})),rationale:[...session.rationale]})
const sourceId=(session:PlannedSession)=>session.sourceSessionId??session.id
export function completedSourceIds(workouts:Workout[]){const ids=new Set<string>();for(const workout of workouts){const progressed=workout.state==='completed'||workout.state==='partial'&&workout.actualSets.some(s=>s.completed&&(s.setKind??'working')!=='calibration'&&(s.setKind??'working')!=='warmup');if(!progressed||!workout.planSessionId)continue;ids.add(workout.sourceSessionId??workout.planSessionId);if(!workout.sourceSessionId){const legacyDay=campaignSessions.find(s=>s.localDate===workout.localDate&&s.kind==='strength');if(legacyDay)ids.add(legacyDay.id)}}return ids}
export function nextPendingStrength(date:string,workouts:Workout[]){const complete=completedSourceIds(workouts);return campaignSessions.find(s=>s.kind==='strength'&&s.localDate<=date&&!complete.has(s.id))}

/** Render the next unfinished strength session on the next gym date without rewriting older logs. */
export function queuedPlanForDate(plan:PlanVersion,date:string,today:string,workouts:Workout[],decisions:DayDecision[]=[]):PlanVersion{
  if(isRestartPlan(plan))return queuedRestartPlan(plan,date,today,workouts,decisions)
  if(date<today||date<CAMPAIGN_START)return plan
  const current=plan.sessions.find(s=>s.localDate===date)
  const workout=workouts.find(w=>w.localDate===date&&w.planSessionId)
  const deferred=decisions.some(d=>d.localDate===date&&d.kind==='deferred')
  if(deferred&&!workout){const base=current??campaignSessions.find(s=>s.localDate===date);if(!base)return plan;const next:PlannedSession={...copy(base),title:'Moved to next gym day',kind:'recovery',prescriptions:[],durationMin:0,cardio:'No workout scheduled today',state:'active_recovery',rationale:['You moved the workout. The next unfinished strength session stays in the queue.']};return replace(plan,next)}
  const pending=workout?.sourceSessionId?campaignSessions.find(s=>s.id===workout.sourceSessionId):nextPendingStrength(date,workouts)
  if(!pending)return plan
  if(current&&sourceId(current)===pending.id)return plan
  if(workout&&!workout.sourceSessionId&&workout.planSessionId!==pending.id)return plan
  const source=plan.sessions.find(s=>s.id===pending.id&&s.localDate===pending.localDate&&s.kind==='strength'&&s.prescriptions.length)??pending
  const next:PlannedSession={...copy(source),id:date===pending.localDate?source.id:`carry-${pending.id}-${date}`,localDate:date,sourceSessionId:pending.id,deferredFrom:date===pending.localDate?undefined:pending.localDate,state:'planned',rationale:date===pending.localDate?[...source.rationale]:[`Carried from ${pending.localDate}: finish this session before advancing`,...source.rationale]}
  return replace(plan,next)
}
function queuedRestartPlan(plan:PlanVersion,date:string,today:string,workouts:Workout[],decisions:DayDecision[]):PlanVersion{
  if(date<RESTART_DATE||date!==today)return plan
  const current=plan.sessions.find(s=>s.localDate===date)
  const workout=workouts.find(w=>w.localDate===date&&w.planSessionId)
  if(workout)return plan
  if(current?.kind==='rest')return plan
  if(decisions.some(d=>d.localDate===date&&d.kind==='deferred')){
    if(!current)return plan
    return replace(plan,{...copy(current),title:'Moved to next gym day',kind:'recovery',prescriptions:[],durationMin:0,cardio:'No workout scheduled today',state:'active_recovery',rationale:['You moved this workout. It remains next in your queue.']})
  }
  const complete=completedSourceIds(workouts)
  const pending=plan.sessions.find(s=>s.localDate>=RESTART_DATE&&s.localDate<=date&&s.kind==='strength'&&s.sourceSessionId&&!complete.has(s.sourceSessionId))
  if(!pending||current?.sourceSessionId===pending.sourceSessionId)return plan
  const next={...copy(pending),id:`carry-${pending.sourceSessionId}-${date}`,localDate:date,deferredFrom:pending.localDate,state:'planned' as const,rationale:[`Carried from ${pending.localDate}: finish this workout before advancing.`,...pending.rationale]}
  return replace(plan,next)
}
function replace(plan:PlanVersion,session:PlannedSession):PlanVersion{const sessions=plan.sessions.filter(s=>s.localDate!==session.localDate);sessions.push(session);sessions.sort((a,b)=>a.localDate.localeCompare(b.localDate));return {...plan,sessions}}

export type DayOutcome='completed'|'partial'|'in_progress'|'trained_other'|'deferred'|'missed'|'checked_in_unlogged'|'unconfirmed'|'planned'|'recovery'|'break'
export function dayOutcome(date:string,today:string,session:PlannedSession|undefined,workouts:Workout[],checkIns:CheckIn[],decisions:DayDecision[]):DayOutcome{
  const workout=workouts.find(w=>w.localDate===date&&w.planSessionId)
  if(workout?.state==='completed')return 'completed'
  if(workout?.state==='partial')return 'partial'
  if(workout?.state==='in_progress')return 'in_progress'
  const decision=decisions.find(d=>d.localDate===date)
  if(decision)return decision.kind
  if(date>=BREAK_START&&date<=BREAK_END&&!session)return 'break'
  if(session?.kind==='rest'||session?.kind==='recovery')return 'recovery'
  if(date>today)return 'planned'
  if(date===today)return checkIns.some(c=>c.localDate===date)?'planned':'unconfirmed'
  return checkIns.some(c=>c.localDate===date)?'checked_in_unlogged':'unconfirmed'
}
export const dayOutcomeLabel:Record<DayOutcome,string>={completed:'Done',partial:'Partial workout',in_progress:'In progress',trained_other:'Trained differently',deferred:'Moved forward',missed:'Did not train',checked_in_unlogged:'Checked in · no workout log',unconfirmed:'No check-in or workout log',planned:'Planned',recovery:'Rest day',break:'Break · no workout planned'}
