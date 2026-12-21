import React, { useState } from 'react';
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
}

const ROW_1_ALPHA = ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'];
const ROW_1_NUM = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
const ROW_2_ALPHA = ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'];
const ROW_2_SYM = ['-', '/', ':', ';', '(', ')', '&', '"', "'"];
const ROW_3_ALPHA = ['Z', 'X', 'C', 'V', 'B', 'N', 'M'];
const ROW_3_SYM = ['.', ',', '?', '!', '#', '+', '*'];

export const MiniKeyboard: React.FC<MiniKeyboardProps> = ({ onKey }) => {
  const [shift, setShift] = useState(false);
  const [numMode, setNumMode] = useState(false);

  const emitChar = (ch: string) => {
    audioEngine.unlock(false);
    audioEngine.playKeyTap('char');
    const out = numMode ? ch : shift ? ch.toUpperCase() : ch.toLowerCase();
    onKey({ type: 'char', value: out });
    if (shift) setShift(false);
  };

  const emitAction = (action: HardwareKeyAction, sound: 'space' | 'action' = 'action') => {
    audioEngine.unlock(false);
    audioEngine.playKeyTap(sound);
    onKey(action);
  };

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

      {/* Row 3: ⇧ Z X C V B N M , ▲ 123 (Inverted-T Up arrow right above ▼!) */}
      <div
        className="grid gap-[4.5px] sm:gap-[6px]"
        style={{ gridTemplateColumns: '1.15fr repeat(7, 1fr) 0.9fr 1fr 1.15fr' }}
      >
        <button
          type="button"
          className={`kbd-pill kbd-pill-fn ${shift ? 'is-latched' : ''}`}
          onClick={() => {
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
          className={`kbd-pill kbd-pill-fn ${numMode ? 'is-latched' : ''}`}
          onClick={() => {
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
          onClick={() => emitAction({ type: 'enter' })}
          aria-label="OK Select"
        >
          OK
        </button>
      </div>

      {/* Row 4: BACK · SPACEBAR · ◀ ▼ ▶ (Clean inverted-T arrow cluster!) */}
      <div
        className="grid gap-[4.5px] sm:gap-[6px]"
        style={{ gridTemplateColumns: '1.45fr 1.15fr 4.4fr 1fr 1fr 1fr' }}
      >
        <button
          id="hw-btn-b"
          type="button"
          className="kbd-pill kbd-pill-fn"
          onClick={() => emitAction({ type: 'back' })}
          aria-label="Back"
        >
          BACK
        </button>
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
