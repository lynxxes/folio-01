import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chassis } from './components/Chassis';
import { EInkScreen, ThemeSubTab } from './components/EInkScreen';
import { HardwareKeyAction } from './components/MiniKeyboard';
import { OwnerStatsDashboard } from './components/OwnerStatsDashboard';
import { STARTER_BOOKS } from './data/starterBooks';
import { audioEngine, MUSIC_STATIONS } from './services/AudioEngine';
import { importEpubFile } from './services/EpubImporter';
import {
  ALPHABET_FILTERS,
  AlphabetFilter,
  browseGutenbergCatalog,
  fetchGutenbergBook,
  GUTENBERG_COLLECTIONS,
} from './services/GutenbergService';
import { findPageForRatio, paginateBook } from './services/PaginationEngine';
import { formatBytes, storageService } from './services/StorageService';
import { telemetryService } from './services/TelemetryService';
import {
  applyThemesToDocument,
  CHASSIS_THEMES,
  getReadingFont,
  READING_FONTS,
  SCREEN_THEMES,
  THEME_PRESETS,
} from './services/ThemeEngine';
import {
  AudioLevel,
  Book,
  BookmarkItem,
  FolioSettings,
  GutendexBook,
  LibTab,
  MusicPreset,
  PageContent,
  PowerState,
  ReadingFontId,
  ScreenMode,
  StoredBookMeta,
  SysTab,
} from './types/folio';

const LIB_TABS: LibTab[] = ['catalog', 'on-device', 'starter', 'bookmarks', 'import'];
const SYS_TABS: SysTab[] = ['display', 'themes', 'audio', 'hardware'];
const THEME_SUB_TABS: ThemeSubTab[] = ['presets', 'fonts', 'chassis', 'screen'];
const READING_FONT_IDS: ReadingFontId[] = READING_FONTS.map((f) => f.id);

const MARGIN_LEVELS: FolioSettings['marginLevel'][] = ['tight', 'normal', 'wide'];
const CONTRAST_LEVELS: FolioSettings['contrast'][] = ['soft', 'normal', 'crisp'];
const SPREAD_MODES: FolioSettings['spreadMode'][] = ['auto', 'single', 'dual'];
const HUM_LEVELS: AudioLevel[] = ['off', 'low', 'med', 'high'];
const MUSIC_PRESETS: MusicPreset[] = MUSIC_STATIONS.map((s) => s.id);
const MUSIC_VOLUMES: Exclude<AudioLevel, 'off'>[] = ['low', 'med', 'high'];

function cycleItem<T>(list: readonly T[], current: T, delta: number): T {
  const idx = list.indexOf(current);
  const safe = idx === -1 ? 0 : idx;
  return list[(safe + delta + list.length) % list.length];
}

function getIsLandscapeFolio(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth >= 720 && window.innerWidth > window.innerHeight;
}

function isStatsRouteActive(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return (
    params.get('stats') === '1' ||
    /\/stats\/?$/.test(window.location.pathname) ||
    window.location.hash.includes('stats')
  );
}

