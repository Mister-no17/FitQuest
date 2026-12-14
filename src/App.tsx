import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ShieldCheck, Sparkles, Star, WifiOff, X } from 'lucide-react'
import { db, awardXP, saveCheckIn, seedDatabase } from './data/db'
import { App as NativeApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { requestInAppBack, BACK_EVENT } from './navigation'
import StatsHub, { FoodDaySheet, MealModal } from './features/StatsHub'
import ReplicaHome from './features/ReplicaHome'
import ReplicaSettings from './features/ReplicaSettings'
import { Icon } from './features/PrototypeScreens'
import { healthConnectAvailable, syncHealthConnect } from './services/healthConnect'
import { removeGroqKey } from './services/secureKey'
import TrainingJourney from './features/TrainingJourney'
import Meditation from './features/Meditation'
import { adaptPlan, adaptSessionForDay } from './domain/engine'
import { bodyWeightEvidence } from './domain/energy'
import { addDays, displayDate, localDateFor } from './domain/dates'
import { queuedPlanForDate } from './domain/schedule'
import { buildProgramPlan, lockSession, moveToTomorrow, plannedTime, PROGRAM_START, scheduleFrom, weekStart } from './domain/program'
import { comebackFor, trainingDates, weekSummary } from './domain/habits'
import { newXpAward, type XPAwardNotice } from './domain/xp'
import { scheduleGymReminders } from './services/reminders'
import type { ActivityObservation, AppSettings, CheckIn, DayDecision, Meal, MeditationSession, MetricObservation, Muscle, PlanVersion, PlannedSession, Profile, WeekPlan, Workout, XPEvent } from './domain/types'

type Tab='today'|'train'|'meditation'|'plan'|'settings'
const muscles:Muscle[]=['chest','shoulders','triceps','back','biceps','core','legs','calves']

/** Today's generated session gets the check-in, pain and recovery rules applied before you start it. */
function adaptToday(plan:PlanVersion,today:string,workouts:Workout[],checkIns:CheckIn[]):PlanVersion{
  if(today<PROGRAM_START)return plan
  const index=plan.sessions.findIndex(s=>s.localDate===today)
  const session=plan.sessions[index]
  if(index<0||session.kind!=='strength'||workouts.some(w=>w.localDate===today&&w.planSessionId))return plan
  const copy:PlannedSession={...session,muscles:[...session.muscles],prescriptions:session.prescriptions.map(p=>({...p})),rationale:[...session.rationale]}
  adaptSessionForDay(copy,today,checkIns.find(c=>c.localDate===today),checkIns,workouts)
  const sessions=[...plan.sessions];sessions[index]=copy
  return {...plan,sessions}
}

export default function App(){
  const [tab,setTab]=useState<Tab>('today'),[profile,setProfile]=useState<Profile|null>(null),[plan,setPlan]=useState<PlanVersion|null>(null),[workouts,setWorkouts]=useState<Workout[]>([]),[checkIns,setCheckIns]=useState<CheckIn[]>([]),[xpEvents,setXpEvents]=useState<XPEvent[]>([]),[loading,setLoading]=useState(true),[online,setOnline]=useState(navigator.onLine)
  const [metrics,setMetrics]=useState<MetricObservation[]>([]),[activities,setActivities]=useState<ActivityObservation[]>([]),[meals,setMeals]=useState<Meal[]>([]),[meditationSessions,setMeditationSessions]=useState<MeditationSession[]>([]),[dayDecisions,setDayDecisions]=useState<DayDecision[]>([]),[settings,setSettings]=useState<AppSettings>({id:'settings',theme:'light',notificationsEnabled:false,workoutReminder:null,quietStart:'22:00',quietEnd:'07:00',units:'metric',aiEnabled:false,aiModel:'openai/gpt-oss-20b'})
  const [meditationEntry,setMeditationEntry]=useState<'manual'|'post_workout'|'rest_day'>('manual')
  const [checkInRequest,setCheckInRequest]=useState(false),[checkInPreset,setCheckInPreset]=useState<number|null>(null)
  const [loggingFood,setLoggingFood]=useState(false),[foodDay,setFoodDay]=useState<string|null>(null),[syncingHealth,setSyncingHealth]=useState(false),[healthMessage,setHealthMessage]=useState(''),[openWorkoutFromHome,setOpenWorkoutFromHome]=useState(false)
  const [trainScreen,setTrainScreen]=useState('journey')
  const [backHint,setBackHint]=useState(false)
  const tabHistory=useRef<Tab[]>([]),backAction=useRef<()=>void>(()=>{})
  const [xpNotice,setXpNotice]=useState<(XPAwardNotice & {id:string})|null>(null)
  const seenXpEvents=useRef<XPEvent[]|null>(null)
  const [activeDate,setActiveDate]=useState(()=>localDateFor(new Date())),[theme,setTheme]=useState<'light'|'dark'|'system'>('light')
  const [today,setToday]=useState(()=>localDateFor(new Date()))
  const reload=async()=>{const [p,plans,w,c,x,s,m,a,food,meditation,decisions]=await Promise.all([db.profiles.get('owner'),db.plans.orderBy('createdAt').last(),db.workouts.toArray(),db.checkIns.toArray(),db.xpEvents.toArray(),db.settings.get('settings'),db.metrics.toArray(),db.activities.toArray(),db.meals.toArray(),db.meditationSessions.toArray(),db.dayDecisions.toArray()]);const award=newXpAward(seenXpEvents.current,x);seenXpEvents.current=x;if(award)setXpNotice({...award,id:crypto.randomUUID()});setProfile(p||null);setPlan(plans||null);setWorkouts(w);setCheckIns(c);setXpEvents(x);if(s){setSettings(s);setTheme(s.theme)}setMetrics(m);setActivities(a);setMeals(food);setMeditationSessions(meditation);setDayDecisions(decisions);setToday(localDateFor(new Date()));setLoading(false)}
  useEffect(()=>{seedDatabase(new Date().toISOString()).then(async()=>{await removeGroqKey();await reload()});const on=()=>setOnline(navigator.onLine);addEventListener('online',on);addEventListener('offline',on);return()=>{removeEventListener('online',on);removeEventListener('offline',on)}},[])
  useEffect(()=>{document.documentElement.dataset.theme=theme},[theme])
  useEffect(()=>{if(!xpNotice)return;const id=window.setTimeout(()=>setXpNotice(current=>current?.id===xpNotice.id?null:current),4500);return()=>window.clearTimeout(id)},[xpNotice])
  useEffect(()=>{if(!backHint)return;const id=window.setTimeout(()=>setBackHint(false),2200);return()=>window.clearTimeout(id)},[backHint])
  // Keep "today" correct when the app stays open past midnight or comes back from the background.
  useEffect(()=>{const check=()=>{const now=localDateFor(new Date());setToday(current=>{if(current!==now){setActiveDate(d=>d===current?now:d);return now}return current})};const id=window.setInterval(check,60_000);document.addEventListener('visibilitychange',check);return()=>{window.clearInterval(id);document.removeEventListener('visibilitychange',check)}},[])
  useEffect(()=>{
    if(!Capacitor.isNativePlatform())return
    let mounted=true,remove:(()=>void)|undefined
    void NativeApp.addListener('backButton',()=>backAction.current()).then(handle=>{if(mounted)remove=()=>{void handle.remove()};else void handle.remove()})
    return ()=>{mounted=false;remove?.()}
  },[])
  useEffect(()=>{
    const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();backAction.current()}}
    window.addEventListener('keydown',onKey)
    return ()=>window.removeEventListener('keydown',onKey)
  },[])
  const schedule=useMemo(()=>scheduleFrom(settings),[settings])
  const viewPlan=useMemo(()=>{if(!plan)return null;const base=activeDate<PROGRAM_START?queuedPlanForDate(plan,activeDate,today,workouts,dayDecisions):plan;return adaptToday(buildProgramPlan(base,{today,schedule,workouts,decisions:dayDecisions}),today,workouts,checkIns)},[plan,activeDate,today,workouts,dayDecisions,schedule,checkIns])
  // Re-plan gym-day notifications whenever the schedule or progress changes.
  useEffect(()=>{if(!viewPlan||!settings.gymReminderTime)return;const trained=trainingDates(workouts,dayDecisions),current=schedule.weekPlans?.[weekStart(today)];void scheduleGymReminders({today,time:settings.gymReminderTime,sessions:viewPlan.sessions,target:schedule.weeklyTarget,weekCount:date=>weekSummary(date,schedule.weeklyTarget,workouts,dayDecisions).days.filter(d=>d.trained&&d.date<date).length,timeFor:date=>plannedTime(date,schedule),trained:date=>trained.has(date),weekPlanned:monday=>!!schedule.weekPlans?.[monday],ifThen:current?.ifThen,treat:settings.gymTreat}).catch(()=>{})},[viewPlan,settings.gymReminderTime,today,schedule,workouts,dayDecisions])
  if(loading||!profile||!plan||!viewPlan)return <div className="loading"><div className="logo-mark">✦</div><p>Loading your private training data…</p></div>
  const savePlan=async(next:PlanVersion)=>{if(next.id===plan.id)return;await db.plans.add(next);setPlan(next)}
  const updateSettings=async(patch:Partial<AppSettings>)=>{const current=(await db.settings.get('settings'))??settings,next={...current,...patch};await db.settings.put(next);setSettings(next)}
  const weeklyBonus=async(date:string)=>{const [w,d]=await Promise.all([db.workouts.toArray(),db.dayDecisions.toArray()]);const week=weekSummary(date,schedule.weeklyTarget,w,d);if(week.met)await awardXP(date,`week:${weekStart(date)}`,50,`Weekly target hit: ${week.count} gym sessions`,db,200);if(trainingDates(w,d).has(date)&&comebackFor(date,schedule,w,d))await awardXP(date,`comeback:${date}`,40,'Comeback bonus: never miss twice',db,200)}
  const adapt=async(triggerDate=activeDate)=>{if(triggerDate>=PROGRAM_START){await weeklyBonus(triggerDate);await reload();return}await savePlan(adaptPlan({today:triggerDate,current:viewPlan,workouts,checkIns,nowIso:new Date().toISOString()}))}
  const xp=xpEvents.reduce((n,e)=>n+e.amount,0),mission=viewPlan.sessions.find(s=>s.localDate===activeDate)||viewPlan.sessions.find(s=>s.localDate>activeDate),check=checkIns.find(c=>c.localDate===activeDate),workout=mission?workouts.find(w=>w.planSessionId===mission.id):undefined
  const saveDailyCheckIn=async(nextCheck:CheckIn)=>{await saveCheckIn(nextCheck);const priorDecision=await db.dayDecisions.get(`day-${nextCheck.localDate}`);if(nextCheck.unavailableReason){await db.dayDecisions.put({id:`day-${nextCheck.localDate}`,localDate:nextCheck.localDate,createdAt:priorDecision?.createdAt??new Date().toISOString(),kind:'deferred',notes:`Kept for the next gym day because of ${nextCheck.unavailableReason}${nextCheck.notes?` · ${nextCheck.notes}`:''}`,durationMin:null,checkInMissing:false,source:'check_in'})}else if(priorDecision?.source==='check_in')await db.dayDecisions.delete(priorDecision.id);const nextCheckIns=[...checkIns.filter(c=>c.localDate!==nextCheck.localDate),nextCheck];setCheckIns(nextCheckIns);if(nextCheck.localDate<PROGRAM_START)await savePlan(adaptPlan({today:nextCheck.localDate,current:viewPlan,workouts,checkIns:nextCheckIns,nowIso:new Date().toISOString()}));await reload()}
  const recordDay=async(decision:DayDecision)=>{await db.dayDecisions.put(decision);if(decision.kind==='trained_other')await weeklyBonus(decision.localDate);await reload()}
  const clearDay=async(date:string)=>{const prior=await db.dayDecisions.get(`day-${date}`);await db.dayDecisions.delete(`day-${date}`);if(prior?.notes.startsWith('Moved to '))await updateSettings({extraGymDates:schedule.extraGymDates.filter(d=>d!==addDays(date,1))});await reload()}
  const moveDay=async(date:string,mode:'tomorrow'|'next')=>{const prior=await db.dayDecisions.get(`day-${date}`);await db.dayDecisions.put({id:`day-${date}`,localDate:date,createdAt:prior?.createdAt??new Date().toISOString(),kind:'deferred',notes:mode==='tomorrow'?`Moved to ${displayDate(addDays(date,1))}`:'Kept for the next gym day',durationMin:null,checkInMissing:!checkIns.some(c=>c.localDate===date),source:'manual'});if(mode==='tomorrow')await updateSettings({extraGymDates:moveToTomorrow(date,schedule)});await reload()}
  const trainOn=async(date:string)=>{if(!schedule.extraGymDates.includes(date))await updateSettings({extraGymDates:[...schedule.extraGymDates,date].sort()});const prior=await db.dayDecisions.get(`day-${date}`);if(prior?.kind==='deferred')await clearDay(date);else await reload()}
  const lockStartedSession=async(session:PlannedSession)=>{if(session.localDate<PROGRAM_START)return;const latest=(await db.plans.orderBy('createdAt').last())??plan;await savePlan(lockSession(latest,session,new Date().toISOString(),await db.workouts.toArray()))}
  const requestCheckIn=(minutes:number|null=null)=>{setCheckInPreset(minutes);setCheckInRequest(true)}
  const go=(t:Tab)=>{if(t!==tab)tabHistory.current.push(tab);if(t==='today')setActiveDate(today);setTab(t);setBackHint(false);scrollTo(0,0)}
  const backToPrevious=()=>{const previous=tabHistory.current.pop();setTab(previous??'today');setBackHint(false);scrollTo(0,0)}
  backAction.current=()=>{
    if(loggingFood){setLoggingFood(false);return}
    if(foodDay){setFoodDay(null);return}
    if(requestInAppBack())return
    if(tab!=='today'){backToPrevious();return}
    if(activeDate!==today){setActiveDate(today);return}
    setBackHint(true)
  }
  const planWeek=async(monday:string,weekPlan:WeekPlan,treat:string)=>{await updateSettings({weekPlans:{...(settings.weekPlans??{}),[monday]:weekPlan},gymTreat:treat||undefined});await awardXP(today,`plan:${monday}`,10,'Planned your week');await reload()}
  const dayActions={schedule,onMoveDay:moveDay,onTrainOn:trainOn,onClearDay:clearDay}
  return <div className="app-shell replica-shell">
    {!['settings','plan'].includes(tab)&&!(tab==='train'&&trainScreen!=='journey')&&<header className="topbar">{(tab==='train'||tab==='meditation')&&<button className="icon-button top-back" onClick={()=>backAction.current()} aria-label="Go back"><Icon name="back"/></button>}<button className="brand" onClick={()=>go('today')} aria-label="FitQuest home"><span className="brand-mark"><Icon name="spark" size={17}/></span><span>fitquest</span></button><div className="top-actions">{!online&&<span className="offline"><WifiOff size={15}/>Offline</span>}<span className="xp-chip" aria-label={`${xp} total XP`}><Icon name="spark" size={14}/>{xp.toLocaleString()} XP</span><button className="icon-button" onClick={()=>go('settings')} aria-label="Settings"><Icon name="settings"/></button></div></header>}
    {xpNotice&&<div className="xp-toast" role="status" aria-live="polite"><span className="xp-toast-icon"><Star/></span><div><strong>+{xpNotice.amount} XP earned</strong><small>{xpNotice.reason} · {xpNotice.total} XP total</small></div><button onClick={()=>setXpNotice(null)} aria-label="Dismiss XP message"><X size={18}/></button></div>}
    {backHint&&<div className="back-hint" role="status">You’re on Home</div>}
    <main className={tab==='today'?'':'ux2'}>
      {tab==='today'&&<ReplicaHome onPlanWeek={planWeek} date={activeDate} today={today} setDate={setActiveDate} mission={mission} check={check} workout={workout} plan={viewPlan} workouts={workouts} xpEvents={xpEvents} meals={meals} activities={activities} metrics={metrics} checkIns={checkIns} decisions={dayDecisions} profile={profile} settings={settings} meditationSessions={meditationSessions} {...dayActions} onWorkout={()=>{setOpenWorkoutFromHome(true);go('train')}} onCheckin={requestCheckIn} onMind={()=>{setMeditationEntry('manual');go('meditation')}} onFood={()=>setFoodDay(activeDate)} onAddFood={()=>setLoggingFood(true)} onSettings={updateSettings} onSync={async()=>{setSyncingHealth(true);setHealthMessage('');try{const result=await syncHealthConnect();await reload();setHealthMessage(`Synced ${result.days} days and ${result.walks} walks.`)}catch(cause){setHealthMessage(cause instanceof Error?cause.message:'Health sync failed.')}finally{setSyncingHealth(false)}}} syncing={syncingHealth} healthAvailable={healthConnectAvailable()} onPlan={()=>go('plan')} onChange={reload} progress={<StatsHub embedded workouts={workouts} profile={profile} metrics={metrics} activities={activities} meals={meals} checkIns={checkIns} sessions={viewPlan.sessions} onChange={reload}/>} overlays={<>{loggingFood&&<MealModal date={activeDate} onClose={()=>setLoggingFood(false)} onSaved={reload}/>} {foodDay&&<FoodDaySheet meals={meals} date={foodDay} onClose={()=>setFoodDay(null)} onChange={reload}/>} {healthMessage&&<p className="tool-message" role="status">{healthMessage}</p>}</>}/>}
      {tab==='train'&&<TrainingJourney onViewChange={setTrainScreen} openSelectedOnMount={openWorkoutFromHome} plan={viewPlan} today={today} workouts={workouts} xpEvents={xpEvents} dayDecisions={dayDecisions} onRecordDay={recordDay} {...dayActions} selectedDate={activeDate} onSelectDate={setActiveDate} bodyWeight={bodyWeightEvidence(activeDate,profile,metrics,checkIns)} checkIns={checkIns} onRequestCheckIn={requestCheckIn} onLockSession={lockStartedSession} spotifyWorkoutPlaylist={settings.spotifyWorkoutPlaylist} onChange={reload} onAdapt={adapt} onMeditate={()=>{setMeditationEntry('post_workout');go('meditation')}} onBack={backToPrevious}/>}
      {tab==='meditation'&&<Meditation sessions={meditationSessions} settings={settings} today={today} entrySource={meditationEntry} onSettings={async patch=>{await updateSettings(patch)}} onChange={reload} onBack={backToPrevious}/>}
      {tab==='plan'&&<Plan plan={viewPlan} today={today} onBack={backToPrevious}/>}
      {tab==='settings'&&<ReplicaSettings profile={profile} settings={settings} theme={theme} plan={viewPlan} onTheme={async t=>{setTheme(t);await updateSettings({theme:t})}} onSettings={updateSettings} onProfile={async p=>{await db.profiles.put(p);setProfile(p)}} onChange={reload} onBack={backToPrevious} onMind={()=>go('meditation')}/>}
    </main>
    <CheckInCard key={activeDate} date={activeDate} existing={check} showPrompt={false} onSaved={saveDailyCheckIn} request={checkInRequest} preset={checkInPreset} onConsumeRequest={()=>setCheckInRequest(false)}/>
    {(tab==='today'||tab==='meditation'||tab==='train'&&trainScreen==='journey')&&<nav className="bottom-nav" aria-label="Primary navigation">{([['today','home','Home'],['train','train','Train'],['meditation','mind','Mind']] as const).map(([id,icon,label])=><button key={id} className={tab===id?'active':''} onClick={()=>{if(id==='meditation')setMeditationEntry('manual');if(id==='train')setOpenWorkoutFromHome(false);go(id)}}><Icon name={icon} size={22}/><span>{label}</span></button>)}</nav>}
  </div>
}

