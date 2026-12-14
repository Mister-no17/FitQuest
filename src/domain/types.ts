export type Muscle = 'chest'|'shoulders'|'triceps'|'back'|'biceps'|'core'|'legs'|'calves'
export type SessionState = 'planned'|'in_progress'|'completed'|'partial'|'unlogged'|'missed'|'skipped'|'scheduled_rest'|'active_recovery'

export interface Profile {
  id: 'owner'; ageAtStart: number; heightCm: number; seedWeightKg: number; physiology: 'male'; timezone: 'Asia/Kolkata';
  foodPreference: string; goals: string[]; waistCm: number|null; theme: 'light'|'dark'|'system'; day3AttestationMigrated?:boolean
}
export interface Campaign { id:string; startDate:string; endDate:string; policyVersion:string }
export interface Exercise {
  id:string; name:string; equipment:string; primary:Muscle[]; secondary:Muscle[]; targetReps:number; timed?:boolean; cue:string; restSec:number;
  availableInGym?:boolean; availableLoadsKg?:number[]; defaultLoadBasis?:'each'|'total'|'bodyweight'
}
export interface Prescription { exerciseId:string; sets:number; targetReps:number; loadKg:number|null; loadBasis:'each'|'total'|'bodyweight'|null; restSec:number; role?:'anchor'|'rotation'; selectionReason?:string }
export interface PlannedSession {
  id:string; localDate:string; title:string; kind:'strength'|'cardio'|'recovery'|'rest'; muscles:Muscle[]; durationMin:number; prescriptions:Prescription[]; cardio?:string; state:SessionState; rationale:string[]; sourceSeedDay?:number; sourceSessionId?:string; deferredFrom?:string
}
export interface PlanVersion { id:string; createdAt:string; trigger:string; previousId?:string; sessions:PlannedSession[]; explanations:string[] }
export type SetKind = 'calibration'|'warmup'|'working'|'backoff'
export type SetFeedback = 'too_easy'|'good'|'hard'|'form_broke'|'pain'
export interface ActualSet { id:string; exerciseId:string; setIndex:number; reps:number|null; durationSec:number|null; loadKg:number|null; loadBasis:'each'|'total'|'bodyweight'|null; rir:number|null; rpe?:number; completed:boolean; setKind?:SetKind; feedback?:SetFeedback; suggestedLoadKg?:number|null; skippedReason?:string; startedAt?:string; completedAt?:string; activeDurationSec?:number; targetDurationLowSec?:number; targetDurationHighSec?:number; revision:number }
export interface WorkoutEnergyEstimate {
  method:'met-v1'; bodyWeightKg:number; bodyWeightSource:'measurement'|'check_in'|'profile_estimate'; confidence:'low'|'medium';
  plannedKcal:number; plannedLowKcal:number; plannedHighKcal:number; plannedMinutes:number;
  actualKcal:number; actualLowKcal:number; actualHighKcal:number; actualMinutes:number;
}
export interface CooldownStepLog { id:string; state:'pending'|'completed'|'skipped'; completedAt?:string }
export interface CooldownLog { startedAt:string; completedAt?:string; steps:CooldownStepLog[] }
export interface Workout { id:string; planSessionId?:string; sourceSessionId?:string; localDate:string; startedAt:string; endedAt?:string; restUntil?:string; state:'in_progress'|'completed'|'partial'; actualSets:ActualSet[]; notes:string; difficulty?:number; feelAfter?:number; energyEstimate?:WorkoutEnergyEstimate; cooldown?:CooldownLog }
export interface DayDecision { id:string; localDate:string; createdAt:string; kind:'missed'|'deferred'|'trained_other'; notes:string; durationMin:number|null; checkInMissing:boolean; source?:'manual'|'check_in' }
export interface CheckIn { id:string; localDate:string; createdAt:string; updatedAt?:string; sleepHours:number|null; energy:number|null; fatigue:number|null; soreness:Partial<Record<Muscle,number>>; pain:boolean; painMuscles:Muscle[]; availableMinutes:number|null; unavailableReason?:'travel'|'illness'|'schedule'|null; weightKg:number|null; notes:string }
export interface XPEvent { id:string; localDate:string; key:string; amount:number; reason:string }
export type MetricType = 'weight'|'waist'|'chest'|'shoulders'|'body_fat'
export interface MetricObservation { id:string; localDate:string; createdAt:string; type:MetricType; value:number; unit:'kg'|'cm'|'percent'; source:'manual'|'imported'; notes:string }
export interface ActivityObservation { id:string; localDate:string; createdAt:string; steps:number|null; waterMl:number|null; activeCaloriesBurned?:number|null; source:'manual'|'imported'; notes:string }
export interface HealthWalk { id:string; localDate:string; startedAt:string; endedAt:string; durationSeconds:number; distanceMeters:number|null; caloriesBurned:number|null; source:string }
export interface Meal { id:string; localDate:string; createdAt:string; name:string; portion:string; calories:number|null; proteinG:number|null; carbsG:number|null; fatG:number|null; source:'manual_estimate'|'label'|'database'; confidence:'low'|'medium'|'high'; notes:string }
export interface MeditationSession { id:string; localDate:string; startedAt:string; endedAt?:string; targetSeconds:number; completedSeconds:number; state:'in_progress'|'partial'|'completed'; source:'manual'|'post_workout'|'rest_day'; audio:'silent'|'spotify' }
export interface AppSettings { id:'settings'; theme:'light'|'dark'|'system'; notificationsEnabled:boolean; workoutReminder:string|null; quietStart:string; quietEnd:string; units:'metric'; aiEnabled?:boolean; aiModel?:'openai/gpt-oss-20b'; spotifyMeditationPlaylist?:string; spotifyWorkoutPlaylist?:string; gymDays?:number[]; extraGymDates?:string[]; weeklyTarget?:number; gymReminderTime?:string|null; weekPlans?:Record<string,WeekPlan>; gymTreat?:string }
/** A week you planned on purpose: which days, at what time, and what you'll do if you don't feel like going. */
export interface WeekPlan { from:string; sessions:{ date:string; time:string }[]; ifThen:string; createdAt:string }

export type TrainerCategory = 'training'|'recovery'|'nutrition'|'exercise_form'|'progress'|'out_of_scope'
export type TrainerContextGroup = 'Profile'|'Body measurements'|'Check-ins'|'Workouts'|'Exercise history'|'Meditation'|'Nutrition'|'Activity'|'Pain & recovery'|'Notes'|'Previous AI messages'
export interface TrainerContextItem { id:string; group:TrainerContextGroup; label:string; value:string|number|boolean|null|Record<string,unknown>; date?:string; source:string; recommendedFor?:TrainerCategory[] }
export interface TrainerManualAttachment { id:string; label:string; value:string; date?:string }
export interface TrainerReply { category:TrainerCategory; answer:string; confidence:'low'|'medium'|'high'; evidence:string[]; suggestedAction:string }
export interface TrainerExchange { id:string; createdAt:string; prompt:string; reply:TrainerReply; provider:'groq'; model:'openai/gpt-oss-20b'; contextReceipt:Array<{id:string;label:string;group:string;date?:string;source:string}>; manualAttachments:TrainerManualAttachment[] }
