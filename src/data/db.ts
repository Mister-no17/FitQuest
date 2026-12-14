import Dexie, { type EntityTable } from 'dexie'
import type { Profile, Campaign, PlanVersion, Workout, CheckIn, XPEvent, AppSettings, MetricObservation, ActivityObservation, HealthWalk, Meal, MeditationSession, TrainerExchange, DayDecision } from '../domain/types'
import { initialPlan } from '../domain/engine'
import { completeCampaignSessions, migratePlanForGymEquipment } from '../domain/catalog'
import { localDateFor } from '../domain/dates'
import { isRestartPlan, restartAfterBreak } from '../domain/restart'

export class FitQuestDB extends Dexie {
  profiles!:EntityTable<Profile,'id'>; campaigns!:EntityTable<Campaign,'id'>; plans!:EntityTable<PlanVersion,'id'>; workouts!:EntityTable<Workout,'id'>; checkIns!:EntityTable<CheckIn,'id'>; dayDecisions!:EntityTable<DayDecision,'id'>; xpEvents!:EntityTable<XPEvent,'id'>; settings!:EntityTable<AppSettings,'id'>; metrics!:EntityTable<MetricObservation,'id'>; activities!:EntityTable<ActivityObservation,'id'>; healthWalks!:EntityTable<HealthWalk,'id'>; meals!:EntityTable<Meal,'id'>; meditationSessions!:EntityTable<MeditationSession,'id'>; trainerExchanges!:EntityTable<TrainerExchange,'id'>
  constructor(name='fitquest'){
    super(name)
    this.version(1).stores({profiles:'id',campaigns:'id',plans:'id,createdAt',workouts:'id,localDate,planSessionId',checkIns:'id,localDate',xpEvents:'id,&key,localDate',settings:'id'})
    this.version(2).stores({profiles:'id',campaigns:'id',plans:'id,createdAt',workouts:'id,localDate,planSessionId',checkIns:'id,localDate',xpEvents:'id,&key,localDate',settings:'id',metrics:'id,localDate,type,[type+localDate]',activities:'id,localDate',meals:'id,localDate,createdAt'})
      .upgrade(async tx=>{const settings=await tx.table('settings').get('settings');if(settings)await tx.table('settings').put({...settings,notificationsEnabled:false,workoutReminder:null,quietStart:'22:00',quietEnd:'07:00',units:'metric'})})
    this.version(3).stores({profiles:'id',campaigns:'id',plans:'id,createdAt',workouts:'id,localDate,planSessionId',checkIns:'id,localDate',xpEvents:'id,&key,localDate',settings:'id',metrics:'id,localDate,type,[type+localDate]',activities:'id,localDate',meals:'id,localDate,createdAt',trainerExchanges:'id,createdAt'})
      .upgrade(async tx=>{const settings=await tx.table('settings').get('settings');if(settings)await tx.table('settings').put({...settings,aiEnabled:false,aiModel:'openai/gpt-oss-20b'})})
    this.version(4).stores({profiles:'id',campaigns:'id',plans:'id,createdAt',workouts:'id,localDate,planSessionId',checkIns:'id,localDate',xpEvents:'id,&key,localDate',settings:'id',metrics:'id,localDate,type,[type+localDate]',activities:'id,localDate',meals:'id,localDate,createdAt',meditationSessions:'id,localDate,state,[localDate+state]',trainerExchanges:'id,createdAt'})
    this.version(5).stores({profiles:'id',campaigns:'id',plans:'id,createdAt',workouts:'id,localDate,planSessionId',checkIns:'id,localDate',xpEvents:'id,&key,localDate',settings:'id',metrics:'id,localDate,type,[type+localDate]',activities:'id,localDate',healthWalks:'id,localDate,startedAt',meals:'id,localDate,createdAt',meditationSessions:'id,localDate,state,[localDate+state]',trainerExchanges:'id,createdAt'})
    this.version(6).stores({profiles:'id',campaigns:'id',plans:'id,createdAt',workouts:'id,localDate,planSessionId',checkIns:'id,localDate',dayDecisions:'id,localDate,kind',xpEvents:'id,&key,localDate',settings:'id',metrics:'id,localDate,type,[type+localDate]',activities:'id,localDate',healthWalks:'id,localDate,startedAt',meals:'id,localDate,createdAt',meditationSessions:'id,localDate,state,[localDate+state]',trainerExchanges:'id,createdAt'})
  }
}
export const db=new FitQuestDB()
export async function saveCheckIn(checkIn:CheckIn,store:FitQuestDB=db){
  await store.transaction('rw',[store.checkIns,store.metrics,store.workouts],async()=>{
    if(await store.workouts.where('localDate').equals(checkIn.localDate).count())throw new Error('This workout has already started. Its check-in can no longer be edited.')
    await store.checkIns.put(checkIn)
    const id=`metric-weight-${checkIn.localDate}-checkin`
    if(checkIn.weightKg!==null)await store.metrics.put({id,localDate:checkIn.localDate,createdAt:checkIn.updatedAt??checkIn.createdAt,type:'weight',value:checkIn.weightKg,unit:'kg',source:'manual',notes:'Daily check-in'})
    else await store.metrics.delete(id)
  })
}
export async function seedDatabase(nowIso:string){
  await db.transaction('rw',[db.profiles,db.campaigns,db.plans,db.workouts,db.settings],async()=>{
    if(!(await db.profiles.count())){
      await db.profiles.add({id:'owner',ageAtStart:21,heightCm:177.8,seedWeightKg:87.5,physiology:'male',timezone:'Asia/Kolkata',foodPreference:'Jain vegetarian; flexible regular Indian food',goals:['Overall fat loss and reduced waist','Fuller chest and broader-looking shoulders','Stronger core and athletic fitness'],waistCm:null,theme:'light',day3AttestationMigrated:true})
      await db.campaigns.add({id:'campaign-2026-11',startDate:'2026-11-21',endDate:'2026-12-20',policyVersion:'1.0'})
      await db.plans.add(initialPlan(nowIso))
      await db.settings.add({id:'settings',theme:'light',notificationsEnabled:false,workoutReminder:null,quietStart:'22:00',quietEnd:'07:00',units:'metric',aiEnabled:false,aiModel:'openai/gpt-oss-20b'})
      return
    }
    const latest=await db.plans.orderBy('createdAt').last()
    if(latest&&latest.sessions.length<30)await db.plans.put({...latest,id:'plan-campaign-v3',createdAt:nowIso,trigger:'campaign_horizon_v3',previousId:latest.id,sessions:completeCampaignSessions(latest.sessions),explanations:['Added the complete 30-day hybrid rotation without changing recorded workouts',...latest.explanations]})
    const current=await db.plans.orderBy('createdAt').last()
    const hasEquipmentMigration=(await db.plans.toArray()).some(plan=>plan.trigger==='gym_equipment_v4')
    if(current&&!hasEquipmentMigration){
      const workouts=await db.workouts.toArray()
      await db.plans.put({id:`plan-gym-v4-${Date.parse(nowIso)}`,createdAt:nowIso,trigger:'gym_equipment_v4',previousId:current.id,sessions:migratePlanForGymEquipment(current.sessions,workouts),explanations:['Future sessions now use only equipment confirmed at your gym','Any date with a workout log was preserved exactly, including its original exercises and prescription',...current.explanations]})
    }
    const owner=await db.profiles.get('owner')
    if(owner?.seedWeightKg===86)await db.profiles.put({...owner,seedWeightKg:87.5})
    const latestPlan=await db.plans.orderBy('createdAt').last()
    const hasAestheticMigration=(await db.plans.toArray()).some(plan=>plan.trigger==='aesthetic_balance_v3')
    if(latestPlan&&!hasAestheticMigration){
      const workouts=await db.workouts.toArray()
      await db.plans.put({id:`plan-aesthetic-v3-${Date.parse(nowIso)}`,createdAt:nowIso,trigger:'aesthetic_balance_v3',previousId:latestPlan.id,sessions:migratePlanForGymEquipment(latestPlan.sessions,workouts),explanations:['Added a second light leg exposure alongside cardio and core','Placed compound presses and rows before raises and curls','Kept all dates with a workout log and their recorded sets unchanged',...latestPlan.explanations]})
    }
  })
  const owner=await db.profiles.get('owner')
  if(owner&&!owner.day3AttestationMigrated){await creditAttestedDayThree();await db.profiles.put({...owner,day3AttestationMigrated:true})}
  if(localDateFor(new Date(nowIso))>='2026-12-06'){
    const latest=await db.plans.orderBy('createdAt').last()
    if(latest&&!isRestartPlan(latest)){
      const createdAt=new Date(Math.max(Date.parse(nowIso),Date.parse(latest.createdAt)+1)).toISOString()
      await db.plans.put(restartAfterBreak(latest,await db.workouts.toArray(),createdAt))
    }
  }
}

