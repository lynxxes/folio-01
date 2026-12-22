import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  OWNER_EMAIL,
} from '../services/firebaseClient';
import { getStatsApiBase } from '../services/TelemetryService';
import {
  CHASSIS_THEMES,
  READING_FONTS,
  SCREEN_THEMES,
} from '../services/ThemeEngine';
import { MUSIC_STATIONS } from '../services/AudioEngine';

interface ReaderUnit {
  visitorId: string;
  callsign: string;
  deviceType: string;
  orientation: string;
  viewport: string;
  timezone: string;
  pwaInstalled: boolean;
  sessionsCount: number;
  pagesTurned: number;
  readingSeconds: number;
  radioSeconds: number;
  rollerTicks: number;
  buttonClacks: number;
  downloadsCount: number;
  bookmarksCount: number;
  currentBook: string;
  currentChassis: string;
  currentScreen: string;
  currentFont: string;
  currentStation: string;
  radioPlaying: boolean;
  gyroGlareOn: boolean;
  sourceOrigin: string;
  firstSeenMs: number;
  lastSeenMs: number;
  isLive: boolean;
}

interface DailyBucket {
  dateKey: string;
  sessions: number;
  pagesTurned: number;
  readingSeconds: number;
  radioSeconds: number;
  rollerTicks: number;
  buttonClacks: number;
  downloads: number;
}

interface StatsPayload {
  generatedAt: number;
  ownerEmail: string;
  liveCount: number;
  pwaInstallRate: number;
  returningRate: number;
  gyroAdoptionRate: number;
  summary: {
    totalSessions: number;
    totalUniqueReaders: number;
    totalPagesTurned: number;
    totalReadingSeconds: number;
    totalRadioSeconds: number;
    totalRollerTicks: number;
    totalButtonClacks: number;
    totalLibPresses: number;
    totalSysPresses: number;
    totalMarkPresses: number;
    totalBookmarksDropped: number;
    totalGutenbergDownloads: number;
    totalGutenbergStreams: number;
    totalEpubImports: number;
    totalCrtBootFlashes: number;
    totalSearches: number;
    totalGyroGlareToggles: number;
    chassisCounts: Record<string, number>;
    screenCounts: Record<string, number>;
    fontCounts: Record<string, number>;
    stationCounts: Record<string, number>;
    deviceCounts: Record<string, number>;
    orientationCounts: Record<string, number>;
    hourOfDayCounts: Record<string, number>;
    bookReads: Record<string, number>;
    bookDownloads: Record<string, number>;
  };
  readers: ReaderUnit[];
  daily: DailyBucket[];
}

function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

