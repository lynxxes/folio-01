import React, { useState } from 'react';
import { audioEngine } from '../services/AudioEngine';

export type HardwareKeyAction =
  | { type: 'char'; value: string }
  | { type: 'backspace' }
  | { type: 'enter' }
  | { type: 'space' }
  | { type: 'arrow'; dir: 'up' | 'down' | 'left' | 'right' };

interface MiniKeyboardProps {
  onKey: (action: HardwareKeyAction) => void;
  compact?: boolean;
}

const ROW_1_ALPHA = ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'];
const ROW_1_NUM = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
const ROW_2_ALPHA = ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'];
const ROW_2_SYM = ['-', '/', ':', ';', '(', ')', '&', '"', "'"];
const ROW_3_ALPHA = ['Z', 'X', 'C', 'V', 'B', 'N', 'M'];
const ROW_3_SYM = ['.', ',', '?', '!', '#', '+', '*'];

export const MiniKeyboard: React.FC<MiniKeyboardProps> = ({ onKey, compact = false }) => {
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
  const keyH = '';

  return (
    <div
      id="folio-mini-keyboard"
      className="kbd-bay hw-noselect flex flex-col gap-[4px]"
      role="group"
      aria-label="Hardware Chicklet Keyboard"
    >
      {/* Row 1 */}
      <div className="grid grid-cols-10 gap-[3.5px]">
        {row1.map((k) => (
          <button
            key={k}
            type="button"
            className={`kbd-key ${keyH}`}
            onClick={() => emitChar(k)}
          >
            {k}
          </button>
        ))}
      </div>

      {/* Row 2 */}
      <div className="grid grid-cols-9 gap-[3.5px] px-[4%]">
        {row2.map((k) => (
          <button
            key={k}
            type="button"
            className={`kbd-key ${keyH}`}
            onClick={() => emitChar(k)}
          >
            {k}
          </button>
        ))}
      </div>

      {/* Row 3 */}
      <div className="grid gap-[3.5px]" style={{ gridTemplateColumns: '1.35fr repeat(7, 1fr) 1.45fr' }}>
        <button
          type="button"
          className={`kbd-key kbd-key-fn ${keyH} ${shift ? 'is-latched kbd-key-accent' : ''}`}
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
          <button
            key={k}
            type="button"
            className={`kbd-key ${keyH}`}
            onClick={() => emitChar(k)}
          >
            {k}
          </button>
        ))}
        <button
          type="button"
          className={`kbd-key kbd-key-fn ${keyH}`}
          onClick={() => emitAction({ type: 'backspace' })}
          aria-label="Backspace"
        >
          DEL
        </button>
      </div>

      {/* Row 4: 123, Directional Arrows, Spacebar, Return */}
      <div
        className="grid gap-[3.5px]"
        style={{ gridTemplateColumns: '1.25fr 0.9fr 0.9fr 2.7fr 0.9fr 0.9fr 1.45fr' }}
      >
        <button
          type="button"
          className={`kbd-key kbd-key-fn ${keyH} ${numMode ? 'is-latched kbd-key-accent' : ''}`}
          onClick={() => {
            audioEngine.unlock(false);
            audioEngine.playKeyTap('action');
            setNumMode((n) => !n);
          }}
        >
          {numMode ? 'ABC' : '123'}
        </button>
        <button
          type="button"
          className={`kbd-key kbd-key-fn ${keyH}`}
          onClick={() => emitAction({ type: 'arrow', dir: 'left' })}
          aria-label="Left Arrow"
        >
          ◀
        </button>
        <button
          type="button"
          className={`kbd-key kbd-key-fn ${keyH}`}
          onClick={() => emitAction({ type: 'arrow', dir: 'up' })}
          aria-label="Up Arrow"
        >
          ▲
        </button>
        <button
          type="button"
          className={`kbd-key kbd-key-fn ${keyH}`}
          onClick={() => emitAction({ type: 'space' }, 'space')}
          aria-label="Space"
        >
          SPACE
        </button>
        <button
          type="button"
          className={`kbd-key kbd-key-fn ${keyH}`}
          onClick={() => emitAction({ type: 'arrow', dir: 'down' })}
          aria-label="Down Arrow"
        >
          ▼
        </button>
        <button
          type="button"
          className={`kbd-key kbd-key-fn ${keyH}`}
          onClick={() => emitAction({ type: 'arrow', dir: 'right' })}
          aria-label="Right Arrow"
        >
          ▶
        </button>
        <button
          type="button"
          className={`kbd-key kbd-key-fn kbd-key-accent ${keyH}`}
          onClick={() => emitAction({ type: 'enter' })}
          aria-label="Return"
        >
          RET ↵
        </button>
      </div>
    </div>
  );
};
