import { useEffect, useMemo, useState } from 'react'
import { Icon } from './PrototypeScreens'
import { db } from '../data/db'
import { displayDate } from '../domain/dates'
import { personalRecords, weekStreak, weekSummary, workoutVolume } from '../domain/habits'
import { parseProgramSource, progressed, type ScheduleSettings } from '../domain/program'
import { celebrate, success, tap } from '../services/haptics'
import type { CheckIn, DayDecision, PlannedSession, Workout, XPEvent } from '../domain/types'

const FEELINGS = ['Drained', 'Meh', 'Okay', 'Good', 'Great']
const COLORS = ['#7c5cff', '#ff796a', '#3ccf91', '#ffc24b', '#4aa8ff']

function Confetti() {
  return <div className="confetti" aria-hidden="true">{Array.from({ length:36 }, (_, i) => <i key={i} style={{ left:`${(i * 37) % 100}%`, background:COLORS[i % COLORS.length], animationDelay:`${(i % 9) * 0.07}s`, animationDuration:`${1.6 + (i % 5) * 0.25}s`, transform:`rotate(${i * 29}deg)` }}/>)}</div>
}

/**
 * The finish line. End every workout on a high (the peak-end rule): records, the week, XP,
 * and a quick "how do you feel now?" that builds your own proof that training feels good.
 */
export default function Celebrate({ session, workout, workouts, decisions, checkIns, schedule, xpEvents, onCooldown, onSkip, onChange }:{ session:PlannedSession; workout:Workout; workouts:Workout[]; decisions:DayDecision[]; checkIns:CheckIn[]; schedule:ScheduleSettings; xpEvents:XPEvent[]; onCooldown:()=>void; onSkip:()=>void; onChange:()=>Promise<void> }) {
  const records = useMemo(() => personalRecords(workout, workouts), [workout, workouts])
  const number = workouts.filter(w => progressed(w) && (w.localDate < workout.localDate || (w.localDate === workout.localDate && w.startedAt <= workout.startedAt))).length
  const volume = workoutVolume(workout)
  const template = parseProgramSource(workout.sourceSessionId)?.template.id
  const previousSame = template ? workouts.filter(w => w.id !== workout.id && progressed(w) && w.startedAt < workout.startedAt && parseProgramSource(w.sourceSessionId)?.template.id === template).sort((a, b) => a.startedAt.localeCompare(b.startedAt)).pop() : undefined
  const delta = previousSame ? volume - workoutVolume(previousSame) : null
  const week = weekSummary(workout.localDate, schedule.weeklyTarget, workouts, decisions), { streak } = weekStreak(workout.localDate, schedule.weeklyTarget, workouts, decisions)
  const xp = xpEvents.filter(e => e.localDate === workout.localDate && (e.key.endsWith(`workout:${workout.id}`) || e.key.includes(':comeback:') || e.key.includes(':week:')))
  const before = checkIns.find(c => c.localDate === workout.localDate)?.energy ?? null
  const [feel, setFeel] = useState<number | null>(workout.feelAfter ?? null)
  useEffect(() => { void celebrate(); if (records.length || week.met) { const id = window.setTimeout(success, 900); return () => window.clearTimeout(id) } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const rate = async (n:number) => { setFeel(n); tap(); await db.workouts.put({ ...workout, feelAfter:n }); await onChange() }
  const done = workout.state === 'completed'
  return <main className="page celebrate">
    <Confetti/>
    <section className="celebrate-hero">
      <div className="celebrate-check"><Icon name="check" size={38}/></div>
      <p className="eyebrow">WORKOUT #{number} · {displayDate(workout.localDate).toUpperCase()}</p>
      <h1>{done ? 'You showed up.' : 'Logged. It counts.'}</h1>
      <p>{number === 1 ? 'Day one. This is where it starts.' : `That’s ${number} times you chose to train instead of skipping. That’s who you are now.`}</p>
    </section>
    {xp.length > 0 && <div className="celebrate-xp">{xp.map(e => <span key={e.id} className={e.key.includes(':comeback:') ? 'comeback' : e.key.includes(':week:') ? 'week' : ''}>+{e.amount} XP <small>{e.key.includes(':comeback:') ? 'comeback' : e.key.includes(':week:') ? 'week won' : 'workout'}</small></span>)}</div>}
    <section className={`celebrate-week ${week.met ? 'won' : ''}`}>
      <div className="week-ring" style={{ '--pct':`${Math.min(100, week.count / week.target * 100) * 3.6}deg` } as React.CSSProperties}><div><b>{week.count}</b><small>of {week.target}</small></div></div>
      <div><span className="eyebrow muted">{week.met ? 'WEEK WON' : 'THIS WEEK'}</span><h2>{week.met ? (streak > 1 ? `${streak}-week streak` : 'Target hit') : `${week.remaining} more by Sunday`}</h2><p>{week.met ? 'Anything else this week is a bonus.' : week.remaining === 1 ? 'One more and the week is yours.' : 'Keep the next one on the calendar.'}</p></div>
    </section>
    {records.length > 0 && <section className="card celebrate-records"><h3>🏆 New record{records.length > 1 ? 's' : ''}</h3>{records.slice(0, 4).map(r => <p key={r.exerciseId}>{r.text}</p>)}</section>}
    {volume > 0 && <section className="card celebrate-volume"><div><small>TOTAL LIFTED</small><b>{volume.toLocaleString()} kg</b></div>{delta !== null && <span className={delta >= 0 ? 'up' : 'down'}>{delta >= 0 ? '▲' : '▼'} {Math.abs(delta).toLocaleString()} kg vs last {session.title.split('·').pop()?.trim()}</span>}</section>}
    <section className="card celebrate-feel"><h3>How do you feel now?</h3><div className="feel-scale">{FEELINGS.map((f, i) => <button key={f} className={feel === i + 1 ? 'active' : ''} onClick={() => void rate(i + 1)}><b>{i + 1}</b><small>{f}</small></button>)}</div>{feel !== null && <p className="helper">{before !== null ? (feel > before ? `Energy before: ${before}. Now: ${feel}. Remember this next time you don’t feel like going.` : feel === before ? `Same as before (${before}). Still a win: you trained anyway.` : `Tough one (${before} → ${feel}). Eat, hydrate and sleep well tonight.`) : 'Saved. The app will show you this pattern on days you don’t feel like going.'}</p>}</section>
    <button className="primary full" onClick={onCooldown}><Icon name="walk" size={16}/>Start your cooldown</button>
    <button className="secondary full" onClick={onSkip}>Skip the cooldown</button>
  </main>
}
