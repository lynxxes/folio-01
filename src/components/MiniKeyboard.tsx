import React, { useEffect, useRef, useState } from 'react';
import { audioEngine } from '../services/AudioEngine';

export type HardwareKeyAction =
  | { type: 'char'; value: string }
  | { type: 'backspace' }
  | { type: 'enter' }
  | { type: 'back' }
  | { type: 'space' }
  | { type: 'arrow'; dir: 'up' | 'down' | 'left' | 'right' };

interface MiniKeyboardProps {
  onKey: (action: HardwareKeyAction) => void;
  /** When true (in LIB, SYS, or Briefing), displays the big-button Tactile Menu Nav Deck by default */
  menuActive?: boolean;
  /** Custom label for the big orange primary action button (e.g. "OK", "DOWNLOAD", "OPEN") */
  primaryActionLabel?: string;
  /** Whether the user is actively typing a search query (forces QWERTY mode open) */
  forceTyping?: boolean;
  onTypingModeChange?: (typing: boolean) => void;
  /** True while device is powered off, booting, or shutting down */
  disabled?: boolean;
}

const ROW_1_ALPHA = ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'];
const ROW_1_NUM = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
const ROW_2_ALPHA = ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'];
const ROW_2_SYM = ['-', '/', ':', ';', '(', ')', '&', '"', "'"];
const ROW_3_ALPHA = ['Z', 'X', 'C', 'V', 'B', 'N', 'M'];
const ROW_3_SYM = ['.', ',', '?', '!', '#', '+', '*'];

