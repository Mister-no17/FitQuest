import { addDays } from './dates'
import { exerciseById } from './catalog'
import { suggestLoad } from './engine'
import { progressed, weekStart } from './program'
import type { ActualSet, DayDecision, Workout } from './types'

const daysBetween = (a:string, b:string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000)

/** Dates that count as a gym day: a workout with real work in it, or training you logged as "trained differently". */
export function trainingDates(workouts:Workout[], decisions:DayDecision[]):Set<string> {
  const dates = new Set<string>()
  workouts.filter(progressed).forEach(w => dates.add(w.localDate))
  decisions.filter(d => d.kind === 'trained_other').forEach(d => dates.add(d.localDate))
  return dates
}

export interface WeekDay { date:string; trained:boolean; isToday:boolean; future:boolean }
export interface WeekSummary { start:string; end:string; days:WeekDay[]; count:number; target:number; met:boolean; remaining:number; daysLeft:number; message:string; tone:'great'|'on_track'|'push'|'restart' }

export function weekSummary(today:string, target:number, workouts:Workout[], decisions:DayDecision[]):WeekSummary {
  const trained = trainingDates(workouts, decisions)
  const start = weekStart(today), end = addDays(start, 6)
  const days = Array.from({ length:7 }, (_, i) => { const date = addDays(start, i); return { date, trained:trained.has(date), isToday:date === today, future:date > today } })
  const count = days.filter(d => d.trained).length
  const remaining = Math.max(0, target - count)
  const daysLeft = days.filter(d => d.date > today || (d.date === today && !d.trained)).length
  const since = daysSinceTraining(today, workouts, decisions)
  let message:string, tone:WeekSummary['tone']
  if (remaining === 0) { message = count > target ? `${count} sessions this week. Anything extra is a bonus.` : 'Weekly target hit. Rest well, or add a bonus session.'; tone = 'great' }
  else if (remaining > daysLeft) { message = 'You can’t hit the target this week, but every session still counts. Go once more.'; tone = 'restart' }
  else if (since !== null && since >= 3 && !trained.has(today)) { message = `It’s been ${since} days. Even a 30-minute session today gets you going again.`; tone = 'restart' }
  else if (remaining === daysLeft) { message = `${remaining} more session${remaining === 1 ? '' : 's'} needed and ${daysLeft} day${daysLeft === 1 ? '' : 's'} left. Today counts.`; tone = 'push' }
  else { message = `${remaining} more session${remaining === 1 ? '' : 's'} by Sunday hits your target.`; tone = 'on_track' }
  return { start, end, days, count, target, met:remaining === 0, remaining, daysLeft, message, tone }
}

/** Consecutive weeks that reached the target. The current week counts once it is reached; until then it does not break the streak. */
export function weekStreak(today:string, target:number, workouts:Workout[], decisions:DayDecision[]) {
  const trained = trainingDates(workouts, decisions)
  const countIn = (start:string) => Array.from({ length:7 }, (_, i) => addDays(start, i)).filter(d => trained.has(d)).length
  const current = weekStart(today)
  let streak = countIn(current) >= target ? 1 : 0
  for (let start = addDays(current, -7); countIn(start) >= target; start = addDays(start, -7)) streak += 1
  let best = 0, run = 0
  const first = [...trained].sort()[0]
  if (first) for (let start = weekStart(first); start <= current; start = addDays(start, 7)) { if (countIn(start) >= target) { run += 1; best = Math.max(best, run) } else if (start !== current) run = 0 }
  return { streak, best }
}

export function daysSinceTraining(today:string, workouts:Workout[], decisions:DayDecision[]):number|null {
  const last = [...trainingDates(workouts, decisions)].filter(d => d <= today).sort().at(-1)
  return last ? daysBetween(last, today) : null
}

export function weeklyHistory(today:string, weeks:number, workouts:Workout[], decisions:DayDecision[]) {
  const trained = trainingDates(workouts, decisions), current = weekStart(today)
  return Array.from({ length:weeks }, (_, i) => { const start = addDays(current, -7 * (weeks - 1 - i)); return { start, count:Array.from({ length:7 }, (_, d) => addDays(start, d)).filter(d => trained.has(d)).length } })
}

const working = (s:ActualSet) => s.completed && (s.setKind ?? 'working') !== 'calibration' && (s.setKind ?? 'working') !== 'warmup'

