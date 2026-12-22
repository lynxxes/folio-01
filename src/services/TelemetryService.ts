import { ChassisThemeId, MusicPreset, ReadingFontId, ScreenThemeId } from '../types/folio';

const VISITOR_ID_KEY = 'folio01_visitor_id_v1';

// Live Cloud Run telemetry backend (GitHub Pages sends batched telemetry here; same-origin on Cloud Run)
const envStatsUrl = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_STATS_API_URL;
const DEFAULT_CLOUD_API_BASE = envStatsUrl || 'https://folio-01-stats-590617742247.us-west2.run.app';

export function getStatsApiBase(): string {
  if (typeof window === 'undefined') return DEFAULT_CLOUD_API_BASE;
  const host = window.location.hostname;
  if (host.endsWith('.run.app') || host.endsWith('.cloud.run') || host === 'localhost') {
    // When running directly on Cloud Run (or local Express server), use same origin
    if (window.location.port === '8080' || host.endsWith('.run.app') || host.endsWith('.cloud.run')) {
      return '';
    }
  }
  return DEFAULT_CLOUD_API_BASE.replace(/\/$/, '');
}

export function getStatsDashboardUrl(): string {
  const base = getStatsApiBase();
  if (base) return `${base}/?stats=1`;
  if (typeof window !== 'undefined') {
    const u = new URL(window.location.href);
    u.searchParams.set('stats', '1');
    return u.toString();
  }
  return '/?stats=1';
}

function getOrCreateVisitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,48}$/.test(existing)) return existing;
    const rand =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    const id = `f01_${rand}`;
    localStorage.setItem(VISITOR_ID_KEY, id);
    return id;
  } catch {
    return `f01_${Date.now().toString(36)}`;
  }
}

function detectDeviceType(): string {
  if (typeof navigator === 'undefined') return 'Other';
  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua) || (platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android';
  if (/Mac/i.test(ua)) return 'Mac';
  if (/Win/i.test(ua)) return 'Windows';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Other';
}

function detectPwaInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  const standaloneMedia = window.matchMedia?.('(display-mode: standalone)')?.matches;
  const iosStandalone = Boolean(
    (window.navigator as unknown as { standalone?: boolean }).standalone
  );
  return Boolean(standaloneMedia || iosStandalone);
}

interface TelemetryState {
  chassis: ChassisThemeId;
  screen: ScreenThemeId;
  font: ReadingFontId;
  station: MusicPreset;
  radioPlaying: boolean;
  gyroGlareOn: boolean;
  isLandscapeFolio: boolean;
  isSleeping: boolean;
  currentBook: string;
}

class FolioTelemetryService {
  private visitorId = getOrCreateVisitorId();
  private started = false;
  private flushTimer: number | null = null;
  private tickTimer: number | null = null;

  // Pending batched deltas (flushed every ~45s and on page exit)
  private pending = {
    pagesTurned: 0,
    readingSeconds: 0,
    radioSeconds: 0,
    rollerTicks: 0,
    buttonClacks: 0,
    libPresses: 0,
    sysPresses: 0,
    markPresses: 0,
    bookmarksDropped: 0,
    gutenbergDownloads: 0,
    gutenbergStreams: 0,
    epubImports: 0,
    crtBootFlashes: 0,
    searches: 0,
    gyroGlareToggles: 0,
    setupChanged: false,
    stationChanged: false,
    downloadedBook: '',
  };

  private state: TelemetryState = {
    chassis: 'stone-cream',
    screen: 'eink-paper',
    font: 'crimson-pro',
    station: 'lofi-study',
    radioPlaying: false,
    gyroGlareOn: false,
    isLandscapeFolio: false,
    isSleeping: false,
    currentBook: 'Moby-Dick',
  };

