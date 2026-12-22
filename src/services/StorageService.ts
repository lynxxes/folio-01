import {
  Book,
  BookmarkItem,
  FolioSettings,
  ReadingProgress,
  StoredBookMeta,
} from '../types/folio';

const SETTINGS_KEY = 'folio01_settings_v1';
const PROGRESS_KEY = 'folio01_progress_v1';
const BOOKMARKS_KEY = 'folio01_bookmarks_v1';
const LAST_BOOK_KEY = 'folio01_last_book_v1';
const ONBOARDED_KEY = 'folio01_onboarded_v1';

const DB_NAME = 'folio01_archive_db';
const DB_VERSION = 1;
const BOOKS_STORE = 'books';

export const DEFAULT_SETTINGS: FolioSettings = {
  chassisTheme: 'stone-cream',
  screenTheme: 'eink-paper',
  readingFont: 'crimson-pro',
  fontSize: 17,
  lineHeight: 1.56,
  marginLevel: 'normal',
  contrast: 'normal',
  einkFlash: true,
  soundEnabled: true,
  screenHumLevel: 'low',
  musicEnabled: false,
  musicVolume: 'med',
  musicPreset: 'lofi-study',
  hapticsEnabled: true,
  tiltLightEnabled: false,
  spreadMode: 'auto',
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(BOOKS_STORE)) {
        db.createObjectStore(BOOKS_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

class FolioStorageService {
  // ---- localStorage: Settings ----
  public loadSettings(): FolioSettings {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
      // Migrate legacy 3-preset IDs to new 10-station radio IDs
      const legacyMap: Record<string, FolioSettings['musicPreset']> = {
        'lofi-pad': 'lofi-study',
        'tape-rain': 'rain-vinyl',
      };
      if (legacyMap[parsed.musicPreset as string]) {
        parsed.musicPreset = legacyMap[parsed.musicPreset as string];
      }
      const glareMigratedKey = 'folio01_glare_optin_v1';
      if (!localStorage.getItem(glareMigratedKey)) {
        parsed.tiltLightEnabled = false;
        localStorage.setItem(glareMigratedKey, '1');
      }
      return parsed;
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  public saveSettings(settings: FolioSettings): void {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // quota or private browsing
    }
  }

  // ---- localStorage: Last active book ID ----
  public loadLastBookId(): string | null {
    try {
      return localStorage.getItem(LAST_BOOK_KEY);
    } catch {
      return null;
    }
  }

  public saveLastBookId(bookId: string): void {
    try {
      localStorage.setItem(LAST_BOOK_KEY, bookId);
    } catch {
      // ignore
    }
  }

  public hasSeenTutorial(): boolean {
    try {
      return localStorage.getItem(ONBOARDED_KEY) === '1';
    } catch {
      return false;
    }
  }

  public setTutorialSeen(): void {
    try {
      localStorage.setItem(ONBOARDED_KEY, '1');
    } catch {
      // ignore
    }
  }

  // ---- localStorage: Reading Progress ----
  public loadAllProgress(): Record<string, ReadingProgress> {
    try {
      const raw = localStorage.getItem(PROGRESS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  public getProgress(bookId: string): ReadingProgress | null {
    const all = this.loadAllProgress();
    return all[bookId] ?? null;
  }

  public saveProgress(progress: ReadingProgress): void {
    try {
      const all = this.loadAllProgress();
      all[progress.bookId] = progress;
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(all));
    } catch {
      // ignore
    }
  }

  // ---- localStorage: Bookmarks ----
  public loadBookmarks(): BookmarkItem[] {
    try {
      const raw = localStorage.getItem(BOOKMARKS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  public saveBookmarks(bookmarks: BookmarkItem[]): void {
    try {
      localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(bookmarks));
    } catch {
      // ignore
    }
  }

  // ---- IndexedDB: Full Books (Downloaded Gutenberg & Imported EPUBs) ----
  public async saveBookToDevice(book: Book): Promise<Book> {
    const jsonSize = new Blob([JSON.stringify(book)]).size;
    const enriched: Book = { ...book, byteSize: jsonSize, addedAt: book.addedAt || Date.now() };
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(BOOKS_STORE, 'readwrite');
      tx.objectStore(BOOKS_STORE).put(enriched);
      tx.oncomplete = () => {
        db.close();
        resolve(enriched);
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to store book'));
      };
    });
  }

  public async getBookFromDevice(id: string): Promise<Book | null> {
    try {
      const db = await openDatabase();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(BOOKS_STORE, 'readonly');
        const req = tx.objectStore(BOOKS_STORE).get(id);
        req.onsuccess = () => {
          db.close();
          resolve((req.result as Book | undefined) ?? null);
        };
        req.onerror = () => {
          db.close();
          reject(req.error);
        };
      });
    } catch {
      return null;
    }
  }

  public async listDeviceBooks(): Promise<StoredBookMeta[]> {
    try {
      const db = await openDatabase();
      const books = await new Promise<Book[]>((resolve, reject) => {
        const tx = db.transaction(BOOKS_STORE, 'readonly');
        const req = tx.objectStore(BOOKS_STORE).getAll();
        req.onsuccess = () => {
          db.close();
          resolve((req.result as Book[]) ?? []);
        };
        req.onerror = () => {
          db.close();
          reject(req.error);
        };
      });
      return books
        .map((b) => ({
          id: b.id,
          title: b.title,
          author: b.author,
          source: b.source,
          gutenbergId: b.gutenbergId,
          language: b.language,
          byteSize: b.byteSize ?? 0,
          addedAt: b.addedAt ?? 0,
          chapterCount: b.chapters.length,
        }))
        .sort((a, b) => b.addedAt - a.addedAt);
    } catch {
      return [];
    }
  }

  public async deleteDeviceBook(id: string): Promise<void> {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(BOOKS_STORE, 'readwrite');
      tx.objectStore(BOOKS_STORE).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to delete book'));
      };
    });
  }
}

export const storageService = new FolioStorageService();

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
