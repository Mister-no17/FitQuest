import jsPDF from 'jspdf'
import { Capacitor } from '@capacitor/core'
import { Filesystem, Directory } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { db } from '../data/db'
import { exerciseById } from '../domain/catalog'
import { addDays } from '../domain/dates'
import type { ActivityObservation, CheckIn, DayDecision, HealthWalk, Meal, MeditationSession, MetricObservation, PlannedSession, Profile, TrainerExchange, Workout, XPEvent } from '../domain/types'

export interface ReportData {profile:Profile|null;checkIns:CheckIn[];dayDecisions:DayDecision[];workouts:Workout[];meals:Meal[];activities:ActivityObservation[];healthWalks:HealthWalk[];metrics:MetricObservation[];meditations:MeditationSession[];xp:XPEvent[];sessions:PlannedSession[];trainer:TrainerExchange[]}
const show=(value:unknown):string=>value===null||value===undefined?'Unknown':Array.isArray(value)?value.length?value.map(show).join(', '):'None':typeof value==='object'?JSON.stringify(value):String(value)
const detail=(label:string,value:unknown)=>`${label}: ${show(value)}`
export function reportLines(from:string,to:string,data:ReportData){
  const lines:string[]=[]
  const field=(name:string,value:unknown)=>lines.push(detail(name,value))
  const {profile,checkIns,dayDecisions,workouts,meals,activities,healthWalks,metrics,meditations,xp,sessions,trainer}=data
  lines.push('FITQUEST PERSONAL REPORT',`Date range: ${from} to ${to}`,'All values are user logs or labeled estimates. Activity calories can overlap with FitQuest workout estimates.','')
  lines.push('PROFILE')
  if(profile)for(const [key,value] of Object.entries(profile))field(key,value)
  else lines.push('No profile recorded.')
  let date=from
  while(date<=to){
    const dayCheck=checkIns.filter(x=>x.localDate===date),dayDecisionsForDate=dayDecisions.filter(x=>x.localDate===date),dayWorkout=workouts.filter(x=>x.localDate===date),dayMeals=meals.filter(x=>x.localDate===date),dayActivity=activities.filter(x=>x.localDate===date),dayWalks=healthWalks.filter(x=>x.localDate===date),dayMetrics=metrics.filter(x=>x.localDate===date),dayMeditations=meditations.filter(x=>x.localDate===date),dayXp=xp.filter(x=>x.localDate===date),daySessions=sessions.filter(x=>x.localDate===date),dayTrainer=trainer.filter(x=>x.createdAt.slice(0,10)===date)
    if([dayCheck,dayDecisionsForDate,dayWorkout,dayMeals,dayActivity,dayWalks,dayMetrics,dayMeditations,dayXp,daySessions,dayTrainer].some(x=>x.length)){
      lines.push('',`DATE ${date}`)
      const eaten=dayMeals.reduce((n,m)=>n+(m.calories??0),0),protein=dayMeals.reduce((n,m)=>n+(m.proteinG??0),0),burn=dayActivity.filter(a=>a.source==='imported').reduce((n,a)=>n+(a.activeCaloriesBurned??0),0)
      field('Food total',dayMeals.some(m=>m.calories!==null)?`${eaten} kcal`:'Unknown')
      field('Protein total',dayMeals.some(m=>m.proteinG!==null)?`${protein} g`:'Unknown')
      const hasImportedBurn=dayActivity.some(a=>a.source==='imported'&&a.activeCaloriesBurned!==null&&a.activeCaloriesBurned!==undefined)
      field('Health Connect active burn',hasImportedBurn?`${burn} kcal`:'Unknown')
      field('Food minus active burn',dayMeals.some(m=>m.calories!==null)&&hasImportedBurn?`${eaten-burn} kcal (not a calorie deficit)`:'Unknown')
      for(const c of dayCheck){lines.push('CHECK-IN');for(const [key,value] of Object.entries(c))field(key,value)}
      for(const decision of dayDecisionsForDate){lines.push('DAY ACCOUNTABILITY');for(const [key,value] of Object.entries(decision))field(key,value)}
      for(const s of daySessions){lines.push('PLANNED SESSION');for(const [key,value] of Object.entries(s)){if(key==='prescriptions'){for(const p of s.prescriptions)lines.push(`  ${exerciseById[p.exerciseId]?.name||p.exerciseId}: ${p.sets} sets x ${p.targetReps} reps, ${show(p.loadKg)} kg, ${p.restSec}s rest`)}else field(key,value)}}
      for(const w of dayWorkout){lines.push('WORKOUT');for(const [key,value] of Object.entries(w)){if(key==='actualSets'){for(const set of w.actualSets){lines.push(`  SET ${exerciseById[set.exerciseId]?.name||set.exerciseId}`);for(const [setKey,setValue] of Object.entries(set))lines.push(`    ${detail(setKey,setValue)}`)}}else field(key,value)}}
      for(const m of dayMeals){lines.push('FOOD');for(const [key,value] of Object.entries(m))field(key,value)}
      for(const a of dayActivity){lines.push('ACTIVITY');for(const [key,value] of Object.entries(a))field(key,value)}
      for(const w of dayWalks){lines.push('OUTDOOR WALK');for(const [key,value] of Object.entries(w))field(key,value)}
      for(const m of dayMetrics){lines.push('BODY MEASUREMENT');for(const [key,value] of Object.entries(m))field(key,value)}
      for(const m of dayMeditations){lines.push('MEDITATION');for(const [key,value] of Object.entries(m))field(key,value)}
      for(const x of dayXp){lines.push('XP');for(const [key,value] of Object.entries(x))field(key,value)}
      for(const t of dayTrainer){lines.push('TRAINER EXCHANGE');for(const [key,value] of Object.entries(t))field(key,value)}
    }
    date=addDays(date,1)
  }
  return lines
}
export async function createReportData(from:string,to:string):Promise<ReportData>{
  const [profile,checkIns,dayDecisions,workouts,meals,activities,healthWalks,metrics,meditations,xp,plan,trainer]=await Promise.all([db.profiles.get('owner'),db.checkIns.where('localDate').between(from,to,true,true).toArray(),db.dayDecisions.where('localDate').between(from,to,true,true).toArray(),db.workouts.where('localDate').between(from,to,true,true).toArray(),db.meals.where('localDate').between(from,to,true,true).toArray(),db.activities.where('localDate').between(from,to,true,true).toArray(),db.healthWalks.where('localDate').between(from,to,true,true).toArray(),db.metrics.where('localDate').between(from,to,true,true).toArray(),db.meditationSessions.where('localDate').between(from,to,true,true).toArray(),db.xpEvents.where('localDate').between(from,to,true,true).toArray(),db.plans.orderBy('createdAt').last(),db.trainerExchanges.toArray()])
  return {profile:profile??null,checkIns,dayDecisions,workouts,meals,activities,healthWalks,metrics,meditations,xp,sessions:plan?.sessions.filter(s=>s.localDate>=from&&s.localDate<=to)??[],trainer:trainer.filter(t=>t.createdAt.slice(0,10)>=from&&t.createdAt.slice(0,10)<=to)}
}
export async function exportReportPdf(from:string,to:string){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(to)||from>to)throw new Error('Choose a valid start and end date.')
  const data=await createReportData(from,to),lines=reportLines(from,to,data),pdf=new jsPDF({unit:'mm',format:'a4'}),name=`FitQuest-report-${from}-to-${to}.pdf`
  let y=16,page=1
  const footer=()=>{pdf.setFontSize(8);pdf.text(`FitQuest · ${from} to ${to} · page ${page}`,14,288)}
  pdf.setFont('helvetica','normal');pdf.setFontSize(10)
  for(const line of lines){const clean=line.replace(/[^\x20-\x7e]/g,'?'),wrapped=pdf.splitTextToSize(clean||' ',180) as string[];for(const segment of wrapped){if(y>274){footer();pdf.addPage();page++;y=16}pdf.text(segment,14,y);y+=5.1}}
  footer()
  if(Capacitor.isNativePlatform()){
    const base64=pdf.output('datauristring').split(',')[1]
    const file=await Filesystem.writeFile({path:name,data:base64,directory:Directory.Cache,recursive:true})
    await Share.share({title:'FitQuest report',url:file.uri,dialogTitle:'Save or share your PDF'})
  }else pdf.save(name)
  return {name,pages:page}
}
