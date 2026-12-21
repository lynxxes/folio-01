import React, { useEffect, useRef } from 'react';
import { audioEngine } from '../services/AudioEngine';
import { ChassisThemeId, ScreenMode } from '../types/folio';
import { HardwareKeyAction, MiniKeyboard } from './MiniKeyboard';
import { Odometer } from './Odometer';
import { PageRoller } from './PageRoller';

interface ChassisProps {
  chassisTheme: ChassisThemeId;
  tiltLightEnabled: boolean;
  isLandscapeFolio: boolean;
  screenMode: ScreenMode;
  isBusy: boolean;
  isSleeping: boolean;
  currentPage: number;
  totalPages: number;
  isBookmarked: boolean;
  onToggleLib: () => void;
  onToggleSys: () => void;
  onTogglePower: () => void;
  onPrevPage: () => void;
  onNextPage: () => void;
  onRollerStep: (delta: number) => void;
  onToggleMark: () => void;
  onOdometerClick: () => void;
  onDpad: (dir: 'up' | 'down' | 'left' | 'right') => void;
  onButtonA: () => void;
  onButtonB: () => void;
  onKeyboardAction: (action: HardwareKeyAction) => void;
  children: React.ReactNode;
}

/** Faint internal PCB silhouette rendered beneath the Atomic Translucent polycarbonate casing */
const TranslucentPcbOverlay: React.FC = () => (
  <svg
    className="pointer-events-none absolute inset-0 w-full h-full z-[1] opacity-[0.26]"
    viewBox="0 0 420 820"
    preserveAspectRatio="xMidYMid slice"
    aria-hidden="true"
  >
    <defs>
      <pattern id="pcb-grid" width="16" height="16" patternUnits="userSpaceOnUse">
        <circle cx="8" cy="8" r="0.8" fill="#89c4a3" opacity="0.45" />
      </pattern>
    </defs>
    <rect width="420" height="820" fill="url(#pcb-grid)" />
    {/* Copper traces */}
    <g stroke="#7bc4a4" strokeWidth="1.2" fill="none" opacity="0.6">
      <path d="M 38 40 L 38 110 L 72 144 L 72 280" />
      <path d="M 46 40 L 46 106 L 80 140 L 80 280" />
      <path d="M 382 40 L 382 140 L 348 174 L 348 560 L 310 598" />
      <path d="M 374 40 L 374 136 L 340 170 L 340 554 L 302 592" />
      <path d="M 64 560 L 140 560 L 164 584 L 280 584" />
      <path d="M 64 570 L 136 570 L 160 594 L 280 594" />
      <path d="M 110 640 L 110 760 L 150 790 L 290 790" />
    </g>
    {/* Main MCU silhouette */}
    <g transform="translate(152, 608)" opacity="0.72">
      <rect width="74" height="58" rx="3" fill="#11161c" stroke="#9ab4c8" strokeWidth="1" />
      <text x="10" y="24" fill="#9ab4c8" fontSize="8" fontFamily="monospace">
        FL-01 MCU
      </text>
      <text x="10" y="38" fill="#7bc4a4" fontSize="6.5" fontFamily="monospace">
        ARM-EINK REV.4
      </text>
      {Array.from({ length: 8 }).map((_, i) => (
        <React.Fragment key={i}>
          <rect x={8 + i * 8} y="-4" width="3" height="4" fill="#d8b97c" />
          <rect x={8 + i * 8} y="58" width="3" height="4" fill="#d8b97c" />
        </React.Fragment>
      ))}
    </g>
    {/* Flat flex ribbon from display to logic board */}
    <rect x="176" y="470" width="68" height="120" fill="#c97d3b" opacity="0.24" />
    {/* Electrolytic capacitors & screw standoffs */}
    <circle cx="30" cy="30" r="8" fill="none" stroke="#c8d6e2" strokeWidth="1.5" opacity="0.5" />
    <circle cx="390" cy="30" r="8" fill="none" stroke="#c8d6e2" strokeWidth="1.5" opacity="0.5" />
    <circle cx="30" cy="790" r="8" fill="none" stroke="#c8d6e2" strokeWidth="1.5" opacity="0.5" />
    <circle cx="390" cy="790" r="8" fill="none" stroke="#c8d6e2" strokeWidth="1.5" opacity="0.5" />
    <circle cx="332" cy="638" r="14" fill="#182028" stroke="#95b0c7" strokeWidth="1.2" opacity="0.6" />
    <circle cx="332" cy="638" r="6" fill="#2b3845" opacity="0.6" />
    <circle cx="84" cy="634" r="11" fill="#182028" stroke="#95b0c7" strokeWidth="1.2" opacity="0.6" />
  </svg>
);

