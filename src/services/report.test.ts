import { describe, expect, it } from 'vitest'
import { reportLines, type ReportData } from './report'

describe('PDF report content',()=>{
  it('includes check-in edits, individual food and set records only in the selected range',()=>{
    const data:ReportData={profile:null,dayDecisions:[],checkIns:[{id:'check-1',localDate:'2026-11-26',createdAt:'2026-11-26T06:00:00Z',sleepHours:7,energy:3,fatigue:2,soreness:{},pain:false,painMuscles:[],availableMinutes:30,weightKg:null,notes:'Only half an hour'}],workouts:[{id:'work-1',localDate:'2026-11-26',startedAt:'2026-11-26T10:00:00Z',state:'completed',actualSets:[{id:'set-1',exerciseId:'flat-bench-press',setIndex:0,reps:10,durationSec:null,activeDurationSec:45,loadKg:20,loadBasis:'total',rir:2,completed:true,revision:1}],notes:'Good form'}],meals:[{id:'meal-1',localDate:'2026-11-26',createdAt:'2026-11-26T20:00:00Z',name:'Dal and rice',portion:'1 bowl',calories:500,proteinG:22,carbsG:null,fatG:null,source:'manual_estimate',confidence:'low',notes:'Dinner'}],activities:[{id:'health-connect-2026-11-26',localDate:'2026-11-26',createdAt:'2026-11-26T20:00:00Z',steps:6000,waterMl:null,activeCaloriesBurned:400,source:'imported',notes:'Health Connect'}],healthWalks:[],metrics:[],meditations:[],xp:[],sessions:[],trainer:[]}
    const lines=reportLines('2026-11-26','2026-11-26',data).join('\n')
    expect(lines).toContain('Only half an hour')
    expect(lines).toContain('Dal and rice')
    expect(lines).toContain('activeDurationSec: 45')
    expect(lines).toContain('Food minus active burn: 100 kcal')
    expect(reportLines('2026-11-25','2026-11-25',data).join('\n')).not.toContain('Dal and rice')
  })
})
