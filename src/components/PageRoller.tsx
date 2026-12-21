import React, { useCallback, useEffect, useRef, useState } from 'react';
import { audioEngine } from '../services/AudioEngine';

interface PageRollerProps {
  /** Called when a weighted detent fires: +1 forward, -1 backward, or larger during fast scrub */
  onStep: (deltaPages: number) => void;
  /** Optional chapter jump hint during high-velocity flick */
  totalPages: number;
  currentPage: number;
  disabled?: boolean;
}

const DETENT_PX = 24;
const FRICTION = 0.92;
const STOP_VELOCITY = 0.08;

export const PageRoller: React.FC<PageRollerProps> = ({
  onStep,
  totalPages,
  currentPage,
  disabled = false,
}) => {
  const [knurlOffset, setKnurlOffset] = useState(0);
  const [scrubIntensity, setScrubIntensity] = useState(0); // 0..1 visual highlight on ticks

  const isDraggingRef = useRef(false);
  const lastXRef = useRef(0);
  const lastTimeRef = useRef(0);
  const velocityRef = useRef(0); // px per frame (~16ms)
  const detentAccumRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const onStepRef = useRef(onStep);
  const totalPagesRef = useRef(totalPages);

  onStepRef.current = onStep;
  totalPagesRef.current = totalPages;

  const advanceByPixels = useCallback((dx: number, speedMag: number) => {
    // Dragging/rolling right advances pages forward (natural drum spin feel)
    setKnurlOffset((prev) => prev + dx);
    detentAccumRef.current += dx;

    const absAccum = Math.abs(detentAccumRef.current);
    if (absAccum >= DETENT_PX) {
      const rawSteps = Math.trunc(detentAccumRef.current / DETENT_PX);
      detentAccumRef.current -= rawSteps * DETENT_PX;

      // High-velocity flicks accelerate page scrubbing smoothly through chapters
      let multiplier = 1;
      if (speedMag > 26 && totalPagesRef.current > 20) {
        multiplier = 5;
        audioEngine.playRollerWhir(speedMag);
      } else if (speedMag > 14 && totalPagesRef.current > 10) {
        multiplier = 2;
        audioEngine.playRollerWhir(speedMag);
      } else {
        audioEngine.playRollerTick(Math.max(0.7, speedMag / 6));
      }

      onStepRef.current(rawSteps * multiplier);
    }

    setScrubIntensity(Math.min(1, speedMag / 22));
  }, []);

  const stopInertia = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const startInertia = useCallback(() => {
    stopInertia();
    const step = () => {
      if (isDraggingRef.current) return;
      velocityRef.current *= FRICTION;
      const v = velocityRef.current;

      if (Math.abs(v) < STOP_VELOCITY) {
        velocityRef.current = 0;
        setScrubIntensity(0);
        rafRef.current = null;
        return;
      }

      advanceByPixels(v, Math.abs(v));
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  }, [advanceByPixels, stopInertia]);

  useEffect(() => {
    return () => stopInertia();
  }, [stopInertia]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    audioEngine.unlock(false);
    stopInertia();
    isDraggingRef.current = true;
    lastXRef.current = e.clientX;
    lastTimeRef.current = performance.now();
    velocityRef.current = 0;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current || disabled) return;
    const now = performance.now();
    const dx = e.clientX - lastXRef.current;
    const dt = Math.max(4, now - lastTimeRef.current);

    lastXRef.current = e.clientX;
    lastTimeRef.current = now;

    // Normalize velocity to ~16ms frame
    const instVel = (dx / dt) * 16;
    velocityRef.current = velocityRef.current * 0.45 + instVel * 0.55;

    advanceByPixels(dx, Math.abs(instVel));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (Math.abs(velocityRef.current) > 0.7) {
      startInertia();
    } else {
      setScrubIntensity(0);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.preventDefault();
    audioEngine.unlock(false);
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    const scaled = Math.max(-48, Math.min(48, delta * 0.48));
    advanceByPixels(scaled, Math.abs(scaled));
    // Brief decay of tick glow
    window.setTimeout(() => setScrubIntensity(0), 140);
  };

  const progressRatio = totalPages > 1 ? currentPage / (totalPages - 1) : 0;

  return (
    <div className="flex-1 min-w-0 flex flex-col gap-1 hw-noselect">
      {/* Precision orange/copper index ticks directly below screen bezel */}
      <div className="relative h-2.5 flex items-end justify-between px-4">
        {Array.from({ length: 19 }).map((_, idx) => {
          const isCenter = idx === 9;
          const isMajor = idx % 3 === 0;
          return (
            <span
              key={idx}
              style={{
                width: isCenter ? '2px' : '1px',
                height: isCenter ? '8px' : isMajor ? '6px' : '3.5px',
                backgroundColor: isCenter
                  ? 'var(--chassis-accent)'
                  : isMajor
                    ? 'var(--chassis-ink-muted)'
                    : 'var(--chassis-seam)',
                opacity: isCenter ? 0.8 + scrubIntensity * 0.2 : 0.72,
                boxShadow:
                  isCenter && scrubIntensity > 0.15
                    ? '0 0 6px var(--chassis-accent)'
                    : 'none',
              }}
            />
          );
        })}
        {/* Moving micro position pip along index rail */}
        <span
          className="absolute bottom-0 w-1.5 h-1.5 rounded-full transition-all duration-150"
          style={{
            left: `calc(16px + ${(progressRatio * 100).toFixed(1)}% * 0.86)`,
            backgroundColor: 'var(--chassis-accent)',
            transform: 'translateX(-50%)',
          }}
        />
      </div>

      {/* Recessed Machined Horizontal Cylindrical Drum */}
      <div className="roller-well">
        <div
          id="folio-page-roller"
          role="slider"
          aria-label="Knurled Page Roller"
          aria-valuemin={1}
          aria-valuemax={Math.max(1, totalPages)}
          aria-valuenow={currentPage + 1}
          tabIndex={0}
          className="roller-drum"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
        >
          <div className="roller-endcap roller-endcap-left" />
          <div className="roller-knurl-core">
            <div
              className="roller-knurl-pattern"
              style={{ backgroundPositionX: `${knurlOffset.toFixed(1)}px` }}
            />
            {/* Engraved center orange reference ring rotating gently */}
            <div
              className="pointer-events-none absolute top-0 bottom-0 w-[2px]"
              style={{
                left: `calc(50% + ${(((knurlOffset % 140) + 140) % 140) - 70}px)`,
                backgroundColor: 'var(--chassis-accent)',
                opacity: 0.45 + scrubIntensity * 0.45,
              }}
            />
            <div className="roller-cylinder-shade" />
          </div>
          <div className="roller-endcap roller-endcap-right" />
        </div>
      </div>
    </div>
  );
};
