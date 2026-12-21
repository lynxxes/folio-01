import React, { useEffect, useRef, useState } from 'react';
import {
  CHASSIS_THEMES,
  SCREEN_THEMES,
  THEME_PRESETS,
} from '../services/ThemeEngine';
import { formatAuthorName } from '../services/GutenbergService';
import { formatBytes } from '../services/StorageService';
import {
  AudioLevel,
  Book,
  BookmarkItem,
  FolioSettings,
  GutendexBook,
  LibTab,
  MusicPreset,
  PageContent,
  ScreenMode,
  StoredBookMeta,
  SysTab,
} from '../types/folio';

interface EInkScreenProps {
  mode: ScreenMode;
  libTab: LibTab;
  sysTab: SysTab;
  isSleeping: boolean;
  flashNonce: number;
  settings: FolioSettings;
  isDualSpread: boolean;

  // Reading state
  activeBook: Book;
  pages: PageContent[];
  currentPage: number;
  isCurrentBookmarked: boolean;
  onMeasureReadingArea: (width: number, height: number) => void;
  goToPageOpen: boolean;
  goToPageInput: string;
  onCloseGoToPage: () => void;
  onSubmitGoToPage: () => void;

  // Library state
  onSelectLibTab: (tab: LibTab) => void;
  starterBooks: Book[];
  deviceBooks: StoredBookMeta[];
  bookmarks: BookmarkItem[];
  catalogQuery: string;
  catalogResults: GutendexBook[];
  catalogLoading: boolean;
  catalogError: string | null;
  catalogPage: number;
  catalogHasNext: boolean;
  catalogHasPrev: boolean;
  selectedCatalogBook: GutendexBook | null;
  selectedListIndex: number;
  transferState: {
    active: boolean;
    label: string;
    percent: number;
    detail: string;
  } | null;

  onCatalogQueryChange: (q: string) => void;
  onCatalogSearchSubmit: () => void;
  onCatalogPageChange: (page: number) => void;
  onSelectCatalogBook: (book: GutendexBook | null) => void;
  onStreamCatalogBook: (book: GutendexBook) => void;
  onDownloadCatalogBook: (book: GutendexBook) => void;
  onOpenStarterBook: (book: Book) => void;
  onOpenDeviceBook: (id: string) => void;
  onDeleteDeviceBook: (id: string) => void;
  onJumpToBookmark: (bm: BookmarkItem) => void;
  onDeleteBookmark: (id: string) => void;
  onImportEpubFile: (file: File) => void;
  onReturnToReading: () => void;

  // System state
  onSelectSysTab: (tab: SysTab) => void;
  onUpdateSettings: (partial: Partial<FolioSettings>) => void;
  onRequestMotionPermission: () => void;
  motionStatus: string;
  onTestStartup: () => void;
  onWakeFromSleep: () => void;
}

const BookmarkRibbon: React.FC = () => (
  <svg
    className="absolute top-0 right-3 z-10 w-5 h-9 drop-shadow-sm pointer-events-none"
    viewBox="0 0 20 36"
    aria-label="Page bookmarked"
  >
    <path
      d="M 1 0 L 19 0 L 19 34 L 10 26.5 L 1 34 Z"
      fill="var(--screen-accent)"
      stroke="var(--screen-ink)"
      strokeWidth="0.9"
    />
    <line
      x1="5"
      y1="0"
      x2="5"
      y2="29"
      stroke="rgba(255,255,255,0.28)"
      strokeWidth="0.8"
    />
  </svg>
);

const PageColumn: React.FC<{
  page: PageContent | undefined;
  fontSize: number;
  lineHeight: number;
  contrast: FolioSettings['contrast'];
  isRightPage?: boolean;
}> = ({ page, fontSize, lineHeight, contrast }) => {
  if (!page) {
    return (
      <div className="flex-1 min-w-0 flex items-center justify-center opacity-35 font-mono text-[10px] tracking-[0.2em]">
        — FINIS —
      </div>
    );
  }

  const contrastOpacity = contrast === 'soft' ? 0.84 : contrast === 'crisp' ? 1 : 0.94;
  const fontWeight = contrast === 'crisp' ? 500 : 400;

  return (
    <div
      className="flex-1 min-w-0 h-full overflow-hidden flex flex-col justify-start"
      style={{
        fontFamily: 'var(--font-serif)',
        fontSize: `${fontSize}px`,
        lineHeight,
        opacity: contrastOpacity,
        fontWeight,
      }}
    >
      {page.blocks.map((block, idx) => {
        if (block.type === 'chapter-heading') {
          return (
            <div
              key={idx}
              style={{
                marginTop: `${Math.round(fontSize * 0.25)}px`,
                marginBottom: `${Math.round(fontSize * 0.65)}px`,
                paddingBottom: `${Math.round(fontSize * 0.25)}px`,
                borderBottom: '1px solid var(--screen-rule)',
                fontSize: `${Math.round(fontSize * 1.12)}px`,
                lineHeight: 1.25,
                fontWeight: 700,
                letterSpacing: '0.02em',
              }}
            >
              {block.text}
            </div>
          );
        }

        return (
          <p
            key={idx}
            className="m-0 text-justify hyphens-auto"
            style={{
              textIndent: block.isFirstOfParagraph ? `${Math.round(fontSize * 1.15)}px` : '0px',
              marginBottom: `${Math.round(fontSize * 0.42)}px`,
            }}
          >
            {block.text}
          </p>
        );
      })}
    </div>
  );
};