function formatRelative(ms: number): string {
  if (!ms) return '—';
  const diff = Math.max(0, Date.now() - ms);
  const sec = Math.floor(diff / 1000);
  if (sec < 45) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

function topEntries(
  map: Record<string, number>,
  labelLookup?: (key: string) => string,
  limit = 8
): { key: string; label: string; count: number; pct: number }[] {
  const entries = Object.entries(map || {}).filter(([, v]) => Number(v) > 0);
  entries.sort((a, b) => Number(b[1]) - Number(a[1]));
  const total = entries.reduce((acc, [, v]) => acc + Number(v), 0) || 1;
  return entries.slice(0, limit).map(([key, val]) => ({
    key,
    label: labelLookup ? labelLookup(key) : key,
    count: Number(val),
    pct: Math.round((Number(val) / total) * 100),
  }));
}

function getArchetype(hourCounts: Record<string, number>): {
  title: string;
  subtitle: string;
} {
  let lateNight = 0;
  let morning = 0;
  let afternoon = 0;
  let evening = 0;
  for (const [hStr, v] of Object.entries(hourCounts || {})) {
    const h = parseInt(hStr, 10);
    const n = Number(v) || 0;
    if (h >= 22 || h < 5) lateNight += n;
    else if (h >= 5 && h < 12) morning += n;
    else if (h >= 12 && h < 18) afternoon += n;
    else evening += n;
  }
  const max = Math.max(lateNight, morning, afternoon, evening);
  if (max === 0) {
    return { title: 'AWAITING SIGNAL', subtitle: 'Collecting first reading clock samples' };
  }
  if (max === lateNight) {
    return { title: 'MIDNIGHT OIL BURNERS', subtitle: 'Peak reading happens between 10 PM & 5 AM' };
  }
  if (max === morning) {
    return { title: 'DAWN SCHOLARS', subtitle: 'Peak reading happens between 5 AM & Noon' };
  }
  if (max === afternoon) {
    return { title: 'AFTERNOON LOUNGERS', subtitle: 'Peak reading happens between Noon & 6 PM' };
  }
  return { title: 'TWILIGHT READERS', subtitle: 'Peak reading happens between 6 PM & 10 PM' };
}

const BarList: React.FC<{
  title: string;
  subtitle: string;
  items: { key: string; label: string; count: number; pct: number }[];
  accent?: string;
}> = ({ title, subtitle, items, accent = '#f59e38' }) => (
  <div className="rounded-lg border border-[#383631] bg-[#1a1917] p-4 flex flex-col gap-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
    <div className="flex items-baseline justify-between gap-2 border-b border-[#2d2b27] pb-2">
      <h3 className="m-0 font-mono text-[11px] font-bold tracking-[0.16em] text-[#ece5d5] uppercase">
        {title}
      </h3>
      <span className="font-mono text-[9px] tracking-[0.1em] text-[#8d877a]">{subtitle}</span>
    </div>
    {items.length === 0 ? (
      <div className="py-4 text-center font-mono text-[10px] text-[#736e64]">
        NO SIGNAL RECORDED YET
      </div>
    ) : (
      <div className="flex flex-col gap-2">
        {items.map((item, idx) => (
          <div key={item.key} className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2 font-mono text-[10.5px]">
              <span className="truncate text-[#e3dccb]">
                <span className="text-[#7e786c] mr-1.5">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                {item.label}
              </span>
              <span className="shrink-0 text-[#b7b0a0]">
                {item.count.toLocaleString()}{' '}
                <span className="text-[#7b7569]">({item.pct}%)</span>
              </span>
            </div>
            <div className="h-1.5 w-full rounded-sm bg-[#272522] overflow-hidden">
              <div
                className="h-full rounded-sm transition-all duration-300"
                style={{ width: `${Math.max(4, item.pct)}%`, backgroundColor: accent }}
              />
            </div>
          </div>
        ))}
      </div>
    )}
  </div>
);

interface OwnerStatsDashboardProps {
  onExit: () => void;
}

export const OwnerStatsDashboard: React.FC<OwnerStatsDashboardProps> = ({ onExit }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showOpenBrowserFallback, setShowOpenBrowserFallback] = useState(false);

  const [stats, setStats] = useState<StatsPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [livePulse, setLivePulse] = useState(false);
  const [readerFilter, setReaderFilter] = useState<'all' | 'live' | 'pwa'>('all');

  const isOwner = Boolean(user?.email && user.email.toLowerCase() === OWNER_EMAIL.toLowerCase());

  const standaloneUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const u = new URL(window.location.href);
    if (u.hostname === '127.0.0.1') u.hostname = 'localhost';
    return u.toString();
  }, []);

  // Normalize 127.0.0.1 -> localhost on load so Google Sign-In works cleanly
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hostname === '127.0.0.1') {
      const u = new URL(window.location.href);
      u.hostname = 'localhost';
      window.location.replace(u.toString());
    }
  }, []);

  const fetchStats = useCallback(async (activeUser: User) => {
    setLoading(true);
    setFetchError(null);
    try {
      const token = await activeUser.getIdToken();
      const apiBase = getStatsApiBase();
      const res = await fetch(`${apiBase}/api/stats`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }
      setStats(json as StatsPayload);
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : 'Unable to fetch live telemetry');
    } finally {
      setLoading(false);
    }
  }, []);

  // Track auth state and attach live Firestore listener strictly for the verified owner
  useEffect(() => {
    let unsubSummary: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, (u) => {
      unsubSummary?.();
      unsubSummary = null;
      setUser(u);
      setAuthReady(true);
      setAuthError(null);

      if (u && u.email?.toLowerCase() === OWNER_EMAIL.toLowerCase()) {
        fetchStats(u);
        // Live real-time pulse listener so dashboard refreshes automatically on any new telemetry
        unsubSummary = onSnapshot(
          doc(db, 'telemetry_global', 'summary'),
          () => {
            setLivePulse(true);
            window.setTimeout(() => setLivePulse(false), 900);
            fetchStats(u);
          },
          (err) => {
            try {
              handleFirestoreError(err, OperationType.GET, 'telemetry_global/summary');
            } catch {
              // Error already logged in structured JSON format
            }
          }
        );
      } else {
        setStats(null);
      }
    });

    return () => {
      unsubSummary?.();
      unsubAuth();
    };
  }, [fetchStats]);

  const handleSignIn = async () => {
    setAuthError(null);
    if (typeof window !== 'undefined' && window.location.hostname === '127.0.0.1') {
      const u = new URL(window.location.href);
      u.hostname = 'localhost';
      window.location.replace(u.toString());
      return;
    }
    if (typeof window !== 'undefined' && window.self !== window.top) {
      setShowOpenBrowserFallback(true);
    }
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/unauthorized-domain'
      ) {
        setShowOpenBrowserFallback(true);
      }
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed');
    }
  };

  const chassisName = (id: string) => CHASSIS_THEMES.find((c) => c.id === id)?.name || id;
  const screenName = (id: string) => SCREEN_THEMES.find((s) => s.id === id)?.name || id;
  const fontName = (id: string) => READING_FONTS.find((f) => f.id === id)?.name || id;
  const stationName = (id: string) => {
    const st = MUSIC_STATIONS.find((s) => s.id === id);
    return st ? `${st.freq} · ${st.name}` : id;
  };

  const s = stats?.summary;

  // Derived unique & fun stats
  const rollerMeters = ((s?.totalRollerTicks || 0) * 0.014); // 1.4 cm of brass cylinder travel per detent
  const rollerFeet = rollerMeters * 3.28084;
  const footballFields = rollerMeters / 91.44;
  const estWordsRead = (s?.totalPagesTurned || 0) * 260;
  const paperbackEquiv = estWordsRead / 85_000;
  const clackCalories = (s?.totalButtonClacks || 0) * 0.0014;
  const archetype = getArchetype(s?.hourOfDayCounts || {});

  const hourBars = useMemo(() => {
    const counts = s?.hourOfDayCounts || {};
    const list = Array.from({ length: 24 }, (_, h) => {
      const key = String(h).padStart(2, '0');
      return { hour: key, count: Number(counts[key] || 0) };
    });
    const max = Math.max(1, ...list.map((x) => x.count));
    return list.map((x) => ({ ...x, pct: Math.round((x.count / max) * 100) }));
  }, [s?.hourOfDayCounts]);

  const filteredReaders = useMemo(() => {
    const list = stats?.readers || [];
    if (readerFilter === 'live') return list.filter((r) => r.isLive);
    if (readerFilter === 'pwa') return list.filter((r) => r.pwaInstalled);
    return list;
  }, [stats?.readers, readerFilter]);

  return (
    <div
      className="fixed inset-0 w-full h-full bg-[#141311] text-[#eae3d2] overflow-y-auto"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top, 0px) + 12px)',
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)',
        paddingLeft: 'env(safe-area-inset-left, 0px)',
        paddingRight: 'env(safe-area-inset-right, 0px)',
      }}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-6 flex flex-col gap-5">
        {/* Top Instrument Console Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#33302b] pb-4">
          <div className="flex items-center gap-3">
            <span
              className={`w-3 h-3 rounded-full shrink-0 transition-all ${
                isOwner
                  ? livePulse
                    ? 'bg-[#7cff92] shadow-[0_0_14px_#7cff92]'
                    : 'bg-[#56d870] shadow-[0_0_8px_rgba(86,216,112,0.7)]'
                  : 'bg-[#f59e38] shadow-[0_0_8px_rgba(245,158,56,0.7)]'
              }`}
            />
            <div>
              <h1 className="m-0 font-mono text-[15px] sm:text-[18px] font-bold tracking-[0.16em] text-[#f4ede0]">
                FOLIO-01 E-READING DEVICE // OWNER STATS
              </h1>
              <p className="m-0 font-mono text-[10px] tracking-[0.14em] text-[#968f80] mt-0.5">
                LIVE READER ACTIVITY · HARDWARE ODOMETER · RADIO &amp; THEME CHARTS
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isOwner && (
              <button
                type="button"
                onClick={() => user && fetchStats(user)}
                disabled={loading}
                className="px-3 py-1.5 rounded border border-[#4a453d] bg-[#24221f] hover:bg-[#2f2c28] font-mono text-[10px] font-bold tracking-[0.12em] text-[#f0e6d2] cursor-pointer disabled:opacity-50"
              >
                {loading ? 'SYNCING…' : '↻ REFRESH'}
              </button>
            )}
            {user && (
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="px-3 py-1.5 rounded border border-[#4a453d] bg-[#24221f] hover:bg-[#2f2c28] font-mono text-[10px] font-bold tracking-[0.12em] text-[#c7bfb0] cursor-pointer"
              >
                SIGN OUT
              </button>
            )}
            <button
              type="button"
              onClick={onExit}
              className="px-3.5 py-1.5 rounded border border-[#8e4219] bg-[#c7561e] hover:bg-[#da6226] font-mono text-[10px] font-bold tracking-[0.12em] text-[#fff6eb] cursor-pointer"
            >
              ◀ BACK TO READER
            </button>
          </div>
        </header>

        {/* Auth Gate: Owner Sign-In Required */}
        {!authReady ? (
          <div className="py-16 text-center font-mono text-[12px] tracking-[0.18em] text-[#9e9687]">
            INITIALIZING TELEMETRY RECEIVER…
          </div>
        ) : !user ? (
          <div className="my-8 max-w-md mx-auto w-full rounded-xl border border-[#3a3630] bg-[#1b1a18] p-6 sm:p-8 flex flex-col items-center text-center gap-4 shadow-xl">
            <div className="w-12 h-12 rounded-full border border-[#5a4932] bg-[#261f16] flex items-center justify-center font-mono text-lg text-[#f59e38]">
              ◈
            </div>
            <div>
              <h2 className="m-0 font-mono text-[14px] font-bold tracking-[0.16em] text-[#f5eee0]">
                OWNER ACCESS LOCKED
              </h2>
              <p className="m-0 mt-2 font-mono text-[11px] leading-relaxed text-[#a69e8f]">
                Sign in with your authorized owner Google account to inspect live readers, hardware
                metrics, and usage leaderboards.
              </p>
            </div>
            <button
              id="owner-google-signin"
              type="button"
              onClick={handleSignIn}
              className="w-full py-3 px-4 rounded-lg border border-[#d67d34] bg-[#c7561e] hover:bg-[#d96226] font-mono text-[12px] font-bold tracking-[0.14em] text-[#fff8ef] cursor-pointer shadow-md"
            >
              SIGN IN WITH GOOGLE
            </button>
            {authError && (
              <div
                role="alert"
                className="w-full p-2.5 rounded border border-[#7a332d] bg-[#2a1412] font-mono text-[10px] text-[#f5a29b]"
              >
                {authError}
              </div>
            )}
            {showOpenBrowserFallback && standaloneUrl && (
              <a
                href={standaloneUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-[11px] underline text-[#f5b459]"
              >
                Open in Browser to Sign In ↗
              </a>
            )}
          </div>
        ) : !isOwner ? (
          <div className="my-8 max-w-md mx-auto w-full rounded-xl border border-[#6e2f2a] bg-[#241312] p-6 text-center flex flex-col items-center gap-3">
            <div className="font-mono text-[13px] font-bold tracking-[0.16em] text-[#ff9b93]">
              ACCESS DENIED // OWNER ONLY
            </div>
            <p className="m-0 font-mono text-[11px] text-[#d5b2af] leading-relaxed">
              Signed in as <strong>{user.email}</strong>. This telemetry console is restricted to
              the FOLIO-01 owner account.
            </p>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="px-4 py-2 rounded border border-[#7a423d] bg-[#361b18] font-mono text-[11px] font-bold tracking-[0.12em] text-[#ffe1de] cursor-pointer"
            >
              SWITCH ACCOUNT
            </button>
          </div>
        ) : (
          <>
            {fetchError && (
              <div
                role="alert"
                className="p-3 rounded-lg border border-[#7c352d] bg-[#2b1412] font-mono text-[11px] text-[#ffb0a8]"
              >
                TELEMETRY NOTICE: {fetchError}
              </div>
            )}

            {/* 1. HERO LIVE METRICS STRIP */}
            <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="rounded-lg border border-[#2f5237] bg-[#131f16] p-3.5 flex flex-col justify-between">
                <div className="flex items-center justify-between font-mono text-[9px] tracking-[0.14em] text-[#7be08e]">
                  <span>ONLINE NOW</span>
                  <span className="w-2 h-2 rounded-full bg-[#7cff92] animate-pulse" />
                </div>
                <div className="font-mono text-2xl sm:text-3xl font-bold text-[#a4ffb3] mt-1">
                  {(stats?.liveCount ?? 0).toLocaleString()}
                </div>
                <div className="font-mono text-[9px] text-[#6aa375] mt-1">Active in last 3m</div>
              </div>

              <div className="rounded-lg border border-[#3a3630] bg-[#1b1a17] p-3.5">
                <div className="font-mono text-[9px] tracking-[0.14em] text-[#9b9384]">
                  UNIQUE READERS
                </div>
                <div className="font-mono text-2xl sm:text-3xl font-bold text-[#f4ede0] mt-1">
                  {(s?.totalUniqueReaders ?? 0).toLocaleString()}
                </div>
                <div className="font-mono text-[9px] text-[#837c6f] mt-1">
                  {stats?.returningRate ?? 0}% returning
                </div>
              </div>

              <div className="rounded-lg border border-[#3a3630] bg-[#1b1a17] p-3.5">
                <div className="font-mono text-[9px] tracking-[0.14em] text-[#9b9384]">
                  TOTAL SESSIONS
                </div>
                <div className="font-mono text-2xl sm:text-3xl font-bold text-[#f4ede0] mt-1">
                  {(s?.totalSessions ?? 0).toLocaleString()}
                </div>
                <div className="font-mono text-[9px] text-[#837c6f] mt-1">
                  {stats?.pwaInstallRate ?? 0}% installed PWA
                </div>
              </div>

              <div className="rounded-lg border border-[#3a3630] bg-[#1b1a17] p-3.5">
                <div className="font-mono text-[9px] tracking-[0.14em] text-[#9b9384]">
                  PAGES TURNED
                </div>
                <div className="font-mono text-2xl sm:text-3xl font-bold text-[#ffb85c] mt-1">
                  {(s?.totalPagesTurned ?? 0).toLocaleString()}
                </div>
                <div className="font-mono text-[9px] text-[#837c6f] mt-1">
                  ~{estWordsRead.toLocaleString()} words
                </div>
              </div>

              <div className="rounded-lg border border-[#3a3630] bg-[#1b1a17] p-3.5">
                <div className="font-mono text-[9px] tracking-[0.14em] text-[#9b9384]">
                  TIME READING
                </div>
                <div className="font-mono text-2xl sm:text-3xl font-bold text-[#f4ede0] mt-1">
                  {formatDuration(s?.totalReadingSeconds ?? 0)}
                </div>
                <div className="font-mono text-[9px] text-[#837c6f] mt-1">
                  Radio: {formatDuration(s?.totalRadioSeconds ?? 0)}
                </div>
              </div>

              <div className="rounded-lg border border-[#3a3630] bg-[#1b1a17] p-3.5">
                <div className="font-mono text-[9px] tracking-[0.14em] text-[#9b9384]">
                  BOOKS SAVED
                </div>
                <div className="font-mono text-2xl sm:text-3xl font-bold text-[#f4ede0] mt-1">
                  {(
                    (s?.totalGutenbergDownloads ?? 0) + (s?.totalEpubImports ?? 0)
                  ).toLocaleString()}
                </div>
                <div className="font-mono text-[9px] text-[#837c6f] mt-1">
                  {s?.totalGutenbergStreams ?? 0} streamed · {s?.totalEpubImports ?? 0} EPUB
                </div>
              </div>
            </section>

            {/* 2. UNIQUE & FUN HARDWARE TELEMETRY CARDS */}
            <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Knurled Roller Odometer */}
              <div className="rounded-lg border border-[#4c3c27] bg-gradient-to-b from-[#231d15] to-[#191612] p-4 flex flex-col gap-1.5">
                <div className="font-mono text-[9px] font-bold tracking-[0.16em] text-[#e0aa5c]">
                  ⚙ KNURLED ROLLER DISTANCE
                </div>
                <div className="font-mono text-2xl font-bold text-[#fff0d4]">
                  {rollerMeters.toFixed(1)} m{' '}
                  <span className="text-[12px] font-normal text-[#bfa47a]">
                    ({rollerFeet.toFixed(0)} ft)
                  </span>
                </div>
                <div className="font-mono text-[10px] text-[#a5957d] leading-snug">
                  {(s?.totalRollerTicks ?? 0).toLocaleString()} brass detent ticks spun —{' '}
                  <strong>{footballFields.toFixed(2)}</strong> football fields of drum travel.
                </div>
              </div>

              {/* Mechanical Foley & Calories */}
              <div className="rounded-lg border border-[#3f3730] bg-[#1c1a17] p-4 flex flex-col gap-1.5">
                <div className="font-mono text-[9px] font-bold tracking-[0.16em] text-[#e08c54]">
                  ⌨ HARDWARE FOLEY COUNTER
                </div>
                <div className="font-mono text-2xl font-bold text-[#f6ede0]">
                  {(s?.totalButtonClacks ?? 0).toLocaleString()}{' '}
                  <span className="text-[11px] font-normal text-[#9e9487]">clacks</span>
                </div>
                <div className="font-mono text-[10px] text-[#9e9689] leading-snug">
                  LIB: {s?.totalLibPresses ?? 0} · SYS: {s?.totalSysPresses ?? 0} · MARK:{' '}
                  {s?.totalMarkPresses ?? 0} · ~{clackCalories.toFixed(2)} kcal burned tapping keys!
                </div>
              </div>

              {/* Literary Equivalents & Bookmarks */}
              <div className="rounded-lg border border-[#3f3730] bg-[#1c1a17] p-4 flex flex-col gap-1.5">
                <div className="font-mono text-[9px] font-bold tracking-[0.16em] text-[#9cc6e6]">
                  📖 LITERARY EQUIVALENT
                </div>
                <div className="font-mono text-2xl font-bold text-[#eef5fb]">
                  {paperbackEquiv.toFixed(2)}{' '}
                  <span className="text-[11px] font-normal text-[#96abbd]">novels</span>
                </div>
                <div className="font-mono text-[10px] text-[#94a2ae] leading-snug">
                  {s?.totalBookmarksDropped ?? 0} ribbon marks dropped · {s?.totalSearches ?? 0}{' '}
                  catalog searches · {s?.totalCrtBootFlashes ?? 0} CRT monitor ignitions.
                </div>
              </div>

              {/* Community Archetype & Gyro Glare */}
              <div className="rounded-lg border border-[#3f3730] bg-[#1c1a17] p-4 flex flex-col gap-1.5">
                <div className="font-mono text-[9px] font-bold tracking-[0.16em] text-[#8ee39d]">
                  ☾ READER ARCHETYPE
                </div>
                <div className="font-mono text-lg font-bold text-[#e6ffe9] leading-tight mt-0.5">
                  {archetype.title}
                </div>
                <div className="font-mono text-[10px] text-[#8fa894] leading-snug">
                  {archetype.subtitle}. Gyro Glass Glare enabled on{' '}
                  <strong>{stats?.gyroAdoptionRate ?? 0}%</strong> of units.
                </div>
              </div>
            </section>

            {/* 3. WHO'S USING FOLIO-01 (LIVE & RECENT READERS TABLE) */}
            <section className="rounded-lg border border-[#383631] bg-[#1a1917] p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2d2b27] pb-2.5">
                <div>
                  <h2 className="m-0 font-mono text-[12px] font-bold tracking-[0.16em] text-[#f3ece0]">
                    WHO&apos;S USING FOLIO-01 ({filteredReaders.length} UNITS)
                  </h2>
                  <p className="m-0 font-mono text-[9.5px] text-[#8d877a] mt-0.5">
                    Live presence, device class, current book, and exact shell / LCD / font / radio
                    rig
                  </p>
                </div>
                <div className="flex items-center gap-1.5 font-mono text-[9.5px]">
                  {(
                    [
                      ['all', `ALL (${stats?.readers.length ?? 0})`],
                      ['live', `LIVE (${stats?.liveCount ?? 0})`],
                      [
                        'pwa',
                        `PWA (${(stats?.readers || []).filter((r) => r.pwaInstalled).length})`,
                      ],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setReaderFilter(key)}
                      className={`px-2.5 py-1 rounded border cursor-pointer ${
                        readerFilter === key
                          ? 'border-[#d67d34] bg-[#c7561e] text-[#fff8ee] font-bold'
                          : 'border-[#3a3630] bg-[#22201d] text-[#a79f90]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredReaders.length === 0 ? (
                <div className="py-8 text-center font-mono text-[11px] text-[#7e786c]">
                  NO READER UNITS MATCH THIS FILTER YET
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse font-mono text-[10.5px]">
                    <thead>
                      <tr className="border-b border-[#2f2d29] text-[9px] tracking-[0.12em] text-[#8c8578]">
                        <th className="py-2 pr-3">UNIT</th>
                        <th className="py-2 pr-3">STATUS</th>
                        <th className="py-2 pr-3">DEVICE</th>
                        <th className="py-2 pr-3">READING NOW</th>
                        <th className="py-2 pr-3">HARDWARE RIG</th>
                        <th className="py-2 pr-3">RADIO</th>
                        <th className="py-2 pr-3 text-right">PAGES</th>
                        <th className="py-2 text-right">TIME</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredReaders.map((r) => (
                        <tr
                          key={r.visitorId}
                          className="border-b border-[#252320] hover:bg-[#22201d] transition-colors"
                        >
                          <td className="py-2 pr-3 whitespace-nowrap font-bold text-[#f2eadb]">
                            {r.callsign}
                            <div className="text-[8.5px] font-normal text-[#7f796d]">
                              {r.sessionsCount} sess · {r.timezone}
                            </div>
                          </td>
                          <td className="py-2 pr-3 whitespace-nowrap">
                            {r.isLive ? (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#16311d] border border-[#2f6e3f] text-[#8cff9f] text-[9px] font-bold">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#7cff92]" />
                                LIVE
                              </span>
                            ) : (
                              <span className="text-[#968e80]">{formatRelative(r.lastSeenMs)}</span>
                            )}
                          </td>
                          <td className="py-2 pr-3 whitespace-nowrap text-[#dcd4c4]">
                            {r.deviceType}
                            {r.pwaInstalled && (
                              <span className="ml-1.5 px-1.5 py-0.2 rounded bg-[#2d261b] border border-[#614a29] text-[#f0b45a] text-[8px]">
                                PWA
                              </span>
                            )}
                            <div className="text-[8.5px] text-[#7f796d]">
                              {r.orientation === 'landscape-folio' ? 'Folio 2-Pg' : 'Portrait'} ·{' '}
                              {r.viewport}
                            </div>
                          </td>
                          <td className="py-2 pr-3 max-w-[180px] truncate text-[#efe7d8]">
                            {r.currentBook}
                            <div className="text-[8.5px] text-[#7f796d]">
                              {r.downloadsCount} saved · {r.bookmarksCount} marks
                            </div>
                          </td>
                          <td className="py-2 pr-3 whitespace-nowrap text-[#c9c1b2]">
                            {chassisName(r.currentChassis)} / {screenName(r.currentScreen)}
                            <div className="text-[8.5px] text-[#8e8678]">
                              Font: {fontName(r.currentFont)}
                              {r.gyroGlareOn ? ' · Gyro ON' : ''}
                            </div>
                          </td>
                          <td className="py-2 pr-3 whitespace-nowrap">
                            {r.radioPlaying ? (
                              <span className="text-[#ffb85c]">
                                ♪ {stationName(r.currentStation)}
                              </span>
                            ) : (
                              <span className="text-[#6f695f]">Off</span>
                            )}
                          </td>
                          <td className="py-2 pr-3 text-right font-bold text-[#ffb85c]">
                            {r.pagesTurned.toLocaleString()}
                          </td>
                          <td className="py-2 text-right whitespace-nowrap text-[#dcd4c4]">
                            {formatDuration(r.readingSeconds)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* 4. 24-HOUR NIGHT OWL CLOCK + 14-DAY TREND */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* 24-Hour Reading Clock */}
              <div className="rounded-lg border border-[#383631] bg-[#1a1917] p-4 flex flex-col gap-3">
                <div className="flex items-baseline justify-between border-b border-[#2d2b27] pb-2">
                  <h3 className="m-0 font-mono text-[11px] font-bold tracking-[0.16em] text-[#ece5d5]">
                    24-HOUR READING CLOCK (LOCAL TIME)
                  </h3>
                  <span className="font-mono text-[9px] text-[#8d877a]">NIGHT OWL VS EARLY BIRD</span>
                </div>
                <div className="h-32 flex items-end gap-1 pt-2">
                  {hourBars.map((b) => (
                    <div key={b.hour} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                      <div
                        className="w-full rounded-t-sm transition-all"
                        title={`${b.hour}:00 — ${b.count} events`}
                        style={{
                          height: `${Math.max(4, b.pct)}%`,
                          backgroundColor:
                            parseInt(b.hour, 10) >= 22 || parseInt(b.hour, 10) < 5
                              ? '#c97bf5'
                              : '#f59e38',
                          opacity: b.count > 0 ? 0.95 : 0.2,
                        }}
                      />
                      <span className="font-mono text-[7.5px] text-[#7c766b]">
                        {parseInt(b.hour, 10) % 3 === 0 ? b.hour : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* 14-Day Daily Activity Trend */}
              <div className="rounded-lg border border-[#383631] bg-[#1a1917] p-4 flex flex-col gap-3">
                <div className="flex items-baseline justify-between border-b border-[#2d2b27] pb-2">
                  <h3 className="m-0 font-mono text-[11px] font-bold tracking-[0.16em] text-[#ece5d5]">
                    14-DAY ACTIVITY PULSE
                  </h3>
                  <span className="font-mono text-[9px] text-[#8d877a]">PAGES &amp; SESSIONS / DAY</span>
                </div>
                {!stats?.daily || stats.daily.length === 0 ? (
                  <div className="h-32 flex items-center justify-center font-mono text-[10px] text-[#756f65]">
                    DAILY TREND WILL POPULATE AS READERS BROWSE
                  </div>
                ) : (
                  <div className="h-32 flex items-end gap-2 pt-2">
                    {(() => {
                      const maxVal = Math.max(
                        1,
                        ...stats.daily.map((d) => Math.max(d.pagesTurned, d.sessions))
                      );
                      return stats.daily.map((d) => {
                        const hPct = Math.round(
                          (Math.max(d.pagesTurned, d.sessions) / maxVal) * 100
                        );
                        return (
                          <div
                            key={d.dateKey}
                            className="flex-1 flex flex-col items-center gap-1 h-full justify-end"
                            title={`${d.dateKey}: ${d.sessions} sessions, ${d.pagesTurned} pages, ${d.downloads} downloads`}
                          >
                            <span className="font-mono text-[8px] text-[#9b9384]">
                              {d.pagesTurned || d.sessions}
                            </span>
                            <div
                              className="w-full rounded-t-sm bg-[#72d988]"
                              style={{ height: `${Math.max(8, hPct)}%` }}
                            />
                            <span className="font-mono text-[8px] text-[#857e72]">
                              {d.dateKey.slice(5)}
                            </span>
                          </div>
                        );
                      });
                    })()}
                  </div>
                )}
              </div>
            </section>

            {/* 5. HARDWARE, FONT, RADIO & BOOK LEADERBOARDS */}
            <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <BarList
                title="TOP BOOKS READ"
                subtitle="BY PAGES & OPENS"
                items={topEntries(s?.bookReads || {}, undefined, 8)}
                accent="#f59e38"
              />
              <BarList
                title="MOST DOWNLOADED"
                subtitle="OFFLINE LIBRARY"
                items={topEntries(s?.bookDownloads || {}, undefined, 8)}
                accent="#72d988"
              />
              <BarList
                title="READING RADIO CHARTS"
                subtitle="10 PROCEDURAL STATIONS"
                items={topEntries(s?.stationCounts || {}, stationName, 10)}
                accent="#69b8f5"
              />
              <BarList
                title="FAVORITE FONTS"
                subtitle="15 TYPEFACES"
                items={topEntries(s?.fontCounts || {}, fontName, 10)}
                accent="#e5a95c"
              />
              <BarList
                title="FAVORITE CHASSIS SHELLS"
                subtitle="7 PHYSICAL FINISHES"
                items={topEntries(s?.chassisCounts || {}, chassisName, 7)}
                accent="#c97a49"
              />
              <BarList
                title="FAVORITE LCD STOCKS"
                subtitle="9 DISPLAY PALETTES"
                items={topEntries(s?.screenCounts || {}, screenName, 9)}
                accent="#a5c762"
              />
              <BarList
                title="DEVICES & PLATFORMS"
                subtitle="READER HARDWARE"
                items={topEntries(s?.deviceCounts || {}, undefined, 7)}
                accent="#c096f0"
              />
              <BarList
                title="LAYOUT ORIENTATION"
                subtitle="PORTRAIT VS FOLIO SPREAD"
                items={topEntries(
                  s?.orientationCounts || {},
                  (k) => (k === 'landscape-folio' ? 'Two-Page Folio Landscape' : 'Handheld Portrait'),
                  4
                )}
                accent="#64d2c3"
              />
            </section>

            <footer className="pt-2 pb-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#2d2b27] font-mono text-[9.5px] text-[#7c766b]">
              <span>SIGNED IN AS {user.email}</span>
              <span>
                LAST SYNCED:{' '}
                {stats?.generatedAt ? new Date(stats.generatedAt).toLocaleTimeString() : '—'}
              </span>
            </footer>
          </>
        )}
      </div>
    </div>
  );
};