function CheckInCard({date,existing,showPrompt,onSaved,request,preset=null,onConsumeRequest}:{date:string;existing?:CheckIn;showPrompt:boolean;onSaved:(c:CheckIn)=>Promise<void>;request:boolean;preset?:number|null;onConsumeRequest:()=>void}){const [open,setOpen]=useState(false),[sleep,setSleep]=useState<number|null>(existing?.sleepHours??null),[energy,setEnergy]=useState<number|null>(existing?.energy??null),[fatigue,setFatigue]=useState<number|null>(existing?.fatigue??null),[time,setTime]=useState<number|null>(existing?.availableMinutes??null),[pain,setPain]=useState(existing?.pain??false),[painMuscles,setPainMuscles]=useState<Muscle[]>(existing?.painMuscles??[]),[soreness,setSoreness]=useState<Partial<Record<Muscle,number>>>(existing?.soreness??{}),[weight,setWeight]=useState(existing?.weightKg?.toString()??''),[notes,setNotes]=useState(existing?.notes??''),[unavailable,setUnavailable]=useState<CheckIn['unavailableReason']>(existing?.unavailableReason??null),[saving,setSaving]=useState(false),[error,setError]=useState(''),[expandedField,setExpandedField]=useState<'sleep'|'time'|'soreness'|null>(null)
  useEffect(()=>{if(existing){setSleep(existing.sleepHours);setEnergy(existing.energy);setFatigue(existing.fatigue);setTime(existing.availableMinutes);setPain(existing.pain);setPainMuscles(existing.painMuscles);setSoreness(existing.soreness);setWeight(existing.weightKg?.toString()??'');setNotes(existing.notes);setUnavailable(existing.unavailableReason??null)}},[existing])
  useEffect(()=>{if(request){setOpen(true);if(preset)setTime(preset);onConsumeRequest()}},[request,preset,onConsumeRequest])
  useEffect(()=>{if(!open)return;const back=(event:Event)=>{event.preventDefault();event.stopImmediatePropagation();setOpen(false)};window.addEventListener(BACK_EVENT,back,true);return()=>window.removeEventListener(BACK_EVENT,back,true)},[open])
  const save=async()=>{const now=new Date().toISOString(),next:CheckIn={id:existing?.id??`check-${date}`,localDate:date,createdAt:existing?.createdAt??now,updatedAt:existing?now:undefined,sleepHours:sleep,energy,fatigue,soreness,pain,painMuscles,availableMinutes:time,unavailableReason:unavailable,weightKg:weight?Number(weight):null,notes};setSaving(true);setError('');try{await onSaved(next);setOpen(false)}catch(cause){setError(cause instanceof Error?cause.message:'Could not save check-in. Try again.')}finally{setSaving(false)}}
  if(!open)return existing||!showPrompt?null:<section className="card checkin-prompt"><div><p className="eyebrow">BEFORE TRAINING</p><h3>Check in first</h3><p>Your available time and energy can adjust this session.</p></div><button className="primary" onClick={()=>setOpen(true)}>Check in</button></section>
  return <div className="sheet-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget)setOpen(false)}}><section className="bottom-sheet" role="dialog" aria-modal="true" aria-label={existing?'Edit check-in':'Daily check-in'}><div className="sheet-handle"/><div className="sheet-head"><div><span className="eyebrow muted">DAILY CHECK-IN</span><h2>{existing?'Update your check-in':'Meet yourself where you are.'}</h2></div><button onClick={()=>setOpen(false)} aria-label="Close check-in">×</button></div>
    <div className="check-question"><strong>How’s your energy?</strong><div className="scale">{[1,2,3,4,5].map(n=><button key={n} className={energy===n?'active':''} onClick={()=>setEnergy(n)}>{n}<span>{['Low','','Okay','','Great'][n-1]}</span></button>)}</div></div>
    <div className="compact-fields"><button onClick={()=>setExpandedField(expandedField==='sleep'?null:'sleep')}><Icon name="moon"/><span><small>Sleep</small><b>{sleep===null?'Add hours':`${sleep} h`}</b></span><Icon name="chevron"/></button><button onClick={()=>setExpandedField(expandedField==='time'?null:'time')}><Icon name="clock"/><span><small>Time available</small><b>{time===null?'Add time':`${time} min`}</b></span><Icon name="chevron"/></button></div>
    {expandedField==='sleep'&&<div className="sheet-options" aria-label="Sleep last night">{[5,6,7,8,9].map(n=><button key={n} className={sleep===n?'selected':''} onClick={()=>{setSleep(n);setExpandedField(null)}}>{n} h</button>)}</div>}
    {expandedField==='time'&&<div className="sheet-options" aria-label="Time available">{[30,45,60,75,90,120].map(n=><button key={n} className={time===n?'selected':''} onClick={()=>{setTime(n);setExpandedField(null)}}>{n} min</button>)}</div>}
    <div className="toggle-row"><div><strong>Any soreness or pain?</strong><span>We’ll adjust affected movements.</span></div><button onClick={()=>setExpandedField(expandedField==='soreness'?null:'soreness')}>{pain||Object.values(soreness).some(Boolean)?'Yes':'No'}</button></div>
    {expandedField==='soreness'&&<div className="sheet-details"><Field label="Sore muscles"><div className="muscle-chips">{muscles.map(m=><button className={soreness[m]?'selected':''} onClick={()=>setSoreness(v=>({...v,[m]:v[m]?undefined:3}))} key={m}>{m}</button>)}</div></Field><label className="pain-toggle"><input type="checkbox" checked={pain} onChange={e=>setPain(e.target.checked)}/><span><b>Pain or injury concern</b><small>Different from ordinary muscle soreness</small></span></label>{pain&&<Field label="Affected area"><div className="muscle-chips">{muscles.map(m=><button className={painMuscles.includes(m)?'danger selected':''} onClick={()=>setPainMuscles(v=>v.includes(m)?v.filter(x=>x!==m):[...v,m])} key={m}>{m}</button>)}</div></Field>}</div>}
    <label className="note-field"><span>Anything else? <small>Optional</small></span><textarea value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Add a note for today…"/></label>
    <details className="sheet-extra"><summary>More check-in details</summary><Field label="Fatigue"><Scale value={fatigue} set={setFatigue} low="Fresh" high="High"/></Field><Field label="Unavailable today"><div className="chips">{(['travel','illness','schedule'] as const).map(reason=><button className={unavailable===reason?'selected':''} onClick={()=>setUnavailable(unavailable===reason?null:reason)} key={reason}>{reason}</button>)}</div></Field><Field label="Optional weight (kg)"><input className="checkin-input" type="number" inputMode="decimal" value={weight} onChange={e=>setWeight(e.target.value)} placeholder="Unknown"/></Field></details>
    {error&&<p className="tool-message" role="alert">{error}</p>}<button className="save-checkin" onClick={save} disabled={saving}>{saving?'Saving…':existing?'Save changes and update plan':'Save & personalize my plan'}</button><p className="local-note"><Icon name="shield" size={13}/>Saved privately on this device</p></section></div>
}
function Field({label,children}:{label:string;children:React.ReactNode}){return <div className="field"><b>{label}</b>{children}</div>}
function Scale({value,set,low,high}:{value:number|null;set:(n:number)=>void;low:string;high:string}){return <div><div className="scale">{[1,2,3,4,5].map(n=><button className={value===n?'selected':''} onClick={()=>set(n)} key={n}>{n}</button>)}</div><div className="scale-label"><span>{low}</span><span>{high}</span></div></div>}
function Plan({plan,today,onBack}:{plan:PlanVersion;today:string;onBack:()=>void}){const upcoming=plan.sessions.filter(s=>s.localDate>=today).slice(0,14);return <div className="page"><PageHead title="Your next two weeks" onBack={onBack}/><h1>Up next</h1><p className="muted">Workouts wait in a queue. If you miss a gym day, the same workout simply moves to your next one. Nothing is lost.</p><section className="card plan-list">{upcoming.map(s=><div className="plan-row" key={s.id}><div className="date-box">{displayDate(s.localDate).split(',')[0]}<b>{s.localDate.slice(-2)}</b></div><div className="plan-copy"><b>{s.title}</b><span>{s.kind==='strength'?`${s.prescriptions.length} exercises · ${s.rationale[0]}`:s.cardio}</span></div><Status state={s.state}/></div>)}</section><p className="privacy-note"><ShieldCheck/> Finished workouts are saved exactly as you did them.</p></div>}

function PageHead({title,onBack}:{title:string;onBack:()=>void}){return <div className="page-head"><button className="icon-btn" aria-label="Go back" onClick={onBack}><ArrowLeft/></button><b>{title}</b><span/></div>}
function Status({state}:{state:PlannedSession['state']}){return <span className={`status ${state}`}>{state.replace('_',' ')}</span>}
