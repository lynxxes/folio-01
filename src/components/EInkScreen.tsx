import React, { useEffect, useRef, useState } from 'react';
import {
  CHASSIS_THEMES,
  getReadingFont,
  getScreenTheme,
  READING_FONTS,
  ReadingFont,
  SCREEN_THEMES,
  THEME_PRESETS,
} from '../services/ThemeEngine';
import { getMusicStation, MUSIC_STATIONS } from '../services/AudioEngine';
import { formatAuthorName } from '../services/GutenbergService';
import { formatBytes } from '../services/StorageService';
import {
  Book,
  BookmarkItem,
  FolioSettings,
  GutendexBook,
  LibTab,
  PageContent,
  PowerState,
  ScreenMode,
  StoredBookMeta,
  SysTab,
} from '../types/folio';

export type ThemeSubTab = 'presets' | 'fonts' | 'chassis' | 'screen';

interface EInkScreenProps {
  mode: ScreenMode;
  libTab: LibTab;
  sysTab: SysTab;
  themeSubTab: ThemeSubTab;
  powerState: PowerState;
  flashNonce: number;
  bootNonce: number;
  powerOffNonce: number;
  settings: FolioSettings;
  isDualSpread: boolean;

  // Hardware cursor indices (100% non-touch navigation)
  libCursor: number;
  sysCursor: number;
  dossierAction: 'stream' | 'download';

  // Reading state
  activeBook: Book;
  pages: PageContent[];
  currentPage: number;
  isCurrentBookmarked: boolean;
  onMeasureReadingArea: (width: number, height: number) => void;
  goToPageOpen: boolean;
  goToPageInput: string;

  // Library state
  starterBooks: Book[];
  deviceBooks: StoredBookMeta[];
  bookmarks: BookmarkItem[];
  catalogQuery: string;
  catalogCollectionLabel: string;
  catalogLetter: string;
  catalogResults: GutendexBook[];
  catalogTotalCount: number;
  catalogLoading: boolean;
  catalogError: string | null;
  catalogPage: number;
  catalogHasNext: boolean;
  catalogHasPrev: boolean;
  selectedCatalogBook: GutendexBook | null;
  transferState: {
    active: boolean;
    label: string;
    percent: number;
    detail: string;
  } | null;

  // First-boot Owner's Briefing tutorial (0..2 when active, null when dismissed)
  tutorialStep: number | null;

  // Hardware telemetry
  motionStatus: string;
}

const PageColumn: React.FC<{
  page: PageContent | undefined;
  fontSize: number;
  lineHeight: number;
  contrast: FolioSettings['contrast'];
  readingFont: ReadingFont;
}> = ({ page, fontSize, lineHeight, contrast, readingFont }) => {
  if (!page) {
    return (
      <div className="flex-1 min-w-0 flex items-center justify-center opacity-35 font-mono text-[10px] tracking-[0.2em]">
        — FINIS —
      </div>
    );
  }

  const contrastOpacity = contrast === 'soft' ? 0.84 : contrast === 'crisp' ? 1 : 0.94;
  const fontWeight = contrast === 'crisp' && !readingFont.isPixel ? 500 : 400;
  const effectiveSize = Math.round(fontSize * readingFont.sizeScale);

  return (
    <div
      className="reading-prose flex-1 min-w-0 h-full overflow-hidden flex flex-col justify-start"
      style={{
        fontFamily: readingFont.cssFamily,
        fontSize: `${effectiveSize}px`,
        lineHeight,
        letterSpacing: readingFont.letterSpacing,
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
                marginTop: `${Math.round(effectiveSize * 0.25)}px`,
                marginBottom: `${Math.round(effectiveSize * 0.65)}px`,
                paddingBottom: `${Math.round(effectiveSize * 0.25)}px`,
                borderBottom: '1px solid var(--screen-rule)',
                fontSize: `${Math.round(effectiveSize * 1.12)}px`,
                lineHeight: 1.25,
                fontWeight: 700,
                letterSpacing: readingFont.isPixel ? '0.04em' : '0.02em',
              }}
            >
              {block.text}
            </div>
          );
        }

        return (
          <p
            key={idx}
            className={readingFont.disableJustify ? 'm-0 text-left' : 'm-0 text-justify hyphens-auto'}
            style={{
              textIndent: block.isFirstOfParagraph ? `${Math.round(effectiveSize * 1.15)}px` : '0px',
              marginBottom: `${Math.round(effectiveSize * 0.42)}px`,
            }}
          >
            {block.text}
          </p>
        );
      })}
    </div>
  );
};