  public start(initialState: TelemetryState): void {
    this.state = { ...initialState };
    if (this.started || typeof window === 'undefined') return;
    this.started = true;

    // Immediately register live session start so Owner Dashboard sees reader online right away
    this.flush(true, false);

    // Count active reading & radio listening seconds when screen is awake and tab visible
    this.tickTimer = window.setInterval(() => {
      if (document.hidden || this.state.isSleeping) return;
      this.pending.readingSeconds += 1;
      if (this.state.radioPlaying) {
        this.pending.radioSeconds += 1;
      }
    }, 1000);

    // Periodic batched flush every 45s (~1 Firestore write/min per active reader)
    this.flushTimer = window.setInterval(() => {
      if (!document.hidden) {
        this.flush(false, false);
      }
    }, 45_000);

    const onLeave = () => {
      this.flush(false, true);
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) onLeave();
    });
    window.addEventListener('pagehide', onLeave);
  }

  public syncState(partial: Partial<TelemetryState>): void {
    const prev = this.state;
    const next = { ...prev, ...partial };
    if (
      next.chassis !== prev.chassis ||
      next.screen !== prev.screen ||
      next.font !== prev.font
    ) {
      this.pending.setupChanged = true;
    }
    if (next.station !== prev.station) {
      this.pending.stationChanged = true;
    }
    if (next.gyroGlareOn && !prev.gyroGlareOn) {
      this.pending.gyroGlareToggles += 1;
    }
    this.state = next;
  }

  public trackPageTurn(count = 1, bookTitle?: string): void {
    this.pending.pagesTurned += Math.max(1, count);
    if (bookTitle) this.state.currentBook = bookTitle;
  }

  public trackRollerTicks(ticks = 1): void {
    this.pending.rollerTicks += Math.max(1, Math.abs(ticks));
  }

  public trackButton(kind: 'lib' | 'sys' | 'mark' | 'paddle' | 'key'): void {
    this.pending.buttonClacks += 1;
    if (kind === 'lib') this.pending.libPresses += 1;
    else if (kind === 'sys') this.pending.sysPresses += 1;
    else if (kind === 'mark') this.pending.markPresses += 1;
  }

  public trackBookmarkDropped(): void {
    this.pending.bookmarksDropped += 1;
  }

  public trackBookAction(kind: 'download' | 'stream' | 'epub', bookTitle: string): void {
    if (kind === 'download') {
      this.pending.gutenbergDownloads += 1;
      this.pending.downloadedBook = bookTitle;
    } else if (kind === 'stream') {
      this.pending.gutenbergStreams += 1;
    } else if (kind === 'epub') {
      this.pending.epubImports += 1;
    }
    this.state.currentBook = bookTitle;
  }

  public trackBootFlash(): void {
    this.pending.crtBootFlashes += 1;
  }

  public trackSearch(): void {
    this.pending.searches += 1;
  }

  public flush(sessionStart = false, useBeacon = false): void {
    if (typeof window === 'undefined') return;
    const apiBase = getStatsApiBase();
    // Skip if running on local Vite preview without a configured API endpoint
    if (
      !apiBase &&
      window.location.hostname === 'localhost' &&
      window.location.port !== '8080'
    ) {
      return;
    }
    if (!apiBase && window.location.hostname === 'lynxxes.github.io') {
      return;
    }

    const endpoint = `${apiBase}/api/telemetry`;
    const p = this.pending;
    const hasActivity =
      sessionStart ||
      p.pagesTurned > 0 ||
      p.readingSeconds > 0 ||
      p.radioSeconds > 0 ||
      p.rollerTicks > 0 ||
      p.buttonClacks > 0 ||
      p.gutenbergDownloads > 0 ||
      p.gutenbergStreams > 0 ||
      p.epubImports > 0 ||
      p.crtBootFlashes > 0 ||
      p.searches > 0 ||
      p.setupChanged ||
      p.stationChanged;

    if (!hasActivity) return;

    const payload = {
      visitorId: this.visitorId,
      sessionStart,
      pagesTurned: p.pagesTurned,
      readingSeconds: p.readingSeconds,
      radioSeconds: p.radioSeconds,
      rollerTicks: p.rollerTicks,
      buttonClacks: p.buttonClacks,
      libPresses: p.libPresses,
      sysPresses: p.sysPresses,
      markPresses: p.markPresses,
      bookmarksDropped: p.bookmarksDropped,
      gutenbergDownloads: p.gutenbergDownloads,
      gutenbergStreams: p.gutenbergStreams,
      epubImports: p.epubImports,
      crtBootFlashes: p.crtBootFlashes,
      searches: p.searches,
      gyroGlareToggles: p.gyroGlareToggles,
      setupChanged: p.setupChanged,
      stationChanged: p.stationChanged,
      downloadedBook: p.downloadedBook,
      chassis: this.state.chassis,
      screen: this.state.screen,
      font: this.state.font,
      station: this.state.station,
      radioPlaying: this.state.radioPlaying,
      gyroGlareOn: this.state.gyroGlareOn,
      currentBook: this.state.currentBook,
      deviceType: detectDeviceType(),
      orientation: this.state.isLandscapeFolio ? 'landscape-folio' : 'portrait',
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      pwaInstalled: detectPwaInstalled(),
      localHour: new Date().getHours(),
      sourceOrigin: window.location.origin,
    };

    // Reset pending counters immediately so duplicate flushes don't double count
    this.pending = {
      pagesTurned: 0,
      readingSeconds: 0,
      radioSeconds: 0,
      rollerTicks: 0,
      buttonClacks: 0,
      libPresses: 0,
      sysPresses: 0,
      markPresses: 0,
      bookmarksDropped: 0,
      gutenbergDownloads: 0,
      gutenbergStreams: 0,
      epubImports: 0,
      crtBootFlashes: 0,
      searches: 0,
      gyroGlareToggles: 0,
      setupChanged: false,
      stationChanged: false,
      downloadedBook: '',
    };

    const body = JSON.stringify(payload);

    if (useBeacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      try {
        navigator.sendBeacon(endpoint, new Blob([body], { type: 'text/plain' }));
        return;
      } catch {
        // fall through to fetch
      }
    }

    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {
      // Telemetry failures are strictly silent and never disrupt reading
    });
  }

  public stop(): void {
    if (this.flushTimer !== null) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.tickTimer !== null) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }
}

export const telemetryService = new FolioTelemetryService();
