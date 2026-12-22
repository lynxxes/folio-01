import React, { useEffect, useRef } from 'react';
import { audioEngine } from '../services/AudioEngine';
import { ChassisThemeId, PowerState, ScreenMode } from '../types/folio';
import { HardwareKeyAction, MiniKeyboard } from './MiniKeyboard';
import { Odometer } from './Odometer';
import { PageRoller } from './PageRoller';

interface ChassisProps {
  chassisTheme: ChassisThemeId;
  tiltLightEnabled: boolean;
  isLandscapeFolio: boolean;
  screenMode: ScreenMode;
  isBusy: boolean;
  powerState: PowerState;
  powerHintNonce: number;
  currentPage: number;
  totalPages: number;
  readPercent: number;
  odometerMode: 'percent' | 'page';
  isBookmarked: boolean;
  menuActive: boolean;
  primaryActionLabel: string;
  prevPaddleLabel: string;
  nextPaddleLabel: string;
  markPaddleLabel: string;
  forceTyping: boolean;
  onTypingModeChange: (typing: boolean) => void;
  onToggleLib: () => void;
  onToggleSys: () => void;
  onTogglePower: () => void;
  onPrevPage: () => void;
  onNextPage: () => void;
  onRollerStep: (delta: number) => void;
  onToggleMark: () => void;
  onOdometerClick: () => void;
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
    <g stroke="#7bc4a4" strokeWidth="1.2" fill="none" opacity="0.6">
      <path d="M 38 40 L 38 110 L 72 144 L 72 280" />
      <path d="M 46 40 L 46 106 L 80 140 L 80 280" />
      <path d="M 382 40 L 382 140 L 348 174 L 348 560 L 310 598" />
      <path d="M 374 40 L 374 136 L 340 170 L 340 554 L 302 592" />
      <path d="M 64 560 L 140 560 L 164 584 L 280 584" />
      <path d="M 64 570 L 136 570 L 160 594 L 280 594" />
      <path d="M 110 640 L 110 760 L 150 790 L 290 790" />
    </g>
    <g transform="translate(152, 608)" opacity="0.72">
      <rect width="74" height="58" rx="3" fill="#11161c" stroke="#9ab4c8" strokeWidth="1" />
      <text x="10" y="24" fill="#9ab4c8" fontSize="8" fontFamily="monospace">
        FL-01 MCU
      </text>
      <text x="10" y="38" fill="#7bc4a4" fontSize="6.5" fontFamily="monospace">
        ARM-EINK REV.4
      </text>
    </g>
    <rect x="176" y="470" width="68" height="120" fill="#c97d3b" opacity="0.24" />
    <circle cx="332" cy="638" r="14" fill="#182028" stroke="#95b0c7" strokeWidth="1.2" opacity="0.6" />
    <circle cx="84" cy="634" r="11" fill="#182028" stroke="#95b0c7" strokeWidth="1.2" opacity="0.6" />
  </svg>
);