/** Renders a retro LCD menu row controlled exclusively by hardware cursor */
const RetroRow: React.FC<{
  selected: boolean;
  label: string;
  sublabel?: string;
  rightText?: string;
  swatch?: React.ReactNode;
  labelFontFamily?: string;
}> = ({ selected, label, sublabel, rightText, swatch, labelFontFamily }) => {
  const rowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selected && rowRef.current) {
      rowRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [selected]);

  return (
    <div
      ref={rowRef}
      className={`px-2 py-1.5 border flex items-center justify-between gap-2 transition-colors ${
        selected
          ? 'border-[var(--screen-ink)] bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)]'
          : 'border-[var(--screen-rule)] bg-transparent text-inherit'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <span className="text-[10px] font-bold w-2.5 shrink-0">{selected ? '▶' : ' '}</span>
        {swatch}
        <div className="min-w-0 flex-1">
          <div
            className="font-bold truncate text-[10.5px] leading-tight"
            style={labelFontFamily ? { fontFamily: labelFontFamily, fontSize: '12px' } : undefined}
          >
            {label}
          </div>
          {sublabel && <div className="text-[8.5px] opacity-75 truncate mt-0.5">{sublabel}</div>}
        </div>
      </div>
      {rightText && (
        <span className="shrink-0 text-[9px] font-bold tracking-[0.08em] px-1.5 py-0.5 border border-current">
          {rightText}
        </span>
      )}
    </div>
  );
};

export const EInkScreen: React.FC<EInkScreenProps> = ({
  mode,
  libTab,
  sysTab,
  themeSubTab,
  powerState,
  flashNonce,
  bootNonce,
  powerOffNonce,
  settings,
  isDualSpread,
  libCursor,
  sysCursor,
  dossierAction,
  activeBook,
  pages,
  currentPage,
  isCurrentBookmarked,
  onMeasureReadingArea,
  goToPageOpen,
  goToPageInput,
  starterBooks,
  deviceBooks,
  bookmarks,
  catalogQuery,
  catalogCollectionLabel,
  catalogLetter,
  catalogResults,
  catalogTotalCount,
  catalogLoading,
  catalogError,
  catalogPage,
  catalogHasNext,
  catalogHasPrev,
  selectedCatalogBook,
  transferState,
  tutorialStep,
  motionStatus,
}) => {
  const readingBoxRef = useRef<HTMLDivElement>(null);
  const [isFlashing, setIsFlashing] = useState(false);
  const [isMonitorBooting, setIsMonitorBooting] = useState(false);
  const [isPoweringOff, setIsPoweringOff] = useState(false);

  const isPoweredOff = powerState === 'off';
  const isBooting = powerState === 'booting';
  const isShuttingDown = powerState === 'shutting-down';

  // Trigger authentic e-ink refresh ghost/flash animation on flashNonce bump
  useEffect(() => {
    if (!settings.einkFlash || flashNonce === 0) return;
    setIsFlashing(true);
    const t = window.setTimeout(() => setIsFlashing(false), 195);
    return () => clearTimeout(t);
  }, [flashNonce, settings.einkFlash]);

  // Trigger authentic handheld CRT/LCD flash-on beam when booting
  useEffect(() => {
    if (bootNonce === 0) return;
    setIsPoweringOff(false);
    setIsMonitorBooting(true);
    const t = window.setTimeout(() => setIsMonitorBooting(false), 860);
    return () => clearTimeout(t);
  }, [bootNonce]);

  // Trigger realistic handheld CRT/LCD flash-off collapse when powering off
  useEffect(() => {
    if (powerOffNonce === 0) return;
    setIsMonitorBooting(false);
    setIsPoweringOff(true);
    const t = window.setTimeout(() => setIsPoweringOff(false), 560);
    return () => clearTimeout(t);
  }, [powerOffNonce]);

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
  }, [isDualSpread, settings.marginLevel, mode, tutorialStep, powerState, onMeasureReadingArea]);

  const marginPx =
    settings.marginLevel === 'tight' ? 10 : settings.marginLevel === 'wide' ? 24 : 16;

  const totalPages = Math.max(1, pages.length);
  const leftPage = pages[currentPage];
  const rightPage = isDualSpread ? pages[currentPage + 1] : undefined;
  const displayPageNum = String(currentPage + 1).padStart(3, '0');
  const displayTotalNum = String(totalPages).padStart(3, '0');
  const rawPct = ((currentPage + (isDualSpread ? 2 : 1)) / totalPages) * 100;
  const clampedPct = Math.min(100, Math.max(0.1, rawPct));
  const formattedPct = clampedPct >= 100 ? '100%' : `${clampedPct.toFixed(1)}%`;

  const totalDeviceBytes = deviceBooks.reduce((acc, b) => acc + (b.byteSize || 0), 0);
  const activeReadingFont = getReadingFont(settings.readingFont);
  const activeStation = getMusicStation(settings.musicPreset);
  const bootWordmarkChars = 'FOLIO-01'.split('');

  return (
    <div
      id="folio-eink-panel"
      className={`eink-panel ${isPoweredOff ? 'is-powered-off' : ''} ${
        isMonitorBooting ? 'is-monitor-booting' : ''
      }`}
      aria-live="polite"
    >
      {/* Authentic retro dot-matrix LCD cell grid, polarizer vignette, CRT/DMG FX, and flash */}
      <div className="eink-paper-texture" aria-hidden="true" />
      <div className="eink-stock-fx" aria-hidden="true" />
      <div className="eink-lcd-vignette" aria-hidden="true" />
      <div
        className={`eink-refresh-overlay ${isFlashing ? 'is-flashing' : ''}`}
        aria-hidden="true"
      />

      {/* Old-monitor / handheld LCD rail flash-on boot beam */}
      {isMonitorBooting && (
        <div
          key={`boot-${bootNonce}`}
          id="folio-crt-boot-overlay"
          className="crt-boot-overlay"
          aria-hidden="true"
        >
          <div className="crt-boot-dark" />
          <div className="crt-boot-beam" />
          <div className="crt-boot-scanbar" />
        </div>
      )}

      {/* Realistic handheld CRT/LCD power-off flash & horizontal beam collapse to center dot */}
      {(isPoweringOff || isShuttingDown) && (
        <div
          key={`off-${powerOffNonce}`}
          id="folio-crt-poweroff-overlay"
          className="crt-poweroff-overlay"
          aria-hidden="true"
        >
          <div className="crt-poweroff-flash" />
          <div className="crt-poweroff-beam" />
        </div>
      )}

      {/* ==================================================================
          POWERED-OFF STATE (UNLIT DARK HANDHELD LCD GLASS)
         ================================================================== */}
      {isPoweredOff ? (
        <div
          id="folio-poweroff-screen"
          className="relative z-10 flex-1 flex flex-col items-center justify-end pb-5 px-5 text-center hw-noselect"
        >
          <div className="font-mono text-[8.5px] sm:text-[9.5px] tracking-[0.22em] opacity-45 flex items-center gap-1.5">
            <span>PRESS</span>
            <svg
              width="10"
              height="10"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 2.5v8.5" />
              <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
            </svg>
            <span>TO POWER ON</span>
          </div>
        </div>
      ) : isBooting ? (
        /* ==================================================================
           ANIMATED FOLIO-01 HANDHELD STARTUP LOGO & BIOS POST SEQUENCE
           ================================================================== */
        <div key={`splash-${bootNonce}`} id="folio-boot-splash" className="boot-splash-stage">
          <div className="boot-bios-row">
            <span>FOLIO-01 BIOS v1.0</span>
            <span>DISPLAY RAIL OK</span>
          </div>

          <div className="boot-centerpiece">
            {/* Animated Geometric Open-Book Emblem + Dropping Bookmark Ribbon */}
            <svg
              className="boot-emblem"
              viewBox="0 0 64 64"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <rect x="6" y="10" width="52" height="42" rx="2.5" />
              <line x1="32" y1="10" x2="32" y2="52" />
              <line x1="13" y1="20" x2="26" y2="20" strokeWidth="1.6" />
              <line x1="13" y1="26" x2="26" y2="26" strokeWidth="1.6" />
              <line x1="13" y1="32" x2="23" y2="32" strokeWidth="1.6" />
              <line x1="38" y1="20" x2="51" y2="20" strokeWidth="1.6" />
              <line x1="38" y1="26" x2="51" y2="26" strokeWidth="1.6" />
              <line x1="38" y1="32" x2="47" y2="32" strokeWidth="1.6" />
              <path
                className="boot-emblem-ribbon"
                d="M 42 10 L 50 10 L 50 28 L 46 24.5 L 42 28 Z"
                fill="currentColor"
                stroke="none"
              />
            </svg>

            {/* Staggered Animated FOLIO-01 Wordmark with Phosphor Lock-In Sweep */}
            <div className="boot-logo-wordmark" aria-label="FOLIO-01">
              {bootWordmarkChars.map((ch, idx) => (
                <span
                  key={`${ch}-${idx}`}
                  className="boot-logo-char"
                  style={{ animationDelay: `${360 + idx * 65}ms` }}
                >
                  {ch}
                </span>
              ))}
              <span className="boot-logo-sheen" aria-hidden="true" />
            </div>

            <div className="boot-logo-rule" aria-hidden="true" />
            <div className="boot-logo-subtitle">E-READING DEVICE</div>
          </div>

          <div className="boot-post-footer">
            <div className="boot-post-track">
              <div className="boot-post-fill" />
            </div>
            <div className="flex items-center justify-between font-mono text-[8px] tracking-[0.16em] opacity-75">
              <span>LOADING FONT ROM &amp; LIBRARY</span>
              <span>64K OK</span>
            </div>
          </div>
        </div>
      ) : tutorialStep !== null ? (
        /* ==================================================================
           FIRST-BOOT OWNER'S BRIEFING & HEARTFELT THANK-YOU WALKTHROUGH
           ================================================================== */
        <div
          id="folio-tutorial-screen"
          className="relative z-10 flex-1 min-h-0 flex flex-col justify-between p-4 sm:p-6 hw-noselect"
        >
          {/* Top Manual Header */}
          <div className="shrink-0 flex items-center justify-between border-b border-[var(--screen-ink)] pb-1.5 font-mono text-[9px] tracking-[0.14em]">
            <span className="font-bold">FOLIO-01 // OWNER&apos;S BRIEFING</span>
            <span>CARD 0{tutorialStep + 1} / 03</span>
          </div>

          {/* Step Content */}
          <div className="flex-1 min-h-0 flex flex-col justify-center gap-3 py-3 overflow-hidden">
            {tutorialStep === 0 && (
              <div className="flex flex-col gap-3 max-w-[560px] mx-auto">
                <div className="flex items-center gap-2.5">
                  <svg
                    width="28"
                    height="28"
                    viewBox="0 0 32 32"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    className="shrink-0"
                  >
                    <rect x="3" y="5" width="26" height="22" rx="1.5" />
                    <line x1="16" y1="5" x2="16" y2="27" />
                    <path d="M 20 27 L 20 18 L 22.5 20 L 25 18 L 25 27" fill="currentColor" />
                  </svg>
                  <div
                    className="text-[19px] sm:text-[22px] font-bold leading-tight"
                    style={{ fontFamily: 'var(--font-serif)' }}
                  >
                    Thank you for picking up FOLIO-01.
                  </div>
                </div>

                <p
                  className="m-0 text-[14.5px] sm:text-[16px] leading-relaxed"
                  style={{ fontFamily: 'var(--font-serif)' }}
                >
                  Truly—thank you for giving this little pocket instrument a place in your hands.
                  In a world of endless alerts and hurried scrolling, FOLIO-01 was crafted for one
                  quiet purpose: slowing down with timeless books, real tactile feedback, and zero
                  distractions.
                </p>

                <p
                  className="m-0 text-[13.5px] sm:text-[15px] leading-relaxed opacity-85 italic"
                  style={{ fontFamily: 'var(--font-serif)' }}
                >
                  Every button, roller click, paper stock, and bookmark ribbon was built with care
                  for readers like you. Take a brief 10-second tour below, or press BACK anytime to
                  jump right into your first chapter.
                </p>
              </div>
            )}

            {tutorialStep === 1 && (
              <div className="flex flex-col gap-2 max-w-[580px] mx-auto font-mono">
                <div
                  className="text-[16px] sm:text-[19px] font-bold leading-tight"
                  style={{ fontFamily: 'var(--font-serif)' }}
                >
                  Non-Touch Hardware Controls
                </div>
                <div className="text-[8.5px] opacity-75">
                  This LCD glass is non-touch—drive every page &amp; menu from the physical deck:
                </div>

                <div className="flex flex-col gap-1.5 text-[9px] sm:text-[10px]">
                  <div className="p-1.5 sm:p-2 border border-[var(--screen-ink)]">
                    <div className="font-bold">01 · KNURLED ROLLER &amp; % ODOMETER</div>
                    <div className="opacity-80 mt-0.5 leading-snug">
                      Drag or scroll the brass drum to flip pages or browse menus. Tap the odometer
                      to switch between BOOK READ % and PAGE NO.
                    </div>
                  </div>
                  <div className="p-1.5 sm:p-2 border border-[var(--screen-ink)]">
                    <div className="font-bold">02 · ◀ PREV / NEXT ▶ &amp; AMBER MARK</div>
                    <div className="opacity-80 mt-0.5 leading-snug">
                      Turn pages while reading, switch tabs inside LIB &amp; SYS, and press MARK to
                      drop a bookmark ribbon (or quick-download in Gutenberg).
                    </div>
                  </div>
                  <div className="p-1.5 sm:p-2 border border-[var(--screen-ink)]">
                    <div className="font-bold">03 · SCULPTED KEYBOARD (▲▼◀▶ · OK · BACK)</div>
                    <div className="opacity-80 mt-0.5 leading-snug">
                      Navigate lists with arrows, confirm with orange OK (or ↵), step back with
                      BACK, or type letters anytime to search Gutenberg live.
                    </div>
                  </div>
                </div>
              </div>
            )}

            {tutorialStep === 2 && (
              <div className="flex flex-col gap-2 max-w-[580px] mx-auto font-mono">
                <div
                  className="text-[16px] sm:text-[19px] font-bold leading-tight"
                  style={{ fontFamily: 'var(--font-serif)' }}
                >
                  Library, Themes &amp; Sound
                </div>

                <div className="flex flex-col gap-1.5 text-[9px] sm:text-[10px]">
                  <div className="p-1.5 sm:p-2 border border-[var(--screen-ink)]">
                    <div className="font-bold">LIB · STREAM, DOWNLOAD &amp; IMPORT EPUB</div>
                    <div className="opacity-80 mt-0.5 leading-snug">
                      Browse Gutenberg by Collection or A–Z Letter. Choose DOWNLOAD to save books
                      offline forever, STREAM in RAM, or import your own .EPUB files.
                    </div>
                  </div>
                  <div className="p-1.5 sm:p-2 border border-[var(--screen-ink)]">
                    <div className="font-bold">☀ SYS · 12+ HARDWARE &amp; LCD THEMES</div>
                    <div className="opacity-80 mt-0.5 leading-snug">
                      Mix 7 physical chassis shells (Stone Cream, Anvil Black, Atomic Translucent,
                      Brushed Brass…) with 9 retro LCD stocks (Paper, Vellum, Amber CRT, DMG Olive).
                    </div>
                  </div>
                  <div className="p-1.5 sm:p-2 border border-[var(--screen-ink)]">
                    <div className="font-bold">SYS &gt; AUDIO · FOLEY, HUM &amp; READING MUSIC</div>
                    <div className="opacity-80 mt-0.5 leading-snug">
                      Dial in retro screen hum or toggle real-time ambient lo-fi reading music—works
                      on iPhone/iPad even with the ringer switch muted.
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Step Progress & Hardware Prompt */}
          <div className="shrink-0 flex flex-col gap-1.5 font-mono text-[8.5px] tracking-[0.1em]">
            <div className="flex gap-1.5">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className={`h-1 flex-1 border border-[var(--screen-ink)] ${
                    i <= tutorialStep ? 'bg-[var(--screen-ink)]' : 'bg-transparent'
                  }`}
                />
              ))}
            </div>
            <div className="flex items-center justify-between pt-0.5">
              <span>{tutorialStep > 0 ? '◀ PREV CARD' : 'BACK: SKIP TOUR'}</span>
              <span className="px-2 py-0.5 bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] font-bold">
                {tutorialStep < 2 ? 'NEXT ▶ / OK: CONTINUE' : 'OK: START READING ▶'}
              </span>
            </div>
          </div>
        </div>
      ) : (
        /* ==================================================================
           ACTIVE NON-TOUCH LCD INTERFACE (READ / LIB / SYS)
           ================================================================== */
        <div className="relative z-10 flex-1 min-h-0 flex flex-col">
          {/* ---------------- MODE: READING ---------------- */}
          {mode === 'read' && (
            <div className="relative flex-1 min-h-0 flex flex-col">
              {/* Serene Centered Book Header + Crisp Top-Right Bookmark Emblem */}
              <div className="shrink-0 relative flex items-center justify-center px-9 pt-2.5 pb-1 font-mono text-[9px] tracking-[0.14em] opacity-75">
                <span className="truncate uppercase">
                  {activeBook.title} · {activeBook.author}
                </span>
                {/* Subtle bookmark outline when unmarked; solid filled emblem when bookmarked */}
                <svg
                  className="absolute right-3.5 top-2 w-3.5 h-4"
                  viewBox="0 0 14 18"
                  aria-label={isCurrentBookmarked ? 'Page bookmarked' : 'Not bookmarked'}
                >
                  <path
                    d="M 1.5 1 L 12.5 1 L 12.5 16.5 L 7 12.5 L 1.5 16.5 Z"
                    fill={isCurrentBookmarked ? 'var(--screen-accent)' : 'none'}
                    stroke={isCurrentBookmarked ? 'var(--screen-ink)' : 'currentColor'}
                    strokeWidth="1.2"
                  />
                </svg>
              </div>

              {/* Zero-Scroll Reading Canvas */}
              <div
                className="flex-1 min-h-0 flex flex-col overflow-hidden"
                style={{
                  paddingLeft: `${marginPx}px`,
                  paddingRight: `${marginPx}px`,
                  paddingTop: '8px',
                  paddingBottom: '6px',
                }}
              >
                <div ref={readingBoxRef} className="flex-1 min-h-0 w-full flex overflow-hidden">
                  <PageColumn
                    page={leftPage}
                    fontSize={settings.fontSize}
                    lineHeight={settings.lineHeight}
                    contrast={settings.contrast}
                    readingFont={activeReadingFont}
                  />
                  {isDualSpread && (
                    <>
                      <div className="folio-spine-gutter" aria-hidden="true" />
                      <PageColumn
                        page={rightPage}
                        fontSize={settings.fontSize}
                        lineHeight={settings.lineHeight}
                        contrast={settings.contrast}
                        readingFont={activeReadingFont}
                      />
                    </>
                  )}
                </div>
              </div>

              {/* Quick Go-To-Page Overlay */}
              {goToPageOpen && (
                <div className="absolute inset-x-4 bottom-9 z-20 p-2.5 border-2 border-[var(--screen-ink)] bg-[var(--screen-bg)] flex items-center justify-between gap-2 font-mono text-[10.5px]">
                  <span className="tracking-[0.12em]">
                    JUMP PAGE (1–{totalPages}):{' '}
                    <strong className="px-1.5 py-0.5 bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)]">
                      {goToPageInput}
                      <span className="hw-cursor-blink" />
                    </strong>
                  </span>
                  <span className="text-[9px] opacity-80">OK GO · BACK CANCEL</span>
                </div>
              )}

              {/* Bottom Reading Progress Tracker (EXACT reference layout: bar + 0.7% left + P. 004 / 582 right) */}
              <div className="shrink-0 px-4 pb-2.5 pt-1 flex flex-col gap-1 font-mono text-[9px] tracking-[0.12em]">
                <div className="w-full h-[2px] bg-[var(--screen-rule)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--screen-ink)] transition-all duration-200"
                    style={{ width: `${clampedPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between opacity-75">
                  <span className="flex items-center gap-2 min-w-0">
                    <span>{formattedPct}</span>
                    {settings.musicEnabled && (
                      <span className="truncate">
                        ♪ {activeStation.freq} {activeStation.shortName}
                      </span>
                    )}
                  </span>
                  <span>
                    {isDualSpread && rightPage
                      ? `P. ${displayPageNum}–${String(currentPage + 2).padStart(3, '0')} / ${displayTotalNum}`
                      : `P. ${displayPageNum} / ${displayTotalNum}`}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* ---------------- MODE: LIBRARY (LIB) — 100% HARDWARE DRIVEN ---------------- */}
          {mode === 'lib' && (
            <div className="flex-1 min-h-0 flex flex-col font-mono">
              <div className="shrink-0 flex items-center justify-between px-3 py-1.5 border-b border-[var(--screen-ink)] bg-[var(--screen-bg-2)]">
                <span className="text-[10px] font-bold tracking-[0.16em]">LIB // LIBRARY</span>
                <span className="text-[8.5px] tracking-[0.12em] opacity-80">
                  [BACK] OR [LIB] TO RESUME
                </span>
              </div>

              {/* Hardware Tab Bar (switched via PREV/NEXT paddles) */}
              <div className="shrink-0 flex items-center border-b border-[var(--screen-ink)] text-[8.5px] tracking-[0.08em]">
                {(
                  [
                    ['catalog', 'GUTENBERG'],
                    ['on-device', `DEVICE(${deviceBooks.length})`],
                    ['starter', 'STARTER'],
                    ['bookmarks', `MARKS(${bookmarks.length})`],
                    ['import', 'EPUB'],
                  ] as [LibTab, string][]
                ).map(([tab, label]) => (
                  <div
                    key={tab}
                    id={`lib-tab-${tab}`}
                    className={`flex-1 text-center py-1.5 border-r last:border-r-0 border-[var(--screen-rule)] whitespace-nowrap ${
                      libTab === tab
                        ? 'bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] font-bold'
                        : 'bg-transparent text-inherit opacity-75'
                    }`}
                  >
                    {label}
                  </div>
                ))}
              </div>

              {/* Transfer / Download / EPUB Progress Bar */}
              {transferState?.active && (
                <div className="shrink-0 px-3 py-2 border-b border-[var(--screen-ink)] bg-[var(--screen-bg-2)] flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[10px] font-bold tracking-[0.12em]">
                    <span>{transferState.label}</span>
                    <span>{transferState.percent}%</span>
                  </div>
                  <div className="w-full h-2.5 border border-[var(--screen-ink)] p-[1px]">
                    <div
                      className="h-full bg-[var(--screen-ink)] transition-all duration-150"
                      style={{ width: `${transferState.percent}%` }}
                    />
                  </div>
                  <div className="text-[9px] opacity-80 truncate">{transferState.detail}</div>
                </div>
              )}

              {/* Tab Body */}
              <div className="flex-1 min-h-0 overflow-hidden p-2.5 text-[10.5px] flex flex-col gap-1.5">
                {/* TAB 1: LIVE GUTENBERG CATALOG WITH COLLECTIONS & A–Z BROWSE */}
                {libTab === 'catalog' && (
                  <div className="flex-1 min-h-0 flex flex-col gap-1.5">
                    {/* Non-touch Hardware Search Readout */}
                    <div
                      id="catalog-search-readout"
                      className="shrink-0 flex items-center justify-between gap-2 border border-[var(--screen-ink)] px-2 py-1 bg-[var(--screen-bg)]"
                    >
                      <div className="flex items-center gap-1.5 min-w-0 flex-1 text-[9.5px]">
                        <span className="font-bold">FIND&gt;</span>
                        <span className="truncate font-bold">
                          {catalogQuery ? (
                            catalogQuery
                          ) : (
                            <span className="opacity-60 font-normal">
                              PRESS [⌨ SEARCH] OR BROWSE BELOW
                            </span>
                          )}
                          <span className="hw-cursor-blink ml-0.5" />
                        </span>
                      </div>
                      <span className="text-[8px] font-bold opacity-80 shrink-0">
                        {catalogTotalCount > 0
                          ? `${catalogTotalCount.toLocaleString()} FREE`
                          : `P.${catalogPage}`}
                      </span>
                    </div>

                    {selectedCatalogBook ? (
                      /* Hardware Book Dossier: DOWNLOAD vs STREAM */
                      <div className="border-2 border-[var(--screen-ink)] p-2.5 flex flex-col gap-2 bg-[var(--screen-bg-2)]">
                        <div className="flex items-center justify-between text-[8.5px] opacity-75 border-b border-[var(--screen-rule)] pb-1">
                          <span>GUTENBERG // ID #{selectedCatalogBook.id}</span>
                          <span>[BACK] RETURN TO LIST</span>
                        </div>
                        <div
                          className="text-[15px] font-bold leading-snug"
                          style={{ fontFamily: 'var(--font-serif)' }}
                        >
                          {selectedCatalogBook.title}
                        </div>
                        <div className="text-[9.5px] opacity-85">
                          {selectedCatalogBook.authors
                            .map((a) => formatAuthorName(a.name))
                            .join(', ') || 'Unknown Author'}
                        </div>
                        <div className="text-[8.5px] opacity-75 border-y border-[var(--screen-rule)] py-1 flex flex-wrap gap-x-3">
                          <span>
                            LANG: {(selectedCatalogBook.languages?.[0] || 'EN').toUpperCase()}
                          </span>
                          <span>DL: {selectedCatalogBook.download_count.toLocaleString()}</span>
                          {selectedCatalogBook.subjects?.[0] && (
                            <span className="truncate max-w-full">
                              SHELF: {selectedCatalogBook.subjects[0]}
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-0.5">
                          <div
                            id="dossier-opt-download"
                            className={`p-2 border border-[var(--screen-ink)] flex flex-col items-center gap-0.5 ${
                              dossierAction === 'download'
                                ? 'bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)]'
                                : 'bg-transparent text-inherit opacity-75'
                            }`}
                          >
                            <span className="text-[10px] font-bold tracking-[0.12em]">
                              {dossierAction === 'download' ? '▶ [ DOWNLOAD ]' : '[ DOWNLOAD ]'}
                            </span>
                            <span className="text-[8px]">SAVE OFFLINE (INDEXEDDB)</span>
                          </div>
                          <div
                            id="dossier-opt-stream"
                            className={`p-2 border border-[var(--screen-ink)] flex flex-col items-center gap-0.5 ${
                              dossierAction === 'stream'
                                ? 'bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)]'
                                : 'bg-transparent text-inherit opacity-75'
                            }`}
                          >
                            <span className="text-[10px] font-bold tracking-[0.12em]">
                              {dossierAction === 'stream' ? '▶ [ STREAM ]' : '[ STREAM ]'}
                            </span>
                            <span className="text-[8px]">READ IN RAM · 0 KB</span>
                          </div>
                        </div>
                        <div className="text-center text-[8.5px] opacity-80">
                          USE ◀▶ TO SWITCH · PRESS BIG ORANGE BUTTON TO START
                        </div>
                      </div>
                    ) : (
                      <div className="flex-1 min-h-0 overflow-y-auto lcd-noscrollbar flex flex-col gap-1">
                        {/* Row 0: Collection Selector */}
                        <RetroRow
                          selected={libCursor === 0}
                          label="COLLECTION"
                          sublabel="Use ◀ ▶ to browse Gutenberg shelves"
                          rightText={`◀ ${catalogCollectionLabel} ▶`}
                        />

                        {/* Row 1: A–Z Letter Selector */}
                        <RetroRow
                          selected={libCursor === 1}
                          label="BROWSE BY LETTER (A–Z)"
                          sublabel="Use ◀ ▶ to jump alphabetically"
                          rightText={`◀ ${catalogLetter === 'ALL' ? 'ALL A–Z' : `LETTER "${catalogLetter}"`} ▶`}
                        />

                        {catalogLoading && catalogResults.length === 0 && (
                          <div className="py-5 text-center text-[10px] tracking-[0.16em] opacity-80">
                            LOADING BOOK CATALOG...
                          </div>
                        )}
                        {catalogError && !catalogLoading && (
                          <div className="p-2 border border-[var(--screen-ink)] text-[9.5px]">
                            <div className="font-bold">CATALOG NOTICE</div>
                            <div className="opacity-80 mt-0.5">{catalogError}</div>
                          </div>
                        )}
                        {!catalogLoading && !catalogError && catalogResults.length === 0 && (
                          <div className="py-4 text-center text-[10px] opacity-80">
                            NO VOLUMES MATCHED — TRY ANOTHER LETTER OR SEARCH
                          </div>
                        )}
                        {catalogResults.map((item, idx) => {
                          const rowIdx = idx + 2;
                          const isSaved = deviceBooks.some((d) => d.gutenbergId === item.id);
                          return (
                            <RetroRow
                              key={`${item.iaIdentifier || item.id}-${idx}`}
                              selected={rowIdx === libCursor}
                              label={item.title}
                              sublabel={`${item.authors.map((a) => formatAuthorName(a.name)).join(', ') || 'Unknown'} · #${item.id}`}
                              rightText={
                                isSaved
                                  ? 'SAVED'
                                  : rowIdx === libCursor
                                    ? '⬇ DL / OK'
                                    : 'FREE'
                              }
                            />
                          );
                        })}
                        {catalogResults.length > 0 && catalogHasNext && (
                          <RetroRow
                            selected={libCursor === catalogResults.length + 2}
                            label={
                              catalogLoading
                                ? 'LOADING NEXT 32 BOOKS...'
                                : `LOAD MORE BOOKS (${catalogResults.length} OF ${catalogTotalCount.toLocaleString()})`
                            }
                            sublabel="Press OK or scroll down to keep browsing all books"
                            rightText={catalogLoading ? '...' : 'LOAD +32 ▼'}
                          />
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 2: ON DEVICE */}
                {libTab === 'on-device' && (
                  <div className="flex-1 min-h-0 overflow-y-auto lcd-noscrollbar flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-[8.5px] opacity-75 border-b border-[var(--screen-rule)] pb-1">
                      <span>INDEXEDDB OFFLINE VAULT</span>
                      <span>
                        {deviceBooks.length} VOLS · {formatBytes(totalDeviceBytes)}
                      </span>
                    </div>

                    {deviceBooks.length === 0 ? (
                      <div className="my-auto py-6 text-center flex flex-col items-center gap-2 opacity-85">
                        <div className="text-[11px] font-bold tracking-[0.12em]">
                          NO DOWNLOADED VOLUMES YET
                        </div>
                        <div className="text-[9.5px] max-w-[300px] leading-relaxed">
                          Press [PREV ◀] to open GUTENBERG, pick any collection or A–Z letter, and
                          press [OK] or [MARK] to download books offline.
                        </div>
                      </div>
                    ) : (
                      deviceBooks.map((item, idx) => (
                        <RetroRow
                          key={item.id}
                          selected={idx === libCursor}
                          label={`${activeBook.id === item.id ? '● ' : ''}${item.title}`}
                          sublabel={`${item.author} · ${item.source === 'epub' ? 'EPUB' : 'GUTENBERG'} · ${formatBytes(item.byteSize)}`}
                          rightText={idx === libCursor ? 'OK OPEN · MARK DEL' : 'SAVED'}
                        />
                      ))
                    )}
                  </div>
                )}

                {/* TAB 3: STARTER SHELF */}
                {libTab === 'starter' && (
                  <div className="flex-1 min-h-0 overflow-y-auto lcd-noscrollbar flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-[8.5px] opacity-75 border-b border-[var(--screen-rule)] pb-1">
                      <span>FACTORY BUNDLED OFFLINE SHELF</span>
                      <span>4 VOLS · READY OFFLINE</span>
                    </div>
                    {starterBooks.map((book, idx) => (
                      <RetroRow
                        key={book.id}
                        selected={idx === libCursor}
                        label={`${activeBook.id === book.id ? '● ' : ''}${book.title}`}
                        sublabel={`${book.author} · ${book.year} · ${book.chapters.length} CHAPTERS`}
                        rightText={
                          activeBook.id === book.id
                            ? 'ACTIVE'
                            : idx === libCursor
                              ? 'OK OPEN'
                              : 'READY'
                        }
                      />
                    ))}
                  </div>
                )}

                {/* TAB 4: BOOKMARKS */}
                {libTab === 'bookmarks' && (
                  <div className="flex-1 min-h-0 overflow-y-auto lcd-noscrollbar flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-[8.5px] opacity-75 border-b border-[var(--screen-rule)] pb-1">
                      <span>RIBBON BOOKMARKS</span>
                      <span>[OK] JUMP · [MARK] DELETE</span>
                    </div>
                    {bookmarks.length === 0 ? (
                      <div className="my-auto py-6 text-center text-[10px] opacity-80">
                        NO BOOKMARKS YET. PRESS THE AMBER [MARK] KEY WHILE READING.
                      </div>
                    ) : (
                      bookmarks.map((bm, idx) => (
                        <RetroRow
                          key={bm.id}
                          selected={idx === libCursor}
                          label={`★ ${bm.bookTitle} · P.${String(bm.pageIndex + 1).padStart(3, '0')}`}
                          sublabel={`${bm.chapterTitle} — “${bm.excerpt}”`}
                          rightText={idx === libCursor ? 'OK GO' : 'MARKED'}
                        />
                      ))
                    )}
                  </div>
                )}

                {/* TAB 5: IMPORT LOCAL EPUB */}
                {libTab === 'import' && (
                  <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 px-2">
                    <div className="border-2 border-dashed border-[var(--screen-ink)] p-4 w-full max-w-[360px] flex flex-col items-center gap-2">
                      <div className="text-[11px] font-bold tracking-[0.16em]">
                        LOCAL .EPUB INGESTION BAY
                      </div>
                      <p className="m-0 text-[9.5px] opacity-80 leading-relaxed">
                        Unpacks DRM-free EPUB archives locally via JSZip + DOMParser and saves them
                        persistently in IndexedDB for offline reading.
                      </p>
                      <div className="mt-1 px-4 py-2 border border-[var(--screen-ink)] bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] text-[10px] font-bold tracking-[0.14em]">
                        ▶ PRESS [OK] TO SELECT .EPUB FILE
                      </div>
                    </div>
                    <div className="text-[8.5px] opacity-70">
                      ZERO CLOUD UPLOADS · 100% PRIVATE CLIENT-SIDE PARSING
                    </div>
                  </div>
                )}
              </div>

              {/* Hardware Control Legend Footer */}
              <div className="shrink-0 px-2 py-1 border-t border-[var(--screen-ink)] bg-[var(--screen-bg-2)] text-[7.5px] sm:text-[8.5px] tracking-[0.06em] flex items-center justify-between gap-1 whitespace-nowrap">
                <span>▲▼/ROLL MOVE · OK · BACK</span>
                <span>PREV/NEXT TABS · MARK DL</span>
              </div>
            </div>
          )}

          {/* ---------------- MODE: SYSTEM (SYS) — 100% HARDWARE DRIVEN ---------------- */}
          {mode === 'sys' && (
            <div className="flex-1 min-h-0 flex flex-col font-mono">
              <div className="shrink-0 flex items-center justify-between px-3 py-1.5 border-b border-[var(--screen-ink)] bg-[var(--screen-bg-2)]">
                <span className="text-[10px] font-bold tracking-[0.16em]">SYS // HARDWARE</span>
                <span className="text-[8.5px] tracking-[0.12em] opacity-80">
                  PRESS [BACK] OR [SYS] TO CLOSE
                </span>
              </div>

              <div className="shrink-0 flex items-center border-b border-[var(--screen-ink)] text-[9px] tracking-[0.12em]">
                {(
                  [
                    ['display', 'DISPLAY'],
                    ['themes', 'THEMES'],
                    ['audio', 'AUDIO'],
                    ['hardware', 'HARDWARE'],
                  ] as [SysTab, string][]
                ).map(([tab, label]) => (
                  <div
                    key={tab}
                    id={`sys-tab-${tab}`}
                    className={`flex-1 text-center py-1.5 border-r last:border-r-0 border-[var(--screen-rule)] ${
                      sysTab === tab
                        ? 'bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] font-bold'
                        : 'bg-transparent text-inherit opacity-75'
                    }`}
                  >
                    {label}
                  </div>
                ))}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto lcd-noscrollbar p-2.5 flex flex-col gap-1.5">
                {/* SYS > DISPLAY (7 rows) */}
                {sysTab === 'display' && (
                  <>
                    <RetroRow
                      selected={sysCursor === 0}
                      label="READING FONT"
                      sublabel={`${activeReadingFont.category} · ${activeReadingFont.tagline}`}
                      rightText={`◀ ${activeReadingFont.shortName} ▶`}
                      labelFontFamily={activeReadingFont.cssFamily}
                    />
                    <RetroRow
                      selected={sysCursor === 1}
                      label="FONT SIZE"
                      sublabel="Reading point scale"
                      rightText={`◀ ${settings.fontSize}PX ▶`}
                    />
                    <RetroRow
                      selected={sysCursor === 2}
                      label="LINE HEIGHT"
                      sublabel="Vertical leading rhythm"
                      rightText={`◀ ${settings.lineHeight.toFixed(2)} ▶`}
                    />
                    <RetroRow
                      selected={sysCursor === 3}
                      label="PAGE MARGINS"
                      sublabel="Inner display margin"
                      rightText={`◀ ${settings.marginLevel.toUpperCase()} ▶`}
                    />
                    <RetroRow
                      selected={sysCursor === 4}
                      label="INK CONTRAST"
                      sublabel="Optical pigment density"
                      rightText={`◀ ${settings.contrast.toUpperCase()} ▶`}
                    />
                    <RetroRow
                      selected={sysCursor === 5}
                      label="FOLIO SPREAD"
                      sublabel="Auto two-page in landscape"
                      rightText={`◀ ${settings.spreadMode.toUpperCase()} ▶`}
                    />
                    <RetroRow
                      selected={sysCursor === 6}
                      label="E-INK FLASH REFRESH"
                      sublabel="Brief contrast pulse on turn"
                      rightText={settings.einkFlash ? 'ON' : 'OFF'}
                    />
                  </>
                )}

                {/* SYS > THEMES (15 Presets + 15 Unique Fonts + 7 Chassis + 9 Screens) */}
                {sysTab === 'themes' && (
                  <>
                    <div className="shrink-0 grid grid-cols-4 border border-[var(--screen-ink)] text-[7.5px] sm:text-[8.5px] mb-0.5">
                      {(
                        [
                          ['presets', `THEMES(${THEME_PRESETS.length})`],
                          ['fonts', `FONTS(${READING_FONTS.length})`],
                          ['chassis', `SHELL(${CHASSIS_THEMES.length})`],
                          ['screen', `LCD(${SCREEN_THEMES.length})`],
                        ] as const
                      ).map(([sub, label]) => (
                        <div
                          key={sub}
                          id={`theme-sub-${sub}`}
                          className={`text-center py-1 border-r last:border-r-0 border-[var(--screen-ink)] whitespace-nowrap ${
                            themeSubTab === sub
                              ? 'bg-[var(--screen-sel-bg)] text-[var(--screen-sel-ink)] font-bold'
                              : 'bg-transparent text-inherit opacity-75'
                          }`}
                        >
                          {themeSubTab === sub ? `◀${label}▶` : label}
                        </div>
                      ))}
                    </div>

                    {themeSubTab === 'presets' &&
                      THEME_PRESETS.map((p, idx) => {
                        const active =
                          settings.chassisTheme === p.chassis &&
                          settings.screenTheme === p.screen &&
                          settings.readingFont === p.font;
                        const screenStock = getScreenTheme(p.screen);
                        const pairedFont = getReadingFont(p.font);
                        return (
                          <RetroRow
                            key={p.id}
                            selected={sysCursor === idx}
                            label={p.name}
                            sublabel={p.tagline}
                            rightText={active ? 'ACTIVE' : sysCursor === idx ? 'OK APPLY' : 'FIT'}
                            swatch={
                              <span
                                className="w-5 h-4 border border-current shrink-0 flex items-center justify-center text-[9px] font-bold leading-none"
                                style={{
                                  backgroundColor: screenStock.vars['--screen-bg'],
                                  color: screenStock.vars['--screen-ink'],
                                  fontFamily: pairedFont.cssFamily,
                                }}
                              >
                                Aa
                              </span>
                            }
                          />
                        );
                      })}

                    {themeSubTab === 'fonts' &&
                      READING_FONTS.map((f, idx) => {
                        const active = settings.readingFont === f.id;
                        return (
                          <RetroRow
                            key={f.id}
                            selected={sysCursor === idx}
                            label={f.name}
                            sublabel={`${f.category} · ${f.tagline}`}
                            labelFontFamily={f.cssFamily}
                            rightText={active ? 'ACTIVE' : sysCursor === idx ? 'OK SET' : f.category}
                            swatch={
                              <span
                                className="w-5 h-4 border border-current shrink-0 flex items-center justify-center text-[10px] font-bold leading-none"
                                style={{ fontFamily: f.cssFamily }}
                              >
                                Aa
                              </span>
                            }
                          />
                        );
                      })}

                    {themeSubTab === 'chassis' &&
                      CHASSIS_THEMES.map((c, idx) => {
                        const active = settings.chassisTheme === c.id;
                        return (
                          <RetroRow
                            key={c.id}
                            selected={sysCursor === idx}
                            label={c.name}
                            sublabel={c.finish}
                            rightText={active ? 'ACTIVE' : sysCursor === idx ? 'OK FIT' : 'SHELL'}
                            swatch={
                              <span
                                className="w-3.5 h-3.5 border border-current shrink-0"
                                style={{ backgroundColor: c.metaThemeColor }}
                              />
                            }
                          />
                        );
                      })}

                    {themeSubTab === 'screen' &&
                      SCREEN_THEMES.map((s, idx) => {
                        const active = settings.screenTheme === s.id;
                        return (
                          <RetroRow
                            key={s.id}
                            selected={sysCursor === idx}
                            label={s.name}
                            sublabel={s.stock}
                            rightText={active ? 'ACTIVE' : sysCursor === idx ? 'OK SET' : 'STOCK'}
                            swatch={
                              <span
                                className="w-4 h-3.5 border border-current shrink-0 flex items-center justify-center text-[7px] font-bold"
                                style={{
                                  backgroundColor: s.vars['--screen-bg'],
                                  color: s.vars['--screen-ink'],
                                }}
                              >
                                Aa
                              </span>
                            }
                          />
                        );
                      })}
                  </>
                )}

                {/* SYS > AUDIO (7 controls + 10 procedural radio stations) */}
                {sysTab === 'audio' && (
                  <>
                    <RetroRow
                      selected={sysCursor === 0}
                      label="HARDWARE FOLEY"
                      sublabel="Roller detents, whir, paddles, keys, latch"
                      rightText={settings.soundEnabled ? 'ON' : 'MUTE'}
                    />
                    <RetroRow
                      selected={sysCursor === 1}
                      label="MONITOR HUM"
                      sublabel="Low-level CRT transformer hum (60/120/180Hz)"
                      rightText={`◀ ${settings.screenHumLevel.toUpperCase()} ▶`}
                    />
                    <RetroRow
                      selected={sysCursor === 2}
                      label="READING RADIO"
                      sublabel="10 procedural synth stations · works on silent"
                      rightText={settings.musicEnabled ? 'ON AIR' : 'OFF'}
                    />
                    <RetroRow
                      selected={sysCursor === 3}
                      label={`TUNER DIAL (${activeStation.index}/${MUSIC_STATIONS.length})`}
                      sublabel={`${activeStation.freq} · ${activeStation.tagline}`}
                      rightText={`◀ ${activeStation.shortName} ▶`}
                    />
                    <RetroRow
                      selected={sysCursor === 4}
                      label="RADIO VOLUME"
                      sublabel="Reading radio output gain"
                      rightText={`◀ ${settings.musicVolume.toUpperCase()} ▶`}
                    />
                    <RetroRow
                      selected={sysCursor === 5}
                      label="TACTILE HAPTICS"
                      sublabel="Per-switch vibrations (iPhone Taptic + Android)"
                      rightText={settings.hapticsEnabled ? 'ON' : 'OFF'}
                    />
                    <RetroRow
                      selected={sysCursor === 6}
                      label="REPLAY STARTUP SEQUENCE"
                      sublabel="Screen flash, animated FOLIO-01 logo & jingle"
                      rightText="OK BOOT"
                    />

                    <div className="mt-1 pt-1 border-t border-[var(--screen-ink)] flex items-center justify-between text-[8.5px] font-bold tracking-[0.14em] opacity-85">
                      <span>RADIO STATIONS (10 CHANNELS)</span>
                      <span>OK TO TUNE</span>
                    </div>

                    {MUSIC_STATIONS.map((st, idx) => {
                      const rowIdx = idx + 7;
                      const isTuned = settings.musicPreset === st.id && settings.musicEnabled;
                      const isSelectedStation = settings.musicPreset === st.id;
                      return (
                        <RetroRow
                          key={st.id}
                          selected={sysCursor === rowIdx}
                          label={`${st.index} · ${st.name}`}
                          sublabel={`${st.freq} · ${st.tagline}`}
                          rightText={
                            isTuned
                              ? '♪ ON AIR'
                              : sysCursor === rowIdx
                                ? 'OK TUNE'
                                : isSelectedStation
                                  ? 'TUNED'
                                  : st.freq
                          }
                        />
                      );
                    })}
                  </>
                )}

                {/* SYS > HARDWARE */}
                {sysTab === 'hardware' && (
                  <>
                    <RetroRow
                      selected={sysCursor === 0}
                      label="GYRO GLASS GLARE"
                      sublabel="Subtle tilt-reactive glass reflection (OFF = crisp)"
                      rightText={settings.tiltLightEnabled ? 'ON' : 'OFF'}
                    />
                    <RetroRow
                      selected={sysCursor === 1}
                      label="REQUEST iOS / iPadOS GYRO ACCESS"
                      sublabel={`Status: ${motionStatus}`}
                      rightText="OK GRANT"
                    />
                    <RetroRow
                      selected={sysCursor === 2}
                      label="OWNER'S BRIEFING / FIELD GUIDE"
                      sublabel="Replay first-boot welcome & hardware tour"
                      rightText="OK OPEN"
                    />
                    <RetroRow
                      selected={sysCursor === 3}
                      label="OWNER STATS CONSOLE"
                      sublabel="Live readers, telemetry, radio & fun records"
                      rightText="OK LAUNCH"
                    />
                    <div className="mt-1 border border-[var(--screen-rule)] p-2 flex flex-col gap-1 text-[8.5px] opacity-85">
                      <div className="font-bold tracking-[0.14em]">FOLIO-01 // SYSTEM TELEMETRY</div>
                      <div>
                        OFFLINE VAULT: {deviceBooks.length} VOLUMES ({formatBytes(totalDeviceBytes)})
                      </div>
                      <div>BOOKMARKS SAVED: {bookmarks.length}</div>
                      <div>CHASSIS SHELL: {settings.chassisTheme.toUpperCase()}</div>
                      <div>OPTICAL LCD: {settings.screenTheme.toUpperCase()}</div>
                      <div>TYPEFACE: {activeReadingFont.name.toUpperCase()}</div>
                      <div>AUDIO SESSION: PLAYBACK (WORKS ON SILENT)</div>
                    </div>
                  </>
                )}
              </div>

              {/* Hardware Control Legend Footer */}
              <div className="shrink-0 px-2 py-1 border-t border-[var(--screen-ink)] bg-[var(--screen-bg-2)] text-[7.5px] sm:text-[8.5px] tracking-[0.06em] flex items-center justify-between gap-1 whitespace-nowrap">
                <span>▲▼/ROLL MOVE · ◀▶ ADJ · OK</span>
                <span>PREV/NEXT TABS · BACK</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
