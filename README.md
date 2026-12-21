# FOLIO-01

A tactile, retro-industrial Progressive Web App (PWA) e-reader inspired by Braun, Teenage Engineering, and the Anvil & Altar radio aesthetic—built with React, TypeScript, Vite, Tailwind CSS, JSZip, IndexedDB, and Web Audio synthesis.

## Features

- **Physical Hardware Chassis**: Procedural bead-blasted grain, machined seam lines, recessed wells, perforated speaker grille, tilt/mouse-parallax specular reflection (with iOS `DeviceOrientationEvent.requestPermission()` inside `SYS > HARDWARE`), and a subtle translucent PCB layer for the Atomic Translucent shell.
- **Modular Theme Engine (`SYS > THEMES`)**: 7 independent Chassis finishes + 9 Display stocks (63 mix-and-match combinations + 12 curated presets), persisted in `localStorage`.
- **Signature Tactile Controls**:
  - **Horizontal Knurled Page Roller** with pointer-drag inertia, mouse wheel support, weighted detents, and rapid chapter scrubbing.
  - **Mechanical Rolling Digit Odometer** (`0004`) with smooth vertical drum reels and click-to-jump.
  - **Action Deck**: `◀ PREV`, backlit amber `MARK` (drops a physical bookmark ribbon), and `NEXT ▶`.
  - **Mini Chicklet Keyboard** + physical keyboard bindings for instant live search, menu navigation, and page jumping.
- **Project Gutenberg & Local EPUBs**:
  - Live Gutendex API catalog browsing and search inside the e-ink display.
  - **Stream** (in-memory, 0 KB disk) or **Download** (persistent IndexedDB offline vault with progress bar and offload).
  - Bundled offline **Starter Shelf** (*Moby-Dick*, *Frankenstein*, *The Odyssey*, *Meditations*).
  - Client-side `.epub` import (`LIB > IMPORT EPUB`) parsed locally via `jszip` + `DOMParser`.
- **Synthesized Web Audio Engine (`SYS > AUDIO`)**:
  - Zero external audio files; unlocks cleanly on first gesture for iOS/iPadOS Safari.
  - Device startup sequence (relay click + 120→420 Hz capacitor rail sweep + 2-note Rhodes boot chime).
  - Theme-reactive low-level screen hum (60/120 Hz + CRT/DMG character), ducking on sleep and tab switch.
  - Toggleable procedural ambient reading music (Lo-Fi Pad, Tape Rain, Warm Drone) + vinyl crackle.
  - Mechanical foley for roller ticks, whir, paddles, chicklet keys, and metallic mark snick + micro-haptics.
- **Responsive Phone & iPad Folio Layouts**: Full-bleed `100dvh` portrait handheld with `viewport-fit=cover` safe-area blending, and Landscape Two-Page Folio Mode on iPad/desktop.

## Development & GitHub Pages Deployment

```bash
npm install
npm run dev
npm run build
```

Push to `main` to deploy automatically via `.github/workflows/deploy.yml` (ensure GitHub Pages source is set to **GitHub Actions** in repository settings).