export async function creditAttestedDayThree(store:FitQuestDB=db){
  const localDate='2026-11-23'
  const workout=await store.workouts.where('localDate').equals(localDate).first()
  if(workout?.state==='completed')return 0
  return recordRecoveryCompletion(localDate,'day-3-user-attested','Day 3 light exercise completed (confirmed by you)',store)
}

export async function recordRecoveryCompletion(localDate:string,key:string,reason:string,store:FitQuestDB=db){
  const existing=await store.xpEvents.where('localDate').equals(localDate).toArray()
  if(existing.some(event=>event.key.startsWith(`${localDate}:recovery:`)))return 0
  const granted=await awardXP(localDate,`recovery:${key}`,40,reason,store)
  if(!granted&&!(await store.xpEvents.where('localDate').equals(localDate).toArray()).some(event=>event.key.startsWith(`${localDate}:recovery:`))){
    await store.xpEvents.add({id:crypto.randomUUID(),localDate,key:`${localDate}:recovery:${key}`,amount:0,reason:`${reason} (daily XP cap already reached)`})
  }
  return granted
}

export async function awardXP(localDate:string,key:string,amount:number,reason:string,store:FitQuestDB=db,dailyCap=100){
  const dayEvents=await store.xpEvents.where('localDate').equals(localDate).toArray(); const used=dayEvents.reduce((n,e)=>n+e.amount,0); const grant=Math.max(0,Math.min(amount,dailyCap-used));
  if(!grant) return 0
  try{await store.xpEvents.add({id:crypto.randomUUID(),localDate,key:`${localDate}:${key}`,amount:grant,reason});return grant}catch{return 0}
}