export const Chassis: React.FC<ChassisProps> = ({
  chassisTheme,
  tiltLightEnabled,
  isLandscapeFolio,
  screenMode,
  isBusy,
  isSleeping,
  currentPage,
  totalPages,
  isBookmarked,
  onToggleLib,
  onToggleSys,
  onTogglePower,
  onPrevPage,
  onNextPage,
  onRollerStep,
  onToggleMark,
  onOdometerClick,
  onDpad,
  onButtonA,
  onButtonB,
  onKeyboardAction,
  children,
}) => {
  const deviceRef = useRef<HTMLDivElement>(null);

  // Dynamic specular reflection driven by DeviceOrientationEvent (mobile tilt) + pointer parallax (desktop)
  useEffect(() => {
    const root = document.documentElement;
    if (!tiltLightEnabled) {
      root.style.setProperty('--light-x', '34%');
      root.style.setProperty('--light-y', '22%');
      return;
    }

    const handleOrientation = (ev: DeviceOrientationEvent) => {
      if (ev.gamma === null || ev.beta === null) return;
      const normX = Math.max(8, Math.min(92, 50 + (ev.gamma / 45) * 38));
      const normY = Math.max(8, Math.min(92, 35 + ((ev.beta - 40) / 45) * 38));
      root.style.setProperty('--light-x', `${normX.toFixed(1)}%`);
      root.style.setProperty('--light-y', `${normY.toFixed(1)}%`);
    };

    const handlePointerMove = (ev: PointerEvent) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      const x = Math.max(10, Math.min(90, (ev.clientX / w) * 80 + 10));
      const y = Math.max(10, Math.min(90, (ev.clientY / h) * 80 + 10));
      root.style.setProperty('--light-x', `${x.toFixed(1)}%`);
      root.style.setProperty('--light-y', `${y.toFixed(1)}%`);
    };

    window.addEventListener('deviceorientation', handleOrientation, true);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => {
      window.removeEventListener('deviceorientation', handleOrientation, true);
      window.removeEventListener('pointermove', handlePointerMove);
    };
  }, [tiltLightEnabled]);

  const [viewportWidth, setViewportWidth] = React.useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 400
  );

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const speakerDots = Math.max(18, Math.min(64, Math.floor((viewportWidth - 64) / 14)));

  const renderTactileActionCluster = () => (
    <div className="flex items-center justify-between gap-2.5 px-0.5">
      {/* Left: Tactile Cross D-Pad */}
      <div className="dpad-well" role="group" aria-label="Directional Pad">
        <button
          id="hw-dpad-up"
          type="button"
          className="dpad-arm dpad-up"
          aria-label="D-Pad Up"
          onClick={() => {
            audioEngine.unlock(false);
            audioEngine.playKeyTap('action');
            onDpad('up');
          }}
        >
          ▲
        </button>
        <button
          id="hw-dpad-left"
          type="button"
          className="dpad-arm dpad-left"
          aria-label="D-Pad Left"
          onClick={() => {
            audioEngine.unlock(false);
            audioEngine.playKeyTap('action');
            onDpad('left');
          }}
        >
          ◀
        </button>
        <div className="dpad-center" aria-hidden="true" />
        <button
          id="hw-dpad-right"
          type="button"
          className="dpad-arm dpad-right"
          aria-label="D-Pad Right"
          onClick={() => {
            audioEngine.unlock(false);
            audioEngine.playKeyTap('action');
            onDpad('right');
          }}
        >
          ▶
        </button>
        <button
          id="hw-dpad-down"
          type="button"
          className="dpad-arm dpad-down"
          aria-label="D-Pad Down"
          onClick={() => {
            audioEngine.unlock(false);
            audioEngine.playKeyTap('action');
            onDpad('down');
          }}
        >
          ▼
        </button>
      </div>

      {/* Center: PREV / NEXT Paddles + Wide Backlit Amber MARK */}
      <div className="flex-1 min-w-0 flex flex-col gap-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          <div className="hw-paddle-well">
            <button
              id="hw-paddle-prev"
              type="button"
              className="hw-paddle !h-[clamp(27px,3.5dvh,38px)]"
              onClick={() => {
                audioEngine.unlock(false);
                audioEngine.playPaddle('prev');
                onPrevPage();
              }}
            >
              <span>◀</span>
              <span>PREV</span>
            </button>
          </div>

          <div className="hw-paddle-well">
            <button
              id="hw-paddle-next"
              type="button"
              className="hw-paddle !h-[clamp(27px,3.5dvh,38px)]"
              onClick={() => {
                audioEngine.unlock(false);
                audioEngine.playPaddle('next');
                onNextPage();
              }}
            >
              <span>NEXT</span>
              <span>▶</span>
            </button>
          </div>
        </div>

        <div className="hw-paddle-well">
          <button
            id="hw-btn-mark"
            type="button"
            className={`hw-mark-btn !h-[clamp(26px,3.3dvh,36px)] ${isBookmarked ? 'is-marked' : ''}`}
            onClick={onToggleMark}
            aria-pressed={isBookmarked}
          >
            <span>{isBookmarked ? '★' : '☆'}</span>
            <span>MARK</span>
          </button>
        </div>
      </div>

      {/* Right: Classic Handheld B (Back) & A (Select) Round Buttons */}
      <div className="ab-cluster" role="group" aria-label="Menu Action Buttons">
        <div className="ab-slot ab-slot-b">
          <div className="ab-well">
            <button
              id="hw-btn-b"
              type="button"
              className="ab-btn ab-btn-b"
              aria-label="B Back Button"
              onClick={() => {
                audioEngine.unlock(false);
                audioEngine.playModeClick();
                onButtonB();
              }}
            >
              B
            </button>
          </div>
          <span className="ab-label">BACK</span>
        </div>

        <div className="ab-slot ab-slot-a">
          <div className="ab-well ab-well-a">
            <button
              id="hw-btn-a"
              type="button"
              className="ab-btn ab-btn-a"
              aria-label="A Select Button"
              onClick={() => {
                audioEngine.unlock(false);
                audioEngine.playModeClick();
                onButtonA();
              }}
            >
              A
            </button>
          </div>
          <span className="ab-label">OK</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="folio-stage">
      <main
        ref={deviceRef}
        className={`folio-device ${isLandscapeFolio ? 'is-landscape-folio' : ''}`}
        aria-label="FOLIO-01 Hardware E-Reader"
      >
        {/* Physical surface overlays */}
        {chassisTheme === 'atomic-translucent' && <TranslucentPcbOverlay />}
        <div className="chassis-brushed" aria-hidden="true" />
        <div className="chassis-grain" aria-hidden="true" />
        <div className="chassis-specular" aria-hidden="true" />

        {/* ================================================================
            1. TOP HARDWARE BAR
           ================================================================ */}
        <header className="relative z-10 flex items-center justify-between gap-2 pb-1.5 px-0.5 hw-noselect shrink-0">
          <div className="flex items-baseline gap-2 min-w-0">
            <h1
              className="m-0 text-[12px] sm:text-[13px] font-bold tracking-[0.18em] hw-engraved shrink-0"
              style={{ color: 'var(--chassis-ink)' }}
            >
              FOLIO-01
            </h1>
            <span
              className="text-[9px] font-medium tracking-[0.14em] hw-engraved truncate hidden xs:inline sm:inline"
              style={{ color: 'var(--chassis-ink-muted)' }}
            >
              GUTENBERG // ARCHIVE
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              id="hw-btn-lib"
              type="button"
              onClick={() => {
                audioEngine.unlock(false);
                audioEngine.playModeClick();
                onToggleLib();
              }}
              className={`hw-top-btn ${screenMode === 'lib' && !isSleeping ? 'is-active' : ''}`}
              aria-pressed={screenMode === 'lib'}
            >
              <span className="hw-led-pip" />
              LIB
            </button>

            <button
              id="hw-btn-sys"
              type="button"
              onClick={() => {
                audioEngine.unlock(false);
                audioEngine.playModeClick();
                onToggleSys();
              }}
              className={`hw-top-btn ${screenMode === 'sys' && !isSleeping ? 'is-active' : ''}`}
              aria-pressed={screenMode === 'sys'}
            >
              <span className="hw-led-pip" />
              SYS
            </button>

            <button
              id="hw-btn-pwr"
              type="button"
              onClick={onTogglePower}
              title={isSleeping ? 'Power On FOLIO-01' : 'Sleep / Wake FOLIO-01'}
              className="flex items-center gap-1.5 pl-1.5 pr-1 py-1 bg-transparent border-0 cursor-pointer focus:outline-none"
              aria-label={isSleeping ? 'Wake device' : 'Sleep device'}
            >
              <span
                className="text-[8px] font-bold tracking-[0.16em] hw-engraved"
                style={{ color: 'var(--chassis-ink-muted)' }}
              >
                PWR
              </span>
              <span
                className={`pwr-jewel ${isSleeping ? 'is-sleeping' : ''} ${isBusy && !isSleeping ? 'is-pulsing' : ''}`}
              />
            </button>
          </div>
        </header>

        {/* ================================================================
            2. DEEPLY RECESSED RETRO OPTICAL DISPLAY WELL (NON-TOUCH)
           ================================================================ */}
        <section className="relative z-10 flex-1 min-h-0 flex flex-col">
          <div className="eink-bezel-outer">
            <div className="eink-bezel-inner">
              {children}
              <div className="eink-bezel-chin" aria-hidden="true">
                <span>DOT-MATRIX LCD · 167 DPI</span>
                <span>FOLIO-01 // NON-TOUCH</span>
              </div>
            </div>
            <div className="eink-bezel-sheen" aria-hidden="true" />
          </div>
        </section>

        {/* Machined casing seam below display */}
        <div className="relative z-10 my-1.5 hw-seam" aria-hidden="true" />

        {/* ================================================================
            3–5. TACTILE CONTROL DECK (Responsive Portrait vs Landscape Folio)
           ================================================================ */}
        {isLandscapeFolio ? (
          /* iPad / Desktop Landscape — Two-Page Folio Console Deck */
          <section className="relative z-10 shrink-0 grid grid-cols-[1.08fr_2px_1fr] gap-3 items-end hw-noselect">
            {/* Left Console Wing: Roller + Odometer + D-Pad / Paddles / B-A Cluster */}
            <div className="flex flex-col gap-2">
              <div className="flex items-end gap-2.5">
                <PageRoller
                  onStep={onRollerStep}
                  totalPages={totalPages}
                  currentPage={currentPage}
                  disabled={isSleeping}
                />
                <Odometer value={currentPage + 1} onClick={onOdometerClick} />
              </div>
              {renderTactileActionCluster()}
            </div>

            {/* Vertical Machined Seam */}
            <div
              className="self-stretch w-[2px]"
              style={{
                background:
                  'linear-gradient(90deg, var(--chassis-seam) 0%, var(--chassis-seam) 50%, var(--chassis-seam-hi) 50%, var(--chassis-seam-hi) 100%)',
              }}
              aria-hidden="true"
            />

            {/* Right Console Wing: Kindle-Style Mini Chicklet Keyboard */}
            <MiniKeyboard onKey={onKeyboardAction} compact />
          </section>
        ) : (
          /* Portrait Phone / iPad Handheld Deck */
          <section className="relative z-10 shrink-0 flex flex-col gap-1.5 hw-noselect">
            {/* Row 1: Horizontal Knurled Page Roller + Mechanical Odometer */}
            <div className="flex items-end gap-2">
              <PageRoller
                onStep={onRollerStep}
                totalPages={totalPages}
                currentPage={currentPage}
                disabled={isSleeping}
              />
              <Odometer value={currentPage + 1} onClick={onOdometerClick} />
            </div>

            {/* Row 2: D-Pad + PREV/NEXT/MARK + B/A Menu Buttons */}
            {renderTactileActionCluster()}

            {/* Row 3: Original-Kindle-Style Mini Chicklet Keyboard */}
            <MiniKeyboard onKey={onKeyboardAction} />
          </section>
        )}

        {/* ================================================================
            6. BOTTOM PERFORATED SPEAKER GRILLE
           ================================================================ */}
        <footer className="relative z-10 speaker-grille hw-noselect" aria-hidden="true">
          {Array.from({ length: speakerDots }).map((_, i) => (
            <span key={i} className="speaker-dot" />
          ))}
        </footer>
      </main>
    </div>
  );
};
