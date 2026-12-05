import { useEffect, useMemo, useState } from "react";

type Page = "home" | "train" | "mind" | "settings" | "workout";
type IconName =
  | "home"
  | "train"
  | "mind"
  | "settings"
  | "spark"
  | "chevron"
  | "back"
  | "check"
  | "clock"
  | "flame"
  | "plus"
  | "food"
  | "walk"
  | "moon"
  | "heart"
  | "play"
  | "chart"
  | "calendar"
  | "spotify"
  | "sun"
  | "download"
  | "shield"
  | "bell"
  | "link"
  | "dumbbell"
  | "water";

const paths: Record<IconName, React.ReactNode> = {
  home: <><path d="M3 11.5 12 4l9 7.5" /><path d="M5.5 10v10h13V10M9 20v-6h6v6" /></>,
  train: <><path d="M6 9v6m12-6v6M3 10.5v3M21 10.5v3M6 12h12" /><path d="M8 7.5v9m8-9v9" /></>,
  mind: <><path d="M12 4a4 4 0 0 0-4 4c-2 0-3.5 1.6-3.5 3.5S6 15 8 15h1v5h6v-5h1c2 0 3.5-1.6 3.5-3.5S18 8 16 8a4 4 0 0 0-4-4Z" /><path d="M9 11c1 1 5 1 6 0M12 15v5" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H3v-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.6v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z" /></>,
  spark: <path d="m12 2 1.4 5.1L18 9l-4.6 1.9L12 16l-1.4-5.1L6 9l4.6-1.9L12 2Zm6 13 .7 2.3L21 18l-2.3.7L18 21l-.7-2.3L15 18l2.3-.7L18 15Z" />,
  chevron: <path d="m9 5 7 7-7 7" />,
  back: <path d="m15 5-7 7 7 7" />,
  check: <path d="m5 12 4 4L19 6" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  flame: <path d="M13 2S5 9 8 15c-2-1-2.5-3.5-2.5-3.5C3 16 6 21 12 21s9-4.5 7-9c-.5 2-2 3-2 3 1-5-4-13-4-13Z" />,
  plus: <path d="M12 5v14M5 12h14" />,
  food: <><path d="M6 3v7M3 3v4c0 2 1 3 3 3s3-1 3-3V3M6 10v11M15 3v18M15 3c4 1 5 5 3 9h-3" /></>,
  walk: <><circle cx="13" cy="4" r="2" /><path d="m10 21 2-7 2 2v5m-5-9 2-5 5 3 3 1M6 21l3-5" /></>,
  moon: <path d="M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z" />,
  heart: <path d="M20.8 5.8a5.4 5.4 0 0 0-7.6 0L12 7l-1.2-1.2a5.4 5.4 0 1 0-7.6 7.6L12 22l8.8-8.6a5.4 5.4 0 0 0 0-7.6Z" />,
  play: <path d="m9 6 9 6-9 6V6Z" />,
  chart: <path d="M4 19V9m5 10V5m6 14v-7m5 7V3" />,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M8 3v4m8-4v4M3 10h18" /></>,
  spotify: <><circle cx="12" cy="12" r="9" /><path d="M7 9c4-1 8-.5 11 1m-10 3c3-.7 6-.2 9 .8m-8 3c2-.4 4-.1 6 .6" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  download: <><path d="M12 3v12m-5-5 5 5 5-5M4 20h16" /></>,
  shield: <path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6l-7-3Z" />,
  bell: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 8h18c0-1-3-1-3-8ZM10 21h4" /></>,
  link: <><path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.2 1.2" /><path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.2-1.2" /></>,
  dumbbell: <><path d="M6 8v8m12-8v8M3 10v4m18-4v4M6 12h12" /><path d="M8 6v12m8-12v12" /></>,
  water: <path d="M12 2S6 9 6 14a6 6 0 0 0 12 0c0-5-6-12-6-12Z" />,
};

