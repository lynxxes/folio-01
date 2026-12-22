export type BookSource = 'starter' | 'gutenberg-stream' | 'gutenberg-download' | 'epub';
export type PowerState = 'off' | 'booting' | 'on' | 'shutting-down';

export interface BookChapter {
  title: string;
  paragraphs: string[];
}

export interface Book {
  id: string;
  title: string;
  author: string;
  source: BookSource;
  gutenbergId?: number;
  language?: string;
  subjects?: string[];
  year?: string;
  chapters: BookChapter[];
  /** Approximate byte size for IndexedDB storage display */
  byteSize?: number;
  addedAt: number;
}

export interface StoredBookMeta {
  id: string;
  title: string;
  author: string;
  source: BookSource;
  gutenbergId?: number;
  language?: string;
  byteSize: number;
  addedAt: number;
  chapterCount: number;
}

export interface ReadingProgress {
  bookId: string;
  /** 0..1 ratio of overall reading position so pagination reflows keep your place */
  ratio: number;
  /** Last known 0-based page index */
  pageIndex: number;
  updatedAt: number;
}

export interface BookmarkItem {
  id: string;
  bookId: string;
  bookTitle: string;
  pageIndex: number;
  ratio: number;
  chapterTitle: string;
  excerpt: string;
  createdAt: number;
}

export interface PaginatedLineBlock {
  type: 'chapter-heading' | 'paragraph' | 'epigraph';
  text: string;
  isFirstOfParagraph?: boolean;
}

export interface PageContent {
  index: number;
  chapterIndex: number;
  chapterTitle: string;
  blocks: PaginatedLineBlock[];
  /** Character offset from start of book for stable reflow mapping */
  startOffset: number;
  endOffset: number;
}

export type ChassisThemeId =
  | 'stone-cream'
  | 'anvil-black'
  | 'olive-field'
  | 'graphite-slate'
  | 'atomic-translucent'
  | 'brushed-brass'
  | 'braun-ivory';

export type ScreenThemeId =
  | 'eink-paper'
  | 'aged-vellum'
  | 'amber-phosphor'
  | 'green-phosphor'
  | 'dmg-olive'
  | 'night-obsidian'
  | 'warm-parchment'
  | 'slate-blue'
  | 'crimson-night';

export type ReadingFontId =
  | 'crimson-pro'
  | 'vt323'
  | 'special-elite'
  | 'eb-garamond'
  | 'ibm-plex-mono'
  | 'silkscreen'
  | 'lora'
  | 'share-tech-mono'
  | 'space-grotesk'
  | 'jetbrains-mono'
  | 'pixelify-sans'
  | 'courier-prime'
  | 'libre-baskerville'
  | 'dotgothic16'
  | 'bitter';

export type AudioLevel = 'off' | 'low' | 'med' | 'high';
export type MusicPreset =
  | 'lofi-study'
  | 'chiptune-8bit'
  | 'rain-vinyl'
  | 'warm-drone'
  | 'synthwave-84'
  | 'music-box'
  | 'bossa-cafe'
  | 'cyber-terminal'
  | 'zen-koto'
  | 'deep-space';

export interface FolioSettings {
  chassisTheme: ChassisThemeId;
  screenTheme: ScreenThemeId;
  readingFont: ReadingFontId;
  fontSize: number; // 14..24 px
  lineHeight: number; // 1.35..1.85
  marginLevel: 'tight' | 'normal' | 'wide';
  contrast: 'soft' | 'normal' | 'crisp';
  einkFlash: boolean;
  soundEnabled: boolean;
  screenHumLevel: AudioLevel;
  musicEnabled: boolean;
  musicVolume: Exclude<AudioLevel, 'off'>;
  musicPreset: MusicPreset;
  hapticsEnabled: boolean;
  tiltLightEnabled: boolean;
  spreadMode: 'auto' | 'single' | 'dual';
}

export type ScreenMode = 'read' | 'lib' | 'sys';

export type LibTab = 'on-device' | 'starter' | 'catalog' | 'bookmarks' | 'import';

export type SysTab = 'display' | 'themes' | 'audio' | 'hardware';

export interface GutendexBook {
  id: number;
  iaIdentifier?: string;
  title: string;
  authors: { name: string; birth_year?: number | null; death_year?: number | null }[];
  subjects: string[];
  languages: string[];
  download_count: number;
  formats: Record<string, string>;
}

export interface GutendexResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: GutendexBook[];
}
