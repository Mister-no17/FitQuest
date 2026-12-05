import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Brain,
  Check,
  ChevronRight,
  Flame,
  Headphones,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
  TimerReset,
} from "lucide-react";
import { db } from "../data/db";
import { addDays, displayDate } from "../domain/dates";
import { Icon } from "./PrototypeScreens";
import { BACK_EVENT } from "../navigation";
import {
  DAILY_MEDITATION_SECONDS,
  meditationGoalMet,
  meditationSecondsForDate,
  meditationStats,
} from "../domain/meditation";
import type { AppSettings, MeditationSession } from "../domain/types";
import {
  browseSpotify,
  pauseSpotify,
  playSpotifyPlaylist,
  spotifyNativeAvailable,
  type SpotifyContentItem,
} from "../services/spotify";

interface Props {
  sessions: MeditationSession[];
  settings: AppSettings;
  today: string;
  entrySource: "manual" | "post_workout" | "rest_day";
  onSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onChange: () => Promise<void>;
  onBack: () => void;
}

const clock = (seconds: number) =>
  `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

export default function Meditation({
  sessions,
  settings,
  today,
  entrySource,
  onSettings,
  onChange,
  onBack,
}: Props) {
  const [tick, setTick] = useState(Date.now()),
    [audio, setAudio] = useState<"silent" | "spotify">("silent"),
    [spotifyMessage, setSpotifyMessage] = useState(""),
    [spotifyBusy, setSpotifyBusy] = useState(false),
    [spotifyItems, setSpotifyItems] = useState<SpotifyContentItem[]>([]),
    [spotifyTrail, setSpotifyTrail] = useState<SpotifyContentItem[]>([]),
    finishing = useRef(false);
  const active = sessions.find((session) => session.state === "in_progress");
  const completedToday = meditationSecondsForDate(sessions, today),
    goalMet = meditationGoalMet(sessions, today),
    stats = meditationStats(sessions, today);
  const elapsed = active
    ? Math.min(
        active.targetSeconds,
        Math.max(
          0,
          Math.floor((tick - new Date(active.startedAt).getTime()) / 1000),
        ),
      )
    : 0;
  const remaining = active ? Math.max(0, active.targetSeconds - elapsed) : 0;
  const finish = async (
    session: MeditationSession,
    seconds: number,
    state: "partial" | "completed",
  ) => {
    if (finishing.current) return;
    finishing.current = true;
    if (session.audio === "spotify")
      await pauseSpotify().catch(() => undefined);
    await db.meditationSessions.put({
      ...session,
      endedAt: new Date().toISOString(),
      completedSeconds: Math.max(1, Math.min(session.targetSeconds, seconds)),
      state,
    });
    await onChange();
    finishing.current = false;
  };
  useEffect(() => {
    if (!active) return;
    const back = (event: Event) => {
      event.preventDefault();
      void finish(active, Math.max(1, Math.floor((Date.now() - new Date(active.startedAt).getTime()) / 1000)), "partial");
    };
    window.addEventListener(BACK_EVENT, back);
    return () => window.removeEventListener(BACK_EVENT, back);
  }, [active?.id]);
  useEffect(() => {
    if (!active) return;
    const update = () => {
      const now = Date.now(),
        spent = Math.max(
          0,
          Math.floor((now - new Date(active.startedAt).getTime()) / 1000),
        );
      setTick(now);
      if (spent >= active.targetSeconds)
        void finish(active, active.targetSeconds, "completed");
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [active?.id]);
  const start = async () => {
    setSpotifyMessage("");
    if (audio === "spotify") {
      if (!settings.spotifyMeditationPlaylist)
        return setSpotifyMessage("Save a meditation playlist first.");
      setSpotifyBusy(true);
      try {
        await playSpotifyPlaylist(settings.spotifyMeditationPlaylist);
      } catch (error) {
        setSpotifyMessage(
          error instanceof Error ? error.message : "Spotify could not start.",
        );
        setSpotifyBusy(false);
        return;
      }
      setSpotifyBusy(false);
    }
    const remainingGoal = Math.max(
        0,
        DAILY_MEDITATION_SECONDS - completedToday,
      ),
      targetSeconds = remainingGoal || DAILY_MEDITATION_SECONDS,
      now = new Date().toISOString();
    await db.meditationSessions.add({
      id: crypto.randomUUID(),
      localDate: today,
      startedAt: now,
      targetSeconds,
      completedSeconds: 0,
      state: "in_progress",
      source: entrySource,
      audio,
    });
    setTick(Date.now());
    await onChange();
  };
  const loadSpotify = async (
    item?: SpotifyContentItem,
    trail = spotifyTrail,
  ) => {
    setSpotifyBusy(true);
    setSpotifyMessage("");
    try {
      const result = await browseSpotify(item);
      setSpotifyItems(result.items);
      setSpotifyTrail(trail);
      if (!result.items.length)
        setSpotifyMessage(
          "Nothing appeared here. Try another Spotify section.",
        );
    } catch (error) {
      setSpotifyMessage(
        error instanceof Error ? error.message : "Spotify could not open.",
      );
    } finally {
      setSpotifyBusy(false);
    }
  };
  const openSpotifyItem = (item: SpotifyContentItem) =>
    item.hasChildren
      ? loadSpotify(item, [...spotifyTrail, item])
      : item.playable
        ? playSpotifyPlaylist(item.uri)
        : undefined;
  const choosePlaylist = async (
    kind: "meditation" | "workout",
    item: SpotifyContentItem,
  ) => {
    await onSettings(
      kind === "meditation"
        ? { spotifyMeditationPlaylist: item.uri }
        : { spotifyWorkoutPlaylist: item.uri },
    );
    setSpotifyMessage(
      `${item.title} saved for ${kind === "meditation" ? "meditation" : "workouts"}.`,
    );
  };
  const history = useMemo(
    () =>
      sessions
        .filter((s) => s.completedSeconds > 0)
        .slice()
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
        .slice(0, 10),
    [sessions],
  );
  if (active) {
    const breathPhase =
        elapsed % 10 < 4 ? "Breathe in" : "Breathe out";
    return (
      <main className="meditation-active">
        <button className="close-meditation" onClick={() => finish(active, elapsed, "partial")}>End early</button>
        <div className="breath-copy"><span>LET GO OF THE DAY</span><h1>{breathPhase}</h1></div>
        <div className="breathing-orb"><span/><i/></div>
        <strong className="timer">{clock(remaining)}</strong>
        <p>Follow the rhythm of the orb</p>
      </main>
    );
  }
  return (
    <div className="page mind-page meditation-page"><section className="page-intro"><span className="eyebrow muted">YOUR QUIET SPACE</span><h1>Come back to yourself.</h1><p>Ten minutes can change the shape of your day.</p></section><section className="meditation-card"><div className="orb-stage"><div className="large-orb"><span/></div><i className="orbit one"/><i className="orbit two"/></div><span className="eyebrow">10 MINUTE RESET</span><h2>Unwind & restore</h2><p>A gentle, silent practice to settle your body and clear your mind.</p><div className="mode-choice"><button className={audio==='silent'?'active':''} onClick={()=>setAudio('silent')}><Icon name="moon" size={17}/> Silent</button><button className={audio==='spotify'?'active':''} disabled={!settings.spotifyMeditationPlaylist} onClick={()=>setAudio('spotify')}><Icon name="spotify" size={17}/> Spotify</button></div><button className="meditate-start" onClick={start} disabled={spotifyBusy}><Icon name="play"/>{spotifyBusy?'Connecting…':goalMet?'Meditate again':entrySource==='post_workout'?'Start after-workout meditation':'Begin meditation'}</button>{spotifyMessage&&<p className="spotify-message" role="status">{spotifyMessage}</p>}</section><section className="streak-grid"><div className="streak-card warm"><Icon name="flame"/><strong>{stats.currentStreak}</strong><span>day streak</span></div><div className="streak-card lilac"><Icon name="spark"/><strong>{stats.longestStreak}</strong><span>best streak</span></div><div className="streak-card blue"><Icon name="clock"/><strong>{stats.sevenDayMinutes}</strong><span>minutes this week</span></div></section><section className="section-heading compact"><div><span className="eyebrow muted">LAST 7 DAYS</span><h2>Your mindful minutes</h2></div><span className="total-sessions">{stats.totalSessions} sessions total</span></section><section className="mind-chart">{Array.from({length:7},(_,i)=>addDays(today,i-6)).map((date,i)=>{const minutes=Math.floor(meditationSecondsForDate(sessions,date)/60);return <div key={date}><span className={date===today?'today':''} style={{height:`${Math.max(minutes*7,6)}px`}} title={`${displayDate(date)} · ${minutes} min`}/><b>{new Date(`${date}T12:00:00Z`).toLocaleDateString('en-IN',{weekday:'narrow',timeZone:'UTC'})}</b></div>})}</section>      <section className="card meditation-method">
        <div className="section-title">
          <span>
            <ShieldCheck />
            Today’s method
          </span>
          <span className="status success">Offline</span>
        </div>
        <ol>
          <li>Get comfortable and let your shoulders relax.</li>
          <li>Notice your natural breath without forcing it.</li>
          <li>When attention wanders, return without judging yourself.</li>
        </ol>
        <p className="helper">
          The breathing cue is optional guidance, not a breathing challenge.
          Breathe normally and stop if you feel uncomfortable.
        </p>
      </section>
      <section className="card spotify-ready">
        <Headphones />
        <div>
          <b>Spotify</b>
          <p>
            Browse and choose inside FitQuest. Playback stays in the Spotify
            app.
          </p>
        </div>
        <span className={`status ${spotifyNativeAvailable() ? "success" : ""}`}>
          {spotifyNativeAvailable() ? "Ready" : "APK only"}
        </span>
        <div className="spotify-browser">
          <div className="spotify-current">
            <span>
              <small>Meditation</small>
              <b>
                {settings.spotifyMeditationPlaylist
                  ? "Selected"
                  : "Not selected"}
              </b>
            </span>
            <span>
              <small>Gym</small>
              <b>
                {settings.spotifyWorkoutPlaylist ? "Selected" : "Not selected"}
              </b>
            </span>
          </div>
          {spotifyItems.length === 0 ? (
            <button
              className="primary full"
              disabled={!spotifyNativeAvailable() || spotifyBusy}
              onClick={() => loadSpotify(undefined, [])}
            >
              {spotifyBusy ? "Loading playlists…" : "Browse my Spotify"}
            </button>
          ) : (
            <>
              <div className="spotify-browser-head">
                <button
                  className="secondary"
                  disabled={!spotifyTrail.length}
                  onClick={() => {
                    const next = spotifyTrail.slice(0, -1),
                      parent = next.at(-1);
                    void loadSpotify(parent, next);
                  }}
                >
                  Back
                </button>
                <b>{spotifyTrail.at(-1)?.title || "Your Spotify"}</b>
              </div>
              <div className="spotify-item-list">
                {spotifyItems.map((item) => (
                  <article key={`${item.id}-${item.uri}`}>
                    <button
                      className="spotify-item-main"
                      onClick={() => openSpotifyItem(item)}
                    >
                          {item.imageUri.startsWith('http') ? (
                        <img src={item.imageUri} alt="" />
                      ) : (
                        <Headphones />
                      )}
                      <span>
                        <b>{item.title}</b>
                        <small>{item.subtitle}</small>
                      </span>
                      {item.hasChildren ? <ChevronRight /> : <Play />}
                    </button>
                    {item.playable && (
                      <div>
                        <button
                          onClick={() => choosePlaylist("meditation", item)}
                        >
                          Use for Mind
                        </button>
                        <button onClick={() => choosePlaylist("workout", item)}>
                          Use for Gym
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </>
          )}
          {spotifyMessage && (
            <p className="spotify-message">{spotifyMessage}</p>
          )}
        </div>
      </section>
      <section className="card">
        <div className="section-title">
          <span>Meditation history</span>
          <span className="status">Best · {stats.longestStreak} days</span>
        </div>
        {history.length ? (
          history.map((session) => (
            <div className="meditation-history" key={session.id}>
              <span className={session.state === "completed" ? "complete" : ""}>
                {session.state === "completed" ? <Check /> : <TimerReset />}
              </span>
              <div>
                <b>{displayDate(session.localDate)}</b>
                <small>
                  {Math.max(1, Math.floor(session.completedSeconds / 60))} min ·{" "}
                  {session.source.replace("_", " ")}
                </small>
              </div>
              <em>{session.state}</em>
            </div>
          ))
        ) : (
          <p className="helper">
            Your first completed or partial session will appear here.
          </p>
        )}
      </section>
    </div>
  );
}
