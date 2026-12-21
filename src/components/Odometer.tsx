import React from 'react';

interface OdometerProps {
  /** 1-based page number to display on mechanical rolling reels (e.g. 4 -> 0004) */
  value: number;
  onClick?: () => void;
}

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

export const Odometer: React.FC<OdometerProps> = ({ value, onClick }) => {
  const clamped = Math.max(0, Math.min(9999, Math.floor(value)));
  const str = String(clamped).padStart(4, '0');
  const wheels = str.split('').map((d) => Number(d));

  return (
    <div className="flex flex-col items-end gap-1 hw-noselect shrink-0">
      <div className="flex items-center gap-1 pr-0.5">
        <span
          className="text-[8px] font-semibold tracking-[0.18em] hw-engraved"
          style={{ color: 'var(--chassis-ink-muted)' }}
        >
          FOLIO NO.
        </span>
      </div>
      <button
        id="folio-odometer"
        type="button"
        onClick={onClick}
        title="Current page odometer (click to jump)"
        className="odometer-window cursor-pointer focus:outline-none"
        aria-label={`Page ${clamped}`}
      >
        {wheels.map((digit, idx) => (
          <div key={idx} className="odometer-wheel">
            <div
              className="odometer-strip"
              style={{
                transform: `translateY(-${digit * 10}%)`,
              }}
            >
              {DIGITS.map((n) => (
                <div key={n} className="odometer-digit">
                  {n}
                </div>
              ))}
            </div>
          </div>
        ))}
        <div className="odometer-glass" />
      </button>
    </div>
  );
};