export const MiniKeyboard: React.FC<MiniKeyboardProps> = ({
  onKey,
  menuActive = false,
  primaryActionLabel = 'OK / SELECT',
  forceTyping = false,
  onTypingModeChange,
  disabled = false,
}) => {
  const [shift, setShift] = useState(false);
  const [numMode, setNumMode] = useState(false);
  const [typingInMenu, setTypingInMenu] = useState(false);

  // Press-and-hold auto-repeat for big directional buttons
  const holdTimeoutRef = useRef<number | null>(null);
  const holdIntervalRef = useRef<number | null>(null);
  const onKeyRef = useRef(onKey);
  onKeyRef.current = onKey;

  useEffect(() => {
    if (!menuActive) {
      setTypingInMenu(false);
    }
  }, [menuActive]);

  useEffect(() => {
    if (forceTyping) {
      setTypingInMenu(true);
    }
  }, [forceTyping]);

  const stopHold = () => {
    if (holdTimeoutRef.current !== null) {
      window.clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (holdIntervalRef.current !== null) {
      window.clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  };

  useEffect(() => stopHold, []);

  const startHoldDirection = (dir: 'up' | 'down' | 'left' | 'right') => {
    stopHold();
    if (disabled) {
      audioEngine.playDeadSwitchClick();
      onKeyRef.current({ type: 'arrow', dir });
      return;
    }
    audioEngine.unlock(false);
    audioEngine.playDpadStep();
    onKeyRef.current({ type: 'arrow', dir });

    holdTimeoutRef.current = window.setTimeout(() => {
      holdIntervalRef.current = window.setInterval(() => {
        audioEngine.playRollerTick(1.1);
        onKeyRef.current({ type: 'arrow', dir });
      }, 125);
    }, 340);
  };

  const emitChar = (ch: string) => {
    if (disabled) {
      audioEngine.playDeadSwitchClick();
      onKey({ type: 'char', value: ch.toLowerCase() });
      return;
    }
    audioEngine.unlock(false);
    audioEngine.playKeyTap('char');
    const out = numMode ? ch : shift ? ch.toUpperCase() : ch.toLowerCase();
    onKey({ type: 'char', value: out });
    if (shift) setShift(false);
  };

  const emitAction = (action: HardwareKeyAction, sound: 'space' | 'action' = 'action') => {
    if (disabled) {
      audioEngine.playDeadSwitchClick();
      onKey(action);
      return;
    }
    audioEngine.unlock(false);
    if (action.type === 'arrow') {
      audioEngine.playDpadStep();
    } else {
      audioEngine.playKeyTap(sound);
    }
    onKey(action);
  };

  const emitPrimaryOk = () => {
    if (disabled) {
      audioEngine.playDeadSwitchClick();
      onKey({ type: 'enter' });
      return;
    }
    audioEngine.unlock(false);
    audioEngine.playPrimaryOk();
    onKey({ type: 'enter' });
  };

  const setTyping = (next: boolean) => {
    if (disabled) {
      audioEngine.playDeadSwitchClick();
      onKey({ type: 'enter' });
      return;
    }
    audioEngine.unlock(false);
    if (!next) {
      audioEngine.playPrimaryOk();
    } else {
      audioEngine.playModeClick();
    }
    setTypingInMenu(next);
    onTypingModeChange?.(next);
  };

  // =========================================================================
  // BIG-BUTTON TACTILE MENU DECK (Shown automatically inside LIB / SYS / Briefing)
  // =========================================================================
  if (menuActive && !typingInMenu) {
    return (
      <div
        id="folio-menu-nav-deck"
        className="menu-nav-deck hw-noselect"
        role="group"
        aria-label="Big-Button Hardware Menu Controls"
      >
        {/* Left Wing: Generous 4-Way Tactile Directional Cluster (press & hold supported!) */}
        <div className="menu-dir-grid">
          <button
            id="hw-dpad-up"
            type="button"
            className="kbd-pill menu-big-btn col-start-2 row-start-1"
            onPointerDown={(e) => {
              e.preventDefault();
              startHoldDirection('up');
            }}
            onPointerUp={stopHold}
            onPointerLeave={stopHold}
            onPointerCancel={stopHold}
            aria-label="Move Up"
          >
            ▲
          </button>

          <button
            id="hw-dpad-left"
            type="button"
            className="kbd-pill menu-big-btn col-start-1 row-start-2"
            onPointerDown={(e) => {
              e.preventDefault();
              startHoldDirection('left');
            }}
            onPointerUp={stopHold}
            onPointerLeave={stopHold}
            onPointerCancel={stopHold}
            aria-label="Move Left or Previous Option"
          >
            ◀
          </button>

          <div
            className="col-start-2 row-start-2 flex items-center justify-center text-[8px] font-mono tracking-[0.14em] opacity-55"
            aria-hidden="true"
          >
            NAV
          </div>

          <button
            id="hw-dpad-right"
            type="button"
            className="kbd-pill menu-big-btn col-start-3 row-start-2"
            onPointerDown={(e) => {
              e.preventDefault();
              startHoldDirection('right');
            }}
            onPointerUp={stopHold}
            onPointerLeave={stopHold}
            onPointerCancel={stopHold}
            aria-label="Move Right or Next Option"
          >
            ▶
          </button>

          <button
            id="hw-dpad-down"
            type="button"
            className="kbd-pill menu-big-btn col-start-2 row-start-3"
            onPointerDown={(e) => {
              e.preventDefault();
              startHoldDirection('down');
            }}
            onPointerUp={stopHold}
            onPointerLeave={stopHold}
            onPointerCancel={stopHold}
            aria-label="Move Down"
          >
            ▼
          </button>
        </div>

        {/* Right Wing: Giant Burnt-Orange OK/DOWNLOAD + Wide BACK & KEYBOARD SEARCH */}
        <div className="flex flex-col gap-2 justify-between">
          <button
            id="hw-btn-a"
            type="button"
            className="kbd-pill kbd-pill-ok menu-ok-hero"
            onPointerDown={() => {
              audioEngine.unlock(false);
              audioEngine.playOkDown();
            }}
            onClick={emitPrimaryOk}
          >
            {primaryActionLabel}
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              id="hw-btn-b"
              type="button"
              className="kbd-pill menu-sec-btn"
              onClick={() => emitAction({ type: 'back' })}
            >
              ← BACK
            </button>

            <button
              id="hw-btn-show-kbd"
              type="button"
              className="kbd-pill menu-sec-btn"
              onClick={() => setTyping(true)}
            >
              ⌨ SEARCH
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // ICONIC SCULPTED OVAL-PILL KINDLE KEYBOARD (Reading mode & Live Search typing)
  // =========================================================================
  const row1 = numMode ? ROW_1_NUM : ROW_1_ALPHA;
  const row2 = numMode ? ROW_2_SYM : ROW_2_ALPHA;
  const row3 = numMode ? ROW_3_SYM : ROW_3_ALPHA;

  return (
    <div
      id="folio-mini-keyboard"
      className="kbd-sculpted-field hw-noselect"
      role="group"
      aria-label="Hardware Tactile Keyboard"
    >
      {/* Row 1: Q W E R T Y U I O P + ⌫ */}
      <div
        className="grid gap-[4.5px] sm:gap-[6px]"
        style={{ gridTemplateColumns: 'repeat(10, 1fr) 1.2fr' }}
      >
        {row1.map((k) => (
          <button key={k} type="button" className="kbd-pill" onClick={() => emitChar(k)}>
            {k}
          </button>
        ))}
        <button
          id="hw-key-del"
          type="button"
          className="kbd-pill kbd-pill-fn"
          onClick={() => emitAction({ type: 'backspace' })}
          aria-label="Backspace"
        >
          ⌫
        </button>
      </div>

      {/* Row 2: A S D F G H J K L + ↵ */}
      <div
        className="grid gap-[4.5px] sm:gap-[6px] pl-[3.5%]"
        style={{ gridTemplateColumns: 'repeat(9, 1fr) 1.55fr' }}
      >
        {row2.map((k) => (
          <button key={k} type="button" className="kbd-pill" onClick={() => emitChar(k)}>
            {k}
          </button>
        ))}
        <button
          id="hw-key-ret"
          type="button"
          className="kbd-pill kbd-pill-fn"
          onClick={() => emitAction({ type: 'enter' })}
          aria-label="Return / Select"
        >
          ↵
        </button>
      </div>

      {/* Row 3: ⇧ Z X C V B N M 123 ▲ OK */}
      <div
        className="grid gap-[4.5px] sm:gap-[6px]"
        style={{ gridTemplateColumns: '1.15fr repeat(7, 1fr) 0.95fr 1fr 1.2fr' }}
      >
        <button
          type="button"
          className={`kbd-pill kbd-pill-fn ${shift && !disabled ? 'is-latched' : ''}`}
          onClick={() => {
            if (disabled) {
              audioEngine.playDeadSwitchClick();
              onKey({ type: 'enter' });
              return;
            }
            audioEngine.unlock(false);
            audioEngine.playKeyTap('action');
            setShift((s) => !s);
          }}
          aria-label="Shift"
        >
          ⇧
        </button>
        {row3.map((k) => (
          <button key={k} type="button" className="kbd-pill" onClick={() => emitChar(k)}>
            {k}
          </button>
        ))}
        <button
          type="button"
          className={`kbd-pill kbd-pill-fn ${numMode && !disabled ? 'is-latched' : ''}`}
          onClick={() => {
            if (disabled) {
              audioEngine.playDeadSwitchClick();
              onKey({ type: 'enter' });
              return;
            }
            audioEngine.unlock(false);
            audioEngine.playKeyTap('action');
            setNumMode((n) => !n);
          }}
          aria-label="Numbers and Symbols"
        >
          {numMode ? 'ABC' : '123'}
        </button>
        <button
          id="hw-dpad-up"
          type="button"
          className="kbd-pill kbd-pill-arrow"
          onClick={() => emitAction({ type: 'arrow', dir: 'up' })}
          aria-label="Up Arrow"
        >
          ▲
        </button>
        <button
          id="hw-btn-a"
          type="button"
          className="kbd-pill kbd-pill-ok"
          onPointerDown={() => {
            if (disabled) return;
            audioEngine.unlock(false);
            audioEngine.playOkDown();
          }}
          onClick={emitPrimaryOk}
          aria-label="OK Select"
        >
          OK
        </button>
      </div>

      {/* Row 4: NAV / BACK · SPACEBAR · ◀ ▼ ▶ */}
      <div
        className="grid gap-[4.5px] sm:gap-[6px]"
        style={{ gridTemplateColumns: '1.65fr 1.15fr 4.2fr 1fr 1fr 1fr' }}
      >
        {menuActive ? (
          <button
            id="hw-btn-back-to-nav"
            type="button"
            className="kbd-pill kbd-pill-ok"
            onPointerDown={() => {
              if (disabled) return;
              audioEngine.unlock(false);
              audioEngine.playOkDown();
            }}
            onClick={() => setTyping(false)}
          >
            DONE
          </button>
        ) : (
          <button
            id="hw-btn-b"
            type="button"
            className="kbd-pill kbd-pill-fn"
            onClick={() => emitAction({ type: 'back' })}
            aria-label="Back"
          >
            BACK
          </button>
        )}
        <button
          type="button"
          className="kbd-pill kbd-pill-fn"
          onClick={() => emitChar('.')}
          aria-label="Period"
        >
          ·
        </button>
        <button
          type="button"
          className="kbd-pill kbd-pill-fn"
          onClick={() => emitAction({ type: 'space' }, 'space')}
          aria-label="Spacebar"
        >
          SPACE
        </button>
        <button
          id="hw-dpad-left"
          type="button"
          className="kbd-pill kbd-pill-arrow"
          onClick={() => emitAction({ type: 'arrow', dir: 'left' })}
          aria-label="Left Arrow"
        >
          ◀
        </button>
        <button
          id="hw-dpad-down"
          type="button"
          className="kbd-pill kbd-pill-arrow"
          onClick={() => emitAction({ type: 'arrow', dir: 'down' })}
          aria-label="Down Arrow"
        >
          ▼
        </button>
        <button
          id="hw-dpad-right"
          type="button"
          className="kbd-pill kbd-pill-arrow"
          onClick={() => emitAction({ type: 'arrow', dir: 'right' })}
          aria-label="Right Arrow"
        >
          ▶
        </button>
      </div>
    </div>
  );
};
