import { addDays, displayDate } from '../domain/dates'
import { exerciseById, gymEquipmentProfile } from '../domain/catalog'
import { progressionAdvice } from '../domain/engine'
import { daysSinceTraining, formatSet, todayTarget, weeklyHistory, weekStreak } from '../domain/habits'
import { progressed } from '../domain/program'
import type { ActivityObservation, CheckIn, DayDecision, Meal, MetricObservation, Muscle, PlannedSession, Profile, Workout } from '../domain/types'

export const CALORIE_TARGET = 1900, PROTEIN_TARGET = 120, STEP_TARGET = 8000

export interface InsightData { today:string; profile:Profile|null; workouts:Workout[]; checkIns:CheckIn[]; decisions:DayDecision[]; meals:Meal[]; activities:ActivityObservation[]; metrics:MetricObservation[]; sessions:PlannedSession[]; weeklyTarget:number }
export interface Recommendation { title:string; detail:string; kind:'consistency'|'food'|'body'|'strength'|'recovery'|'win' }
export interface ExerciseProgress { id:string; name:string; history:{ date:string; topLoad:number|null; topReps:number|null; est:number|null; sets:string }[]; change:string; next:string; nextDetail:string; status:string }

const avg = (xs:number[]) => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null
const round = (n:number|null, d = 0) => n === null ? null : Number(n.toFixed(d))
const working = (k?:string) => (k ?? 'working') !== 'calibration' && (k ?? 'working') !== 'warmup'
const e1rm = (load:number, reps:number) => load * (1 + reps / 30)

