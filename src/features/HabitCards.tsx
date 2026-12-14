import { useState } from 'react'
import { Icon } from './PrototypeScreens'
import { addDays, displayDate } from '../domain/dates'
import { feelRecord, waistGoal } from '../domain/habits'
import { planningWeek, plannedTime, usualDaysFrom, weekday, type ScheduleSettings } from '../domain/program'
import { clockLabel } from '../services/reminders'
import { db } from '../data/db'
import type { CheckIn, MetricObservation, Profile, WeekPlan, Workout } from '../domain/types'

export const IF_THEN_OPTIONS = ['Just go and do the first exercise', 'Do the 30-minute version', 'Put my gym playlist on and walk out the door']
const dayShort = (date:string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-IN', { weekday:'short', timeZone:'UTC' })

/** The most recent plan you made, used to pre-fill times and your backup plan. */
const latestPlan = (schedule:ScheduleSettings) => Object.entries(schedule.weekPlans ?? {}).sort(([a], [b]) => b.localeCompare(a))[0]?.[1]

/**
 * Plan the week: which days, what time, and what you'll do if you don't feel like it.
 * Deciding when and where ahead of time ("implementation intentions") reliably increases how often people exercise.
 */
export function PlanWeekCard({ today, schedule, defaultTime, treat, editing, onSave, onClose }:{ today:string; schedule:ScheduleSettings; defaultTime:string; treat?:string; editing?:boolean; onSave:(week:string, plan:WeekPlan, treat:string)=>Promise<void>; onClose?:()=>void }) {
  const monday = planningWeek(today), from = monday > today ? monday : today, nextWeek = monday > today
  const days = Array.from({ length:7 }, (_, i) => addDays(monday, i)).filter(d => d >= from)
  const previous = latestPlan(schedule), existing = schedule.weekPlans?.[monday]
  const timeLike = (date:string) => previous?.sessions.find(s => weekday(s.date) === weekday(date))?.time ?? previous?.sessions[0]?.time ?? defaultTime
  const [open, setOpen] = useState(!!editing)
  const [picked, setPicked] = useState<Record<string, string>>(() => Object.fromEntries((existing?.sessions.filter(s => s.date >= from).map(s => [s.date, s.time]) ?? usualDaysFrom(from, schedule).map(d => [d, timeLike(d)]))))
  const [ifThen, setIfThen] = useState(existing?.ifThen ?? previous?.ifThen ?? IF_THEN_OPTIONS[0])
  const [gymTreat, setGymTreat] = useState(treat ?? '')
  const [saving, setSaving] = useState(false)
  const chosen = Object.entries(picked).sort(([a], [b]) => a.localeCompare(b))
  const toggle = (date:string) => setPicked(p => { const next = { ...p }; if (next[date]) delete next[date]; else next[date] = timeLike(date); return next })
  const save = async () => { setSaving(true); try { await onSave(monday, { from, sessions:chosen.map(([date, time]) => ({ date, time })), ifThen, createdAt:new Date().toISOString() }, gymTreat.trim()) } finally { setSaving(false) } }
  const summary = chosen.length ? chosen.map(([d, t]) => `${dayShort(d)} ${clockLabel(t)}`).join(' · ') : 'No days picked'
  return <section className="plan-week card" aria-label="Plan your week">
    <div className="plan-week-head"><span className="mini-icon peach"><Icon name="calendar" size={18}/></span><div><span className="eyebrow muted">{nextWeek ? 'NEXT WEEK · FRESH START' : editing ? 'THIS WEEK' : 'THIS WEEK · 30 SECONDS'}</span><h2>{editing ? 'Change your plan' : 'When will you train?'}</h2></div>{onClose && <button className="plan-close" onClick={onClose} aria-label="Close">×</button>}</div>
    {!open && <><p className="plan-summary"><b>{summary}</b></p><p className="helper">People who decide exactly when they’ll train show up far more often than people who just intend to.</p><div className="plan-actions"><button className="primary" disabled={saving || !chosen.length} onClick={save}><Icon name="check" size={16}/>Lock it in</button><button className="secondary" onClick={() => setOpen(true)}>Change days or times</button></div></>}
    {open && <>
      <div className="plan-days">{days.map(d => <button key={d} className={picked[d] ? 'selected' : ''} onClick={() => toggle(d)}><small>{dayShort(d)}</small><b>{d.slice(8)}</b></button>)}</div>
      <div className="plan-times">{chosen.map(([d, t]) => <label key={d}><span>{displayDate(d)}</span><input type="time" value={t} onChange={e => setPicked(p => ({ ...p, [d]:e.target.value || t }))}/></label>)}</div>
      {chosen.length < schedule.weeklyTarget && <p className="plan-warning">That’s {chosen.length} — your target is {schedule.weeklyTarget}. Add {schedule.weeklyTarget - chosen.length === 1 ? 'one more day' : 'more days'} if you can.</p>}
      <h3>If I don’t feel like going, I will…</h3>
      <div className="plan-ifthen">{IF_THEN_OPTIONS.map(o => <button key={o} className={ifThen === o ? 'selected' : ''} onClick={() => setIfThen(o)}>{o}</button>)}</div>
      <h3>Gym-only treat <small>(optional)</small></h3>
      <input className="plan-treat" placeholder="A podcast or playlist you only allow yourself at the gym" value={gymTreat} onChange={e => setGymTreat(e.target.value)}/>
      <button className="primary full" disabled={saving || !chosen.length} onClick={save}><Icon name="check" size={16}/>{saving ? 'Saving…' : `Lock in ${chosen.length} session${chosen.length === 1 ? '' : 's'}`}</button>
    </>}
  </section>
}

/** Your plan for today's workout, and your own proof that you'll feel better after it. */
export function TodayPlanCard({ date, schedule, ifThen, treat, workouts, checkIns, comeback }:{ date:string; schedule:ScheduleSettings; ifThen?:string; treat?:string; workouts:Workout[]; checkIns:CheckIn[]; comeback:boolean }) {
  const time = plannedTime(date, schedule), feel = feelRecord(workouts, checkIns)
  return <section className="today-plan">
    {comeback && <div className="today-plan-row comeback"><Icon name="flame" size={16}/><span><b>Comeback day — double XP.</b> Missing once is normal. Never miss twice.</span></div>}
    <div className="today-plan-row"><Icon name="clock" size={16}/><span>{time ? <>Planned for <b>{clockLabel(time)}</b></> : <>No time set. <b>Pick one now</b> — a plan beats a mood.</>}</span></div>
    {ifThen && <div className="today-plan-row"><Icon name="spark" size={16}/><span>Don’t feel like it? <b>{ifThen}.</b> That’s all you owe today.</span></div>}
    {treat && <div className="today-plan-row"><Icon name="play" size={16}/><span>Gym-only treat waiting: <b>{treat}</b></span></div>}
    <div className="today-plan-row feel"><Icon name="heart" size={16}/><span>{feel.count >= 2 && feel.avgBefore !== null && feel.avgAfter !== null ? <>You felt better after <b>{feel.better} of {feel.count}</b> workouts · energy <b>{feel.avgBefore} → {feel.avgAfter}</b></> : <>Most people underestimate how good they’ll feel after training. Rate yourself after today’s session and see.</>}</span></div>
  </section>
}

function WaistLog({ date, onSaved, compact }:{ date:string; onSaved:()=>Promise<void>; compact?:boolean }) {
  const [value, setValue] = useState(''), [saving, setSaving] = useState(false)
  const save = async () => { const n = Number(value); if (!n || n < 50 || n > 160) return; setSaving(true); try { await db.metrics.put({ id:`metric-waist-${date}`, localDate:date, createdAt:new Date().toISOString(), type:'waist', value:n, unit:'cm', source:'manual', notes:'Logged from Home' }); setValue(''); await onSaved() } finally { setSaving(false) } }
  return <div className={`waist-log ${compact ? 'compact' : ''}`}><label>Waist at belly-button height<input type="number" inputMode="decimal" placeholder="cm" value={value} onChange={e => setValue(e.target.value)}/></label><button className="primary" disabled={saving || !Number(value)} onClick={save}>{saving ? 'Saving…' : 'Save'}</button></div>
}

/** The main goal, front and centre: waist under half your height. */
export function BellyGoalCard({ profile, metrics, today, onChange }:{ profile:Profile; metrics:MetricObservation[]; today:string; onChange:()=>Promise<void> }) {
  const goal = waistGoal(profile, metrics, today), [logging, setLogging] = useState(false)
  const stale = !goal.currentDate || goal.currentDate <= addDays(today, -7)
  const toGo = goal.current === null ? null : Math.max(0, Math.round((goal.current - goal.target) * 10) / 10)
  return <section className={`belly-card band-${goal.band ?? 'none'}`} aria-label="Belly-fat goal">
    <div className="belly-head"><div><span className="eyebrow muted">MAIN GOAL · LOSE THE BELLY</span><h2>{goal.current === null ? 'Measure your waist' : toGo === 0 ? 'Waist goal reached' : <><b>{toGo} cm</b> to go</>}</h2></div>{goal.ratio !== null && <span className="whtr-chip" title="Waist ÷ height. Under 0.5 is the healthy range (NICE).">{goal.ratio.toFixed(2)}<small>waist ÷ height</small></span>}</div>
    {goal.current !== null && <><div className="belly-track"><span style={{ width:`${Math.round((goal.progress ?? 0) * 100)}%` }}/></div><div className="belly-scale"><span>{goal.first} cm start</span><b>{goal.current} cm now</b><span>&lt; {goal.target} cm goal</span></div></>}
    <p className="belly-copy">{goal.current === null ? `Your goal is a waist under ${goal.target} cm, half your height. A tape measure shows belly fat loss better than the scale.` : goal.change28 !== null ? `${goal.change28 < 0 ? `Down ${Math.abs(goal.change28)} cm` : goal.change28 > 0 ? `Up ${goal.change28} cm` : 'No change'} in 4 weeks. You can’t spot-reduce belly fat: it shrinks with a small calorie deficit, cardio after lifting, 8,000+ steps and 7+ hours of sleep.` : 'You can’t spot-reduce belly fat: it shrinks with a small calorie deficit, cardio after lifting, 8,000+ steps and 7+ hours of sleep. Lifting keeps the muscle, so what you lose is fat.'}</p>
    {stale || logging ? <WaistLog date={today} compact={!stale} onSaved={async () => { setLogging(false); await onChange() }}/> : <button className="soft-action" onClick={() => setLogging(true)}>Update waist (last: {goal.currentDate ? displayDate(goal.currentDate) : '—'})</button>}
  </section>
}