export interface LastPerformance { date:string; sets:ActualSet[]; top:ActualSet; summary:string }
/** The most recent finished session that included this exercise. */
export function lastPerformance(exerciseId:string, workouts:Workout[], excludeWorkoutId?:string):LastPerformance|null {
  const past = workouts.filter(w => w.id !== excludeWorkoutId && w.state !== 'in_progress').sort((a, b) => b.localDate.localeCompare(a.localDate) || b.startedAt.localeCompare(a.startedAt))
  for (const workout of past) {
    const sets = workout.actualSets.filter(s => s.exerciseId === exerciseId && working(s)).sort((a, b) => a.setIndex - b.setIndex)
    if (!sets.length) continue
    const top = [...sets].sort((a, b) => (b.loadKg ?? 0) - (a.loadKg ?? 0) || (b.reps ?? b.durationSec ?? 0) - (a.reps ?? a.durationSec ?? 0))[0]
    return { date:workout.localDate, sets, top, summary:sets.map(formatSet).join(' · ') }
  }
  return null
}
export const formatSet = (s:Pick<ActualSet,'loadKg'|'reps'|'durationSec'>) => s.durationSec && !s.reps ? `${s.durationSec}s` : s.loadKg ? `${s.loadKg} kg × ${s.reps ?? '—'}` : `${s.reps ?? '—'} reps`

export interface TodayTarget { loadKg:number|null; reps:number; headline:string; detail:string; action:'start'|'increase'|'hold'|'reduce'|'stop' }
/** Plain-language target for today: weight plus reps, based on last time (double progression). */
export function todayTarget(exerciseId:string, workouts:Workout[], targetReps:number, asOfDate?:string, excludeWorkoutId?:string):TodayTarget {
  const exercise = exerciseById[exerciseId]
  const last = lastPerformance(exerciseId, workouts, excludeWorkoutId)
  const unit = exercise?.timed ? 's' : ' reps'
  if (!exercise || exercise.defaultLoadBasis === 'bodyweight') {
    const lastBest = last ? Math.max(...last.sets.map(s => (exercise?.timed ? s.durationSec : s.reps) ?? 0)) : 0
    const goal = lastBest ? Math.min(lastBest + (exercise?.timed ? 5 : 1), Math.round(targetReps * 1.5)) : targetReps
    return { loadKg:null, reps:goal, headline:`${goal}${unit}`, detail:last ? `Last time your best was ${lastBest}${unit}. Beat it by a little.` : 'First time: smooth, controlled reps.', action:last ? 'increase' : 'start' }
  }
  const advice = suggestLoad(exerciseId, workouts.filter(w => w.id !== excludeWorkoutId), targetReps, [], asOfDate)
  if (!last || advice.loadKg === null) {
    if (advice.action === 'stop') return { loadKg:null, reps:targetReps, headline:'Skip or swap', detail:advice.reason, action:'stop' }
    return { loadKg:null, reps:targetReps, headline:`Pick a weight for ${targetReps}${unit}`, detail:'First time: choose a weight you could lift about 3 more times.', action:'start' }
  }
  const lastLoad = last.top.loadKg ?? advice.loadKg
  const lastReps = Math.max(...last.sets.filter(s => s.loadKg === lastLoad).map(s => s.reps ?? 0))
  // Double progression: every set at the top weight hit the target, nothing was near-max or unsafe → step up one increment.
  const atTop = last.sets.filter(s => s.loadKg === lastLoad)
  const earned = advice.loadKg >= lastLoad && atTop.length > 0 && atTop.every(s => (s.reps ?? 0) >= targetReps && (s.rpe ?? 8) <= 8 && s.feedback !== 'form_broke' && s.feedback !== 'pain' && s.feedback !== 'hard')
  const step = exercise.availableLoadsKg?.slice().sort((a, b) => a - b).find(x => x > lastLoad)
  if (earned && step && advice.loadKg <= lastLoad) return { loadKg:step, reps:Math.max(6, targetReps - 2), headline:`${step} kg × ${Math.max(6, targetReps - 2)}`, detail:`You hit ${targetReps}+ reps on every set at ${lastLoad} kg last time. Time to go up. If you get fewer than ${Math.max(6, targetReps - 4)} reps, go back to ${lastLoad} kg.`, action:'increase' }
  if (advice.loadKg > lastLoad) return { loadKg:advice.loadKg, reps:Math.max(6, targetReps - 2), headline:`${advice.loadKg} kg × ${Math.max(6, targetReps - 2)}`, detail:`Up from ${lastLoad} kg. Start with fewer reps at the heavier weight.`, action:'increase' }
  if (advice.loadKg < lastLoad) return { loadKg:advice.loadKg, reps:targetReps, headline:`${advice.loadKg} kg × ${targetReps}`, detail:`Down from ${lastLoad} kg. ${advice.reason}`, action:'reduce' }
  const reps = lastReps >= targetReps ? targetReps : Math.min(targetReps, lastReps + 1)
  return { loadKg:advice.loadKg, reps, headline:`${advice.loadKg} kg × ${reps}`, detail:lastReps >= targetReps ? `Same weight. Make every rep cleaner; it goes up once it feels easy (RPE 7 or less).` : `Same weight, one more rep than last time (${lastReps}).`, action:'hold' }
}
