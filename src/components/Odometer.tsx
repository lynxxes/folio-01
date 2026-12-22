import React from 'react';

interface OdometerProps {
  /** Whole reading percentage 0..100 */
  percent: number;
  /** 1-based page number */
  pageNumber: number;
  /** 'percent' shows 064% book read; 'page' shows 0004 page counter */
  mode: 'percent' | 'page';
  isPoweredOff?: boolean;
  onClick?: () => void;
}

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

export const Odometer: React.FC<OdometerProps> = ({
  percent,
  pageNumber,
  mode,
  isPoweredOff = false,
  onClick,
}) => {
  const isPercent = mode === 'percent';
  const digits = isPercent
    ? String(Math.max(0, Math.min(100, Math.round(percent)))).padStart(3, '0').split('').map(Number)
    : String(Math.max(0, Math.min(9999, Math.floor(pageNumber)))).padStart(4, '0').split('').map(Number);

  return (
    <div className="flex flex-col items-center gap-1 hw-noselect shrink-0">
      <div className="odometer-well">
        <button
          id="folio-odometer"
          type="button"
          onClick={onClick}
          title={
            isPoweredOff
              ? 'Device powered off'
              : isPercent
                ? 'Book progress % (click to switch to page number / jump)'
                : 'Page number (click to switch back to % read)'
          }
          className={`odometer-window cursor-pointer focus:outline-none ${isPoweredOff ? 'is-powered-off' : ''}`}
          aria-label={isPercent ? `${Math.round(percent)} percent read` : `Page ${pageNumber}`}
        >
          {digits.map((digit, idx) => (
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
          {isPercent && (
            <div className="odometer-unit-drum" aria-hidden="true">
              %
            </div>
          )}
          <div className="odometer-glass" />
        </button>
      </div>
      <span
        className="text-[7.5px] font-semibold tracking-[0.14em] hw-engraved"
        style={{ color: 'var(--chassis-ink-muted)' }}
      >
        {isPercent ? 'BOOK READ % // SCAN' : 'PAGE ROLLER // SCAN'}
      </span>
    </div>
  );
};