export const EInkScreen: React.FC<EInkScreenProps> = ({
  mode,
  libTab,
  sysTab,
  isSleeping,
  flashNonce,
  settings,
  isDualSpread,
  activeBook,
  pages,
  currentPage,
  isCurrentBookmarked,
  onMeasureReadingArea,
  goToPageOpen,
  goToPageInput,
  onCloseGoToPage,
  onSubmitGoToPage,
  onSelectLibTab,
  starterBooks,
  deviceBooks,
  bookmarks,
  catalogQuery,
  catalogResults,
  catalogLoading,
  catalogError,
  catalogPage,
  catalogHasNext,
  catalogHasPrev,
  selectedCatalogBook,
  selectedListIndex,
  transferState,
  onCatalogQueryChange,
  onCatalogSearchSubmit,
  onCatalogPageChange,
  onSelectCatalogBook,
  onStreamCatalogBook,
  onDownloadCatalogBook,
  onOpenStarterBook,
  onOpenDeviceBook,
  onDeleteDeviceBook,
  onJumpToBookmark,
  onDeleteBookmark,
  onImportEpubFile,
  onReturnToReading,
  onSelectSysTab,
  onUpdateSettings,
  onRequestMotionPermission,
  motionStatus,
  onTestStartup,
  onWakeFromSleep,
}) => {
  const readingBoxRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [themeSubTab, setThemeSubTab] = useState<'presets' | 'chassis' | 'screen'>('presets');
  const [isFlashing, setIsFlashing] = useState(false);

  // Trigger authentic e-ink refresh ghost/flash animation on flashNonce bump
  useEffect(() => {
    if (!settings.einkFlash || flashNonce === 0) return;
    setIsFlashing(true);
    const t = window.setTimeout(() => setIsFlashing(false), 195);
    return () => clearTimeout(t);
  }, [flashNonce, settings.einkFlash]);

  // Dynamically measure exact inner pixel dimensions of reading surface for zero-scroll pagination
  useEffect(() => {
    const el = readingBoxRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        const colW = isDualSpread ? Math.floor((rect.width - 29) / 2) : Math.floor(rect.width);
        onMeasureReadingArea(colW, Math.floor(rect.height));
      }
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isDualSpread, settings.marginLevel, mode, onMeasureReadingArea]);

  const marginPx =
    settings.marginLevel === 'tight' ? 10 : settings.marginLevel === 'wide' ? 24 : 16;

  const totalPages = Math.max(1, pages.length);
  const leftPage = pages[currentPage];
  const rightPage = isDualSpread ? pages[currentPage + 1] : undefined;
  const displayPageNum = String(currentPage + 1).padStart(3, '0');
  const displayTotalNum = String(totalPages).padStart(3, '0');
  const progressPct = Math.round(((currentPage + (isDualSpread ? 2 : 1)) / totalPages) * 100);
  const clampedPct = Math.min(100, Math.max(1, progressPct));

  const sourceLabel =
    activeBook.source === 'gutenberg-stream'
      ? 'STREAM'
      : activeBook.source === 'gutenberg-download'
        ? 'OFFLINE'
        : activeBook.source === 'epub'
          ? 'EPUB'
          : 'STARTER';

  const totalDeviceBytes = deviceBooks.reduce((acc, b) => acc + (b.byteSize || 0), 0);

  return (
    <div id="folio-eink-panel" className="eink-panel">
      {/* Authentic paper grain, CRT scanlines / DMG LCD dot matrix, and e-ink flash layers */}
      <div className="eink-paper-texture" aria-hidden="true" />
      <div className="eink-stock-fx" aria-hidden="true" />
      <div
        className={`eink-refresh-overlay ${isFlashing ? 'is-flashing' : ''}`}
        aria-hidden="true"
      />

      {/* Hidden EPUB file input triggered strictly from LIB > IMPORT EPUB */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".epub,application/epub+zip"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportEpubFile(f);
          e.target.value = '';
        }}
      />

      {/* ==================================================================
          STANDBY / SLEEP SCREEN
         ================================================================== */}
      {isSleeping ? (
        <div
          onClick={onWakeFromSleep}
          className="relative z-10 flex-1 flex flex-col items-center justify-between p-6 text-center cursor-pointer hw-noselect"
        >
          <div className="w-full flex items-center justify-between font-mono text-[9px] tracking-[0.18em] opacity-65 border-b border-[var(--screen-rule)] pb-2">
            <span>FOLIO-01 // STANDBY</span>
            <span>E-INK RETAINED</span>
          </div>

          <div className="flex flex-col items-center gap-3 my-auto">
            <svg width="58" height="58" viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="1.5">
              <rect x="10" y="8" width="44" height="48" rx="2" />
              <line x1="32" y1="8" x2="32" y2="56" />
              <line x1="16" y1="18" x2="26" y2="18" />
              <line x1="16" y1="24" x2="26" y2="24" />
              <line x1="16" y1="30" x2="24" y2="30" />
              <line x1="38" y1="18" x2="48" y2="18" />
              <line x1="38" y1="24" x2="48" y2="24" />
              <line x1="38" y1="30" x2="46" y2="30" />
              <circle cx="32" cy="44" r="3" fill="currentColor" />
            </svg>
            <div style={{ fontFamily: 'var(--font-serif)' }} className="text-xl font-semibold">
              {activeBook.title}
            </div>
            <div className="font-mono text-[10px] tracking-[0.16em] opacity-70 uppercase">
              {activeBook.author}
            </div>
            <div className="font-mono text-[10px] tracking-[0.14em] opacity-55 mt-1">
              P. {displayPageNum} / {displayTotalNum} · {clampedPct}%
            </div>
          </div>

          <div className="w-full font-mono text-[9px] tracking-[0.2em] opacity-70 border-t border-[var(--screen-rule)] pt-2">
            PRESS PWR OR TAP DISPLAY TO WAKE
          </div>
        </div>
      ) : (
        /* ==================================================================
           ACTIVE E-INK INTERFACE (READ / LIB / SYS)
           ================================================================== */
        <div className="relative z-10 flex-1 min-h-0 flex flex-col">
          {/* ---------------- MODE: READING ---------------- */}
          {mode === 'read' && (
            <div className="relative flex-1 min-h-0 flex flex-col">
              {isCurrentBookmarked && <BookmarkRibbon />}

              {/* Top Reading Header */}
              <div
                className={`shrink-0 flex items-center justify-between gap-2 pl-3.5 pt-2 pb-1.5 border-b border-[var(--screen-rule)] font-mono text-[9px] tracking-[0.12em] transition-[padding] duration-150 ${
                  isCurrentBookmarked ? 'pr-10' : 'pr-3.5'
                }`}
              >
                <span className="truncate font-semibold uppercase">{activeBook.title}</span>
                <div className="flex items-center gap-2 shrink-0 opacity-75">
                  <span className="truncate max-w-[130px] sm:max-w-[220px]">
                    {leftPage?.chapterTitle}
                  </span>
                  <span className="px-1 py-0.5 border border-[var(--screen-rule)] text-[8px]">
                    {sourceLabel}
                  </span>
                </div>
              </div>

              {/* Zero-Scroll Reading Canvas (Measured dynamically via ResizeObserver) */}
              <div
                className="flex-1 min-h-0 flex flex-col overflow-hidden"
                style={{
                  paddingLeft: `${marginPx}px`,
                  paddingRight: `${marginPx}px`,
                  paddingTop: '10px',
                  paddingBottom: '6px',
                }}
              >
                <div ref={readingBoxRef} className="flex-1 min-h-0 w-full flex overflow-hidden">
                  <PageColumn
                    page={leftPage}
                    fontSize={settings.fontSize}
                    lineHeight={settings.lineHeight}
                    contrast={settings.contrast}
                  />
                  {isDualSpread && (
                    <>
                      <div className="folio-spine-gutter" aria-hidden="true" />
                      <PageColumn
                        page={rightPage}
                        fontSize={settings.fontSize}
                        lineHeight={settings.lineHeight}
                        contrast={settings.contrast}
                        isRightPage
                      />
                    </>
                  )}
                </div>
              </div>

              {/* Quick Go-To-Page Overlay strictly inside the e-ink display */}
              {goToPageOpen && (
                <div className="absolute inset-x-4 bottom-9 z-20 p-2.5 border border-[var(--screen-ink)] bg-[var(--screen-bg)] shadow-md flex items-center justify-between gap-2 font-mono text-[11px]">
                  <span className="tracking-[0.12em]">
                    JUMP TO PAGE (1–{totalPages}):{' '}
                    <strong className="px-1.5 py-0.5 bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)]">
                      {goToPageInput || '_'}
                    </strong>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onSubmitGoToPage}
                      className="px-2 py-0.5 border border-[var(--screen-ink)] bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] text-[10px] cursor-pointer"
                    >
                      GO [RET]
                    </button>
                    <button
                      type="button"
                      onClick={onCloseGoToPage}
                      className="px-1.5 py-0.5 border border-[var(--screen-rule)] text-[10px] cursor-pointer"
                    >
                      ESC
                    </button>
                  </div>
                </div>
              )}

              {/* Bottom Reading Footer & Hairline Progress Bar */}
              <div className="shrink-0 px-3.5 pb-2 pt-1 flex flex-col gap-1 font-mono text-[9px] tracking-[0.14em]">
                <div className="w-full h-[2px] bg-[var(--screen-rule)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--screen-ink)] transition-all duration-150"
                    style={{ width: `${clampedPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between opacity-80">
                  <span>
                    {isDualSpread && rightPage
                      ? `P. ${displayPageNum}–${String(currentPage + 2).padStart(3, '0')} / ${displayTotalNum}`
                      : `P. ${displayPageNum} / ${displayTotalNum}`}
                  </span>
                  <span className="flex items-center gap-2">
                    {settings.musicEnabled && <span title="Ambient reading music active">♪ AMBIENT</span>}
                    {isCurrentBookmarked && <span>★ MARKED</span>}
                    <span>{clampedPct}%</span>
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* ---------------- MODE: LIBRARY (LIB) ---------------- */}
          {mode === 'lib' && (
            <div className="flex-1 min-h-0 flex flex-col font-mono">
              {/* Top E-Ink Menu Bar */}
              <div className="shrink-0 flex items-center justify-between px-3 py-1.5 border-b border-[var(--screen-ink)] bg-[var(--screen-bg-2)]">
                <span className="text-[10px] font-bold tracking-[0.16em]">LIB // ARCHIVE</span>
                <button
                  type="button"
                  onClick={onReturnToReading}
                  className="text-[9px] tracking-[0.12em] px-1.5 py-0.5 border border-[var(--screen-ink)] cursor-pointer bg-transparent text-inherit"
                >
                  RESUME READING ✕
                </button>
              </div>

              {/* Sub-Navigation Tabs */}
              <div className="shrink-0 flex items-center border-b border-[var(--screen-rule)] text-[9px] tracking-[0.1em] overflow-x-auto">
                {(
                  [
                    ['on-device', `ON DEVICE (${deviceBooks.length})`],
                    ['starter', 'STARTER'],
                    ['catalog', 'GUTENBERG'],
                    ['bookmarks', `MARKS (${bookmarks.length})`],
                    ['import', 'IMPORT EPUB'],
                  ] as [LibTab, string][]
                ).map(([tab, label]) => (
                  <button
                    key={tab}
                    id={`lib-tab-${tab}`}
                    type="button"
                    onClick={() => onSelectLibTab(tab)}
                    className={`px-2.5 py-1.5 border-r border-[var(--screen-rule)] cursor-pointer whitespace-nowrap transition-colors ${
                      libTab === tab
                        ? 'bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] font-bold'
                        : 'bg-transparent text-inherit opacity-80 hover:opacity-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Inline Transfer / Download / EPUB Progress Banner */}
              {transferState?.active && (
                <div className="shrink-0 px-3 py-2 border-b border-[var(--screen-ink)] bg-[var(--screen-bg-2)] flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[10px] font-bold tracking-[0.12em]">
                    <span>{transferState.label}</span>
                    <span>{transferState.percent}%</span>
                  </div>
                  <div className="w-full h-2 border border-[var(--screen-ink)] p-[1px]">
                    <div
                      className="h-full bg-[var(--screen-ink)] transition-all duration-150"
                      style={{ width: `${transferState.percent}%` }}
                    />
                  </div>
                  <div className="text-[9px] opacity-75">{transferState.detail}</div>
                </div>
              )}

              {/* Tab Content Body */}
              <div className="flex-1 min-h-0 overflow-y-auto eink-scroll p-3 text-[11px]">
                {/* TAB 1: ON DEVICE (IndexedDB) */}
                {libTab === 'on-device' && (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between text-[9px] opacity-75 border-b border-[var(--screen-rule)] pb-1">
                      <span>INDEXEDDB OFFLINE VAULT</span>
                      <span>
                        {deviceBooks.length} VOLS · {formatBytes(totalDeviceBytes)}
                      </span>
                    </div>

                    {deviceBooks.length === 0 ? (
                      <div className="py-6 text-center flex flex-col items-center gap-2 opacity-80">
                        <div className="text-[11px] font-bold tracking-[0.12em]">
                          NO OFFLINE VOLUMES STORED YET
                        </div>
                        <div className="text-[10px] max-w-[280px] leading-relaxed">
                          Download any book from the live GUTENBERG catalog or import a local .EPUB
                          file to read offline forever.
                        </div>
                        <div className="flex gap-2 mt-1">
                          <button
                            type="button"
                            onClick={() => onSelectLibTab('catalog')}
                            className="px-2.5 py-1 border border-[var(--screen-ink)] bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] text-[10px] cursor-pointer"
                          >
                            BROWSE GUTENBERG
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectLibTab('import')}
                            className="px-2.5 py-1 border border-[var(--screen-ink)] text-[10px] cursor-pointer bg-transparent text-inherit"
                          >
                            IMPORT EPUB
                          </button>
                        </div>
                      </div>
                    ) : (
                      deviceBooks.map((item, idx) => {
                        const isSelected = idx === selectedListIndex;
                        const isActive = activeBook.id === item.id;
                        return (
                          <div
                            key={item.id}
                            className={`p-2 border flex items-center justify-between gap-2 ${
                              isSelected
                                ? 'border-[var(--screen-ink)] bg-[var(--screen-bg-2)]'
                                : 'border-[var(--screen-rule)]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => onOpenDeviceBook(item.id)}
                              className="flex-1 min-w-0 text-left bg-transparent border-0 text-inherit cursor-pointer p-0"
                            >
                              <div className="font-bold truncate flex items-center gap-1.5">
                                {isActive && <span>▶</span>}
                                <span>{item.title}</span>
                              </div>
                              <div className="text-[9px] opacity-75 truncate mt-0.5">
                                {item.author} · {item.source === 'epub' ? 'EPUB' : 'GUTENBERG'} ·{' '}
                                {formatBytes(item.byteSize)}
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteDeviceBook(item.id)}
                              className="shrink-0 px-2 py-1 border border-[var(--screen-rule)] text-[9px] cursor-pointer bg-transparent text-inherit hover:bg-[var(--screen-sel-bg)] hover:text-[var(--screen-sel-ink)]"
                              title="Offload from IndexedDB"
                            >
                              OFFLOAD
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {/* TAB 2: STARTER SHELF */}
                {libTab === 'starter' && (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between text-[9px] opacity-75 border-b border-[var(--screen-rule)] pb-1">
                      <span>FACTORY BUNDLED OFFLINE SHELF</span>
                      <span>4 VOLS · READY OFFLINE</span>
                    </div>
                    {starterBooks.map((book, idx) => {
                      const isActive = activeBook.id === book.id;
                      const isSelected = idx === selectedListIndex;
                      return (
                        <div
                          key={book.id}
                          className={`p-2 border flex items-center justify-between gap-2 ${
                            isSelected
                              ? 'border-[var(--screen-ink)] bg-[var(--screen-bg-2)]'
                              : 'border-[var(--screen-rule)]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onOpenStarterBook(book)}
                            className="flex-1 min-w-0 text-left bg-transparent border-0 text-inherit cursor-pointer p-0"
                          >
                            <div className="font-bold truncate flex items-center gap-1.5">
                              {isActive && <span>▶</span>}
                              <span>{book.title}</span>
                            </div>
                            <div className="text-[9px] opacity-75 mt-0.5">
                              {book.author} · {book.year} · {book.chapters.length} CHAPTERS
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenStarterBook(book)}
                            className={`shrink-0 px-2 py-1 border border-[var(--screen-ink)] text-[9px] cursor-pointer ${
                              isActive
                                ? 'bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)]'
                                : 'bg-transparent text-inherit'
                            }`}
                          >
                            {isActive ? 'READING' : 'OPEN'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* TAB 3: LIVE GUTENBERG CATALOG (Gutendex) */}
                {libTab === 'catalog' && (
                  <div className="flex flex-col gap-2">
                    {/* Search Input (wired to hardware chicklet keyboard & physical keyboard) */}
                    <div className="flex items-center gap-1.5 border border-[var(--screen-ink)] p-1 bg-[var(--screen-bg)]">
                      <span className="text-[10px] font-bold pl-1">⌕</span>
                      <input
                        id="catalog-search-input"
                        type="text"
                        value={catalogQuery}
                        onChange={(e) => onCatalogQueryChange(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') onCatalogSearchSubmit();
                        }}
                        placeholder="TYPE ON CHICKLET KEYBOARD TO SEARCH..."
                        className="flex-1 min-w-0 bg-transparent border-0 outline-none text-[10px] font-mono text-inherit placeholder:opacity-50"
                      />
                      {catalogQuery && (
                        <button
                          type="button"
                          onClick={() => onCatalogQueryChange('')}
                          className="px-1 text-[9px] opacity-70 bg-transparent border-0 text-inherit cursor-pointer"
                        >
                          CLR
                        </button>
                      )}
                      <button
                        id="catalog-search-go"
                        type="button"
                        onClick={onCatalogSearchSubmit}
                        className="px-2 py-0.5 bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] text-[9px] font-bold border-0 cursor-pointer"
                      >
                        SEARCH
                      </button>
                    </div>

                    {/* Selected Book Dossier View: STREAM vs DOWNLOAD */}
                    {selectedCatalogBook ? (
                      <div className="border border-[var(--screen-ink)] p-2.5 flex flex-col gap-2 bg-[var(--screen-bg-2)]">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-[9px] opacity-70">
                              GUTENBERG ARCHIVE // ID #{selectedCatalogBook.id}
                            </div>
                            <div
                              className="text-[15px] font-bold leading-snug mt-0.5"
                              style={{ fontFamily: 'var(--font-serif)' }}
                            >
                              {selectedCatalogBook.title}
                            </div>
                            <div className="text-[10px] opacity-80 mt-0.5">
                              {selectedCatalogBook.authors
                                .map((a) => formatAuthorName(a.name))
                                .join(', ') || 'Unknown Author'}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onSelectCatalogBook(null)}
                            className="px-1.5 py-0.5 border border-[var(--screen-rule)] text-[9px] cursor-pointer bg-transparent text-inherit"
                          >
                            ◀ BACK
                          </button>
                        </div>

                        <div className="text-[9px] opacity-75 border-y border-[var(--screen-rule)] py-1.5 flex flex-wrap gap-x-3 gap-y-1">
                          <span>LANG: {(selectedCatalogBook.languages?.[0] || 'EN').toUpperCase()}</span>
                          <span>DL: {selectedCatalogBook.download_count.toLocaleString()}</span>
                          {selectedCatalogBook.subjects?.[0] && (
                            <span className="truncate max-w-full">
                              SUBJ: {selectedCatalogBook.subjects[0]}
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            id="btn-gutenberg-stream"
                            type="button"
                            disabled={transferState?.active}
                            onClick={() => onStreamCatalogBook(selectedCatalogBook)}
                            className="p-2 border border-[var(--screen-ink)] bg-transparent text-inherit cursor-pointer flex flex-col items-center gap-0.5 hover:bg-[var(--screen-sel-bg)] hover:text-[var(--screen-sel-ink)] disabled:opacity-40"
                          >
                            <span className="text-[10px] font-bold tracking-[0.14em]">
                              [ STREAM ]
                            </span>
                            <span className="text-[8px] opacity-75">READ IN RAM · 0 KB DISK</span>
                          </button>

                          <button
                            id="btn-gutenberg-download"
                            type="button"
                            disabled={transferState?.active}
                            onClick={() => onDownloadCatalogBook(selectedCatalogBook)}
                            className="p-2 border border-[var(--screen-ink)] bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] cursor-pointer flex flex-col items-center gap-0.5 disabled:opacity-40"
                          >
                            <span className="text-[10px] font-bold tracking-[0.14em]">
                              [ DOWNLOAD ]
                            </span>
                            <span className="text-[8px] opacity-85">SAVE TO INDEXEDDB OFFLINE</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* Catalog Results List */
                      <>
                        {catalogLoading && (
                          <div className="py-5 text-center text-[10px] tracking-[0.16em] opacity-75">
                            QUERYING GUTENDEX ARCHIVE...
                          </div>
                        )}

                        {catalogError && !catalogLoading && (
                          <div className="p-2.5 border border-[var(--screen-ink)] text-[10px]">
                            <div className="font-bold">CATALOG LINK INTERRUPTED</div>
                            <div className="opacity-80 mt-0.5">{catalogError}</div>
                            <div className="opacity-70 mt-1 text-[9px]">
                              Offline? Switch to STARTER or ON DEVICE tabs.
                            </div>
                          </div>
                        )}

                        {!catalogLoading && !catalogError && catalogResults.length === 0 && (
                          <div className="py-5 text-center text-[10px] opacity-75">
                            NO VOLUMES MATCHED "{catalogQuery}"
                          </div>
                        )}

                        {!catalogLoading &&
                          catalogResults.map((item, idx) => {
                            const isSelected = idx === selectedListIndex;
                            const isDownloaded = deviceBooks.some(
                              (d) => d.gutenbergId === item.id
                            );
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => onSelectCatalogBook(item)}
                                className={`w-full text-left p-2 border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                  isSelected
                                    ? 'border-[var(--screen-ink)] bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)]'
                                    : 'border-[var(--screen-rule)] bg-transparent text-inherit hover:bg-[var(--screen-bg-2)]'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="font-bold truncate text-[11px]">{item.title}</div>
                                  <div className="text-[9px] opacity-75 truncate">
                                    {item.authors
                                      .map((a) => formatAuthorName(a.name))
                                      .join(', ') || 'Unknown'}{' '}
                                    · #{item.id}
                                  </div>
                                </div>
                                <span className="shrink-0 text-[8px] px-1.5 py-0.5 border border-current">
                                  {isDownloaded ? 'SAVED' : 'SELECT ▶'}
                                </span>
                              </button>
                            );
                          })}

                        {!catalogLoading && catalogResults.length > 0 && (
                          <div className="flex items-center justify-between pt-1 text-[9px]">
                            <button
                              type="button"
                              disabled={!catalogHasPrev}
                              onClick={() => onCatalogPageChange(catalogPage - 1)}
                              className="px-2 py-1 border border-[var(--screen-rule)] disabled:opacity-35 cursor-pointer bg-transparent text-inherit"
                            >
                              ◀ PREV PAGE
                            </button>
                            <span>CATALOG P.{catalogPage}</span>
                            <button
                              type="button"
                              disabled={!catalogHasNext}
                              onClick={() => onCatalogPageChange(catalogPage + 1)}
                              className="px-2 py-1 border border-[var(--screen-rule)] disabled:opacity-35 cursor-pointer bg-transparent text-inherit"
                            >
                              NEXT PAGE ▶
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {/* TAB 4: BOOKMARKS */}
                {libTab === 'bookmarks' && (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between text-[9px] opacity-75 border-b border-[var(--screen-rule)] pb-1">
                      <span>RIBBON BOOKMARKS</span>
                      <span>PRESS HARDWARE MARK KEY</span>
                    </div>
                    {bookmarks.length === 0 ? (
                      <div className="py-6 text-center text-[10px] opacity-75">
                        NO BOOKMARKS YET. PRESS THE AMBER MARK BUTTON WHILE READING.
                      </div>
                    ) : (
                      bookmarks.map((bm) => (
                        <div
                          key={bm.id}
                          className="p-2 border border-[var(--screen-rule)] flex items-start justify-between gap-2"
                        >
                          <button
                            type="button"
                            onClick={() => onJumpToBookmark(bm)}
                            className="flex-1 min-w-0 text-left bg-transparent border-0 text-inherit cursor-pointer p-0"
                          >
                            <div className="font-bold truncate text-[10px]">
                              ★ {bm.bookTitle} · P.{String(bm.pageIndex + 1).padStart(3, '0')}
                            </div>
                            <div className="text-[9px] opacity-70 truncate">{bm.chapterTitle}</div>
                            <div
                              className="text-[11px] opacity-85 line-clamp-2 mt-0.5 italic"
                              style={{ fontFamily: 'var(--font-serif)' }}
                            >
                              “{bm.excerpt}”
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteBookmark(bm.id)}
                            className="shrink-0 px-1.5 py-0.5 border border-[var(--screen-rule)] text-[9px] cursor-pointer bg-transparent text-inherit"
                          >
                            ✕
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* TAB 5: IMPORT LOCAL EPUB */}
                {libTab === 'import' && (
                  <div className="flex flex-col items-center justify-center text-center gap-3 py-4 px-2">
                    <div className="border border-dashed border-[var(--screen-ink)] p-4 w-full max-w-[340px] flex flex-col items-center gap-2">
                      <div className="text-[11px] font-bold tracking-[0.16em]">
                        LOCAL .EPUB INGESTION BAY
                      </div>
                      <p className="m-0 text-[10px] opacity-80 leading-relaxed">
                        Unpacks DRM-free EPUB archives locally in-browser using JSZip + DOMParser,
                        paginates cleanly to your e-ink metrics, and stores persistently in
                        IndexedDB for offline reading.
                      </p>
                      <button
                        id="btn-trigger-epub-import"
                        type="button"
                        disabled={transferState?.active}
                        onClick={() => fileInputRef.current?.click()}
                        className="mt-1 px-4 py-2 border border-[var(--screen-ink)] bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] text-[10px] font-bold tracking-[0.14em] cursor-pointer disabled:opacity-45"
                      >
                        [ SELECT .EPUB FILE ]
                      </button>
                    </div>
                    <div className="text-[9px] opacity-65">
                      ZERO CLOUD UPLOADS · 100% PRIVATE CLIENT-SIDE PARSING
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ---------------- MODE: SYSTEM (SYS) ---------------- */}
          {mode === 'sys' && (
            <div className="flex-1 min-h-0 flex flex-col font-mono">
              <div className="shrink-0 flex items-center justify-between px-3 py-1.5 border-b border-[var(--screen-ink)] bg-[var(--screen-bg-2)]">
                <span className="text-[10px] font-bold tracking-[0.16em]">SYS // HARDWARE</span>
                <button
                  type="button"
                  onClick={onReturnToReading}
                  className="text-[9px] tracking-[0.12em] px-1.5 py-0.5 border border-[var(--screen-ink)] cursor-pointer bg-transparent text-inherit"
                >
                  CLOSE ✕
                </button>
              </div>

              <div className="shrink-0 flex items-center border-b border-[var(--screen-rule)] text-[9px] tracking-[0.12em]">
                {(
                  [
                    ['display', 'DISPLAY'],
                    ['themes', 'THEMES'],
                    ['audio', 'AUDIO'],
                    ['hardware', 'HARDWARE'],
                  ] as [SysTab, string][]
                ).map(([tab, label]) => (
                  <button
                    key={tab}
                    id={`sys-tab-${tab}`}
                    type="button"
                    onClick={() => onSelectSysTab(tab)}
                    className={`flex-1 py-1.5 border-r last:border-r-0 border-[var(--screen-rule)] cursor-pointer ${
                      sysTab === tab
                        ? 'bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] font-bold'
                        : 'bg-transparent text-inherit opacity-80'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto eink-scroll p-3 text-[10px]">
                {/* SYS > DISPLAY */}
                {sysTab === 'display' && (
                  <div className="flex flex-col gap-2.5">
                    <div className="flex items-center justify-between border-b border-[var(--screen-rule)] pb-2">
                      <span>FONT SIZE</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings({ fontSize: Math.max(13, settings.fontSize - 1) })
                          }
                          className="px-2 py-0.5 border border-[var(--screen-ink)] cursor-pointer bg-transparent text-inherit"
                        >
                          −
                        </button>
                        <span className="w-10 text-center font-bold">{settings.fontSize}PX</span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings({ fontSize: Math.min(24, settings.fontSize + 1) })
                          }
                          className="px-2 py-0.5 border border-[var(--screen-ink)] cursor-pointer bg-transparent text-inherit"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-b border-[var(--screen-rule)] pb-2">
                      <span>LINE HEIGHT</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings({
                              lineHeight: Number(Math.max(1.3, settings.lineHeight - 0.08).toFixed(2)),
                            })
                          }
                          className="px-2 py-0.5 border border-[var(--screen-ink)] cursor-pointer bg-transparent text-inherit"
                        >
                          −
                        </button>
                        <span className="w-10 text-center font-bold">
                          {settings.lineHeight.toFixed(2)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings({
                              lineHeight: Number(Math.min(1.9, settings.lineHeight + 0.08).toFixed(2)),
                            })
                          }
                          className="px-2 py-0.5 border border-[var(--screen-ink)] cursor-pointer bg-transparent text-inherit"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-b border-[var(--screen-rule)] pb-2">
                      <span>PAGE MARGINS</span>
                      <div className="flex gap-1">
                        {(['tight', 'normal', 'wide'] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => onUpdateSettings({ marginLevel: m })}
                            className={`px-2 py-0.5 border border-[var(--screen-ink)] uppercase cursor-pointer ${
                              settings.marginLevel === m
                                ? 'bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] font-bold'
                                : 'bg-transparent text-inherit'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-b border-[var(--screen-rule)] pb-2">
                      <span>INK CONTRAST</span>
                      <div className="flex gap-1">
                        {(['soft', 'normal', 'crisp'] as const).map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => onUpdateSettings({ contrast: c })}
                            className={`px-2 py-0.5 border border-[var(--screen-ink)] uppercase cursor-pointer ${
                              settings.contrast === c
                                ? 'bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] font-bold'
                                : 'bg-transparent text-inherit'
                            }`}
                          >
                            {c}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-b border-[var(--screen-rule)] pb-2">
                      <span>FOLIO SPREAD</span>
                      <div className="flex gap-1">
                        {(['auto', 'single', 'dual'] as const).map((sp) => (
                          <button
                            key={sp}
                            type="button"
                            onClick={() => onUpdateSettings({ spreadMode: sp })}
                            className={`px-2 py-0.5 border border-[var(--screen-ink)] uppercase cursor-pointer ${
                              settings.spreadMode === sp
                                ? 'bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] font-bold'
                                : 'bg-transparent text-inherit'
                            }`}
                          >
                            {sp}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span>E-INK FLASH REFRESH</span>
                      <button
                        type="button"
                        onClick={() => onUpdateSettings({ einkFlash: !settings.einkFlash })}
                        className={`px-3 py-0.5 border border-[var(--screen-ink)] cursor-pointer ${
                          settings.einkFlash
                            ? 'bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] font-bold'
                            : 'bg-transparent text-inherit'
                        }`}
                      >
                        {settings.einkFlash ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  </div>
                )}

                {/* SYS > THEMES (Decoupled Chassis + Screen Mixer + 12 Presets) */}
                {sysTab === 'themes' && (
                  <div className="flex flex-col gap-2">
                    <div className="grid grid-cols-3 border border-[var(--screen-ink)] text-[9px]">
                      {(
                        [
                          ['presets', `PRESETS (${THEME_PRESETS.length})`],
                          ['chassis', `CHASSIS (${CHASSIS_THEMES.length})`],
                          ['screen', `SCREEN (${SCREEN_THEMES.length})`],
                        ] as const
                      ).map(([sub, label]) => (
                        <button
                          key={sub}
                          id={`theme-sub-${sub}`}
                          type="button"
                          onClick={() => setThemeSubTab(sub)}
                          className={`py-1 border-r last:border-r-0 border-[var(--screen-ink)] cursor-pointer ${
                            themeSubTab === sub
                              ? 'bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] font-bold'
                              : 'bg-transparent text-inherit'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    {themeSubTab === 'presets' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {THEME_PRESETS.map((p) => {
                          const active =
                            settings.chassisTheme === p.chassis &&
                            settings.screenTheme === p.screen;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() =>
                                onUpdateSettings({
                                  chassisTheme: p.chassis,
                                  screenTheme: p.screen,
                                })
                              }
                              className={`p-2 border text-left cursor-pointer flex items-center justify-between gap-2 ${
                                active
                                  ? 'border-[var(--screen-ink)] bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)]'
                                  : 'border-[var(--screen-rule)] bg-transparent text-inherit'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-[10px] truncate">{p.name}</div>
                                <div className="text-[8.5px] opacity-75 truncate">{p.tagline}</div>
                              </div>
                              {active && <span className="text-[9px] font-bold">●</span>}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {themeSubTab === 'chassis' && (
                      <div className="flex flex-col gap-1.5">
                        {CHASSIS_THEMES.map((c) => {
                          const active = settings.chassisTheme === c.id;
                          return (
                            <button
                              key={c.id}
                              id={`chassis-opt-${c.id}`}
                              type="button"
                              onClick={() => onUpdateSettings({ chassisTheme: c.id })}
                              className={`p-2 border text-left cursor-pointer flex items-center justify-between gap-2 ${
                                active
                                  ? 'border-[var(--screen-ink)] bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)]'
                                  : 'border-[var(--screen-rule)] bg-transparent text-inherit'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="w-4 h-4 rounded-xs border border-current shrink-0"
                                  style={{ backgroundColor: c.metaThemeColor }}
                                />
                                <div className="min-w-0">
                                  <div className="font-bold text-[10px]">{c.name}</div>
                                  <div className="text-[8.5px] opacity-75 truncate">{c.finish}</div>
                                </div>
                              </div>
                              <span className="text-[9px] font-bold">{active ? 'ACTIVE' : 'FIT'}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {themeSubTab === 'screen' && (
                      <div className="flex flex-col gap-1.5">
                        {SCREEN_THEMES.map((s) => {
                          const active = settings.screenTheme === s.id;
                          return (
                            <button
                              key={s.id}
                              id={`screen-opt-${s.id}`}
                              type="button"
                              onClick={() => onUpdateSettings({ screenTheme: s.id })}
                              className={`p-2 border text-left cursor-pointer flex items-center justify-between gap-2 ${
                                active
                                  ? 'border-[var(--screen-ink)] bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)]'
                                  : 'border-[var(--screen-rule)] bg-transparent text-inherit'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="w-5 h-4 rounded-xs border border-current shrink-0 flex items-center justify-center text-[8px] font-bold"
                                  style={{
                                    backgroundColor: s.vars['--screen-bg'],
                                    color: s.vars['--screen-ink'],
                                  }}
                                >
                                  Aa
                                </span>
                                <div className="min-w-0">
                                  <div className="font-bold text-[10px]">{s.name}</div>
                                  <div className="text-[8.5px] opacity-75 truncate">{s.stock}</div>
                                </div>
                              </div>
                              <span className="text-[9px] font-bold">{active ? 'ACTIVE' : 'SET'}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* SYS > AUDIO (Foley, Theme-Reactive Screen Hum, Procedural Ambient Music & Startup) */}
                {sysTab === 'audio' && (
                  <div className="flex flex-col gap-2.5">
                    <div className="flex items-center justify-between border-b border-[var(--screen-rule)] pb-2">
                      <div>
                        <div className="font-bold">HARDWARE FOLEY</div>
                        <div className="text-[8.5px] opacity-70">
                          Roller detents, whir, paddles, chicklets, mark latch
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
                        className={`px-3 py-0.5 border border-[var(--screen-ink)] cursor-pointer ${
                          settings.soundEnabled
                            ? 'bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] font-bold'
                            : 'bg-transparent text-inherit'
                        }`}
                      >
                        {settings.soundEnabled ? 'ON' : 'MUTE'}
                      </button>
                    </div>

                    <div className="flex items-center justify-between border-b border-[var(--screen-rule)] pb-2">
                      <div>
                        <div className="font-bold">SCREEN HUM</div>
                        <div className="text-[8.5px] opacity-70">
                          60/120Hz rail tone (richer on CRT & DMG stocks)
                        </div>
                      </div>
                      <div className="flex gap-1">
                        {(['off', 'low', 'med', 'high'] as AudioLevel[]).map((lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() => onUpdateSettings({ screenHumLevel: lvl })}
                            className={`px-1.5 py-0.5 border border-[var(--screen-ink)] uppercase cursor-pointer text-[9px] ${
                              settings.screenHumLevel === lvl
                                ? 'bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] font-bold'
                                : 'bg-transparent text-inherit'
                            }`}
                          >
                            {lvl}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-b border-[var(--screen-rule)] pb-2">
                      <div>
                        <div className="font-bold">AMBIENT READING MUSIC</div>
                        <div className="text-[8.5px] opacity-70">
                          Procedural Web Audio chords + vinyl/tape texture
                        </div>
                      </div>
                      <button
                        id="btn-toggle-music"
                        type="button"
                        onClick={() => onUpdateSettings({ musicEnabled: !settings.musicEnabled })}
                        className={`px-3 py-0.5 border border-[var(--screen-ink)] cursor-pointer ${
                          settings.musicEnabled
                            ? 'bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] font-bold'
                            : 'bg-transparent text-inherit'
                        }`}
                      >
                        {settings.musicEnabled ? 'PLAYING' : 'OFF'}
                      </button>
                    </div>

                    <div className="flex items-center justify-between border-b border-[var(--screen-rule)] pb-2">
                      <span>MUSIC TEXTURE</span>
                      <div className="flex gap-1">
                        {(
                          [
                            ['lofi-pad', 'LO-FI'],
                            ['tape-rain', 'RAIN'],
                            ['warm-drone', 'DRONE'],
                          ] as [MusicPreset, string][]
                        ).map(([preset, label]) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => onUpdateSettings({ musicPreset: preset })}
                            className={`px-2 py-0.5 border border-[var(--screen-ink)] cursor-pointer text-[9px] ${
                              settings.musicPreset === preset
                                ? 'bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] font-bold'
                                : 'bg-transparent text-inherit'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-b border-[var(--screen-rule)] pb-2">
                      <span>MUSIC LEVEL</span>
                      <div className="flex gap-1">
                        {(['low', 'med', 'high'] as const).map((vol) => (
                          <button
                            key={vol}
                            type="button"
                            onClick={() => onUpdateSettings({ musicVolume: vol })}
                            className={`px-2 py-0.5 border border-[var(--screen-ink)] uppercase cursor-pointer text-[9px] ${
                              settings.musicVolume === vol
                                ? 'bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] font-bold'
                                : 'bg-transparent text-inherit'
                            }`}
                          >
                            {vol}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-b border-[var(--screen-rule)] pb-2">
                      <span>MICRO-HAPTICS</span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ hapticsEnabled: !settings.hapticsEnabled })
                        }
                        className={`px-3 py-0.5 border border-[var(--screen-ink)] cursor-pointer ${
                          settings.hapticsEnabled
                            ? 'bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] font-bold'
                            : 'bg-transparent text-inherit'
                        }`}
                      >
                        {settings.hapticsEnabled ? 'ON' : 'OFF'}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={onTestStartup}
                      className="w-full py-1.5 border border-[var(--screen-ink)] bg-transparent text-inherit cursor-pointer font-bold tracking-[0.12em] hover:bg-[var(--screen-sel-bg)] hover:text-[var(--screen-sel-ink)]"
                    >
                      [ AUDITION PWR-ON BOOT SEQUENCE ]
                    </button>
                  </div>
                )}

                {/* SYS > HARDWARE */}
                {sysTab === 'hardware' && (
                  <div className="flex flex-col gap-2.5">
                    <div className="flex items-center justify-between border-b border-[var(--screen-rule)] pb-2">
                      <div>
                        <div className="font-bold">TILT SPECULAR SHEEN</div>
                        <div className="text-[8.5px] opacity-70">
                          Reacts to device gyro tilt or desktop pointer parallax
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ tiltLightEnabled: !settings.tiltLightEnabled })
                        }
                        className={`px-3 py-0.5 border border-[var(--screen-ink)] cursor-pointer ${
                          settings.tiltLightEnabled
                            ? 'bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] font-bold'
                            : 'bg-transparent text-inherit'
                        }`}
                      >
                        {settings.tiltLightEnabled ? 'ON' : 'OFF'}
                      </button>
                    </div>

                    <div className="border-b border-[var(--screen-rule)] pb-2.5 flex flex-col gap-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold">iOS / iPadOS GYRO SENSOR</span>
                        <span className="text-[9px] opacity-75">{motionStatus}</span>
                      </div>
                      <button
                        id="btn-request-ios-motion"
                        type="button"
                        onClick={onRequestMotionPermission}
                        className="w-full py-1.5 border border-[var(--screen-ink)] bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] cursor-pointer font-bold tracking-[0.12em]"
                      >
                        [ REQUEST MOTION / TILT ACCESS ]
                      </button>
                    </div>

                    <div className="border border-[var(--screen-rule)] p-2 flex flex-col gap-1 text-[9px] opacity-85">
                      <div className="font-bold tracking-[0.14em]">FOLIO-01 // SYSTEM TELEMETRY</div>
                      <div>OFFLINE VAULT: {deviceBooks.length} VOLUMES ({formatBytes(totalDeviceBytes)})</div>
                      <div>BOOKMARKS SAVED: {bookmarks.length}</div>
                      <div>CHASSIS FINISH: {settings.chassisTheme.toUpperCase()}</div>
                      <div>DISPLAY STOCK: {settings.screenTheme.toUpperCase()}</div>
                      <div>KEYBOARD: CHICKLET + PHYSICAL HID READY</div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
