import { Capacitor } from '@capacitor/core'
import { Health } from '@capgo/capacitor-health'
import { db } from '../data/db'
import { addDays, localDateFor } from '../domain/dates'
import type { ActivityObservation, HealthWalk } from '../domain/types'

const permissions=['steps','calories','workouts'] as const
export const healthConnectAvailable=()=>Capacitor.isNativePlatform()&&Capacitor.getPlatform()==='android'

export async function syncHealthConnect(days=30){
  if(!healthConnectAvailable())throw new Error('Health Connect is available in the Android app.')
  const available=await Health.isAvailable()
  if(!available.available)throw new Error(available.reason||'Health Connect is not available on this phone.')
  const authorization=await Health.requestAuthorization({read:[...permissions]})
  if(!authorization.readAuthorized.includes('calories')&&!authorization.readAuthorized.includes('steps')&&!authorization.readAuthorized.includes('workouts'))throw new Error('Allow FitQuest to read activity in Health Connect, then try again.')
  const today=localDateFor(new Date()),start=addDays(today,-days+1)
  const activities:ActivityObservation[]=[]
  const startDate=new Date(`${start}T00:00:00`).toISOString(),endDate=new Date(`${addDays(today,1)}T00:00:00`).toISOString()
  const [burnSamples,stepSamples]=await Promise.all([
    authorization.readAuthorized.includes('calories')?Health.queryAggregated({dataType:'calories',startDate,endDate,bucket:'day'}).then(r=>r.samples):Promise.resolve([]),
    authorization.readAuthorized.includes('steps')?Health.queryAggregated({dataType:'steps',startDate,endDate,bucket:'day'}).then(r=>r.samples):Promise.resolve([])
  ])
  const burnByDay=new Map<string,number>(),stepsByDay=new Map<string,number>()
  for(const sample of burnSamples){const day=localDateFor(new Date(sample.startDate));burnByDay.set(day,(burnByDay.get(day)??0)+sample.value)}
  for(const sample of stepSamples){const day=localDateFor(new Date(sample.startDate));stepsByDay.set(day,(stepsByDay.get(day)??0)+sample.value)}
  for(let i=0;i<days;i++){
    const date=addDays(start,i),burn=burnByDay.get(date),steps=stepsByDay.get(date)
    if(burn!==undefined||steps!==undefined)activities.push({id:`health-connect-${date}`,localDate:date,createdAt:new Date().toISOString(),steps:steps===undefined?null:Math.round(steps),waterMl:null,activeCaloriesBurned:burn===undefined?null:Math.round(burn),source:'imported',notes:'Health Connect active calories and steps; may include Fit and other connected apps.'})
  }
  const walks:HealthWalk[]=[]
  if(authorization.readAuthorized.includes('workouts')){
    let anchor:string|undefined
    do{
      const result=await Health.queryWorkouts({workoutType:'walking',startDate,endDate,limit:100,anchor})
      for(const walk of result.workouts)walks.push({id:`health-walk-${walk.platformId||`${walk.sourceId||'source'}-${walk.startDate}`}`,localDate:localDateFor(new Date(walk.startDate)),startedAt:walk.startDate,endedAt:walk.endDate,durationSeconds:Math.round(walk.duration),distanceMeters:walk.totalDistance??null,caloriesBurned:walk.totalEnergyBurned??null,source:walk.sourceName||walk.sourceId||'Health Connect'})
      anchor=result.anchor||undefined
    }while(anchor)
  }
  await db.transaction('rw',[db.activities,db.healthWalks],async()=>{
    await db.activities.where('localDate').between(start,today,true,true).filter(a=>a.id.startsWith('health-connect-')).delete()
    await db.activities.bulkPut(activities)
    if(authorization.readAuthorized.includes('workouts')){await db.healthWalks.where('localDate').between(start,today,true,true).delete();await db.healthWalks.bulkPut(walks)}
  })
  return {days:activities.length,walks:walks.length,caloriesAuthorized:authorization.readAuthorized.includes('calories'),stepsAuthorized:authorization.readAuthorized.includes('steps')}
}