export const App: React.FC = () => {
  const [showOwnerStats, setShowOwnerStats] = useState<boolean>(isStatsRouteActive);
  const [settings, setSettings] = useState<FolioSettings>(() => storageService.loadSettings());
  const [isLandscapeFolio, setIsLandscapeFolio] = useState<boolean>(getIsLandscapeFolio);
  const [screenMode, setScreenMode] = useState<ScreenMode>('read');
  const [libTab, setLibTab] = useState<LibTab>('catalog');
  const [sysTab, setSysTab] = useState<SysTab>('themes');
  const [themeSubTab, setThemeSubTab] = useState<ThemeSubTab>('presets');
  // Device starts genuinely powered OFF until the user presses the dedicated Power switch
  const [powerState, setPowerState] = useState<PowerState>('off');
  const [powerHintNonce, setPowerHintNonce] = useState(0);
  const powerTimerRef = useRef<number | null>(null);
  const [flashNonce, setFlashNonce] = useState(0);
  const [bootNonce, setBootNonce] = useState(0);
  const [powerOffNonce, setPowerOffNonce] = useState(0);

  const isPoweredOn = powerState === 'on';
  const isSleeping = powerState === 'off' || powerState === 'shutting-down';

  // Hardware menu cursors (100% non-touch LCD control)
  const [libCursor, setLibCursor] = useState(2); // starts on first book in Gutenberg catalog
  const [sysCursor, setSysCursor] = useState(0);
  const [dossierAction, setDossierAction] = useState<'download' | 'stream'>('download');
  const [odometerMode, setOdometerMode] = useState<'percent' | 'page'>('percent');
  const [tutorialStep, setTutorialStep] = useState<number | null>(() =>
    storageService.hasSeenTutorial() ? null : 0
  );

  // Hidden EPUB file input triggered by hardware [A] / [RET] inside LIB > EPUB
  const epubInputRef = useRef<HTMLInputElement>(null);

  // Active Book & Pagination
  const [activeBook, setActiveBook] = useState<Book>(STARTER_BOOKS[0]);
  const [readingArea, setReadingArea] = useState<{ width: number; height: number }>({
    width: 320,
    height: 360,
  });
  const [currentPage, setCurrentPage] = useState(0);
  const readingRatioRef = useRef<number>(0);

  // Go-to-page quick overlay
  const [goToPageOpen, setGoToPageOpen] = useState(false);
  const [goToPageInput, setGoToPageInput] = useState('');

  // Persisted IndexedDB device library & Bookmarks
  const [deviceBooks, setDeviceBooks] = useState<StoredBookMeta[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() => storageService.loadBookmarks());

  // Gutenberg Catalog state (Collections + A–Z Letter Browse + Live Search)
  const [catalogQuery, setCatalogQuery] = useState('');
  const [collectionIndex, setCollectionIndex] = useState(0);
  const [letterIndex, setLetterIndex] = useState(0);
  const [catalogResults, setCatalogResults] = useState<GutendexBook[]>([]);
  const [catalogTotalCount, setCatalogTotalCount] = useState(0);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogHasNext, setCatalogHasNext] = useState(false);
  const [catalogHasPrev, setCatalogHasPrev] = useState(false);
  const [selectedCatalogBook, setSelectedCatalogBook] = useState<GutendexBook | null>(null);
  const [forceTyping, setForceTyping] = useState(false);
  const catalogLoadedOnceRef = useRef(false);
  const searchAbortRef = useRef<AbortController | null>(null);

  const activeCollection = GUTENBERG_COLLECTIONS[collectionIndex] ?? GUTENBERG_COLLECTIONS[0];
  const activeLetter: AlphabetFilter = ALPHABET_FILTERS[letterIndex] ?? 'ALL';

  // Active transfer progress
  const [transferState, setTransferState] = useState<{
    active: boolean;
    label: string;
    percent: number;
    detail: string;
  } | null>(null);

  // iOS DeviceOrientation permission telemetry
  const [motionStatus, setMotionStatus] = useState<string>(() => {
    if (typeof window === 'undefined') return 'UNAVAILABLE';
    const doe = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<string>;
    };
    return typeof doe?.requestPermission === 'function'
      ? 'PERMISSION REQUIRED'
      : 'AUTO / POINTER PARALLAX';
  });

  const openOwnerStats = useCallback(() => {
    setShowOwnerStats(true);
    try {
      const u = new URL(window.location.href);
      u.searchParams.set('stats', '1');
      window.history.replaceState({}, '', u.toString());
    } catch {
      // ignore history errors in sandboxed frames
    }
  }, []);

  const closeOwnerStats = useCallback(() => {
    setShowOwnerStats(false);
    try {
      const u = new URL(window.location.href);
      u.searchParams.delete('stats');
      if (/\/stats\/?$/.test(u.pathname)) {
        u.pathname = u.pathname.replace(/\/stats\/?$/, '/');
      }
      if (u.hash.includes('stats')) {
        u.hash = '';
      }
      window.history.replaceState({}, '', u.toString());
    } catch {
      // ignore history errors
    }
  }, []);

  useEffect(() => {
    const syncRoute = () => setShowOwnerStats(isStatsRouteActive());
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  const triggerEInkFlash = useCallback(() => {
    setFlashNonce((n) => n + 1);
    audioEngine.playEInkRefresh();
  }, []);

  const nudgePowerButton = useCallback(() => {
    if (powerState === 'off') {
      setPowerHintNonce((n) => n + 1);
    }
  }, [powerState]);

  const clearPowerTimer = useCallback(() => {
    if (powerTimerRef.current !== null) {
      window.clearTimeout(powerTimerRef.current);
      powerTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearPowerTimer, [clearPowerTimer]);

  // Authentic handheld startup sequence: screen flash -> animated FOLIO-01 logo + jingle -> active OS
  const startBootSequence = useCallback(() => {
    clearPowerTimer();
    setPowerState('booting');
    setBootNonce((n) => n + 1);
    audioEngine.unlock(false);
    audioEngine.configure({ isSleeping: false });
    audioEngine.playStartup();
    telemetryService.trackBootFlash();

    powerTimerRef.current = window.setTimeout(() => {
      powerTimerRef.current = null;
      setPowerState('on');
      setFlashNonce((n) => n + 1);
      audioEngine.playEInkRefresh();
    }, 2480);
  }, [clearPowerTimer]);

  // Realistic handheld shutdown sequence: flash-off collapse to beam & center dot -> unpowered glass
  const startShutdownSequence = useCallback(() => {
    clearPowerTimer();
    setPowerState('shutting-down');
    setPowerOffNonce((n) => n + 1);
    audioEngine.configure({ isSleeping: true });
    audioEngine.playPowerOff();

    powerTimerRef.current = window.setTimeout(() => {
      powerTimerRef.current = null;
      setPowerState('off');
    }, 550);
  }, [clearPowerTimer]);

  // Start anonymous batched telemetry for FOLIO-01 readers (skip while viewing Owner Stats Console)
  useEffect(() => {
    if (showOwnerStats) return;
    telemetryService.start({
      chassis: settings.chassisTheme,
      screen: settings.screenTheme,
      font: settings.readingFont,
      station: settings.musicPreset,
      radioPlaying: settings.musicEnabled && settings.soundEnabled,
      gyroGlareOn: settings.tiltLightEnabled,
      isLandscapeFolio,
      isSleeping,
      currentBook: activeBook.title,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showOwnerStats]);

  // Keep live telemetry state synchronized with hardware setup, radio & active volume
  useEffect(() => {
    telemetryService.syncState({
      chassis: settings.chassisTheme,
      screen: settings.screenTheme,
      font: settings.readingFont,
      station: settings.musicPreset,
      radioPlaying: settings.musicEnabled && settings.soundEnabled,
      gyroGlareOn: settings.tiltLightEnabled,
      isLandscapeFolio,
      isSleeping,
      currentBook: activeBook.title,
    });
  }, [
    settings.chassisTheme,
    settings.screenTheme,
    settings.readingFont,
    settings.musicPreset,
    settings.musicEnabled,
    settings.soundEnabled,
    settings.tiltLightEnabled,
    isLandscapeFolio,
    isSleeping,
    activeBook.title,
  ]);

  const activeReadingFont = useMemo(
    () => getReadingFont(settings.readingFont),
    [settings.readingFont]
  );
  const [fontReadyNonce, setFontReadyNonce] = useState(0);

  // Apply Chassis, Screen & Reading Font themes + sync AudioEngine config
  useEffect(() => {
    applyThemesToDocument(settings.chassisTheme, settings.screenTheme, settings.readingFont);
    storageService.saveSettings(settings);
    audioEngine.configure({
      soundEnabled: settings.soundEnabled,
      hapticsEnabled: settings.hapticsEnabled,
      screenHumLevel: settings.screenHumLevel,
      musicEnabled: settings.musicEnabled,
      musicVolume: settings.musicVolume,
      musicPreset: settings.musicPreset,
      screenTheme: settings.screenTheme,
      isSleeping,
    });
  }, [settings, isSleeping]);

  // Re-measure Canvas pagination as soon as a newly chosen Google Font finishes downloading
  useEffect(() => {
    if (typeof document === 'undefined' || !('fonts' in document)) return;
    let cancelled = false;
    const effectivePx = Math.round(settings.fontSize * activeReadingFont.sizeScale);
    document.fonts
      .load(`400 ${effectivePx}px ${activeReadingFont.loadFamily}`)
      .then(() => {
        if (!cancelled) setFontReadyNonce((n) => n + 1);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeReadingFont, settings.fontSize]);

  // Responsive viewport listener
  useEffect(() => {
    const onResize = () => setIsLandscapeFolio(getIsLandscapeFolio());
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  const isDualSpread = useMemo(() => {
    if (settings.spreadMode === 'dual') return true;
    if (settings.spreadMode === 'single') return false;
    return isLandscapeFolio;
  }, [settings.spreadMode, isLandscapeFolio]);

  // Load IndexedDB device library and restore last active book on startup
  useEffect(() => {
    let mounted = true;
    (async () => {
      const list = await storageService.listDeviceBooks();
      if (!mounted) return;
      setDeviceBooks(list);

      const lastId = storageService.loadLastBookId();
      if (lastId) {
        const starter = STARTER_BOOKS.find((b) => b.id === lastId);
        if (starter) {
          const prog = storageService.getProgress(starter.id);
          readingRatioRef.current = prog?.ratio ?? 0;
          setActiveBook(starter);
          return;
        }
        const stored = await storageService.getBookFromDevice(lastId);
        if (stored && mounted) {
          const prog = storageService.getProgress(stored.id);
          readingRatioRef.current = prog?.ratio ?? 0;
          setActiveBook(stored);
          return;
        }
      }

      const defaultProg = storageService.getProgress(STARTER_BOOKS[0].id);
      readingRatioRef.current = defaultProg?.ratio ?? 0;
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const handleMeasureReadingArea = useCallback((width: number, height: number) => {
    setReadingArea((prev) => {
      if (Math.abs(prev.width - width) < 3 && Math.abs(prev.height - height) < 3) {
        return prev;
      }
      return { width, height };
    });
  }, []);

  // Dynamic Client-Side Pagination (re-measures automatically with exact active theme font metrics)
  const { pages, totalChars } = useMemo(() => {
    const effectiveSize = Math.round(settings.fontSize * activeReadingFont.sizeScale);
    const trackingEm = parseFloat(activeReadingFont.letterSpacing) || 0;
    const letterSpacingPx = trackingEm > 0 ? effectiveSize * trackingEm : 0;
    return paginateBook(activeBook, {
      columnWidth: readingArea.width,
      columnHeight: readingArea.height,
      fontSize: effectiveSize,
      lineHeight: settings.lineHeight,
      fontFamily: activeReadingFont.cssFamily,
      letterSpacingPx,
    });
  }, [
    activeBook,
    readingArea.width,
    readingArea.height,
    settings.fontSize,
    settings.lineHeight,
    activeReadingFont,
    fontReadyNonce,
  ]);

  // Reflow-safe position restoration
  useEffect(() => {
    const mapped = findPageForRatio(pages, totalChars, readingRatioRef.current);
    const aligned = isDualSpread ? mapped - (mapped % 2) : mapped;
    setCurrentPage(Math.max(0, Math.min(pages.length - 1, aligned)));
  }, [pages, totalChars, isDualSpread]);

  const commitPage = useCallback(
    (nextIdx: number, withFlash = true) => {
      const maxIdx = Math.max(0, pages.length - 1);
      let clamped = Math.max(0, Math.min(maxIdx, nextIdx));
      if (isDualSpread && clamped % 2 === 1 && clamped > 0) {
        clamped -= 1;
      }
      setCurrentPage((prev) => {
        if (clamped !== prev) {
          telemetryService.trackPageTurn(Math.max(1, Math.abs(clamped - prev)), activeBook.title);
        }
        return clamped;
      });
      const pg = pages[clamped];
      const ratio = pg ? pg.startOffset / Math.max(1, totalChars) : 0;
      readingRatioRef.current = ratio;
      storageService.saveProgress({
        bookId: activeBook.id,
        ratio,
        pageIndex: clamped,
        updatedAt: Date.now(),
      });
      if (withFlash) triggerEInkFlash();
    },
    [pages, totalChars, activeBook.id, activeBook.title, isDualSpread, triggerEInkFlash]
  );

  // Gutenberg Catalog fetching across all ~29,000+ Project Gutenberg volumes (supports append pagination)
  const runCatalogFetch = useCallback(
    async (
      query: string,
      collectionId: string,
      letter: AlphabetFilter,
      page: number,
      append = false
    ) => {
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      setCatalogLoading(true);
      setCatalogError(null);
      if (!append) {
        setSelectedCatalogBook(null);
        if (query.trim().length > 0 && page === 1) {
          telemetryService.trackSearch();
        }
      }

      try {
        const res = await browseGutenbergCatalog({
          query,
          collectionId,
          letter,
          page,
          signal: controller.signal,
        });
        if (searchAbortRef.current !== controller) return;
        setCatalogResults((prev) => (append ? [...prev, ...res.results] : res.results));
        setCatalogTotalCount(res.count);
        setCatalogHasNext(Boolean(res.next));
        setCatalogHasPrev(Boolean(res.previous));
        setCatalogPage(page);
        catalogLoadedOnceRef.current = true;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError' || searchAbortRef.current !== controller) return;
        setCatalogError(err instanceof Error ? err.message : 'Unable to reach Gutenberg catalog.');
      } finally {
        if (searchAbortRef.current === controller) {
          setCatalogLoading(false);
        }
      }
    },
    []
  );

  // Fetch catalog automatically when LIB > CATALOG is active or filters change
  useEffect(() => {
    if (screenMode !== 'lib' || libTab !== 'catalog') return;
    const delay = catalogLoadedOnceRef.current ? 260 : 0;
    const t = window.setTimeout(() => {
      runCatalogFetch(catalogQuery, activeCollection.id, activeLetter, 1, false);
    }, delay);
    return () => clearTimeout(t);
  }, [screenMode, libTab, catalogQuery, activeCollection.id, activeLetter, runCatalogFetch]);

  // Seamless infinite browsing: when cursor reaches the Load More row, auto-append next 32 books!
  useEffect(() => {
    if (
      screenMode === 'lib' &&
      libTab === 'catalog' &&
      !selectedCatalogBook &&
      !catalogLoading &&
      catalogHasNext &&
      catalogResults.length > 0 &&
      libCursor >= catalogResults.length + 2
    ) {
      runCatalogFetch(catalogQuery, activeCollection.id, activeLetter, catalogPage + 1, true);
    }
  }, [
    screenMode,
    libTab,
    selectedCatalogBook,
    catalogLoading,
    catalogHasNext,
    catalogResults.length,
    libCursor,
    runCatalogFetch,
    catalogQuery,
    activeCollection.id,
    activeLetter,
    catalogPage,
  ]);

  // Open a book cleanly
  const openBook = useCallback(
    (book: Book, targetRatio?: number) => {
      const saved = storageService.getProgress(book.id);
      readingRatioRef.current = targetRatio ?? saved?.ratio ?? 0;
      setActiveBook(book);
      storageService.saveLastBookId(book.id);
      setScreenMode('read');
      setSelectedCatalogBook(null);
      setGoToPageOpen(false);
      setForceTyping(false);
      triggerEInkFlash();
    },
    [triggerEInkFlash]
  );

  // Stream or Download Gutenberg book
  const handleFetchCatalogBook = useCallback(
    async (gBook: GutendexBook, mode: 'stream' | 'download') => {
      if (transferState?.active) return;
      setCatalogError(null);
      setTransferState({
        active: true,
        label: mode === 'download' ? 'DOWNLOADING TO DEVICE' : 'STREAMING INTO RAM',
        percent: 5,
        detail: gBook.title,
      });

      try {
        const fetched = await fetchGutenbergBook(gBook, mode, (pct, bytes) => {
          setTransferState({
            active: true,
            label: mode === 'download' ? 'DOWNLOADING TO DEVICE' : 'STREAMING INTO RAM',
            percent: pct,
            detail: bytes > 0 ? `${gBook.title} · ${formatBytes(bytes)}` : gBook.title,
          });
        });

        if (mode === 'download') {
          await storageService.saveBookToDevice(fetched);
          const updatedList = await storageService.listDeviceBooks();
          setDeviceBooks(updatedList);
        }

        telemetryService.trackBookAction(mode, fetched.title);
        setTransferState(null);
        audioEngine.playDownloadComplete();
        openBook(fetched, 0);
      } catch (err) {
        setTransferState(null);
        setCatalogError(
          err instanceof Error ? err.message : 'Failed to retrieve Gutenberg volume.'
        );
      }
    },
    [openBook, transferState?.active]
  );

  // Import local EPUB
  const handleImportEpub = useCallback(
    async (file: File) => {
      setTransferState({
        active: true,
        label: 'IMPORTING LOCAL EPUB',
        percent: 8,
        detail: file.name,
      });

      try {
        const book = await importEpubFile(file, (pct, status) => {
          setTransferState({
            active: true,
            label: `EPUB // ${status}`,
            percent: pct,
            detail: file.name,
          });
        });
        await storageService.saveBookToDevice(book);
        const list = await storageService.listDeviceBooks();
        setDeviceBooks(list);
        telemetryService.trackBookAction('epub', book.title);
        setTransferState(null);
        openBook(book, 0);
      } catch (err) {
        setTransferState(null);
        setCatalogError(err instanceof Error ? err.message : 'EPUB import failed.');
        setLibTab('catalog');
      }
    },
    [openBook]
  );

  const handleOpenDeviceBook = useCallback(
    async (id: string) => {
      const loaded = await storageService.getBookFromDevice(id);
      if (loaded) openBook(loaded);
    },
    [openBook]
  );

  const handleDeleteDeviceBook = useCallback(async (id: string) => {
    await storageService.deleteDeviceBook(id);
    const list = await storageService.listDeviceBooks();
    setDeviceBooks(list);
    setLibCursor((c) => Math.max(0, Math.min(c, Math.max(0, list.length - 1))));
  }, []);

  // Bookmark state
  const isCurrentBookmarked = useMemo(() => {
    return bookmarks.some(
      (b) =>
        b.bookId === activeBook.id &&
        (b.pageIndex === currentPage || (isDualSpread && b.pageIndex === currentPage + 1))
    );
  }, [bookmarks, activeBook.id, currentPage, isDualSpread]);

  const handleJumpToBookmark = useCallback(
    async (bm: BookmarkItem) => {
      if (bm.bookId === activeBook.id) {
        readingRatioRef.current = bm.ratio;
        setScreenMode('read');
        commitPage(bm.pageIndex, true);
        return;
      }
      const starter = STARTER_BOOKS.find((b) => b.id === bm.bookId);
      if (starter) {
        openBook(starter, bm.ratio);
        return;
      }
      const stored = await storageService.getBookFromDevice(bm.bookId);
      if (stored) {
        openBook(stored, bm.ratio);
      }
    },
    [activeBook.id, commitPage, openBook]
  );

  const handleDeleteBookmark = useCallback(
    (id: string) => {
      const next = bookmarks.filter((b) => b.id !== id);
      setBookmarks(next);
      storageService.saveBookmarks(next);
      setLibCursor((c) => Math.max(0, Math.min(c, Math.max(0, next.length - 1))));
    },
    [bookmarks]
  );

  // Contextual MARK hardware button
  const handleToggleMark = useCallback(() => {
    if (!isPoweredOn) {
      nudgePowerButton();
      return;
    }
    audioEngine.unlock(false);
    telemetryService.trackButton('mark');

    // In LIB mode, MARK performs fast contextual action (Download in Gutenberg, Delete in Device/Marks)
    if (screenMode === 'lib') {
      if (libTab === 'catalog') {
        if (selectedCatalogBook) {
          audioEngine.playMarkSnick(true);
          handleFetchCatalogBook(selectedCatalogBook, 'download');
          return;
        }
        const bookIdx = libCursor - 2;
        if (bookIdx >= 0 && catalogResults[bookIdx]) {
          audioEngine.playMarkSnick(true);
          handleFetchCatalogBook(catalogResults[bookIdx], 'download');
          return;
        }
      } else if (libTab === 'on-device' && deviceBooks[libCursor]) {
        audioEngine.playMarkSnick(false);
        handleDeleteDeviceBook(deviceBooks[libCursor].id);
        return;
      } else if (libTab === 'bookmarks' && bookmarks[libCursor]) {
        audioEngine.playMarkSnick(false);
        handleDeleteBookmark(bookmarks[libCursor].id);
        return;
      }
      return;
    }

    if (screenMode !== 'read') return;

    const existing = bookmarks.find(
      (b) =>
        b.bookId === activeBook.id &&
        (b.pageIndex === currentPage || (isDualSpread && b.pageIndex === currentPage + 1))
    );

    if (existing) {
      const next = bookmarks.filter((b) => b.id !== existing.id);
      setBookmarks(next);
      storageService.saveBookmarks(next);
      audioEngine.playMarkSnick(false);
    } else {
      const pg: PageContent | undefined = pages[currentPage];
      const excerpt =
        pg?.blocks.find((bl) => bl.type === 'paragraph')?.text.slice(0, 110) ?? activeBook.title;
      const item: BookmarkItem = {
        id: `${activeBook.id}-${currentPage}-${Date.now().toString(36)}`,
        bookId: activeBook.id,
        bookTitle: activeBook.title,
        pageIndex: currentPage,
        ratio: pg ? pg.startOffset / Math.max(1, totalChars) : 0,
        chapterTitle: pg?.chapterTitle ?? activeBook.title,
        excerpt,
        createdAt: Date.now(),
      };
      const next = [item, ...bookmarks];
      setBookmarks(next);
      storageService.saveBookmarks(next);
      audioEngine.playMarkSnick(true);
      telemetryService.trackBookmarkDropped();
    }
  }, [
    isPoweredOn,
    nudgePowerButton,
    screenMode,
    libTab,
    selectedCatalogBook,
    libCursor,
    catalogResults,
    handleFetchCatalogBook,
    deviceBooks,
    handleDeleteDeviceBook,
    bookmarks,
    handleDeleteBookmark,
    activeBook,
    currentPage,
    isDualSpread,
    pages,
    totalChars,
  ]);

  const handleUpdateSettings = useCallback(
    (partial: Partial<FolioSettings>) => {
      setSettings((prev) => ({ ...prev, ...partial }));
      if (
        partial.screenTheme ||
        partial.readingFont ||
        partial.fontSize ||
        partial.lineHeight ||
        partial.marginLevel
      ) {
        triggerEInkFlash();
      }
    },
    [triggerEInkFlash]
  );

  // iOS DeviceOrientation permission request triggered from hardware [A] / [RET]
  const handleRequestMotionPermission = useCallback(async () => {
    const doe = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<string>;
    };
    if (typeof doe?.requestPermission === 'function') {
      try {
        const res = await doe.requestPermission();
        setMotionStatus(res === 'granted' ? 'GRANTED · ACTIVE' : `DENIED (${res.toUpperCase()})`);
      } catch {
        setMotionStatus('REQUEST BLOCKED');
      }
    } else {
      setMotionStatus('ACTIVE (AUTO / MOUSE)');
    }
  }, []);

  // Compute max cursor index for current LIB or SYS view
  const getLibMaxIndex = useCallback((): number => {
    if (libTab === 'catalog') {
      const hasPager = catalogHasPrev || catalogHasNext ? 1 : 0;
      return Math.max(1, 1 + catalogResults.length + hasPager);
    }
    if (libTab === 'on-device') return Math.max(0, deviceBooks.length - 1);
    if (libTab === 'starter') return Math.max(0, STARTER_BOOKS.length - 1);
    if (libTab === 'bookmarks') return Math.max(0, bookmarks.length - 1);
    return 0;
  }, [libTab, catalogHasPrev, catalogHasNext, catalogResults.length, deviceBooks.length, bookmarks.length]);

  const getSysMaxIndex = useCallback((): number => {
    if (sysTab === 'display') return 6;
    if (sysTab === 'themes') {
      if (themeSubTab === 'presets') return THEME_PRESETS.length - 1;
      if (themeSubTab === 'fonts') return READING_FONTS.length - 1;
      if (themeSubTab === 'chassis') return CHASSIS_THEMES.length - 1;
      return SCREEN_THEMES.length - 1;
    }
    if (sysTab === 'audio') return 6 + MUSIC_STATIONS.length; // 0..6 controls + 10 direct stations
    return 3; // hardware (tilt, ios gyro, replay owner's briefing, owner stats console)
  }, [sysTab, themeSubTab]);

  const dismissTutorial = useCallback(() => {
    storageService.setTutorialSeen();
    setTutorialStep(null);
    triggerEInkFlash();
  }, [triggerEInkFlash]);

  const advanceTutorial = useCallback(() => {
    setTutorialStep((prev) => {
      if (prev === null) return null;
      if (prev < 2) {
        triggerEInkFlash();
        return prev + 1;
      }
      storageService.setTutorialSeen();
      triggerEInkFlash();
      return null;
    });
  }, [triggerEInkFlash]);

  const retreatTutorial = useCallback(() => {
    setTutorialStep((prev) => {
      if (prev === null) return null;
      if (prev > 0) {
        triggerEInkFlash();
        return prev - 1;
      }
      storageService.setTutorialSeen();
      triggerEInkFlash();
      return null;
    });
  }, [triggerEInkFlash]);

  // Adjust currently selected SYS setting left/right (-1 / +1)
  const adjustSysRow = useCallback(
    (delta: number) => {
      if (sysTab === 'display') {
        if (sysCursor === 0) {
          handleUpdateSettings({
            readingFont: cycleItem(READING_FONT_IDS, settings.readingFont, delta),
          });
        } else if (sysCursor === 1) {
          handleUpdateSettings({
            fontSize: Math.max(13, Math.min(24, settings.fontSize + delta)),
          });
        } else if (sysCursor === 2) {
          handleUpdateSettings({
            lineHeight: Number(
              Math.max(1.3, Math.min(1.9, settings.lineHeight + delta * 0.08)).toFixed(2)
            ),
          });
        } else if (sysCursor === 3) {
          handleUpdateSettings({ marginLevel: cycleItem(MARGIN_LEVELS, settings.marginLevel, delta) });
        } else if (sysCursor === 4) {
          handleUpdateSettings({ contrast: cycleItem(CONTRAST_LEVELS, settings.contrast, delta) });
        } else if (sysCursor === 5) {
          handleUpdateSettings({ spreadMode: cycleItem(SPREAD_MODES, settings.spreadMode, delta) });
        } else if (sysCursor === 6) {
          handleUpdateSettings({ einkFlash: !settings.einkFlash });
        }
      } else if (sysTab === 'themes') {
        setThemeSubTab((prev) => cycleItem(THEME_SUB_TABS, prev, delta));
        setSysCursor(0);
        triggerEInkFlash();
      } else if (sysTab === 'audio') {
        if (sysCursor === 0) {
          handleUpdateSettings({ soundEnabled: !settings.soundEnabled });
        } else if (sysCursor === 1) {
          handleUpdateSettings({
            screenHumLevel: cycleItem(HUM_LEVELS, settings.screenHumLevel, delta),
          });
        } else if (sysCursor === 2) {
          audioEngine.unlock(false);
          handleUpdateSettings({ musicEnabled: !settings.musicEnabled });
        } else if (sysCursor === 3) {
          audioEngine.unlock(false);
          handleUpdateSettings({
            musicPreset: cycleItem(MUSIC_PRESETS, settings.musicPreset, delta),
            musicEnabled: true,
          });
        } else if (sysCursor === 4) {
          handleUpdateSettings({
            musicVolume: cycleItem(MUSIC_VOLUMES, settings.musicVolume, delta),
          });
        } else if (sysCursor === 5) {
          handleUpdateSettings({ hapticsEnabled: !settings.hapticsEnabled });
        } else if (sysCursor === 6) {
          startBootSequence();
        } else {
          const station = MUSIC_STATIONS[sysCursor - 7];
          if (station) {
            audioEngine.unlock(false);
            handleUpdateSettings({
              musicPreset: station.id,
              musicEnabled: true,
            });
          }
        }
      } else if (sysTab === 'hardware') {
        if (sysCursor === 0) {
          handleUpdateSettings({ tiltLightEnabled: !settings.tiltLightEnabled });
        } else if (sysCursor === 1) {
          handleRequestMotionPermission();
        } else if (sysCursor === 2) {
          setScreenMode('read');
          setTutorialStep(0);
          triggerEInkFlash();
        } else if (sysCursor === 3) {
          openOwnerStats();
        }
      }
    },
    [
      sysTab,
      sysCursor,
      settings,
      handleUpdateSettings,
      triggerEInkFlash,
      startBootSequence,
      handleRequestMotionPermission,
      openOwnerStats,
    ]
  );

  // Confirm / Activate highlighted item via physical OK or ↵
  const handleButtonA = useCallback(() => {
    if (!isPoweredOn) {
      nudgePowerButton();
      return;
    }

    if (tutorialStep !== null) {
      advanceTutorial();
      return;
    }

    if (screenMode === 'read') {
      if (goToPageOpen) {
        const num = parseInt(goToPageInput, 10);
        if (!Number.isNaN(num) && num >= 1) {
          commitPage(num - 1, true);
        }
        setGoToPageOpen(false);
        setGoToPageInput('');
      } else {
        commitPage(currentPage + (isDualSpread ? 2 : 1), true);
      }
      return;
    }

    if (screenMode === 'lib') {
      if (libTab === 'catalog') {
        if (selectedCatalogBook) {
          handleFetchCatalogBook(selectedCatalogBook, dossierAction);
          return;
        }
        if (libCursor === 0) {
          setCollectionIndex((i) => (i + 1) % GUTENBERG_COLLECTIONS.length);
          return;
        }
        if (libCursor === 1) {
          setLetterIndex((i) => (i + 1) % ALPHABET_FILTERS.length);
          return;
        }
        const bookIdx = libCursor - 2;
        if (bookIdx >= 0 && catalogResults[bookIdx]) {
          setSelectedCatalogBook(catalogResults[bookIdx]);
          setDossierAction('download');
          triggerEInkFlash();
          return;
        }
        if (bookIdx === catalogResults.length && catalogHasNext && !catalogLoading) {
          runCatalogFetch(catalogQuery, activeCollection.id, activeLetter, catalogPage + 1, true);
          return;
        }
      } else if (libTab === 'on-device' && deviceBooks[libCursor]) {
        handleOpenDeviceBook(deviceBooks[libCursor].id);
      } else if (libTab === 'starter' && STARTER_BOOKS[libCursor]) {
        openBook(STARTER_BOOKS[libCursor]);
      } else if (libTab === 'bookmarks' && bookmarks[libCursor]) {
        handleJumpToBookmark(bookmarks[libCursor]);
      } else if (libTab === 'import') {
        epubInputRef.current?.click();
      }
      return;
    }

    if (screenMode === 'sys') {
      if (sysTab === 'themes') {
        if (themeSubTab === 'presets' && THEME_PRESETS[sysCursor]) {
          const p = THEME_PRESETS[sysCursor];
          handleUpdateSettings({
            chassisTheme: p.chassis,
            screenTheme: p.screen,
            readingFont: p.font,
          });
        } else if (themeSubTab === 'fonts' && READING_FONTS[sysCursor]) {
          handleUpdateSettings({ readingFont: READING_FONTS[sysCursor].id });
        } else if (themeSubTab === 'chassis' && CHASSIS_THEMES[sysCursor]) {
          handleUpdateSettings({ chassisTheme: CHASSIS_THEMES[sysCursor].id });
        } else if (themeSubTab === 'screen' && SCREEN_THEMES[sysCursor]) {
          handleUpdateSettings({ screenTheme: SCREEN_THEMES[sysCursor].id });
        }
      } else {
        adjustSysRow(1);
      }
    }
  }, [
    isPoweredOn,
    nudgePowerButton,
    triggerEInkFlash,
    tutorialStep,
    advanceTutorial,
    screenMode,
    goToPageOpen,
    goToPageInput,
    commitPage,
    currentPage,
    isDualSpread,
    libTab,
    selectedCatalogBook,
    handleFetchCatalogBook,
    dossierAction,
    libCursor,
    catalogResults,
    catalogHasNext,
    runCatalogFetch,
    catalogQuery,
    activeCollection.id,
    activeLetter,
    catalogPage,
    deviceBooks,
    handleOpenDeviceBook,
    openBook,
    bookmarks,
    handleJumpToBookmark,
    sysTab,
    themeSubTab,
    sysCursor,
    handleUpdateSettings,
    adjustSysRow,
  ]);

  // Back / Cancel via physical BACK or ESC
  const handleButtonB = useCallback(() => {
    if (!isPoweredOn) {
      nudgePowerButton();
      return;
    }

    if (tutorialStep !== null) {
      dismissTutorial();
      return;
    }

    if (screenMode === 'read') {
      if (goToPageOpen) {
        setGoToPageOpen(false);
        setGoToPageInput('');
      } else {
        commitPage(currentPage - (isDualSpread ? 2 : 1), true);
      }
      return;
    }

    if (screenMode === 'lib') {
      setForceTyping(false);
      if (selectedCatalogBook) {
        setSelectedCatalogBook(null);
        triggerEInkFlash();
      } else {
        setScreenMode('read');
        triggerEInkFlash();
      }
      return;
    }

    if (screenMode === 'sys') {
      setForceTyping(false);
      setScreenMode('read');
      triggerEInkFlash();
    }
  }, [
    isPoweredOn,
    nudgePowerButton,
    triggerEInkFlash,
    tutorialStep,
    dismissTutorial,
    screenMode,
    goToPageOpen,
    commitPage,
    currentPage,
    isDualSpread,
    selectedCatalogBook,
  ]);

  // Directional Arrows (▲ ▼ ◀ ▶) — drives all menu navigation & value adjustment
  const handleDpad = useCallback(
    (dir: 'up' | 'down' | 'left' | 'right') => {
      if (!isPoweredOn) {
        nudgePowerButton();
        return;
      }

      if (tutorialStep !== null) {
        if (dir === 'right' || dir === 'down') advanceTutorial();
        else retreatTutorial();
        return;
      }

      if (screenMode === 'read') {
        if (dir === 'right' || dir === 'down') {
          commitPage(currentPage + (isDualSpread ? 2 : 1), true);
        } else {
          commitPage(currentPage - (isDualSpread ? 2 : 1), true);
        }
        return;
      }

      if (screenMode === 'lib') {
        if (libTab === 'catalog' && selectedCatalogBook) {
          if (dir === 'left' || dir === 'right' || dir === 'up' || dir === 'down') {
            setDossierAction((a) => (a === 'download' ? 'stream' : 'download'));
          }
          return;
        }

        if (dir === 'up') {
          setLibCursor((c) => Math.max(0, c - 1));
          return;
        }
        if (dir === 'down') {
          const max = getLibMaxIndex();
          setLibCursor((c) => Math.min(max, c + 1));
          return;
        }

        if (libTab === 'catalog') {
          if (libCursor === 0) {
            setCollectionIndex(
              (i) =>
                (i + (dir === 'right' ? 1 : -1) + GUTENBERG_COLLECTIONS.length) %
                GUTENBERG_COLLECTIONS.length
            );
            return;
          }
          if (libCursor === 1) {
            setLetterIndex(
              (i) =>
                (i + (dir === 'right' ? 1 : -1) + ALPHABET_FILTERS.length) %
                ALPHABET_FILTERS.length
            );
            return;
          }
          if (libCursor === catalogResults.length + 2) {
            if (dir === 'right' && catalogHasNext) {
              runCatalogFetch(catalogQuery, activeCollection.id, activeLetter, catalogPage + 1);
              setLibCursor(2);
            } else if (dir === 'left' && catalogHasPrev) {
              runCatalogFetch(catalogQuery, activeCollection.id, activeLetter, catalogPage - 1);
              setLibCursor(2);
            }
            return;
          }
        }

        const nextTab = cycleItem(LIB_TABS, libTab, dir === 'right' ? 1 : -1);
        setLibTab(nextTab);
        setLibCursor(nextTab === 'catalog' ? 2 : 0);
        setSelectedCatalogBook(null);
        triggerEInkFlash();
        return;
      }

      if (screenMode === 'sys') {
        if (dir === 'up') {
          setSysCursor((c) => Math.max(0, c - 1));
        } else if (dir === 'down') {
          const max = getSysMaxIndex();
          setSysCursor((c) => Math.min(max, c + 1));
        } else {
          adjustSysRow(dir === 'right' ? 1 : -1);
        }
      }
    },
    [
      isPoweredOn,
      nudgePowerButton,
      triggerEInkFlash,
      tutorialStep,
      advanceTutorial,
      retreatTutorial,
      screenMode,
      commitPage,
      currentPage,
      isDualSpread,
      libTab,
      selectedCatalogBook,
      getLibMaxIndex,
      libCursor,
      catalogResults.length,
      catalogHasNext,
      catalogHasPrev,
      runCatalogFetch,
      catalogQuery,
      activeCollection.id,
      activeLetter,
      catalogPage,
      getSysMaxIndex,
      adjustSysRow,
    ]
  );

  // PREV / NEXT paddles: pages in READ, tutorial cards in Briefing, top-level tabs in LIB & SYS
  const handlePrevPaddle = useCallback(() => {
    if (!isPoweredOn) {
      nudgePowerButton();
      return;
    }
    telemetryService.trackButton('paddle');
    if (tutorialStep !== null) {
      retreatTutorial();
      return;
    }
    if (screenMode === 'read') {
      commitPage(currentPage - (isDualSpread ? 2 : 1), true);
    } else if (screenMode === 'lib') {
      const prevTab = cycleItem(LIB_TABS, libTab, -1);
      setLibTab(prevTab);
      setLibCursor(prevTab === 'catalog' ? 2 : 0);
      setSelectedCatalogBook(null);
      triggerEInkFlash();
    } else if (screenMode === 'sys') {
      setSysTab((t) => cycleItem(SYS_TABS, t, -1));
      setSysCursor(0);
      triggerEInkFlash();
    }
  }, [
    isPoweredOn,
    nudgePowerButton,
    triggerEInkFlash,
    tutorialStep,
    retreatTutorial,
    screenMode,
    commitPage,
    currentPage,
    isDualSpread,
    libTab,
  ]);

  const handleNextPaddle = useCallback(() => {
    if (!isPoweredOn) {
      nudgePowerButton();
      return;
    }
    telemetryService.trackButton('paddle');
    if (tutorialStep !== null) {
      advanceTutorial();
      return;
    }
    if (screenMode === 'read') {
      commitPage(currentPage + (isDualSpread ? 2 : 1), true);
    } else if (screenMode === 'lib') {
      const nextTab = cycleItem(LIB_TABS, libTab, 1);
      setLibTab(nextTab);
      setLibCursor(nextTab === 'catalog' ? 2 : 0);
      setSelectedCatalogBook(null);
      triggerEInkFlash();
    } else if (screenMode === 'sys') {
      setSysTab((t) => cycleItem(SYS_TABS, t, 1));
      setSysCursor(0);
      triggerEInkFlash();
    }
  }, [
    isPoweredOn,
    nudgePowerButton,
    triggerEInkFlash,
    tutorialStep,
    advanceTutorial,
    screenMode,
    commitPage,
    currentPage,
    isDualSpread,
    libTab,
  ]);

  // Horizontal Knurled Page Roller: pages in READ, tutorial cards in Briefing, cursor scroll in LIB & SYS
  const handleRollerStep = useCallback(
    (delta: number) => {
      if (!isPoweredOn) return;
      telemetryService.trackRollerTicks(Math.max(1, Math.abs(delta)));
      if (tutorialStep !== null) {
        if (delta > 0) advanceTutorial();
        else retreatTutorial();
        return;
      }
      if (screenMode === 'read') {
        const scaled = isDualSpread ? delta * 2 : delta;
        commitPage(currentPage + scaled, Math.abs(delta) === 1 && !isDualSpread);
      } else if (screenMode === 'lib') {
        const max = getLibMaxIndex();
        setLibCursor((c) => Math.max(0, Math.min(max, c + (delta > 0 ? 1 : -1))));
      } else if (screenMode === 'sys') {
        const max = getSysMaxIndex();
        setSysCursor((c) => Math.max(0, Math.min(max, c + (delta > 0 ? 1 : -1))));
      }
    },
    [
      isPoweredOn,
      tutorialStep,
      advanceTutorial,
      retreatTutorial,
      screenMode,
      isDualSpread,
      commitPage,
      currentPage,
      getLibMaxIndex,
      getSysMaxIndex,
    ]
  );

  // Top Bar LIB (brown) / SYS (gray) / dedicated PWR hardware push-button toggles
  const handleToggleLib = useCallback(() => {
    if (!isPoweredOn) {
      nudgePowerButton();
      return;
    }
    telemetryService.trackButton('lib');
    if (tutorialStep !== null) {
      storageService.setTutorialSeen();
      setTutorialStep(null);
    }
    setForceTyping(false);
    setGoToPageOpen(false);
    setScreenMode((m) => {
      const next = m === 'lib' ? 'read' : 'lib';
      if (next === 'lib') {
        setSelectedCatalogBook(null);
        setLibCursor(libTab === 'catalog' ? 2 : 0);
      }
      return next;
    });
    triggerEInkFlash();
  }, [isPoweredOn, nudgePowerButton, tutorialStep, libTab, triggerEInkFlash]);

  const handleToggleSys = useCallback(() => {
    if (!isPoweredOn) {
      nudgePowerButton();
      return;
    }
    telemetryService.trackButton('sys');
    if (tutorialStep !== null) {
      storageService.setTutorialSeen();
      setTutorialStep(null);
    }
    setForceTyping(false);
    setGoToPageOpen(false);
    setScreenMode((m) => {
      const next = m === 'sys' ? 'read' : 'sys';
      if (next === 'sys') setSysCursor(0);
      return next;
    });
    triggerEInkFlash();
  }, [isPoweredOn, nudgePowerButton, tutorialStep, triggerEInkFlash]);

  const handleTogglePower = useCallback(() => {
    if (powerState === 'shutting-down') return;
    if (powerState === 'off') {
      startBootSequence();
    } else {
      startShutdownSequence();
    }
  }, [powerState, startBootSequence, startShutdownSequence]);

  // Unified Chicklet + Physical Keyboard Handler
  const handleHardwareKey = useCallback(
    (action: HardwareKeyAction) => {
      if (!isPoweredOn) {
        nudgePowerButton();
        return;
      }
      telemetryService.trackButton('key');

      if (action.type === 'arrow') {
        handleDpad(action.dir);
        return;
      }

      if (action.type === 'enter') {
        handleButtonA();
        return;
      }

      if (action.type === 'back') {
        handleButtonB();
        return;
      }

      if (goToPageOpen && screenMode === 'read') {
        if (action.type === 'char' && /^[0-9]$/.test(action.value)) {
          setGoToPageInput((prev) => (prev + action.value).slice(0, 4));
        } else if (action.type === 'backspace') {
          if (goToPageInput.length > 0) {
            setGoToPageInput((prev) => prev.slice(0, -1));
          } else {
            setGoToPageOpen(false);
          }
        }
        return;
      }

      if (screenMode === 'read') {
        if (action.type === 'space') {
          commitPage(currentPage + (isDualSpread ? 2 : 1), true);
        } else if (action.type === 'char') {
          if (/^[0-9]$/.test(action.value)) {
            setGoToPageOpen(true);
            setGoToPageInput(action.value);
          } else {
            // Instant live Gutenberg search by typing anywhere on chicklet keyboard!
            setScreenMode('lib');
            setLibTab('catalog');
            setSelectedCatalogBook(null);
            setCatalogQuery(action.value);
            setLibCursor(2);
            triggerEInkFlash();
          }
        }
        return;
      }

      if (screenMode === 'lib') {
        if (action.type === 'char') {
          if (libTab !== 'catalog') setLibTab('catalog');
          setSelectedCatalogBook(null);
          setCatalogQuery((q) => q + action.value);
          setLibCursor(2);
        } else if (action.type === 'space') {
          if (libTab === 'catalog') setCatalogQuery((q) => q + ' ');
        } else if (action.type === 'backspace') {
          if (selectedCatalogBook) {
            setSelectedCatalogBook(null);
            triggerEInkFlash();
          } else if (libTab === 'catalog' && catalogQuery.length > 0) {
            setCatalogQuery((q) => q.slice(0, -1));
          } else {
            handleButtonB();
          }
        }
        return;
      }

      if (screenMode === 'sys' && action.type === 'backspace') {
        handleButtonB();
      }
    },
    [
      isPoweredOn,
      nudgePowerButton,
      triggerEInkFlash,
      handleDpad,
      handleButtonA,
      goToPageOpen,
      screenMode,
      goToPageInput,
      commitPage,
      currentPage,
      isDualSpread,
      libTab,
      selectedCatalogBook,
      catalogQuery,
      handleButtonB,
    ]
  );

  // Physical Keyboard bindings for Desktop & iPad external keyboards
  useEffect(() => {
    if (showOwnerStats) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (!isPoweredOn) {
        if (e.key === 'Enter' || e.key === ' ' || e.key.startsWith('Arrow')) {
          e.preventDefault();
          audioEngine.playDeadSwitchClick();
          nudgePowerButton();
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        audioEngine.playModeClick();
        handleButtonB();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        audioEngine.playDpadStep();
        handleDpad('right');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        audioEngine.playDpadStep();
        handleDpad('left');
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        audioEngine.playDpadStep();
        handleDpad('up');
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        audioEngine.playDpadStep();
        handleDpad('down');
      } else if (e.key === ' ') {
        e.preventDefault();
        audioEngine.playKeyTap('space');
        handleHardwareKey({ type: 'space' });
      } else if (e.key === 'Enter') {
        e.preventDefault();
        audioEngine.playPrimaryOk();
        handleButtonA();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        audioEngine.playKeyTap('action');
        handleHardwareKey({ type: 'backspace' });
      } else if (e.key.length === 1) {
        audioEngine.playKeyTap('char');
        handleHardwareKey({ type: 'char', value: e.key });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showOwnerStats, isPoweredOn, nudgePowerButton, handleHardwareKey, handleButtonA, handleButtonB, handleDpad]);

  const readPercent = Math.min(
    100,
    Math.max(1, Math.round(((currentPage + (isDualSpread ? 2 : 1)) / Math.max(1, pages.length)) * 100))
  );

  const menuActive = isPoweredOn && (tutorialStep !== null || screenMode !== 'read');

  // Crystal-clear contextual labels for the big paddles & giant burnt-orange primary action button
  const prevPaddleLabel =
    !isPoweredOn ? 'PREV' : tutorialStep !== null ? 'PREV' : screenMode === 'read' ? 'PREV' : 'TAB';
  const nextPaddleLabel =
    !isPoweredOn ? 'NEXT' : tutorialStep !== null ? 'NEXT' : screenMode === 'read' ? 'NEXT' : 'TAB';

  const markPaddleLabel = useMemo(() => {
    if (!isPoweredOn) return '○ MARK';
    if (tutorialStep !== null) return 'SKIP';
    if (screenMode === 'read') return isCurrentBookmarked ? '◉ MARK' : '○ MARK';
    if (screenMode === 'lib') {
      if (libTab === 'catalog') return '⬇ DL';
      if (libTab === 'on-device') return '✕ DEL';
      if (libTab === 'bookmarks') return '✕ DEL';
      return 'OK';
    }
    return 'OK';
  }, [isPoweredOn, tutorialStep, screenMode, isCurrentBookmarked, libTab]);

  const primaryActionLabel = useMemo(() => {
    if (tutorialStep !== null) {
      return tutorialStep < 2 ? 'NEXT CARD ▶' : 'START READING ▶';
    }
    if (screenMode === 'lib') {
      if (libTab === 'catalog') {
        if (selectedCatalogBook) {
          return dossierAction === 'download' ? '⬇ DOWNLOAD & READ' : '▶ STREAM NOW';
        }
        if (libCursor === 0) return 'NEXT COLLECTION ▶';
        if (libCursor === 1) return 'NEXT LETTER ▶';
        if (catalogResults.length > 0 && libCursor === catalogResults.length + 2) {
          return 'LOAD +32 BOOKS';
        }
        return 'OPEN / DOWNLOAD';
      }
      if (libTab === 'on-device') return 'OPEN BOOK';
      if (libTab === 'starter') return 'OPEN CLASSIC';
      if (libTab === 'bookmarks') return 'JUMP TO MARK';
      if (libTab === 'import') return 'SELECT .EPUB FILE';
    }
    if (screenMode === 'sys') {
      if (sysTab === 'themes') {
        if (themeSubTab === 'fonts') return 'APPLY FONT';
        if (themeSubTab === 'chassis') return 'FIT SHELL';
        if (themeSubTab === 'screen') return 'SET SCREEN';
        return 'APPLY THEME';
      }
      if (sysTab === 'audio') {
        if (sysCursor === 2) return settings.musicEnabled ? 'STOP RADIO' : 'START RADIO';
        if (sysCursor === 3) return 'NEXT STATION ▶';
        if (sysCursor === 6) return 'REPLAY STARTUP ▶';
        if (sysCursor >= 7) return 'TUNE STATION';
      }
      if (sysTab === 'hardware' && sysCursor === 1) return 'GRANT GYRO ACCESS';
      if (sysTab === 'hardware' && sysCursor === 2) return 'OPEN BRIEFING';
      if (sysTab === 'hardware' && sysCursor === 3) return 'OPEN STATS CONSOLE';
      return 'TOGGLE / NEXT';
    }
    return 'OK / SELECT';
  }, [
    tutorialStep,
    screenMode,
    libTab,
    selectedCatalogBook,
    dossierAction,
    libCursor,
    catalogResults.length,
    sysTab,
    themeSubTab,
    sysCursor,
    settings.musicEnabled,
  ]);

  const handleMarkOrContextualAction = useCallback(() => {
    if (!isPoweredOn) {
      nudgePowerButton();
      return;
    }
    if (tutorialStep !== null) {
      audioEngine.playModeClick();
      dismissTutorial();
      return;
    }
    if (screenMode === 'sys') {
      audioEngine.playModeClick();
      handleButtonA();
      return;
    }
    if (screenMode === 'lib' && (libTab === 'starter' || libTab === 'import')) {
      audioEngine.playModeClick();
      handleButtonA();
      return;
    }
    handleToggleMark();
  }, [isPoweredOn, nudgePowerButton, tutorialStep, dismissTutorial, screenMode, handleButtonA, libTab, handleToggleMark]);

  if (showOwnerStats) {
    return <OwnerStatsDashboard onExit={closeOwnerStats} />;
  }

  return (
    <>
      {/* Hidden EPUB file picker triggered from hardware OK / ↵ inside LIB > EPUB */}
      <input
        ref={epubInputRef}
        type="file"
        accept=".epub,application/epub+zip"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImportEpub(f);
          e.target.value = '';
        }}
      />

      <Chassis
        chassisTheme={settings.chassisTheme}
        tiltLightEnabled={settings.tiltLightEnabled}
        isLandscapeFolio={isLandscapeFolio}
        screenMode={screenMode}
        isBusy={Boolean(transferState?.active) || catalogLoading}
        powerState={powerState}
        powerHintNonce={powerHintNonce}
        currentPage={currentPage}
        totalPages={pages.length}
        readPercent={readPercent}
        odometerMode={odometerMode}
        isBookmarked={isCurrentBookmarked}
        menuActive={menuActive}
        primaryActionLabel={primaryActionLabel}
        prevPaddleLabel={prevPaddleLabel}
        nextPaddleLabel={nextPaddleLabel}
        markPaddleLabel={markPaddleLabel}
        forceTyping={forceTyping}
        onTypingModeChange={(typing) => {
          if (!isPoweredOn) return;
          setForceTyping(typing);
          if (typing && screenMode === 'lib' && libTab !== 'catalog') {
            setLibTab('catalog');
            setSelectedCatalogBook(null);
            setLibCursor(2);
          } else if (typing && screenMode === 'sys') {
            setScreenMode('lib');
            setLibTab('catalog');
            setSelectedCatalogBook(null);
            setLibCursor(2);
          }
        }}
        onToggleLib={handleToggleLib}
        onToggleSys={handleToggleSys}
        onTogglePower={handleTogglePower}
        onPrevPage={handlePrevPaddle}
        onNextPage={handleNextPaddle}
        onRollerStep={handleRollerStep}
        onToggleMark={handleMarkOrContextualAction}
        onOdometerClick={() => {
          if (!isPoweredOn) {
            audioEngine.playDeadSwitchClick();
            nudgePowerButton();
            return;
          }
          audioEngine.unlock(false);
          audioEngine.playModeClick();
          setOdometerMode((m) => (m === 'percent' ? 'page' : 'percent'));
        }}
        onKeyboardAction={handleHardwareKey}
      >
        <EInkScreen
          mode={screenMode}
          libTab={libTab}
          sysTab={sysTab}
          themeSubTab={themeSubTab}
          powerState={powerState}
          flashNonce={flashNonce}
          bootNonce={bootNonce}
          powerOffNonce={powerOffNonce}
          settings={settings}
          isDualSpread={isDualSpread}
          libCursor={libCursor}
          sysCursor={sysCursor}
          dossierAction={dossierAction}
          activeBook={activeBook}
          pages={pages}
          currentPage={currentPage}
          isCurrentBookmarked={isCurrentBookmarked}
          onMeasureReadingArea={handleMeasureReadingArea}
          goToPageOpen={goToPageOpen}
          goToPageInput={goToPageInput}
          starterBooks={STARTER_BOOKS}
          deviceBooks={deviceBooks}
          bookmarks={bookmarks}
          catalogQuery={catalogQuery}
          catalogCollectionLabel={activeCollection.label}
          catalogLetter={activeLetter}
          catalogResults={catalogResults}
          catalogTotalCount={catalogTotalCount}
          catalogLoading={catalogLoading}
          catalogError={catalogError}
          catalogPage={catalogPage}
          catalogHasNext={catalogHasNext}
          catalogHasPrev={catalogHasPrev}
          selectedCatalogBook={selectedCatalogBook}
          transferState={transferState}
          tutorialStep={tutorialStep}
          motionStatus={motionStatus}
        />
      </Chassis>
    </>
  );
};

export default App;