export function Icon({ name, size = 20, className = "" }: { name: IconName; size?: number; className?: string }) {
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function Ring({ value, color, label, sub }: { value: number; color: string; label: string; sub: string }) {
  return <div className="ring-stat" style={{ "--ring": color, "--value": `${value * 3.6}deg` } as React.CSSProperties}>
    <div className="ring-inner"><strong>{label}</strong><span>{sub}</span></div>
  </div>;
}

export function Header({ xp, onSettings }: { xp: number; onSettings: () => void }) {
  return <header className="topbar">
    <button className="brand" aria-label="FitQuest home"><span className="brand-mark"><Icon name="spark" size={17} /></span><span>fitquest</span></button>
    <div className="top-actions">
      <span className="xp-chip"><Icon name="spark" size={14} /> {xp.toLocaleString()} XP</span>
      <button className="icon-button" onClick={onSettings} aria-label="Open settings"><Icon name="settings" /></button>
    </div>
  </header>;
}

export function BottomNav({ page, setPage }: { page: Page; setPage: (p: Page) => void }) {
  const items: { id: Page; icon: IconName; label: string }[] = [
    { id: "home", icon: "home", label: "Home" },
    { id: "train", icon: "train", label: "Train" },
    { id: "mind", icon: "mind", label: "Mind" },
  ];
  return <nav className="bottom-nav" aria-label="Main navigation">
    {items.map((item) => <button key={item.id} className={page === item.id || (page === "workout" && item.id === "train") ? "active" : ""} onClick={() => setPage(item.id)}>
      <Icon name={item.icon} size={22} /><span>{item.label}</span>
    </button>)}
  </nav>;
}

const progressBars = [42, 58, 36, 70, 52, 82, 64];

export function HomePage({ onWorkout, onCheckin }: { onWorkout: () => void; onCheckin: () => void }) {
  const [detailOpen, setDetailOpen] = useState(false);
  const [progressTab, setProgressTab] = useState("Overview");
  const [dayShift, setDayShift] = useState(0);
  return <main className="page home-page">
    <section className="date-row">
      <button onClick={() => setDayShift(dayShift - 1)} aria-label="Previous day"><Icon name="back" size={18} /></button>
      <div><span>{dayShift === 0 ? "TODAY" : dayShift < 0 ? "YESTERDAY" : "TOMORROW"}</span><strong>{dayShift === 0 ? "Saturday, 5 December" : dayShift < 0 ? "Friday, 4 December" : "Sunday, 6 December"}</strong></div>
      <button onClick={() => setDayShift(dayShift + 1)} aria-label="Next day"><Icon name="chevron" size={18} /></button>
    </section>

    <section className="workout-hero">
      <img src="/assets/fitquest-workout.png" alt="Athlete preparing dumbbells for a workout" />
      <div className="hero-shade" />
      <div className="hero-top"><span className="status-pill"><span /> UP NEXT</span><span className="hero-time"><Icon name="clock" size={14} /> 48 min</span></div>
      <div className="hero-copy">
        <div className="eyebrow">STRENGTH · DAY 15</div>
        <h1>Lower body<br />& core</h1>
        <p>Glutes · Quads · Hamstrings</p>
        <div className="hero-actions">
          <button className="primary-light" onClick={onWorkout}><Icon name="play" size={17} /> Start workout</button>
          <button className="glass-button" onClick={onWorkout}>Preview</button>
        </div>
      </div>
    </section>

    <section className="checkin-banner">
      <div className="checkin-icon"><Icon name="heart" size={21} /></div>
      <div><strong>How are you feeling?</strong><span>Check in to personalize today’s plan</span></div>
      <button onClick={onCheckin}>Check in <Icon name="chevron" size={15} /></button>
    </section>

    <section className="section-heading"><div><span className="eyebrow muted">TODAY</span><h2>Your daily rhythm</h2></div><button aria-label="Add item"><Icon name="plus" /></button></section>
    <div className="daily-grid">
      <button className="daily-card nutrition">
        <div className="daily-title"><span className="mini-icon coral"><Icon name="food" size={18} /></span><span>Fuel</span><Icon name="chevron" size={16} /></div>
        <div className="rings">
          <Ring value={68} color="#ff796a" label="1,286" sub="/ 1,900 kcal" />
          <Ring value={62} color="#a77beb" label="74g" sub="/ 120g protein" />
        </div>
        <span className="microcopy">3 meals logged</span>
      </button>
      <button className="daily-card activity">
        <div className="daily-title"><span className="mini-icon mint"><Icon name="walk" size={18} /></span><span>Activity</span><Icon name="chevron" size={16} /></div>
        <strong className="big-number">6,842</strong><span className="unit">steps today</span>
        <div className="metric-row"><span>Active burn</span><b>328 kcal</b></div>
        <div className="metric-row"><span>After activity</span><b>958 kcal</b></div>
      </button>
    </div>

    <button className="mind-prompt">
      <span className="orb-small"><span /></span>
      <div><span className="eyebrow muted">DAILY RESET</span><strong>10 minutes to feel lighter</strong><small>You’ve completed 4 min today</small></div>
      <span className="round-arrow"><Icon name="play" size={15} /></span>
    </button>

    <section className="campaign-card">
      <div className="campaign-head"><div><span className="eyebrow muted">30-DAY CAMPAIGN</span><h2>Stronger, one day at a time.</h2></div><span className="rank-badge"><Icon name="spark" size={14} /> RANK 4</span></div>
      <div className="map-line">
        {[1, 2, 3, 4, 5, 6, 7].map((n) => <div key={n} className={`map-node ${n < 5 ? "done" : n === 5 ? "current" : ""}`}>{n < 5 ? <Icon name="check" size={14} /> : n}</div>)}
      </div>
      <div className="xp-row"><span><b>+120 XP</b> Lower strength</span><span>2,450 / 3,000</span></div>
      <div className="progress-track"><span style={{ width: "82%" }} /></div>
    </section>

    <section className={`detail-card ${detailOpen ? "open" : ""}`}>
      <button className="detail-toggle" onClick={() => setDetailOpen(!detailOpen)}>
        <span className="mini-icon blue"><Icon name="chart" size={18} /></span>
        <div><strong>Detailed progress & records</strong><span>Trends, plan and workout history</span></div>
        <Icon name="chevron" size={18} />
      </button>
      {detailOpen && <div className="detail-content">
        <div className="segmented">{["Overview", "Body", "Nutrition", "History"].map((tab) => <button className={progressTab === tab ? "active" : ""} onClick={() => setProgressTab(tab)} key={tab}>{tab}</button>)}</div>
        <div className="weekly-card">
          <div><span className="eyebrow muted">THIS WEEK</span><strong>{progressTab === "Body" ? "Weight trend" : progressTab === "Nutrition" ? "Protein consistency" : progressTab === "History" ? "Training history" : "4 of 5 sessions"}</strong></div>
          <span className="trend">+12%</span>
          <div className="bar-chart">{progressBars.map((h, i) => <span key={i} style={{ height: `${h}%` }} className={i === 5 ? "highlight" : ""} />)}</div>
          <div className="days">{["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i}>{d}</span>)}</div>
        </div>
        <button className="list-row"><Icon name="calendar" /><span><strong>Adaptive plan</strong><small>Updated today · recovery adjusted</small></span><Icon name="chevron" /></button>
        <button className="list-row"><Icon name="dumbbell" /><span><strong>Recent workout records</strong><small>12 sessions · 94 working sets</small></span><Icon name="chevron" /></button>
      </div>}
    </section>
  </main>;
}

const trainingDays = [
  { date: "05", day: "SAT", title: "Lower body & core", meta: "48 min · Strength", status: "NEXT", color: "purple" },
  { date: "06", day: "SUN", title: "Gentle recovery", meta: "20 min · Light day", status: "PLANNED", color: "peach" },
  { date: "07", day: "MON", title: "Upper body push", meta: "45 min · Strength", status: "PLANNED", color: "blue" },
  { date: "08", day: "TUE", title: "Walk + mobility", meta: "25 min · Light day", status: "PLANNED", color: "mint" },
  { date: "09", day: "WED", title: "Full body strength", meta: "55 min · Strength", status: "PLANNED", color: "coral" },
];

export function TrainPage({ onWorkout }: { onWorkout: () => void }) {
  return <main className="page train-page">
    <section className="page-intro"><span className="eyebrow muted">YOUR JOURNEY</span><h1>Keep the momentum.</h1><p>A calm plan that adapts when life happens.</p></section>
    <div className="month-switch"><button><Icon name="back" size={17} /></button><strong>December 2026</strong><button><Icon name="chevron" size={17} /></button></div>
    <section className="week-strip">
      {[["M", "30"], ["T", "01"], ["W", "02"], ["T", "03"], ["F", "04"], ["S", "05"], ["S", "06"]].map(([d, n]) => <button key={n} className={n === "05" ? "selected" : Number(n) < 5 ? "complete" : ""}><span>{d}</span><b>{n}</b>{Number(n) < 5 && <i><Icon name="check" size={9} /></i>}</button>)}
    </section>
    <section className="journey">
      <div className="journey-line" />
      <article className="journey-row completed">
        <div className="date-bubble"><span>FRI</span><b>04</b></div>
        <div className="journey-card"><div className="row-top"><span className="complete-label"><Icon name="check" size={13} /> COMPLETE</span><span>+180 XP</span></div><strong>Upper body pull</strong><small>47 min · 18 working sets</small></div>
      </article>
      {trainingDays.map((item, index) => <article className={`journey-row ${index === 0 ? "current" : ""}`} key={item.date}>
        <div className="date-bubble"><span>{item.day}</span><b>{item.date}</b></div>
        <button className="journey-card" onClick={onWorkout}>
          <div className="row-top"><span className={`status-text ${item.color}`}>{item.status}</span>{index === 0 && <span className="today-dot">TODAY</span>}</div>
          <strong>{item.title}</strong><small>{item.meta}</small>
          <span className={`art-mark ${item.color}`}><Icon name={item.meta.includes("Light") ? "walk" : "dumbbell"} size={26} /></span>
        </button>
      </article>)}
    </section>
    <button className="soft-action"><Icon name="plus" /> Record a different activity</button>
  </main>;
}

const exercises = [
  { n: "01", name: "Goblet squat", sets: "3 sets · 10 reps · 18 kg", note: "Strong, controlled depth", color: "purple" },
  { n: "02", name: "Romanian deadlift", sets: "3 sets · 8 reps · 30 kg", note: "Hamstrings & glutes", color: "coral" },
  { n: "03", name: "Reverse lunge", sets: "3 sets · 10 / side · 8 kg", note: "Balance & single-leg strength", color: "blue" },
  { n: "04", name: "Dead bug", sets: "3 sets · 8 / side", note: "Core control", color: "mint" },
];

export function WorkoutPage({ onBack, onStart }: { onBack: () => void; onStart: () => void }) {
  return <main className="workout-page">
    <div className="workout-cover">
      <img src="/assets/fitquest-workout.png" alt="" />
      <div className="hero-shade" />
      <button className="floating-back" onClick={onBack}><Icon name="back" /></button>
      <span className="cover-chip">DAY 15 · STRENGTH</span>
      <div className="cover-copy"><h1>Lower body<br />& core</h1><div><span><Icon name="clock" size={16} /> 48 min</span><span><Icon name="flame" size={16} /> 250–310 kcal</span></div></div>
    </div>
    <section className="workout-body">
      <div className="coach-note"><span className="coach-icon"><Icon name="spark" /></span><div><strong>Today’s focus</strong><p>Steady strength. Your sleep looks good, so we’ll keep the planned load and leave a little in the tank.</p></div></div>
      <div className="section-heading compact"><div><span className="eyebrow muted">4 EXERCISES</span><h2>Your session</h2></div><button className="spotify-button"><Icon name="spotify" /> Playlist</button></div>
      <div className="exercise-list">
        {exercises.map((ex) => <button key={ex.n} className="exercise-row">
          <span className={`exercise-number ${ex.color}`}>{ex.n}</span>
          <span><strong>{ex.name}</strong><small>{ex.sets}</small><em>{ex.note}</em></span>
          <span className="guide-play"><Icon name="play" size={14} /></span>
        </button>)}
      </div>
      <div className="calorie-note"><Icon name="flame" /><div><strong>About calorie estimates</strong><span>We’ll compare your expected and performed range after training.</span></div></div>
    </section>
    <div className="sticky-start"><button onClick={onStart}><Icon name="play" size={18} /> Start workout</button><span>Check-in required before your first set</span></div>
  </main>;
}

export function MindPage() {
  const [active, setActive] = useState(false);
  const [seconds, setSeconds] = useState(600);
  useEffect(() => {
    if (!active || seconds <= 0) return;
    const interval = window.setInterval(() => setSeconds((s) => s - 1), 1000);
    return () => window.clearInterval(interval);
  }, [active, seconds]);
  if (active) return <main className="meditation-active">
    <button className="close-meditation" onClick={() => setActive(false)}>End early</button>
    <div className="breath-copy"><span>LET GO OF THE DAY</span><h1>Breathe in</h1></div>
    <div className="breathing-orb"><span /><i /></div>
    <strong className="timer">{String(Math.floor(seconds / 60)).padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")}</strong>
    <p>Follow the rhythm of the orb</p>
  </main>;
  return <main className="page mind-page">
    <section className="page-intro"><span className="eyebrow muted">YOUR QUIET SPACE</span><h1>Come back to yourself.</h1><p>Ten minutes can change the shape of your day.</p></section>
    <section className="meditation-card">
      <div className="orb-stage"><div className="large-orb"><span /></div><i className="orbit one" /><i className="orbit two" /></div>
      <span className="eyebrow">10 MINUTE RESET</span><h2>Unwind & restore</h2><p>A gentle, silent practice to settle your body and clear your mind.</p>
      <div className="mode-choice"><button className="active"><Icon name="moon" size={17} /> Silent</button><button><Icon name="spotify" size={17} /> Spotify</button></div>
      <button className="meditate-start" onClick={() => { setSeconds(600); setActive(true); }}><Icon name="play" /> Begin meditation</button>
    </section>
    <section className="streak-grid">
      <div className="streak-card warm"><Icon name="flame" /><strong>6</strong><span>day streak</span></div>
      <div className="streak-card lilac"><Icon name="spark" /><strong>12</strong><span>best streak</span></div>
      <div className="streak-card blue"><Icon name="clock" /><strong>48</strong><span>minutes this week</span></div>
    </section>
    <section className="section-heading compact"><div><span className="eyebrow muted">LAST 7 DAYS</span><h2>Your mindful minutes</h2></div><span className="total-sessions">18 sessions total</span></section>
    <section className="mind-chart">
      {[4, 10, 0, 8, 10, 6, 4].map((n, i) => <div key={i}><span className={i === 5 ? "today" : ""} style={{ height: `${Math.max(n * 7, 6)}px` }} /><b>{["S", "M", "T", "W", "T", "F", "S"][i]}</b></div>)}
    </section>
    <section className="recent-list"><button className="list-row"><span className="mini-icon lilac"><Icon name="moon" /></span><span><strong>Evening reset</strong><small>Yesterday · 10 min · Complete</small></span><Icon name="chevron" /></button><button className="list-row"><span className="mini-icon peach"><Icon name="moon" /></span><span><strong>Post-workout calm</strong><small>Thursday · 6 min · Partial</small></span><Icon name="chevron" /></button></section>
  </main>;
}

export function SettingsPage({ theme, setTheme, onBack }: { theme: string; setTheme: (t: string) => void; onBack: () => void }) {
  const sections = [
    { icon: "heart" as IconName, title: "Profile & body", sub: "Height, weight and health estimates", color: "coral" },
    { icon: "link" as IconName, title: "Connections", sub: "Health Connect and Spotify", color: "mint" },
    { icon: "dumbbell" as IconName, title: "Gym equipment", sub: "19 equipment types available", color: "purple" },
    { icon: "bell" as IconName, title: "Reminders", sub: "Workouts, meditation and quiet hours", color: "blue" },
  ];
  return <main className="page settings-page">
    <div className="settings-title"><button className="icon-button" onClick={onBack}><Icon name="back" /></button><h1>Settings</h1><span /></div>
    <section className="profile-card"><div className="avatar">AS</div><div><strong>Alex’s private space</strong><span>Local to this device</span></div><span className="private-chip"><Icon name="shield" size={13} /> PRIVATE</span></section>
    <section className="settings-group"><span className="eyebrow muted">APPEARANCE</span><div className="appearance-card">
      {["light", "dark", "system"].map((mode) => <button key={mode} className={theme === mode ? "active" : ""} onClick={() => setTheme(mode)}><span className={`theme-preview ${mode}`}><Icon name={mode === "dark" ? "moon" : "sun"} /></span><b>{mode[0].toUpperCase() + mode.slice(1)}</b><i>{theme === mode && <Icon name="check" size={13} />}</i></button>)}
    </div></section>
    <section className="settings-group"><span className="eyebrow muted">YOUR FITQUEST</span><div className="settings-list">
      {sections.map((item) => <button className="list-row" key={item.title}><span className={`mini-icon ${item.color}`}><Icon name={item.icon} /></span><span><strong>{item.title}</strong><small>{item.sub}</small></span><Icon name="chevron" /></button>)}
    </div></section>
    <section className="settings-group"><span className="eyebrow muted">YOUR DATA</span><div className="data-card"><div className="data-intro"><span className="mini-icon blue"><Icon name="shield" /></span><div><strong>Yours, and yours only</strong><p>Your workouts, meals and health data stay on this phone. FitQuest doesn’t need an account.</p></div></div><button><Icon name="download" /> Export PDF report</button><button><Icon name="download" /> Save JSON backup</button><button>Import a backup <Icon name="chevron" /></button></div></section>
    <button className="reset-button">Reset all local data</button>
    <p className="version">FITQUEST 1.3.0 · LOCAL RULE ENGINE</p>
  </main>;
}

function CheckinSheet({ close }: { close: () => void }) {
  const [energy, setEnergy] = useState(3);
  return <div className="sheet-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
    <section className="bottom-sheet"><div className="sheet-handle" /><div className="sheet-head"><div><span className="eyebrow muted">DAILY CHECK-IN</span><h2>Meet yourself where you are.</h2></div><button onClick={close}>×</button></div>
      <div className="check-question"><strong>How’s your energy?</strong><div className="scale">{[1, 2, 3, 4, 5].map((n) => <button className={energy === n ? "active" : ""} onClick={() => setEnergy(n)} key={n}>{n}<span>{["Low", "", "Okay", "", "Great"][n - 1]}</span></button>)}</div></div>
      <div className="compact-fields"><button><Icon name="moon" /><span><small>Sleep</small><b>7h 30m</b></span><Icon name="chevron" /></button><button><Icon name="clock" /><span><small>Time available</small><b>45 min</b></span><Icon name="chevron" /></button></div>
      <div className="toggle-row"><div><strong>Any soreness or pain?</strong><span>We’ll adjust affected movements.</span></div><button>No</button></div>
      <label className="note-field"><span>Anything else? <small>Optional</small></span><textarea placeholder="Add a note for today…" /></label>
      <button className="save-checkin" onClick={close}>Save & personalize my plan</button>
      <p className="local-note"><Icon name="shield" size={13} /> Saved privately on this device</p>
    </section>
  </div>;
}
