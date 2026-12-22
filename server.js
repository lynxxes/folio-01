import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { initializeApp as initializeAdminApp, getApps } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { getFirestore as getAdminFirestore, FieldValue } from 'firebase-admin/firestore';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.join(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));

const OWNER_EMAIL = 'colinswags@gmail.com';
const DATABASE_ID = firebaseConfig.firestoreDatabaseId || 'folio-01-stats-db';

if (getApps().length === 0) {
  initializeAdminApp({
    projectId: firebaseConfig.projectId,
  });
}

const adminAuth = getAdminAuth();
const db = getAdminFirestore(DATABASE_ID);

// Allowlisted enums for strict payload sanitization
const VALID_CHASSIS = new Set([
  'stone-cream',
  'anvil-black',
  'olive-field',
  'graphite-slate',
  'atomic-translucent',
  'brushed-brass',
  'braun-ivory',
]);

const VALID_SCREENS = new Set([
  'eink-paper',
  'aged-vellum',
  'amber-phosphor',
  'green-phosphor',
  'dmg-olive',
  'night-obsidian',
  'warm-parchment',
  'slate-blue',
  'crimson-night',
]);

const VALID_FONTS = new Set([
  'crimson-pro',
  'vt323',
  'special-elite',
  'eb-garamond',
  'ibm-plex-mono',
  'silkscreen',
  'lora',
  'share-tech-mono',
  'space-grotesk',
  'jetbrains-mono',
  'pixelify-sans',
  'courier-prime',
  'libre-baskerville',
  'dotgothic16',
  'bitter',
]);

const VALID_STATIONS = new Set([
  'lofi-study',
  'chiptune-8bit',
  'rain-vinyl',
  'warm-drone',
  'synthwave-84',
  'music-box',
  'bossa-cafe',
  'cyber-terminal',
  'zen-koto',
  'deep-space',
]);

const VALID_DEVICES = new Set(['iPhone', 'iPad', 'Android', 'Mac', 'Windows', 'Linux', 'Other']);

// Lightweight per-visitor in-memory rate limiter (max 1 write per 5s per visitorId)
const lastFlushByVisitor = new Map();
function allowVisitorFlush(visitorId) {
  const now = Date.now();
  const prev = lastFlushByVisitor.get(visitorId) || 0;
  if (now - prev < 4500) return false;
  lastFlushByVisitor.set(visitorId, now);
  if (lastFlushByVisitor.size > 5000) {
    const oldest = lastFlushByVisitor.keys().next().value;
    if (oldest) lastFlushByVisitor.delete(oldest);
  }
  return true;
}

function clampInt(val, max) {
  const n = Math.floor(Number(val) || 0);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(max, n);
}