export function buildInsights(d:InsightData) {
  const { today, workouts, decisions, meals, activities, metrics, checkIns, weeklyTarget } = d
  const allWeeks = weeklyHistory(today, 12, workouts, decisions), firstActive = allWeeks.findIndex(w => w.count > 0)
  const weeks = allWeeks.slice(Math.max(0, Math.min(firstActive < 0 ? 8 : firstActive, allWeeks.length - 4)))
  const last4 = weeks.slice(-5, -1) // four full weeks before this one
  const perWeek = avg(last4.map(w => w.count)) ?? 0
  const { streak, best } = weekStreak(today, weeklyTarget, workouts, decisions)
  const since = daysSinceTraining(today, workouts, decisions)
  const done = workouts.filter(progressed).sort((a, b) => a.localDate.localeCompare(b.localDate))
  const totalSets = done.flatMap(w => w.actualSets).filter(s => s.completed && working(s.setKind)).length

  const series = (type:MetricObservation['type']) => {
    const byDate = new Map<string, number>()
    metrics.filter(m => m.type === type).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).forEach(m => byDate.set(m.localDate, m.value))
    return [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, value]) => ({ date, value }))
  }
  const weight = series('weight'), waist = series('waist')

  const window = (days:number) => Array.from({ length:days }, (_, i) => addDays(today, -i))
  const food14 = window(14).map(date => { const rows = meals.filter(m => m.localDate === date); return { date, logged:rows.length > 0, calories:rows.some(m => m.calories !== null) ? rows.reduce((n, m) => n + (m.calories ?? 0), 0) : null, protein:rows.some(m => m.proteinG !== null) ? rows.reduce((n, m) => n + (m.proteinG ?? 0), 0) : null } }).reverse()
  const food7 = food14.slice(-7)
  const avgCalories = round(avg(food7.flatMap(f => f.calories === null ? [] : [f.calories])))
  const avgProtein = round(avg(food7.flatMap(f => f.protein === null ? [] : [f.protein])))
  const loggedDays = food7.filter(f => f.logged).length
  const steps7 = window(7).map(date => { const h = activities.find(a => a.id === `health-connect-${date}`), m = activities.find(a => a.localDate === date && a.source === 'manual'); return h?.steps ?? m?.steps ?? null }).filter((n):n is number => n !== null)
  const avgSteps = round(avg(steps7))
  const sleep = checkIns.filter(c => c.localDate > addDays(today, -14) && c.sleepHours !== null).map(c => c.sleepHours!)
  const avgSleep = round(avg(sleep), 1)

  const ids = [...new Set(done.flatMap(w => w.actualSets.filter(s => s.completed && working(s.setKind)).map(s => s.exerciseId)))]
  const exercises:ExerciseProgress[] = ids.map(id => {
    const ex = exerciseById[id]
    const history = done.map(w => {
      const sets = w.actualSets.filter(s => s.exerciseId === id && s.completed && working(s.setKind))
      if (!sets.length) return null
      const top = [...sets].sort((a, b) => (b.loadKg ?? 0) - (a.loadKg ?? 0) || (b.reps ?? 0) - (a.reps ?? 0))[0]
      const est = sets.filter(s => s.loadKg && s.reps).map(s => e1rm(s.loadKg!, s.reps!))
      return { date:w.localDate, topLoad:top.loadKg, topReps:top.reps ?? top.durationSec, est:est.length ? round(Math.max(...est), 1) : null, sets:sets.map(formatSet).join(', ') }
    }).filter((x):x is NonNullable<typeof x> => !!x)
    const first = history[0], latest = history.at(-1)!
    const change = first && latest && first !== latest && first.est && latest.est ? `${latest.est >= first.est ? '+' : ''}${Math.round((latest.est / first.est - 1) * 100)}% estimated strength since ${displayDate(first.date)}` : history.length === 1 ? 'Done once so far' : 'Bodyweight / timed'
    const next = todayTarget(id, workouts, ex?.targetReps ?? 12, today)
    return { id, name:ex?.name ?? id, history, change, next:next.headline, nextDetail:next.detail, status:progressionAdvice(id, workouts).reason }
  }).sort((a, b) => b.history.length - a.history.length)

  const muscleSets:Partial<Record<Muscle, number>> = {}
  done.filter(w => w.localDate > addDays(today, -28)).flatMap(w => w.actualSets).filter(s => s.completed && working(s.setKind)).forEach(s => exerciseById[s.exerciseId]?.primary.forEach(m => { muscleSets[m] = (muscleSets[m] ?? 0) + 1 }))

  const recs:Recommendation[] = []
  if (streak >= 2) recs.push({ kind:'win', title:`${streak}-week streak`, detail:`You have hit ${weeklyTarget} sessions a week for ${streak} weeks in a row. Protect it.` })
  if (since !== null && since >= 4) recs.push({ kind:'consistency', title:`${since} days since your last session`, detail:'Don’t try to make up for it. Do today’s session, or the 30-minute version (choose 30 min at check-in). Missing once is normal; don’t miss twice.' })
  if (perWeek < weeklyTarget) recs.push({ kind:'consistency', title:`Averaging ${perWeek.toFixed(1)} sessions a week (target ${weeklyTarget})`, detail:'Consistency matters more than anything else for belly fat. Keep the same gym days each week, pack your bag the night before, and on low-energy days still go and do the short version.' })
  else recs.push({ kind:'win', title:`${perWeek.toFixed(1)} sessions a week over the last month`, detail:'That’s on target. Now add a little weight or reps when the app suggests it.' })
  if (loggedDays < 4) recs.push({ kind:'food', title:`Food logged on ${loggedDays} of the last 7 days`, detail:'Belly fat comes down with a steady calorie deficit, and you can only see that if you log. Aim for at least 4 logged days a week, even if the numbers are rough.' })
  if (avgProtein !== null && avgProtein < PROTEIN_TARGET - 10) recs.push({ kind:'food', title:`Protein averaged ${avgProtein} g (target ${PROTEIN_TARGET} g)`, detail:'Protein keeps muscle while you lose fat and keeps hunger down. Jain-friendly options: paneer, curd or Greek yogurt, milk, soya chunks, tofu, chana, moong dal, and a whey scoop if you use it.' })
  if (avgCalories !== null && avgCalories > CALORIE_TARGET + 150) recs.push({ kind:'food', title:`Calories averaged ${avgCalories} kcal (target ${CALORIE_TARGET})`, detail:'You won’t lose belly fat without a deficit. The easiest cuts are usually fried snacks, sweets, sugary chai and second helpings of rice or roti.' })
  const lastWaist = waist.at(-1)
  if (!lastWaist) recs.push({ kind:'body', title:'Start measuring your waist', detail:'Measure at belly-button height every Sunday morning. It shows belly fat loss better than the scale, which moves with water and food.' })
  else if (lastWaist.date < addDays(today, -7)) recs.push({ kind:'body', title:`Waist last measured ${displayDate(lastWaist.date)}`, detail:'Do a quick measurement this Sunday so you can see the trend.' })
  else if (waist.length >= 2) { const delta = round(lastWaist.value - waist[0].value, 1)!; recs.push({ kind:delta < 0 ? 'win' : 'body', title:`Waist ${delta <= 0 ? '' : '+'}${delta} cm since ${displayDate(waist[0].date)}`, detail:delta < 0 ? 'Belly fat is coming down. Keep doing what you’re doing.' : 'No drop yet. Check calories and steps first; training alone rarely moves the waist.' }) }
  if (avgSteps !== null && avgSteps < STEP_TARGET - 1000) recs.push({ kind:'recovery', title:`Steps averaged ${avgSteps.toLocaleString()} a day`, detail:`Walking is the easiest extra fat burn. Aim for ${STEP_TARGET.toLocaleString()} steps, with a 30-minute walk on rest days.` })
  if (avgSleep !== null && avgSleep < 7) recs.push({ kind:'recovery', title:`Sleep averaged ${avgSleep} h`, detail:'Short sleep makes you hungrier and makes workouts feel harder. Aim for 7 hours or more on the nights before gym days.' })
  const ready = exercises.filter(x => todayTarget(x.id, workouts, exerciseById[x.id]?.targetReps ?? 12, today).action === 'increase' && exerciseById[x.id]?.defaultLoadBasis !== 'bodyweight')
  if (ready.length) recs.push({ kind:'strength', title:`Ready to go heavier on ${ready.length} exercise${ready.length === 1 ? '' : 's'}`, detail:ready.slice(0, 4).map(x => `${x.name}: ${x.next}`).join(' · ') })
  const stalled = exercises.filter(x => progressionAdvice(x.id, workouts).action === 'deload')
  if (stalled.length) recs.push({ kind:'strength', title:'Stalled lifts', detail:`${stalled.map(x => x.name).join(', ')}: drop the weight 5–10% and build clean reps back up.` })

  return { generatedAt:new Date().toISOString(), today, profile:d.profile, weeklyTarget, weeks, perWeek, streak, best, since, totalSessions:done.length, totalSets, weight, waist, food14, avgCalories, avgProtein, loggedDays, avgSteps, avgSleep, exercises, muscleSets, recommendations:recs, workouts:done, sessions:d.sessions, checkIns }
}
export type Insights = ReturnType<typeof buildInsights>