export const Chassis: React.FC<ChassisProps> = ({
  chassisTheme,
  tiltLightEnabled,
  isLandscapeFolio,
  screenMode,
  isBusy,
  powerState,
  powerHintNonce,
  currentPage,
  totalPages,
  readPercent,
  odometerMode,
  isBookmarked,
  menuActive,
  primaryActionLabel,
  prevPaddleLabel,
  nextPaddleLabel,
  markPaddleLabel,
  forceTyping,
  onTypingModeChange,
  onToggleLib,
  onToggleSys,
  onTogglePower,
  onPrevPage,
  onNextPage,
  onRollerStep,
  onToggleMark,
  onOdometerClick,
  onKeyboardAction,
  children,
}) => {
  const deviceRef = useRef<HTMLDivElement>(null);
  const isPoweredOn = powerState === 'on';
  const isPoweredOff = powerState === 'off';
  const isBooting = powerState === 'booting';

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
  const [pressingBtn, setPressingBtn] = React.useState<'lib' | 'sys' | 'pwr' | null>(null);
  const [isHintingPwr, setIsHintingPwr] = React.useState(false);

  useEffect(() => {
    if (powerHintNonce === 0) return;
    setIsHintingPwr(true);
    const t = window.setTimeout(() => setIsHintingPwr(false), 540);
    return () => clearTimeout(t);
  }, [powerHintNonce]);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const speakerCols = Math.max(34, Math.min(96, Math.floor((viewportWidth - 36) / 7)));

  const renderActionDeck = () => (
    <div className="grid grid-cols-[1.15fr_1.15fr_0.95fr] gap-2.5">
      <div className="hw-paddle-well">
        <button
          id="hw-paddle-prev"
          type="button"
          className="hw-paddle"
          onPointerDown={() => {
            if (!isPoweredOn) return;
            audioEngine.unlock(false);
            audioEngine.playPaddleDown();
          }}
          onClick={() => {
            if (!isPoweredOn) {
              audioEngine.playDeadSwitchClick();
              onPrevPage();
              return;
            }
            audioEngine.unlock(false);
            audioEngine.playPaddle('prev');
            onPrevPage();
          }}
        >
          <span>◀</span>
          <span>{prevPaddleLabel}</span>
        </button>
      </div>

      <div className="hw-paddle-well">
        <button
          id="hw-paddle-next"
          type="button"
          className="hw-paddle"
          onPointerDown={() => {
            if (!isPoweredOn) return;
            audioEngine.unlock(false);
            audioEngine.playPaddleDown();
          }}
          onClick={() => {
            if (!isPoweredOn) {
              audioEngine.playDeadSwitchClick();
              onNextPage();
              return;
            }
            audioEngine.unlock(false);
            audioEngine.playPaddle('next');
            onNextPage();
          }}
        >
          <span>{nextPaddleLabel}</span>
          <span>▶</span>
        </button>
      </div>

      <div className="hw-paddle-well">
        <button
          id="hw-btn-mark"
          type="button"
          className={`hw-mark-btn ${isPoweredOn && (isBookmarked || menuActive) ? 'is-marked' : ''}`}
          onPointerDown={() => {
            if (!isPoweredOn) return;
            audioEngine.unlock(false);
            audioEngine.playMarkDown();
          }}
          onClick={() => {
            if (!isPoweredOn) {
              audioEngine.playDeadSwitchClick();
              onToggleMark();
              return;
            }
            onToggleMark();
          }}
          aria-pressed={isPoweredOn && isBookmarked}
        >
          <span>{markPaddleLabel}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="folio-stage">
      <main
        ref={deviceRef}
        className={`folio-device ${isLandscapeFolio ? 'is-landscape-folio' : ''}`}
        aria-label="FOLIO-01 E-Reading Device"
      >
        {/* Multi-scale physical polymer grit, brushed metal, PCB silhouette, and optional gyro sheen */}
        {chassisTheme === 'atomic-translucent' && <TranslucentPcbOverlay />}
        <div className="chassis-brushed" aria-hidden="true" />
        <div className="chassis-grain" aria-hidden="true" />
        <div className="chassis-grit-vignette" aria-hidden="true" />
        {tiltLightEnabled && <div className="chassis-specular" aria-hidden="true" />}

        {/* ================================================================
            1. TOP HARDWARE BAR
           ================================================================ */}
        <header className="relative z-10 flex items-center justify-between gap-2 pb-1.5 hw-noselect shrink-0">
          <div className="flex flex-col leading-tight min-w-0">
            <h1
              className="m-0 text-[13px] sm:text-[15px] font-bold tracking-[0.14em] hw-engraved"
              style={{ color: 'var(--chassis-ink)' }}
            >
              FOLIO-01
            </h1>
            <span
              className="text-[8px] sm:text-[9px] font-medium tracking-[0.14em] hw-engraved truncate"
              style={{ color: 'var(--chassis-ink-muted)' }}
            >
              E-READING DEVICE
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Separate Physical Push-In Button: LIBRARY (Warm Matte Brown) */}
            <div className="hw-push-socket">
              <button
                id="hw-btn-lib"
                type="button"
                onPointerDown={() => {
                  setPressingBtn('lib');
                  if (!isPoweredOn) return;
                  audioEngine.unlock(false);
                  audioEngine.playPushButtonDown('lib');
                }}
                onPointerUp={() => setPressingBtn((b) => (b === 'lib' ? null : b))}
                onPointerCancel={() => setPressingBtn((b) => (b === 'lib' ? null : b))}
                onPointerLeave={() => setPressingBtn((b) => (b === 'lib' ? null : b))}
                onClick={() => {
                  if (!isPoweredOn) {
                    audioEngine.playDeadSwitchClick();
                    onToggleLib();
                    return;
                  }
                  audioEngine.unlock(false);
                  const willEngage = screenMode !== 'lib';
                  audioEngine.playPushButtonLatch('lib', willEngage);
                  onToggleLib();
                }}
                className={`hw-push-btn hw-push-brown ${
                  screenMode === 'lib' && isPoweredOn ? 'is-active' : ''
                } ${pressingBtn === 'lib' ? 'is-pressing' : ''}`}
                aria-pressed={screenMode === 'lib' && isPoweredOn}
                title="Library & Free Books"
              >
                <span className="hw-push-led" aria-hidden="true" />
                <span className="hw-push-label">LIB</span>
              </button>
            </div>

            {/* Separate Physical Push-In Button: SYSTEM (Industrial Matte Gray) */}
            <div className="hw-push-socket">
              <button
                id="hw-btn-sys"
                type="button"
                onPointerDown={() => {
                  setPressingBtn('sys');
                  if (!isPoweredOn) return;
                  audioEngine.unlock(false);
                  audioEngine.playPushButtonDown('sys');
                }}
                onPointerUp={() => setPressingBtn((b) => (b === 'sys' ? null : b))}
                onPointerCancel={() => setPressingBtn((b) => (b === 'sys' ? null : b))}
                onPointerLeave={() => setPressingBtn((b) => (b === 'sys' ? null : b))}
                onClick={() => {
                  if (!isPoweredOn) {
                    audioEngine.playDeadSwitchClick();
                    onToggleSys();
                    return;
                  }
                  audioEngine.unlock(false);
                  const willEngage = screenMode !== 'sys';
                  audioEngine.playPushButtonLatch('sys', willEngage);
                  onToggleSys();
                }}
                className={`hw-push-btn hw-push-gray ${
                  screenMode === 'sys' && isPoweredOn ? 'is-active' : ''
                } ${pressingBtn === 'sys' ? 'is-pressing' : ''}`}
                aria-pressed={screenMode === 'sys' && isPoweredOn}
                title="System Settings & Themes"
              >
                <span className="hw-push-led" aria-hidden="true" />
                <span className="hw-push-label">SYS</span>
              </button>
            </div>

            {/* Dedicated Recessed Tactile Hardware POWER Switch */}
            <div
              className={`hw-push-socket hw-pwr-socket ${isPoweredOff ? 'is-off-ready' : ''} ${
                isHintingPwr ? 'is-hinting' : ''
              }`}
            >
              <button
                id="hw-btn-pwr"
                type="button"
                onPointerDown={() => {
                  setPressingBtn('pwr');
                  audioEngine.unlock(false);
                  audioEngine.playPowerDown();
                }}
                onPointerUp={() => setPressingBtn((b) => (b === 'pwr' ? null : b))}
                onPointerCancel={() => setPressingBtn((b) => (b === 'pwr' ? null : b))}
                onPointerLeave={() => setPressingBtn((b) => (b === 'pwr' ? null : b))}
                onClick={onTogglePower}
                title={isPoweredOff ? 'Power On FOLIO-01' : 'Power Off FOLIO-01'}
                className={`hw-push-btn hw-push-pwr ${
                  isPoweredOn
                    ? 'is-on'
                    : isBooting
                      ? 'is-on is-booting'
                      : isPoweredOff
                        ? 'is-off'
                        : ''
                } ${isBusy && isPoweredOn ? 'is-busy' : ''} ${
                  pressingBtn === 'pwr' ? 'is-pressing' : ''
                }`}
                aria-pressed={isPoweredOn || isBooting}
                aria-label={isPoweredOff ? 'Power On FOLIO-01' : 'Power Off FOLIO-01'}
              >
                <span className="hw-pwr-led" aria-hidden="true" />
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="relative z-[1] shrink-0"
                  aria-hidden="true"
                >
                  <path d="M12 2.5v8.5" />
                  <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
                </svg>
              </button>
            </div>
          </div>
        </header>

        <div className="relative z-10 mb-2 hw-seam-full" aria-hidden="true" />

        {/* ================================================================
            2. SCULPTED MOLDED NON-TOUCH RETRO LCD DISPLAY WELL
           ================================================================ */}
        <section className="relative z-10 flex-1 min-h-0 flex flex-col">
          <div className="screen-molded-well">
            <div className="screen-frame-rim">
              {children}
              {/* Protective mineral cover glass sitting ~2mm above the recessed LCD plane */}
              <div className="screen-cover-glass" aria-hidden="true" />
              {/* Optional subtle gyro / tilt-reactive glass glare (only when enabled in SYS > HARDWARE) */}
              {tiltLightEnabled && <div className="eink-tilt-glare" aria-hidden="true" />}
            </div>
          </div>
        </section>

        {/* ================================================================
            3–5. UNCLUTTERED HARDWARE CONTROL DECK
           ================================================================ */}
        {isLandscapeFolio ? (
          <>
            <div className="relative z-10 my-2 hw-seam-full" aria-hidden="true" />
            <section className="relative z-10 shrink-0 grid grid-cols-[1fr_2px_1.15fr] gap-4 items-center hw-noselect">
              <div className="flex flex-col gap-2.5">
                <div className="flex items-start gap-3">
                  <PageRoller
                    onStep={onRollerStep}
                    totalPages={totalPages}
                    currentPage={currentPage}
                    disabled={!isPoweredOn}
                  />
                  <Odometer
                    percent={readPercent}
                    pageNumber={currentPage + 1}
                    mode={odometerMode}
                    isPoweredOff={isPoweredOff}
                    onClick={onOdometerClick}
                  />
                </div>
                {renderActionDeck()}
              </div>

              <div
                className="self-stretch w-[2px]"
                style={{
                  background:
                    'linear-gradient(90deg, var(--chassis-seam) 0%, var(--chassis-seam) 50%, var(--chassis-seam-hi) 50%, var(--chassis-seam-hi) 100%)',
                }}
                aria-hidden="true"
              />

              <MiniKeyboard
                onKey={onKeyboardAction}
                menuActive={menuActive}
                primaryActionLabel={primaryActionLabel}
                forceTyping={forceTyping}
                onTypingModeChange={onTypingModeChange}
                disabled={!isPoweredOn}
              />
            </section>
          </>
        ) : (
          <section className="relative z-10 shrink-0 flex flex-col hw-noselect">
            <div className="flex items-start gap-3 pt-2.5 pb-2">
              <PageRoller
                onStep={onRollerStep}
                totalPages={totalPages}
                currentPage={currentPage}
                disabled={!isPoweredOn}
              />
              <Odometer
                percent={readPercent}
                pageNumber={currentPage + 1}
                mode={odometerMode}
                isPoweredOff={isPoweredOff}
                onClick={onOdometerClick}
              />
            </div>

            <div className="my-1.5 hw-seam-full" aria-hidden="true" />
            <div className="py-1">{renderActionDeck()}</div>
            <div className="my-1.5 hw-seam-full" aria-hidden="true" />

            <div className="pt-1 pb-1">
              <MiniKeyboard
                onKey={onKeyboardAction}
                menuActive={menuActive}
                primaryActionLabel={primaryActionLabel}
                forceTyping={forceTyping}
                onTypingModeChange={onTypingModeChange}
                disabled={!isPoweredOn}
              />
            </div>
          </section>
        )}

        {/* ================================================================
            6. ENGRAVED MODEL LINE & 3-ROW PERFORATED SPEAKER GRILLE
           ================================================================ */}
        <footer className="relative z-10 pt-1 hw-noselect shrink-0" aria-hidden="true">
          <div
            className="flex items-baseline justify-between gap-2 text-[7px] sm:text-[8px] font-semibold tracking-[0.14em] hw-engraved mb-1 pointer-events-none select-none"
            style={{ color: 'var(--chassis-ink-muted)' }}
          >
            <span>FOLIO-01 · E-READING DEVICE</span>
            <span className="shrink-0">PS 119:105</span>
          </div>
          <div className="speaker-grille-3row">
            {[0, 1, 2].map((row) => (
              <div key={row} className="speaker-row">
                {Array.from({ length: speakerCols }).map((_, col) => (
                  <span key={col} className="speaker-dot" />
                ))}
              </div>
            ))}
          </div>
        </footer>
      </main>
    </div>
  );
};
