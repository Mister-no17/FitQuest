import { useEffect } from 'react'
import { Icon } from './PrototypeScreens'
import ExerciseGuide from './ExerciseGuide'
import { displayDate } from '../domain/dates'
import { exerciseHistory, formatSet, todayTarget } from '../domain/habits'
import type { Exercise, Prescription, Workout } from '../domain/types'

const rpeText = (rpe?:number) => rpe === undefined ? '' : ` · RPE ${rpe}`

/** Everything about one exercise: today's target, your latest and best sets, a trend, and every past session. */
export function ExerciseHistoryList({ exercise, workouts, excludeWorkoutId, limit }:{ exercise:Exercise; workouts:Workout[]; excludeWorkoutId?:string; limit?:number }) {
  const history = exerciseHistory(exercise.id, workouts, excludeWorkoutId)
  if (!history.length) return <p className="helper">No history yet. After today you’ll see every set here.</p>
  return <div className="exercise-history">{history.slice(0, limit).map(h => <div key={h.workoutId} className="exercise-history-row">
    <div className="eh-date"><b>{displayDate(h.date).split(',')[1]?.trim() ?? h.date}</b><small>{displayDate(h.date).split(',')[0]}</small></div>
    <div className="eh-sets">{h.sets.map(s => <span key={s.id} className={s.feedback === 'pain' || s.feedback === 'form_broke' ? 'flag' : ''}>{formatSet(s)}{rpeText(s.rpe)}{s.feedback === 'form_broke' ? ' · form broke' : s.feedback === 'pain' ? ' · pain' : ''}</span>)}</div>
    <div className="eh-top">{h.top.loadKg !== null && !exercise.timed ? <b>{h.top.loadKg} kg</b> : <b>{h.top.reps ?? h.top.durationSec}{exercise.timed ? 's' : ''}</b>}<small>best set</small></div>
  </div>)}</div>
}

function TrendChart({ points, unit }:{ points:{ date:string; value:number }[]; unit:string }) {
  if (points.length < 2) return null
  const w = 320, h = 110, vals = points.map(p => p.value), min = Math.min(...vals), max = Math.max(...vals), span = Math.max(1, max - min)
  const x = (i:number) => 14 + (i / (points.length - 1)) * (w - 28), y = (v:number) => 16 + (1 - (v - min) / span) * (h - 40)
  return <svg className="exercise-trend" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Trend in ${unit}`}>
    <polyline fill="none" stroke="var(--purple)" strokeWidth="2.5" points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')}/>
    {points.map((p, i) => <g key={p.date + i}><circle cx={x(i)} cy={y(p.value)} r="4" fill="var(--purple)"/><text x={x(i)} y={y(p.value) - 8} fontSize="10" textAnchor="middle" fill="var(--ink)">{p.value}</text><text x={x(i)} y={h - 6} fontSize="9" textAnchor="middle" fill="var(--muted)">{p.date.slice(8)}/{p.date.slice(5, 7)}</text></g>)}
  </svg>
}

export default function ExerciseDetail({ exercise, prescription, workouts, date, excludeWorkoutId, onClose, onStart, startLabel }:{ exercise:Exercise; prescription:Prescription; workouts:Workout[]; date:string; excludeWorkoutId?:string; onClose:()=>void; onStart?:()=>void; startLabel?:string }) {
  useEffect(() => { scrollTo(0, 0) }, [exercise.id])
  const history = exerciseHistory(exercise.id, workouts, excludeWorkoutId)
  const target = todayTarget(exercise.id, workouts, prescription.targetReps, date, excludeWorkoutId)
  const latest = history[0]
  const weighted = !exercise.timed && exercise.defaultLoadBasis !== 'bodyweight'
  const best = history.flatMap(h => h.sets).filter(s => weighted ? s.loadKg !== null : true).sort((a, b) => weighted ? (b.loadKg! - a.loadKg!) || ((b.reps ?? 0) - (a.reps ?? 0)) : ((b.reps ?? b.durationSec ?? 0) - (a.reps ?? a.durationSec ?? 0)))[0]
  const trend = [...history].reverse().slice(-8).map(h => ({ date:h.date, value:weighted ? h.top.loadKg ?? 0 : h.top.reps ?? h.top.durationSec ?? 0 }))
  return <main className="page exercise-detail">
    <div className="settings-title"><button className="icon-button" onClick={onClose} aria-label="Back to the workout"><Icon name="back"/></button><h1>{exercise.name}</h1><span/></div>
    <p className="exercise-detail-sub">{exercise.equipment} · {prescription.sets} sets × {prescription.targetReps}{exercise.timed ? ' sec' : ' reps'} · rest {Math.round(prescription.restSec / 60 * 10) / 10} min</p>
    <section className={`last-time big ${target.action}`}><div><small>LAST TIME{latest ? ` · ${displayDate(latest.date).toUpperCase()}` : ''}</small><b>{latest ? latest.sets.map(formatSet).join(' · ') : 'Not done yet'}</b>{latest && latest.sets.some(s => s.rpe !== undefined) && <span>Effort: RPE {latest.sets.map(s => s.rpe ?? '–').join(', ')}</span>}</div><div><small>TODAY</small><b>{target.headline}</b><span>{target.detail}</span></div></section>
    <div className="exercise-stats"><div><small>Latest weight</small><b>{weighted ? (latest?.top.loadKg != null ? `${latest.top.loadKg} kg` : '—') : 'Bodyweight'}</b></div><div><small>Best set</small><b>{best ? formatSet(best) : '—'}</b></div><div><small>Sessions</small><b>{history.length}</b></div></div>
    {onStart && <button className="primary full exercise-start" onClick={onStart}><Icon name="play" size={16}/>{startLabel ?? 'Start with this exercise'}</button>}
    {trend.length >= 2 && <section className="card"><h3>{weighted ? 'Top weight per session' : 'Best reps per session'}</h3><TrendChart points={trend} unit={weighted ? 'kg' : 'reps'}/></section>}
    <section className="card"><h3>Your history</h3><ExerciseHistoryList exercise={exercise} workouts={workouts} excludeWorkoutId={excludeWorkoutId}/></section>
    <section className="card"><h3>How to do it</h3><p className="helper">{exercise.cue}</p><ExerciseGuide exercise={exercise}/></section>
  </main>
}
