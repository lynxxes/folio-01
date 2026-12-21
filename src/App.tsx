import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chassis } from './components/Chassis';
import { EInkScreen } from './components/EInkScreen';
import { HardwareKeyAction } from './components/MiniKeyboard';
import { STARTER_BOOKS } from './data/starterBooks';
import { audioEngine } from './services/AudioEngine';
import { importEpubFile } from './services/EpubImporter';
import { fetchGutenbergBook, searchGutenbergCatalog } from './services/GutenbergService';
import { findPageForRatio, paginateBook } from './services/PaginationEngine';
import { formatBytes, storageService } from './services/StorageService';
import { applyThemesToDocument } from './services/ThemeEngine';
import {
  Book,
  BookmarkItem,
  FolioSettings,
  GutendexBook,
  LibTab,
  PageContent,
  ScreenMode,
  StoredBookMeta,
  SysTab,
} from './types/folio';

const LIB_TABS: LibTab[] = ['on-device', 'starter', 'catalog', 'bookmarks', 'import'];
const SYS_TABS: SysTab[] = ['display', 'themes', 'audio', 'hardware'];

function getIsLandscapeFolio(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth >= 720 && window.innerWidth > window.innerHeight;
}

export const App: React.FC = () => {
  const [settings, setSettings] = useState<FolioSettings>(() => storageService.loadSettings());
  const [isLandscapeFolio, setIsLandscapeFolio] = useState<boolean>(getIsLandscapeFolio);
  const [screenMode, setScreenMode] = useState<ScreenMode>('read');
  const [libTab, setLibTab] = useState<LibTab>('catalog');
  const [sysTab, setSysTab] = useState<SysTab>('themes');
  const [isSleeping, setIsSleeping] = useState(false);
  const [flashNonce, setFlashNonce] = useState(0);

  // Active Book & Pagination
  const [activeBook, setActiveBook] = useState<Book>(STARTER_BOOKS[0]);
  const [readingArea, setReadingArea] = useState<{ width: number; height: number }>({
    width: 320,
    height: 360,
  });
  const [currentPage, setCurrentPage] = useState(0);
  const readingRatioRef = useRef<number>(0);

  // Go-to-page quick overlay inside e-ink screen
  const [goToPageOpen, setGoToPageOpen] = useState(false);
  const [goToPageInput, setGoToPageInput] = useState('');

  // Persisted IndexedDB device library & Bookmarks
  const [deviceBooks, setDeviceBooks] = useState<StoredBookMeta[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() => storageService.loadBookmarks());

  // Gutenberg Catalog state
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogResults, setCatalogResults] = useState<GutendexBook[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogHasNext, setCatalogHasNext] = useState(false);
  const [catalogHasPrev, setCatalogHasPrev] = useState(false);
  const [selectedCatalogBook, setSelectedCatalogBook] = useState<GutendexBook | null>(null);
  const [selectedListIndex, setSelectedListIndex] = useState(0);
  const catalogLoadedOnceRef = useRef(false);
  const searchAbortRef = useRef<AbortController | null>(null);

  // Active download / stream / EPUB transfer progress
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

  const triggerEInkFlash = useCallback(() => {
    setFlashNonce((n) => n + 1);
    audioEngine.playEInkRefresh();
  }, []);

  // Unlock Web Audio cleanly on first user gesture and play subtle hardware startup sequence
  useEffect(() => {
    const handleFirstGesture = () => {
      if (!audioEngine.isUnlocked()) {
        audioEngine.unlock(true);
        triggerEInkFlash();
      }
      window.removeEventListener('pointerdown', handleFirstGesture, true);
      window.removeEventListener('keydown', handleFirstGesture, true);
    };
    window.addEventListener('pointerdown', handleFirstGesture, true);
    window.addEventListener('keydown', handleFirstGesture, true);
    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture, true);
      window.removeEventListener('keydown', handleFirstGesture, true);
    };
  }, [triggerEInkFlash]);

  // Apply Chassis & Screen themes + sync AudioEngine config
  useEffect(() => {
    applyThemesToDocument(settings.chassisTheme, settings.screenTheme);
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

  // Responsive viewport listener for iPad / Desktop Landscape Two-Page Folio Mode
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

  // Measure reading surface callback
  const handleMeasureReadingArea = useCallback((width: number, height: number) => {
    setReadingArea((prev) => {
      if (Math.abs(prev.width - width) < 3 && Math.abs(prev.height - height) < 3) {
        return prev;
      }
      return { width, height };
    });
  }, []);

  // Dynamic Client-Side Pagination matched to exact e-ink dimensions
  const { pages, totalChars } = useMemo(() => {
    return paginateBook(activeBook, {
      columnWidth: readingArea.width,
      columnHeight: readingArea.height,
      fontSize: settings.fontSize,
      lineHeight: settings.lineHeight,
      fontFamily: "'Crimson Pro', Georgia, serif",
    });
  }, [activeBook, readingArea.width, readingArea.height, settings.fontSize, settings.lineHeight]);

  // Reflow-safe position restoration when pagination changes
  useEffect(() => {
    const mapped = findPageForRatio(pages, totalChars, readingRatioRef.current);
    const aligned = isDualSpread ? mapped - (mapped % 2) : mapped;
    setCurrentPage(Math.max(0, Math.min(pages.length - 1, aligned)));
  }, [pages, totalChars, isDualSpread]);

  // Persist reading progress whenever page changes
  const commitPage = useCallback(
    (nextIdx: number, withFlash = true) => {
      const maxIdx = Math.max(0, pages.length - 1);
      let clamped = Math.max(0, Math.min(maxIdx, nextIdx));
      if (isDualSpread && clamped % 2 === 1 && clamped > 0) {
        clamped -= 1;
      }
      setCurrentPage(clamped);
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
    [pages, totalChars, activeBook.id, isDualSpread, triggerEInkFlash]
  );

  // Gutenberg Catalog fetching
  const runCatalogFetch = useCallback(async (query: string, page: number) => {
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    setCatalogLoading(true);
    setCatalogError(null);
    setSelectedCatalogBook(null);
    setSelectedListIndex(0);

    try {
      const res = await searchGutenbergCatalog(query, page, controller.signal);
      setCatalogResults(res.results);
      setCatalogHasNext(Boolean(res.next));
      setCatalogHasPrev(Boolean(res.previous));
      setCatalogPage(page);
      catalogLoadedOnceRef.current = true;
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      setCatalogError(err instanceof Error ? err.message : 'Unable to reach Gutendex catalog.');
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  // Load initial popular Gutenberg catalog when entering LIB > CATALOG
  useEffect(() => {
    if (screenMode === 'lib' && libTab === 'catalog' && !catalogLoadedOnceRef.current) {
      runCatalogFetch('', 1);
    }
  }, [screenMode, libTab, runCatalogFetch]);

  // Debounced live search when typing catalogQuery
  useEffect(() => {
    if (screenMode !== 'lib' || libTab !== 'catalog') return;
    if (!catalogLoadedOnceRef.current && !catalogQuery) return;
    const t = window.setTimeout(() => {
      runCatalogFetch(catalogQuery, 1);
    }, 420);
    return () => clearTimeout(t);
  }, [catalogQuery, screenMode, libTab, runCatalogFetch]);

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
      triggerEInkFlash();
    },
    [triggerEInkFlash]
  );

  // Stream vs Download Gutenberg book
  const handleFetchCatalogBook = useCallback(
    async (gBook: GutendexBook, mode: 'stream' | 'download') => {
      audioEngine.playModeClick();
      setTransferState({
        active: true,
        label: mode === 'download' ? 'DOWNLOADING TO DEVICE' : 'STREAMING INTO MEMORY',
        percent: 4,
        detail: gBook.title,
      });

      try {
        const fetched = await fetchGutenbergBook(gBook, mode, (pct, bytes) => {
          setTransferState({
            active: true,
            label: mode === 'download' ? 'DOWNLOADING TO DEVICE' : 'STREAMING INTO MEMORY',
            percent: pct,
            detail: `${gBook.title} · ${formatBytes(bytes)}`,
          });
        });

        if (mode === 'download') {
          await storageService.saveBookToDevice(fetched);
          const updatedList = await storageService.listDeviceBooks();
          setDeviceBooks(updatedList);
        }

        setTransferState(null);
        openBook(fetched, 0);
      } catch (err) {
        setTransferState(null);
        setCatalogError(
          err instanceof Error ? err.message : 'Failed to retrieve Gutenberg volume.'
        );
      }
    },
    [openBook]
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
      audioEngine.playModeClick();
      const loaded = await storageService.getBookFromDevice(id);
      if (loaded) openBook(loaded);
    },
    [openBook]
  );

  const handleDeleteDeviceBook = useCallback(async (id: string) => {
    audioEngine.playModeClick();
    await storageService.deleteDeviceBook(id);
    const list = await storageService.listDeviceBooks();
    setDeviceBooks(list);
  }, []);

  // Bookmark check & toggle (amber MARK button)
  const isCurrentBookmarked = useMemo(() => {
    return bookmarks.some(
      (b) =>
        b.bookId === activeBook.id &&
        (b.pageIndex === currentPage || (isDualSpread && b.pageIndex === currentPage + 1))
    );
  }, [bookmarks, activeBook.id, currentPage, isDualSpread]);

  const handleToggleMark = useCallback(() => {
    audioEngine.unlock(false);
    if (isSleeping) return;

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
        pg?.blocks
          .find((bl) => bl.type === 'paragraph')
          ?.text.slice(0, 110) ?? activeBook.title;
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
    }
  }, [isSleeping, bookmarks, activeBook, currentPage, isDualSpread, pages, totalChars]);

  const handleJumpToBookmark = useCallback(
    async (bm: BookmarkItem) => {
      audioEngine.playModeClick();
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
      audioEngine.playKeyTap('action');
      const next = bookmarks.filter((b) => b.id !== id);
      setBookmarks(next);
      storageService.saveBookmarks(next);
    },
    [bookmarks]
  );

  // Page navigation helpers
  const stepReadingPages = useCallback(
    (delta: number, flash = true) => {
      if (isSleeping) return;
      if (screenMode === 'read') {
        commitPage(currentPage + delta, flash);
      } else if (screenMode === 'lib' && libTab === 'catalog' && !selectedCatalogBook) {
        if (delta > 0 && catalogHasNext) runCatalogFetch(catalogQuery, catalogPage + 1);
        if (delta < 0 && catalogHasPrev) runCatalogFetch(catalogQuery, catalogPage - 1);
      } else if (screenMode === 'sys') {
        const idx = SYS_TABS.indexOf(sysTab);
        const nextIdx = (idx + (delta > 0 ? 1 : -1) + SYS_TABS.length) % SYS_TABS.length;
        setSysTab(SYS_TABS[nextIdx]);
        triggerEInkFlash();
      }
    },
    [
      isSleeping,
      screenMode,
      commitPage,
      currentPage,
      libTab,
      selectedCatalogBook,
      catalogHasNext,
      catalogHasPrev,
      catalogQuery,
      catalogPage,
      runCatalogFetch,
      sysTab,
      triggerEInkFlash,
    ]
  );

  const handlePrevPage = useCallback(() => {
    stepReadingPages(isDualSpread ? -2 : -1, true);
  }, [stepReadingPages, isDualSpread]);

  const handleNextPage = useCallback(() => {
    stepReadingPages(isDualSpread ? 2 : 1, true);
  }, [stepReadingPages, isDualSpread]);

  const handleRollerStep = useCallback(
    (delta: number) => {
      if (isSleeping) return;
      if (screenMode === 'read') {
        const scaled = isDualSpread ? delta * 2 : delta;
        // Skip heavy e-ink flash on rapid roller ticks so scrubbing feels liquid-fast
        commitPage(currentPage + scaled, Math.abs(delta) === 1 && !isDualSpread);
      } else if (screenMode === 'lib') {
        setSelectedListIndex((i) => Math.max(0, i + (delta > 0 ? 1 : -1)));
      }
    },
    [isSleeping, screenMode, isDualSpread, commitPage, currentPage]
  );

  // Top Bar LIB / SYS / PWR handlers
  const handleToggleLib = useCallback(() => {
    if (isSleeping) {
      setIsSleeping(false);
      audioEngine.playStartup();
    }
    setGoToPageOpen(false);
    setScreenMode((m) => (m === 'lib' ? 'read' : 'lib'));
    triggerEInkFlash();
  }, [isSleeping, triggerEInkFlash]);

  const handleToggleSys = useCallback(() => {
    if (isSleeping) {
      setIsSleeping(false);
      audioEngine.playStartup();
    }
    setGoToPageOpen(false);
    setScreenMode((m) => (m === 'sys' ? 'read' : 'sys'));
    triggerEInkFlash();
  }, [isSleeping, triggerEInkFlash]);

  const handleTogglePower = useCallback(() => {
    audioEngine.unlock(false);
    setIsSleeping((prev) => {
      const next = !prev;
      if (next) {
        audioEngine.playPowerOff();
      } else {
        audioEngine.playStartup();
        triggerEInkFlash();
      }
      return next;
    });
  }, [triggerEInkFlash]);

  const handleWakeFromSleep = useCallback(() => {
    audioEngine.unlock(false);
    setIsSleeping(false);
    audioEngine.playStartup();
    triggerEInkFlash();
  }, [triggerEInkFlash]);

  // Go-To-Page submission
  const handleSubmitGoToPage = useCallback(() => {
    const num = parseInt(goToPageInput, 10);
    if (!Number.isNaN(num) && num >= 1) {
      commitPage(num - 1, true);
    }
    setGoToPageOpen(false);
    setGoToPageInput('');
  }, [goToPageInput, commitPage]);

  // iOS DeviceOrientation permission request inside SYS > HARDWARE
  const handleRequestMotionPermission = useCallback(async () => {
    audioEngine.playModeClick();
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

  // Unified Keyboard Handler (Mini Chicklet Keyboard + Physical Desktop/iPad Keyboard)
  const handleHardwareKey = useCallback(
    (action: HardwareKeyAction) => {
      if (isSleeping) {
        handleWakeFromSleep();
        return;
      }

      // 1. Go-To-Page modal active inside e-ink screen
      if (goToPageOpen && screenMode === 'read') {
        if (action.type === 'char' && /^[0-9]$/.test(action.value)) {
          setGoToPageInput((prev) => (prev + action.value).slice(0, 4));
        } else if (action.type === 'backspace') {
          setGoToPageInput((prev) => prev.slice(0, -1));
        } else if (action.type === 'enter') {
          handleSubmitGoToPage();
        }
        return;
      }

      // 2. Reading mode
      if (screenMode === 'read') {
        if (action.type === 'arrow') {
          if (action.dir === 'right' || action.dir === 'down') handleNextPage();
          if (action.dir === 'left' || action.dir === 'up') handlePrevPage();
        } else if (action.type === 'space') {
          handleNextPage();
        } else if (action.type === 'char') {
          if (/^[0-9]$/.test(action.value)) {
            setGoToPageOpen(true);
            setGoToPageInput(action.value);
          } else {
            // Instant jump into Live Project Gutenberg search as soon as user starts typing!
            setScreenMode('lib');
            setLibTab('catalog');
            setSelectedCatalogBook(null);
            setCatalogQuery(action.value);
            triggerEInkFlash();
          }
        }
        return;
      }

      // 3. Library mode
      if (screenMode === 'lib') {
        if (action.type === 'char') {
          if (libTab !== 'catalog') setLibTab('catalog');
          setSelectedCatalogBook(null);
          setCatalogQuery((q) => q + action.value);
        } else if (action.type === 'space') {
          if (libTab === 'catalog') setCatalogQuery((q) => q + ' ');
        } else if (action.type === 'backspace') {
          if (selectedCatalogBook) {
            setSelectedCatalogBook(null);
          } else if (libTab === 'catalog') {
            setCatalogQuery((q) => q.slice(0, -1));
          }
        } else if (action.type === 'arrow') {
          if (action.dir === 'down') {
            setSelectedListIndex((i) => i + 1);
          } else if (action.dir === 'up') {
            setSelectedListIndex((i) => Math.max(0, i - 1));
          } else if (action.dir === 'right') {
            const idx = LIB_TABS.indexOf(libTab);
            setLibTab(LIB_TABS[(idx + 1) % LIB_TABS.length]);
            setSelectedListIndex(0);
            triggerEInkFlash();
          } else if (action.dir === 'left') {
            const idx = LIB_TABS.indexOf(libTab);
            setLibTab(LIB_TABS[(idx - 1 + LIB_TABS.length) % LIB_TABS.length]);
            setSelectedListIndex(0);
            triggerEInkFlash();
          }
        } else if (action.type === 'enter') {
          if (libTab === 'catalog') {
            if (selectedCatalogBook) {
              handleFetchCatalogBook(selectedCatalogBook, 'stream');
            } else if (catalogResults[selectedListIndex]) {
              setSelectedCatalogBook(catalogResults[selectedListIndex]);
            } else {
              runCatalogFetch(catalogQuery, 1);
            }
          } else if (libTab === 'starter' && STARTER_BOOKS[selectedListIndex]) {
            openBook(STARTER_BOOKS[selectedListIndex]);
          } else if (libTab === 'on-device' && deviceBooks[selectedListIndex]) {
            handleOpenDeviceBook(deviceBooks[selectedListIndex].id);
          }
        }
        return;
      }

      // 4. System menu mode
      if (screenMode === 'sys') {
        if (action.type === 'arrow') {
          if (action.dir === 'right') {
            const idx = SYS_TABS.indexOf(sysTab);
            setSysTab(SYS_TABS[(idx + 1) % SYS_TABS.length]);
            triggerEInkFlash();
          } else if (action.dir === 'left') {
            const idx = SYS_TABS.indexOf(sysTab);
            setSysTab(SYS_TABS[(idx - 1 + SYS_TABS.length) % SYS_TABS.length]);
            triggerEInkFlash();
          }
        }
      }
    },
    [
      isSleeping,
      handleWakeFromSleep,
      goToPageOpen,
      screenMode,
      handleSubmitGoToPage,
      handleNextPage,
      handlePrevPage,
      triggerEInkFlash,
      libTab,
      selectedCatalogBook,
      catalogResults,
      selectedListIndex,
      handleFetchCatalogBook,
      runCatalogFetch,
      catalogQuery,
      openBook,
      deviceBooks,
      handleOpenDeviceBook,
      sysTab,
    ]
  );

  // Physical Keyboard bindings (Desktop & iPad hardware keyboards)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const activeEl = document.activeElement;
      const isTypingInInput =
        activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement;

      if (e.key === 'Escape') {
        if (goToPageOpen) {
          setGoToPageOpen(false);
        } else if (selectedCatalogBook) {
          setSelectedCatalogBook(null);
        } else if (screenMode !== 'read') {
          setScreenMode('read');
          triggerEInkFlash();
        }
        return;
      }

      if (isTypingInInput) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        audioEngine.playPaddle('next');
        handleHardwareKey({ type: 'arrow', dir: 'right' });
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        audioEngine.playPaddle('prev');
        handleHardwareKey({ type: 'arrow', dir: 'left' });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        audioEngine.playKeyTap('action');
        handleHardwareKey({ type: 'arrow', dir: 'up' });
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        audioEngine.playKeyTap('action');
        handleHardwareKey({ type: 'arrow', dir: 'down' });
      } else if (e.key === ' ') {
        e.preventDefault();
        audioEngine.playKeyTap('space');
        handleHardwareKey({ type: 'space' });
      } else if (e.key === 'Enter') {
        e.preventDefault();
        audioEngine.playKeyTap('action');
        handleHardwareKey({ type: 'enter' });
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
  }, [handleHardwareKey, goToPageOpen, selectedCatalogBook, screenMode, triggerEInkFlash]);

  const handleUpdateSettings = useCallback(
    (partial: Partial<FolioSettings>) => {
      audioEngine.unlock(false);
      audioEngine.playKeyTap('action');
      setSettings((prev) => ({ ...prev, ...partial }));
      if (partial.screenTheme || partial.fontSize || partial.lineHeight || partial.marginLevel) {
        triggerEInkFlash();
      }
    },
    [triggerEInkFlash]
  );

  return (
    <Chassis
      chassisTheme={settings.chassisTheme}
      tiltLightEnabled={settings.tiltLightEnabled}
      isLandscapeFolio={isLandscapeFolio}
      screenMode={screenMode}
      isBusy={Boolean(transferState?.active) || catalogLoading}
      isSleeping={isSleeping}
      currentPage={currentPage}
      totalPages={pages.length}
      isBookmarked={isCurrentBookmarked}
      onToggleLib={handleToggleLib}
      onToggleSys={handleToggleSys}
      onTogglePower={handleTogglePower}
      onPrevPage={handlePrevPage}
      onNextPage={handleNextPage}
      onRollerStep={handleRollerStep}
      onToggleMark={handleToggleMark}
      onOdometerClick={() => {
        audioEngine.playKeyTap('action');
        if (screenMode !== 'read') setScreenMode('read');
        setGoToPageOpen((o) => !o);
        setGoToPageInput('');
      }}
      onKeyboardAction={handleHardwareKey}
    >
      <EInkScreen
        mode={screenMode}
        libTab={libTab}
        sysTab={sysTab}
        isSleeping={isSleeping}
        flashNonce={flashNonce}
        settings={settings}
        isDualSpread={isDualSpread}
        activeBook={activeBook}
        pages={pages}
        currentPage={currentPage}
        isCurrentBookmarked={isCurrentBookmarked}
        onMeasureReadingArea={handleMeasureReadingArea}
        goToPageOpen={goToPageOpen}
        goToPageInput={goToPageInput}
        onCloseGoToPage={() => setGoToPageOpen(false)}
        onSubmitGoToPage={handleSubmitGoToPage}
        onSelectLibTab={(tab) => {
          audioEngine.playKeyTap('action');
          setLibTab(tab);
          setSelectedListIndex(0);
          setSelectedCatalogBook(null);
          triggerEInkFlash();
        }}
        starterBooks={STARTER_BOOKS}
        deviceBooks={deviceBooks}
        bookmarks={bookmarks}
        catalogQuery={catalogQuery}
        catalogResults={catalogResults}
        catalogLoading={catalogLoading}
        catalogError={catalogError}
        catalogPage={catalogPage}
        catalogHasNext={catalogHasNext}
        catalogHasPrev={catalogHasPrev}
        selectedCatalogBook={selectedCatalogBook}
        selectedListIndex={selectedListIndex}
        transferState={transferState}
        onCatalogQueryChange={setCatalogQuery}
        onCatalogSearchSubmit={() => runCatalogFetch(catalogQuery, 1)}
        onCatalogPageChange={(p) => runCatalogFetch(catalogQuery, p)}
        onSelectCatalogBook={(b) => {
          audioEngine.playKeyTap('action');
          setSelectedCatalogBook(b);
          triggerEInkFlash();
        }}
        onStreamCatalogBook={(b) => handleFetchCatalogBook(b, 'stream')}
        onDownloadCatalogBook={(b) => handleFetchCatalogBook(b, 'download')}
        onOpenStarterBook={(b) => {
          audioEngine.playModeClick();
          openBook(b);
        }}
        onOpenDeviceBook={handleOpenDeviceBook}
        onDeleteDeviceBook={handleDeleteDeviceBook}
        onJumpToBookmark={handleJumpToBookmark}
        onDeleteBookmark={handleDeleteBookmark}
        onImportEpubFile={handleImportEpub}
        onReturnToReading={() => {
          audioEngine.playModeClick();
          setScreenMode('read');
          triggerEInkFlash();
        }}
        onSelectSysTab={(tab) => {
          audioEngine.playKeyTap('action');
          setSysTab(tab);
          triggerEInkFlash();
        }}
        onUpdateSettings={handleUpdateSettings}
        onRequestMotionPermission={handleRequestMotionPermission}
        motionStatus={motionStatus}
        onTestStartup={() => {
          audioEngine.unlock(false);
          audioEngine.playStartup();
          triggerEInkFlash();
        }}
        onWakeFromSleep={handleWakeFromSleep}
      />
    </Chassis>
  );
};

export default App;