const esc = (s:unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]!))
const short = (date:string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-IN', { day:'numeric', month:'short', timeZone:'UTC' })

function barChart(weeks:{ start:string; count:number }[], target:number) {
  const w = 340, h = 150, pad = 24, max = Math.max(target + 1, ...weeks.map(x => x.count)), bw = (w - pad) / weeks.length
  const y = (v:number) => h - 20 - (v / max) * (h - 34)
  const bars = weeks.map((x, i) => `<rect x="${pad + i * bw + 3}" y="${y(x.count)}" width="${bw - 6}" height="${h - 20 - y(x.count)}" rx="4" fill="${x.count >= target ? '#2e9d7c' : x.count ? '#eba36a' : '#e8e7e2'}"/><text x="${pad + i * bw + bw / 2}" y="${h - 6}" font-size="8" text-anchor="middle" fill="#767672">${short(x.start)}</text>${x.count ? `<text x="${pad + i * bw + bw / 2}" y="${y(x.count) - 3}" font-size="9" text-anchor="middle" fill="#191918">${x.count}</text>` : ''}`).join('')
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Gym sessions per week"><line x1="${pad}" x2="${w}" y1="${y(target)}" y2="${y(target)}" stroke="#6e57d9" stroke-dasharray="4 3"/><text x="0" y="${y(target) + 3}" font-size="9" fill="#6e57d9">${target}/wk</text>${bars}</svg>`
}
function lineChart(points:{ date:string; value:number }[], unit:string, color:string) {
  if (points.length < 2) return `<p class="muted">${points.length ? `One measurement so far: ${points[0].value} ${unit} on ${short(points[0].date)}. Add more to see a trend.` : 'No measurements yet.'}</p>`
  const w = 340, h = 140, pad = 30, vals = points.map(p => p.value), min = Math.min(...vals) - 1, max = Math.max(...vals) + 1
  const t0 = Date.parse(points[0].date), t1 = Date.parse(points.at(-1)!.date) || t0 + 1
  const x = (d:string) => pad + ((Date.parse(d) - t0) / Math.max(1, t1 - t0)) * (w - pad - 10), y = (v:number) => 10 + (1 - (v - min) / (max - min)) * (h - 34)
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')
  return `<svg viewBox="0 0 ${w} ${h}" role="img"><text x="0" y="14" font-size="9" fill="#767672">${max.toFixed(0)}</text><text x="0" y="${h - 24}" font-size="9" fill="#767672">${min.toFixed(0)}</text><path d="${path}" fill="none" stroke="${color}" stroke-width="2.5"/>${points.map(p => `<circle cx="${x(p.date)}" cy="${y(p.value)}" r="3" fill="${color}"/>`).join('')}<text x="${pad}" y="${h - 6}" font-size="8" fill="#767672">${short(points[0].date)}</text><text x="${w - 10}" y="${h - 6}" font-size="8" text-anchor="end" fill="#767672">${short(points.at(-1)!.date)}</text></svg><p class="muted">${points[0].value} → <b>${points.at(-1)!.value} ${unit}</b> (${(points.at(-1)!.value - points[0].value) > 0 ? '+' : ''}${(points.at(-1)!.value - points[0].value).toFixed(1)} ${unit})</p>`
}
function spark(values:(number|null)[]) {
  const v = values.filter((n):n is number => n !== null); if (v.length < 2) return ''
  const min = Math.min(...v), max = Math.max(...v) || 1, w = 70, h = 22
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polyline fill="none" stroke="#6e57d9" stroke-width="2" points="${v.map((n, i) => `${(i / (v.length - 1)) * (w - 4) + 2},${h - 3 - ((n - min) / Math.max(0.01, max - min)) * (h - 6)}`).join(' ')}"/></svg>`
}

export function renderReportHtml(i:Insights) {
  const kindColor:Record<Recommendation['kind'], string> = { win:'#2e9d7c', consistency:'#ed6d5e', food:'#eba36a', body:'#4c82c7', strength:'#6e57d9', recovery:'#4c82c7' }
  const food = i.food14.map(f => `<tr><td>${short(f.date)}</td><td>${f.calories ?? '—'}</td><td>${f.protein ?? '—'}</td></tr>`).join('')
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FitQuest progress · ${esc(short(i.today))}</title><style>
body{margin:0;font:15px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f7f7f4;color:#191918}main{max-width:720px;margin:auto;padding:18px}
h1{font-size:26px;margin:4px 0}h2{font-size:17px;margin:0 0 10px}.muted{color:#767672;font-size:13px}.card{background:#fff;border:1px solid #e8e7e2;border-radius:18px;padding:16px;margin:12px 0}
.kpis{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}.kpi{background:#fff;border:1px solid #e8e7e2;border-radius:16px;padding:12px}.kpi b{display:block;font-size:24px}.kpi span{font-size:12px;color:#767672}
.rec{border-left:4px solid;padding:8px 12px;margin:8px 0;background:#fafaf8;border-radius:8px}.rec b{display:block}table{width:100%;border-collapse:collapse;font-size:13px}td,th{padding:6px 4px;border-bottom:1px solid #eee;text-align:left;vertical-align:top}
.ex{display:grid;grid-template-columns:1fr auto;gap:4px 10px;padding:10px 0;border-bottom:1px solid #eee}.ex small{color:#767672}.pill{display:inline-block;background:#ede9ff;color:#6e57d9;border-radius:99px;padding:2px 8px;font-size:12px;font-weight:600}
svg{width:100%;height:auto}.bars{display:flex;gap:6px;flex-wrap:wrap}.bars span{background:#ede9ff;border-radius:8px;padding:4px 8px;font-size:12px}</style></head><body><main>
<p class="muted">FitQuest · generated ${esc(new Date(i.generatedAt).toLocaleString('en-IN'))}</p><h1>How you’re doing</h1>
<div class="kpis"><div class="kpi"><b>${i.streak}</b><span>week streak at ${i.weeklyTarget}+/week (best ${i.best})</span></div><div class="kpi"><b>${i.perWeek.toFixed(1)}</b><span>sessions/week, last 4 weeks</span></div><div class="kpi"><b>${i.totalSessions}</b><span>workouts logged · ${i.totalSets} working sets</span></div><div class="kpi"><b>${i.since ?? '—'}</b><span>days since last session</span></div></div>
<section class="card"><h2>What to do next</h2>${i.recommendations.map(r => `<div class="rec" style="border-color:${kindColor[r.kind]}"><b>${esc(r.title)}</b><span>${esc(r.detail)}</span></div>`).join('')}</section>
<section class="card"><h2>Gym sessions per week</h2>${barChart(i.weeks, i.weeklyTarget)}<p class="muted">Green = target hit. The dashed line is your weekly target.</p></section>
<section class="card"><h2>Waist (belly fat signal)</h2>${lineChart(i.waist, 'cm', '#4c82c7')}</section>
<section class="card"><h2>Body weight</h2>${lineChart(i.weight, 'kg', '#ed6d5e')}</section>
<section class="card"><h2>Strength: last time and next time</h2>${i.exercises.map(x => `<div class="ex"><div><b>${esc(x.name)}</b><br><small>Last: ${esc(x.history.at(-1)?.sets)} (${esc(short(x.history.at(-1)!.date))})</small><br><small>${esc(x.change)}</small></div><div style="text-align:right">${spark(x.history.map(h => h.est ?? h.topReps))}<br><span class="pill">Next: ${esc(x.next)}</span></div></div>`).join('') || '<p class="muted">No lifts logged yet.</p>'}</section>
<section class="card"><h2>Food, last 14 days</h2><p class="muted">Average of logged days, last 7: ${i.avgCalories ?? '—'} kcal (target ${CALORIE_TARGET}) · ${i.avgProtein ?? '—'} g protein (target ${PROTEIN_TARGET}) · logged ${i.loggedDays}/7 days</p><table><tr><th>Day</th><th>kcal</th><th>Protein g</th></tr>${food}</table></section>
<section class="card"><h2>Working sets per muscle, last 4 weeks</h2><div class="bars">${Object.entries(i.muscleSets).sort(([, a], [, b]) => b - a).map(([m, n]) => `<span>${esc(m)} · ${n}</span>`).join('') || '<span>None yet</span>'}</div><p class="muted">Steps averaged ${i.avgSteps?.toLocaleString() ?? '—'} a day · sleep ${i.avgSleep ?? '—'} h on check-in days.</p></section>
<p class="muted">Estimates come from your own logs. Calorie and strength numbers are approximate.</p></main></body></html>`
}

/** A compact text summary for pasting into ChatGPT, Claude or Gemini. */
export function renderAiMarkdown(i:Insights) {
  const p = i.profile, lines:string[] = []
  lines.push('# FitQuest training summary (for an AI coach)', '', `Generated: ${i.today}. All data is self-logged in my FitQuest app; calories and strength estimates are approximate.`, '')
  lines.push('## About me')
  if (p) lines.push(`- Male, ${p.ageAtStart} at start, ${p.heightCm} cm, starting weight about ${p.seedWeightKg} kg`, `- Diet: ${p.foodPreference}`, `- Goals: ${p.goals.join('; ')}. Top priority: lose belly fat.`)
  lines.push(`- Target: ${i.weeklyTarget} gym sessions a week, ${CALORIE_TARGET} kcal and ${PROTEIN_TARGET} g protein a day, ${STEP_TARGET.toLocaleString()} steps`, `- Gym equipment (no machines or cables): ${gymEquipmentProfile.flatMap(g => g.items).join('; ')}`, '')
  lines.push('## Consistency', `- Sessions per week, oldest to newest (week starting Monday): ${i.weeks.map(w => `${w.start}: ${w.count}`).join(', ')}`, `- Average over the last 4 full weeks: ${i.perWeek.toFixed(1)}/week. Current streak: ${i.streak} week${i.streak === 1 ? '' : 's'}. Days since last session: ${i.since ?? 'unknown'}`, '')
  lines.push('## Body measurements', `- Waist (cm): ${i.waist.map(m => `${m.date} ${m.value}`).join(', ') || 'not measured yet'}`, `- Weight (kg): ${i.weight.map(m => `${m.date} ${m.value}`).join(', ') || 'not measured yet'}`, '')
  lines.push('## Food (last 14 days; blank = not logged)', '| Date | kcal | Protein g |', '|---|---|---|', ...i.food14.map(f => `| ${f.date} | ${f.calories ?? ''} | ${f.protein ?? ''} |`), `- Steps average (7 days): ${i.avgSteps ?? 'unknown'} · Sleep average: ${i.avgSleep ?? 'unknown'} h`, '')
  lines.push('## Lifts: history and the app\'s next suggestion')
  i.exercises.forEach(x => lines.push(`- **${x.name}**: ${x.history.slice(-5).map(h => `${h.date}: ${h.sets}`).join(' | ')} → next: ${x.next}`))
  lines.push('', '## Recent workouts')
  i.workouts.slice(-12).forEach(w => { const s = i.sessions.find(x => x.id === w.planSessionId); lines.push(`- ${w.localDate} · ${s?.title ?? 'Workout'} · ${w.state} · ${w.actualSets.filter(x => x.completed && working(x.setKind)).length} working sets${w.notes ? ` · note: ${w.notes}` : ''}`) })
  const notes = i.checkIns.filter(c => c.notes || c.pain).slice(-8)
  if (notes.length) { lines.push('', '## Check-in notes'); notes.forEach(c => lines.push(`- ${c.localDate}: energy ${c.energy ?? '?'}/5, sleep ${c.sleepHours ?? '?'} h${c.pain ? `, pain: ${c.painMuscles.join(', ')}` : ''}${c.notes ? `, "${c.notes}"` : ''}`)) }
  lines.push('', '## What the app currently recommends', ...i.recommendations.map(r => `- ${r.title}: ${r.detail}`))
  lines.push('', '## My question', 'Based on this, what are the 3 most important changes I should make over the next 2 weeks to lose belly fat and stay consistent at 3 gym sessions a week? Use only the equipment listed, and keep food suggestions vegetarian and Jain-friendly (I’m flexible with regular Indian vegetarian food).')
  return lines.join('\n')
}

/** Load everything from the device, then save and share the visual report or the AI summary. */
export async function exportInsights(kind:'report'|'ai', sessions:PlannedSession[], weeklyTarget:number, today:string) {
  const [{ db }, { Capacitor }, { Filesystem, Directory, Encoding }, { Share }] = await Promise.all([import('../data/db'), import('@capacitor/core'), import('@capacitor/filesystem'), import('@capacitor/share')])
  const [profile, workouts, checkIns, decisions, meals, activities, metrics] = await Promise.all([db.profiles.get('owner'), db.workouts.toArray(), db.checkIns.toArray(), db.dayDecisions.toArray(), db.meals.toArray(), db.activities.toArray(), db.metrics.toArray()])
  const insights = buildInsights({ today, profile:profile ?? null, workouts, checkIns, decisions, meals, activities, metrics, sessions, weeklyTarget })
  const content = kind === 'report' ? renderReportHtml(insights) : renderAiMarkdown(insights)
  const name = kind === 'report' ? `fitquest-progress-${today}.html` : `fitquest-ai-summary-${today}.md`
  let copied = false
  if (kind === 'ai') { try { await navigator.clipboard.writeText(content); copied = true } catch { copied = false } }
  if (Capacitor.isNativePlatform()) {
    const file = await Filesystem.writeFile({ path:name, data:content, directory:Directory.Cache, encoding:Encoding.UTF8 })
    await Share.share({ title:kind === 'report' ? 'FitQuest progress report' : 'FitQuest AI summary', url:file.uri, dialogTitle:kind === 'report' ? 'Open or save your report' : 'Send to your AI app' })
  } else {
    const blob = new Blob([content], { type:kind === 'report' ? 'text/html' : 'text/markdown' }), url = URL.createObjectURL(blob), a = document.createElement('a')
    a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000)
  }
  return { name, copied }
}
