# FitQuest

Private, single-user adaptive fitness trainer. The local-first app implements a deterministic training system: a complete 30-day anchor-and-rotation plan, readiness scoring, exercise-specific load estimation, set-by-set autoregulation, recovery and pain safeguards, a guided muscle-specific post-workout cooldown, daily offline meditation with history and streaks, optional Spotify App Remote playlist control, expected-versus-performed workout energy ranges, plan history, XP, measurements, activity, manual nutrition, Health Connect activity import, date-range PDF reports, weekly review, workout history, backup/import, Android packaging, and light/dark modes. Every catalog exercise includes both a looping movement demonstration and a selected YouTube technique guide.

## Run

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. For a production build:

```bash
npm test
npm run build
```

## Architecture

- React + TypeScript + Vite UI
- IndexedDB via Dexie for private local records
- Pure TypeScript domain engine in `src/domain/engine.ts`
- Asia/Kolkata local-date keys, injected dates in engine tests
- Plan versions remain separate from actual workout records
- Manual meal estimates retain source and confidence instead of pretending to be exact
- Date-range PDF reports show daily records; export/import uses a validated versioned JSON backup and stable record IDs
- The training coach is a local rule engine; no AI coach or FitQuest server is used

## Android package

The Capacitor wrapper targets Android 8.0 (API 26) or newer. Build it with:

```bash
npm run native:sync
cd android
gradlew.bat assembleDebug testDebugUnitTest
```

The installable APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. The repository never contains a signing password, exported health backup, or local SDK.

## Exercise guidance

Every programmed exercise has a matched looping demonstration and a selected YouTube technique guide. Most loops come from ExerciseDB OSS; a few use credited StrengthLog, SELF, or GIPHY media where ExerciseDB depicted a different variation. YouTube tutorials are embedded with `youtube-nocookie.com` only after the user opens them. External media needs internet and may change or disappear.

Android updates keep the same `app.fitquest.personal` application ID, HTTPS Capacitor origin, and `fitquest` IndexedDB name. Install the new APK over the existing app without uninstalling or clearing storage. The Day 3 light workout confirmed by the owner is credited once on existing installs, even when its check-in is absent; the training calendar and dashboard both read that completion record. Export a backup from Settings before changing phones or removing the app.

Version 1.6.0 is built around research on what gets people to the gym. **Plan your week**: pick your days, a time and an if-then backup plan; planning when you'll train (implementation intentions) increases exercise. **Never miss twice**: after a missed gym day, the next session is a comeback worth double XP; a bonus for returning after a miss was the top nudge in a 61,000-person gym megastudy (Milkman et al., Nature 2021). **Feel-better record**: rate how you feel after each workout and the app compares it with your check-in energy, because people underestimate how good exercise feels (Ruby et al., 2011). **Finish celebration**: confetti, personal records, total lifted, week progress and XP. **Belly-fat goal**: waist under half your height (NICE NG246). Also: an optional gym-only treat (temptation bundling), reminders 30 minutes before your planned time plus a next-morning "never miss twice" nudge and a Sunday planning nudge, haptics, and a full-screen exercise page with your complete history.

Version 1.5.0 starts **Season 2** on Tuesday, 15 December 2026. Training is now a flexible queue instead of a fixed calendar. You choose your usual gym days (default Tue/Thu/Sat) and a weekly target (default 3). The next unfinished workout appears on whichever gym day you actually train. Six rotating sessions (upper push, lower, upper pull, in two variations) use only the listed gym equipment and end with a short cardio finisher for fat loss. **Not today → Move to tomorrow** makes tomorrow a gym day with the same workout, **Keep it for my next gym day** waits, and any rest day has **Train today instead**. Generated days are never saved, so changing gym days is instant; a session is saved (locked) only when you start it. History before 15 December is unchanged.

Home shows this week's sessions against the target, a week streak, a nudge after several days away, today's main lift compared with last time, coach notes (consistency, food, protein, waist, steps, sleep, lifts ready to go heavier), and a quick waist log. Every exercise shows **last time** and **today's target** using double progression: if every set at a weight reached the target reps at RPE 8 or below, the next session steps up one available increment. Otherwise it adds a rep. Within a session the weight stays the same unless the last set was RPE 9 or more, RPE 6 or less, or flagged for form or pain. Bodyweight exercises skip calibration. Finishing a week's target earns +50 XP.

Settings → Your data adds a **visual progress report** (self-contained HTML with charts) and an **AI coach summary** (Markdown, also copied to the clipboard). On Android, optional gym-day notifications (Settings → Gym-day reminders) use `@capacitor/local-notifications` and include a Sunday waist reminder.

Version 1.4.1 keeps recorded sessions through 26 November 2026, leaves 27 November–5 December as an unlogged break, schedules rest on 6–7 December, and moves the remaining campaign sequence to 8–30 December. It does not delete workout, meal, check-in, or XP records. Android Back now moves through the visible workout, sheet, settings section, or tab instead of closing FitQuest from a nested screen. An on-device install test requires a connected Android phone; the APK build, package ID, signing certificate, and version increment are checked locally.

Earned XP is shown immediately in a brief on-screen message with the reason and new total. The header shows the saved total on every screen, and the dashboard shows recent awards.

Saved check-ins can be edited before a workout starts; changing available time recalculates that day's plan. Tapping a nutrition chart day opens its food log. On Android, the dashboard can read active calories, steps, and recorded walking sessions from Health Connect after permission. In Google Fit, enable **Profile → Settings → Health Connect → Sync Fit with Health Connect** first. Imported activity is kept separately from manual entries. The dashboard shows eaten calories, active calories burned, and their arithmetic difference; that difference is not a calorie deficit. Health Connect may include gym activity, so its energy is not added to FitQuest's gym estimate.

Training now keeps the next unfinished strength session in a queue. A missed or explicitly moved session appears on the next gym day, including a day originally labeled rest. A finished partial workout with at least one completed working set advances the queue; a session with no completed work does not. The exercise list is visible before check-in, but starting a set requires today's check-in. Past dates distinguish confirmed missed, moved, and alternate workouts from days with no log; the app does not infer a no-show from missing records. The AI coach screen and network requests were removed. Existing AI exchange records remain in backups and reports, and the stored API key is cleared on startup.

The first campaign is fixed to 21 Nov–20 Dec 2026. Starting weight is stored as a profile estimate—not an observation—and waist stays unknown until measured.

## Current limits

The local rule engine owns progression, recovery, schedule changes, set-by-set decisions and safety constraints. It uses only recorded observations, provides reasons and confidence, and does not invent missing measurements.

Cloud sync is intentionally absent. Health Connect import depends on Google Fit sharing data, Android permissions, and the provider's 30-day history limit. The integration has been built but needs verification on the owner's phone with their Google Fit data. Browser reminder delivery is best-effort and platform-dependent. The service worker caches the application shell after a production visit. Exported PDF reports and JSON backups contain private health records and are not independently encrypted. ExerciseDB demonstrations and YouTube guides require internet; all training logic and saved records remain usable without them. The former AI coach has been removed; its stored key is cleared on app startup while historical coach exchanges remain available in exports.

FitQuest supports consistent decisions and logging; it cannot guarantee a body-composition, strength, medical, or attendance outcome in 30 days.