function sanitizeKey(str, maxLen = 64) {
  return String(str || '')
    .trim()
    .replace(/[.$/[\]#*]/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, maxLen);
}

function makeCallsign(visitorId) {
  const cleaned = visitorId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const suffix = cleaned.slice(-4).padStart(4, '0');
  return `UNIT-${suffix}`;
}

function getDateKey(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const app = express();
app.set('trust proxy', true);

app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      if (
        origin === 'https://lynxxes.github.io' ||
        origin.startsWith('http://localhost') ||
        origin.startsWith('http://127.0.0.1') ||
        origin.endsWith('.run.app') ||
        origin.endsWith('.cloud.run')
      ) {
        return cb(null, true);
      }
      return cb(null, false);
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

app.use(express.json({ limit: '16kb' }));
// Also accept text/plain from navigator.sendBeacon
app.use(express.text({ type: 'text/plain', limit: '16kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'folio-01-stats', database: DATABASE_ID });
});

/**
 * POST /api/telemetry
 * Public batched telemetry ingestion endpoint called from GitHub Pages & Cloud Run clients.
 * Validates & bounds all deltas server-side before writing to Firestore via Admin SDK.
 */
app.post('/api/telemetry', async (req, res) => {
  try {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        return res.status(400).json({ error: 'Invalid JSON payload' });
      }
    }
    if (!body || typeof body !== 'object') {
      return res.status(400).json({ error: 'Missing telemetry body' });
    }

    const visitorId = String(body.visitorId || '').trim();
    if (!/^[a-zA-Z0-9_-]{8,48}$/.test(visitorId)) {
      return res.status(400).json({ error: 'Invalid visitorId' });
    }

    const isSessionStart = Boolean(body.sessionStart);
    if (!isSessionStart && !allowVisitorFlush(visitorId)) {
      return res.status(202).json({ ok: true, throttled: true });
    }

    const pagesTurned = clampInt(body.pagesTurned, 400);
    const readingSeconds = clampInt(body.readingSeconds, 300);
    const radioSeconds = clampInt(body.radioSeconds, 300);
    const rollerTicks = clampInt(body.rollerTicks, 1500);
    const buttonClacks = clampInt(body.buttonClacks, 800);
    const libPresses = clampInt(body.libPresses, 150);
    const sysPresses = clampInt(body.sysPresses, 150);
    const markPresses = clampInt(body.markPresses, 150);
    const bookmarksDropped = clampInt(body.bookmarksDropped, 80);
    const gutenbergDownloads = clampInt(body.gutenbergDownloads, 30);
    const gutenbergStreams = clampInt(body.gutenbergStreams, 30);
    const epubImports = clampInt(body.epubImports, 20);
    const crtBootFlashes = clampInt(body.crtBootFlashes, 30);
    const searches = clampInt(body.searches, 100);
    const gyroGlareToggles = clampInt(body.gyroGlareToggles, 30);

    const chassis = VALID_CHASSIS.has(body.chassis) ? body.chassis : 'stone-cream';
    const screen = VALID_SCREENS.has(body.screen) ? body.screen : 'eink-paper';
    const font = VALID_FONTS.has(body.font) ? body.font : 'crimson-pro';
    const station = VALID_STATIONS.has(body.station) ? body.station : 'lofi-study';
    const deviceType = VALID_DEVICES.has(body.deviceType) ? body.deviceType : 'Other';
    const orientation = body.orientation === 'landscape-folio' ? 'landscape-folio' : 'portrait';
    const viewport = sanitizeKey(body.viewport, 20) || 'unknown';
    const timezone = sanitizeKey(body.timezone, 56) || 'UTC';
    const pwaInstalled = Boolean(body.pwaInstalled);
    const radioPlaying = Boolean(body.radioPlaying);
    const gyroGlareOn = Boolean(body.gyroGlareOn);
    const currentBook = sanitizeKey(body.currentBook, 90) || 'Moby-Dick';
    const downloadedBook = sanitizeKey(body.downloadedBook, 90);
    const sourceOrigin = sanitizeKey(req.headers.origin || body.sourceOrigin || 'direct', 100);
    const localHourNum = Math.floor(Number(body.localHour));
    const localHourKey =
      Number.isFinite(localHourNum) && localHourNum >= 0 && localHourNum <= 23
        ? String(localHourNum).padStart(2, '0')
        : null;

    const readerRef = db.collection('telemetry_readers').doc(visitorId);
    const globalRef = db.collection('telemetry_global').doc('summary');
    const dateKey = getDateKey();
    const dailyRef = db.collection('telemetry_daily').doc(dateKey);

    const nowTs = FieldValue.serverTimestamp();
    const readerSnap = await readerRef.get();
    const isNewReader = !readerSnap.exists;

    const batch = db.batch();

    // 1. Update per-unit reader record
    const readerUpdate = {
      visitorId,
      callsign: makeCallsign(visitorId),
      deviceType,
      orientation,
      viewport,
      timezone,
      pwaInstalled,
      currentBook,
      currentChassis: chassis,
      currentScreen: screen,
      currentFont: font,
      currentStation: station,
      radioPlaying,
      gyroGlareOn,
      sourceOrigin,
      lastSeenAt: nowTs,
      sessionsCount: FieldValue.increment(isSessionStart ? 1 : 0),
      pagesTurned: FieldValue.increment(pagesTurned),
      readingSeconds: FieldValue.increment(readingSeconds),
      radioSeconds: FieldValue.increment(radioSeconds),
      rollerTicks: FieldValue.increment(rollerTicks),
      buttonClacks: FieldValue.increment(buttonClacks),
      downloadsCount: FieldValue.increment(gutenbergDownloads + epubImports),
      bookmarksCount: FieldValue.increment(bookmarksDropped),
    };
    if (isNewReader) {
      readerUpdate.firstSeenAt = nowTs;
    }
    batch.set(readerRef, readerUpdate, { merge: true });

    // 2. Update global summary rollups (using nested map merge)
    const globalUpdate = {
      totalSessions: FieldValue.increment(isSessionStart ? 1 : 0),
      totalUniqueReaders: FieldValue.increment(isNewReader ? 1 : 0),
      totalPagesTurned: FieldValue.increment(pagesTurned),
      totalReadingSeconds: FieldValue.increment(readingSeconds),
      totalRadioSeconds: FieldValue.increment(radioSeconds),
      totalRollerTicks: FieldValue.increment(rollerTicks),
      totalButtonClacks: FieldValue.increment(buttonClacks),
      totalLibPresses: FieldValue.increment(libPresses),
      totalSysPresses: FieldValue.increment(sysPresses),
      totalMarkPresses: FieldValue.increment(markPresses),
      totalBookmarksDropped: FieldValue.increment(bookmarksDropped),
      totalGutenbergDownloads: FieldValue.increment(gutenbergDownloads),
      totalGutenbergStreams: FieldValue.increment(gutenbergStreams),
      totalEpubImports: FieldValue.increment(epubImports),
      totalCrtBootFlashes: FieldValue.increment(crtBootFlashes),
      totalSearches: FieldValue.increment(searches),
      totalGyroGlareToggles: FieldValue.increment(gyroGlareToggles),
      updatedAt: nowTs,
    };

    if (isSessionStart || body.setupChanged) {
      globalUpdate.chassisCounts = { [chassis]: FieldValue.increment(1) };
      globalUpdate.screenCounts = { [screen]: FieldValue.increment(1) };
      globalUpdate.fontCounts = { [font]: FieldValue.increment(1) };
    }
    if (radioPlaying && (isSessionStart || body.stationChanged || radioSeconds > 0)) {
      globalUpdate.stationCounts = {
        [station]: FieldValue.increment(Math.max(1, Math.round(radioSeconds / 15) || 1)),
      };
    }
    if (isSessionStart) {
      globalUpdate.deviceCounts = { [deviceType]: FieldValue.increment(1) };
      globalUpdate.orientationCounts = { [orientation]: FieldValue.increment(1) };
    }
    if (localHourKey && (isSessionStart || pagesTurned > 0 || readingSeconds >= 15)) {
      globalUpdate.hourOfDayCounts = {
        [localHourKey]: FieldValue.increment(Math.max(1, pagesTurned || 1)),
      };
    }
    if (currentBook && (isSessionStart || pagesTurned > 0)) {
      globalUpdate.bookReads = {
        [currentBook]: FieldValue.increment(Math.max(1, pagesTurned)),
      };
    }
    if (downloadedBook && gutenbergDownloads > 0) {
      globalUpdate.bookDownloads = {
        [downloadedBook]: FieldValue.increment(gutenbergDownloads),
      };
    }

    batch.set(globalRef, globalUpdate, { merge: true });

    // 3. Update daily trend bucket
    batch.set(
      dailyRef,
      {
        dateKey,
        sessions: FieldValue.increment(isSessionStart ? 1 : 0),
        pagesTurned: FieldValue.increment(pagesTurned),
        readingSeconds: FieldValue.increment(readingSeconds),
        radioSeconds: FieldValue.increment(radioSeconds),
        rollerTicks: FieldValue.increment(rollerTicks),
        buttonClacks: FieldValue.increment(buttonClacks),
        downloads: FieldValue.increment(gutenbergDownloads + epubImports),
        updatedAt: nowTs,
      },
      { merge: true }
    );

    await batch.commit();
    return res.json({ ok: true });
  } catch (err) {
    console.error('Telemetry ingestion error:', err);
    return res.status(500).json({ error: 'Telemetry write failed' });
  }
});

/**
 * GET /api/stats
 * Owner-only analytics dashboard endpoint.
 * Cryptographically verifies Firebase ID token via Admin SDK and checks exact owner email.
 */
app.get('/api/stats', async (req, res) => {
  try {
    const authHeader = String(req.headers.authorization || '');
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      return res.status(401).json({ error: 'Missing Authorization Bearer token' });
    }

    let decoded;
    try {
      decoded = await adminAuth.verifyIdToken(match[1]);
    } catch {
      return res.status(401).json({ error: 'Invalid or expired auth token' });
    }

    if (decoded.email !== OWNER_EMAIL || decoded.email_verified !== true) {
      return res.status(403).json({
        error: 'Access denied: owner account required',
        signedInEmail: decoded.email || null,
      });
    }

    const [globalSnap, readersSnap, dailySnap] = await Promise.all([
      db.collection('telemetry_global').doc('summary').get(),
      db.collection('telemetry_readers').orderBy('lastSeenAt', 'desc').limit(80).get(),
      db.collection('telemetry_daily').orderBy('dateKey', 'desc').limit(14).get(),
    ]);

    const summary = globalSnap.exists ? globalSnap.data() : {};
    const nowMs = Date.now();
    const LIVE_WINDOW_MS = 3 * 60 * 1000; // Active within last 3 minutes

    const readers = readersSnap.docs.map((doc) => {
      const d = doc.data();
      const lastSeenMs = d.lastSeenAt?.toMillis ? d.lastSeenAt.toMillis() : 0;
      const firstSeenMs = d.firstSeenAt?.toMillis ? d.firstSeenAt.toMillis() : 0;
      return {
        visitorId: d.visitorId || doc.id,
        callsign: d.callsign || makeCallsign(doc.id),
        deviceType: d.deviceType || 'Other',
        orientation: d.orientation || 'portrait',
        viewport: d.viewport || '',
        timezone: d.timezone || 'UTC',
        pwaInstalled: Boolean(d.pwaInstalled),
        sessionsCount: Number(d.sessionsCount || 0),
        pagesTurned: Number(d.pagesTurned || 0),
        readingSeconds: Number(d.readingSeconds || 0),
        radioSeconds: Number(d.radioSeconds || 0),
        rollerTicks: Number(d.rollerTicks || 0),
        buttonClacks: Number(d.buttonClacks || 0),
        downloadsCount: Number(d.downloadsCount || 0),
        bookmarksCount: Number(d.bookmarksCount || 0),
        currentBook: d.currentBook || 'Moby-Dick',
        currentChassis: d.currentChassis || 'stone-cream',
        currentScreen: d.currentScreen || 'eink-paper',
        currentFont: d.currentFont || 'crimson-pro',
        currentStation: d.currentStation || 'lofi-study',
        radioPlaying: Boolean(d.radioPlaying),
        gyroGlareOn: Boolean(d.gyroGlareOn),
        sourceOrigin: d.sourceOrigin || 'direct',
        firstSeenMs,
        lastSeenMs,
        isLive: nowMs - lastSeenMs <= LIVE_WINDOW_MS,
      };
    });

    const daily = dailySnap.docs
      .map((doc) => {
        const d = doc.data();
        return {
          dateKey: d.dateKey || doc.id,
          sessions: Number(d.sessions || 0),
          pagesTurned: Number(d.pagesTurned || 0),
          readingSeconds: Number(d.readingSeconds || 0),
          radioSeconds: Number(d.radioSeconds || 0),
          rollerTicks: Number(d.rollerTicks || 0),
          buttonClacks: Number(d.buttonClacks || 0),
          downloads: Number(d.downloads || 0),
        };
      })
      .reverse();

    const liveCount = readers.filter((r) => r.isLive).length;
    const pwaCount = readers.filter((r) => r.pwaInstalled).length;
    const returningCount = readers.filter((r) => r.sessionsCount >= 2).length;
    const gyroOnCount = readers.filter((r) => r.gyroGlareOn).length;

    return res.json({
      generatedAt: nowMs,
      ownerEmail: decoded.email,
      liveCount,
      pwaInstallRate: readers.length > 0 ? Math.round((pwaCount / readers.length) * 100) : 0,
      returningRate: readers.length > 0 ? Math.round((returningCount / readers.length) * 100) : 0,
      gyroAdoptionRate: readers.length > 0 ? Math.round((gyroOnCount / readers.length) * 100) : 0,
      summary: {
        totalSessions: Number(summary.totalSessions || 0),
        totalUniqueReaders: Number(summary.totalUniqueReaders || readers.length),
        totalPagesTurned: Number(summary.totalPagesTurned || 0),
        totalReadingSeconds: Number(summary.totalReadingSeconds || 0),
        totalRadioSeconds: Number(summary.totalRadioSeconds || 0),
        totalRollerTicks: Number(summary.totalRollerTicks || 0),
        totalButtonClacks: Number(summary.totalButtonClacks || 0),
        totalLibPresses: Number(summary.totalLibPresses || 0),
        totalSysPresses: Number(summary.totalSysPresses || 0),
        totalMarkPresses: Number(summary.totalMarkPresses || 0),
        totalBookmarksDropped: Number(summary.totalBookmarksDropped || 0),
        totalGutenbergDownloads: Number(summary.totalGutenbergDownloads || 0),
        totalGutenbergStreams: Number(summary.totalGutenbergStreams || 0),
        totalEpubImports: Number(summary.totalEpubImports || 0),
        totalCrtBootFlashes: Number(summary.totalCrtBootFlashes || 0),
        totalSearches: Number(summary.totalSearches || 0),
        totalGyroGlareToggles: Number(summary.totalGyroGlareToggles || 0),
        chassisCounts: summary.chassisCounts || {},
        screenCounts: summary.screenCounts || {},
        fontCounts: summary.fontCounts || {},
        stationCounts: summary.stationCounts || {},
        deviceCounts: summary.deviceCounts || {},
        orientationCounts: summary.orientationCounts || {},
        hourOfDayCounts: summary.hourOfDayCounts || {},
        bookReads: summary.bookReads || {},
        bookDownloads: summary.bookDownloads || {},
      },
      readers,
      daily,
    });
  } catch (err) {
    console.error('Stats fetch error:', err);
    return res.status(500).json({ error: 'Failed to load telemetry stats' });
  }
});

// Serve built Vite PWA + SPA fallback (for /stats and /)
const distDir = path.join(__dirname, 'dist');
app.use(express.static(distDir, { maxAge: '1h', index: 'index.html' }));

app.use((req, res, next) => {
  if (req.method !== 'GET' || req.path.startsWith('/api/')) {
    return next();
  }
  return res.sendFile(path.join(distDir, 'index.html'));
});

const port = Number(process.env.PORT || 8080);
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

app.listen(port, host, () => {
  console.log(`FOLIO-01 Stats & Reader Server listening on http://localhost:${port}`);
});
