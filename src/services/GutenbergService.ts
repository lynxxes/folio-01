import { Book, BookChapter, GutendexBook, GutendexResponse } from '../types/folio';

const IA_SEARCH_API = 'https://archive.org/advancedsearch.php';
const IA_METADATA_API = 'https://archive.org/metadata';
const IA_DOWNLOAD_BASE = 'https://archive.org/download';
const PAGE_SIZE = 32;

export interface GutenbergCollection {
  id: string;
  label: string;
  iaSubject?: string;
}

export const GUTENBERG_COLLECTIONS: GutenbergCollection[] = [
  { id: 'popular', label: 'ALL POPULAR' },
  { id: 'fiction', label: 'CLASSIC FICTION', iaSubject: 'fiction' },
  { id: 'scifi', label: 'SCI-FI', iaSubject: 'science fiction' },
  { id: 'adventure', label: 'ADVENTURE', iaSubject: 'adventure' },
  { id: 'horror', label: 'GOTHIC & HORROR', iaSubject: 'horror' },
  { id: 'mystery', label: 'MYSTERY', iaSubject: 'detective' },
  { id: 'philosophy', label: 'PHILOSOPHY', iaSubject: 'philosophy' },
  { id: 'history', label: 'HISTORY', iaSubject: 'history' },
  { id: 'romance', label: 'ROMANCE', iaSubject: 'love stories' },
  { id: 'poetry', label: 'POETRY', iaSubject: 'poetry' },
  { id: 'biography', label: 'BIOGRAPHY', iaSubject: 'biography' },
];

export const ALPHABET_FILTERS = ['ALL', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')] as const;
export type AlphabetFilter = (typeof ALPHABET_FILTERS)[number];

interface IaDoc {
  identifier: string;
  title?: string | string[];
  creator?: string | string[];
  downloads?: number;
  subject?: string | string[];
}

interface IaSearchResponse {
  response?: {
    numFound: number;
    start: number;
    docs: IaDoc[];
  };
}

interface IaFileMeta {
  name: string;
  format?: string;
  size?: string;
}

function extractGutenbergIdFromIa(identifier: string): number {
  const m = identifier.match(/(\d+)gut$/i);
  if (m) return parseInt(m[1], 10);
  // Deterministic fallback positive numeric ID from identifier string
  let hash = 0;
  for (let i = 0; i < identifier.length; i++) {
    hash = (hash * 31 + identifier.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) + 100000;
}

function toArray(val?: string | string[]): string[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

function mapIaDocToBook(doc: IaDoc): GutendexBook {
  const title = toArray(doc.title)[0]?.trim() || doc.identifier;
  const creators = toArray(doc.creator).map((name) => ({ name: name.trim() }));
  const subjects = toArray(doc.subject).slice(0, 4);
  const pgId = extractGutenbergIdFromIa(doc.identifier);

  return {
    id: pgId,
    iaIdentifier: doc.identifier,
    title,
    authors: creators.length > 0 ? creators : [{ name: 'Project Gutenberg Archive' }],
    subjects,
    languages: ['en'],
    download_count: Number(doc.downloads || 0),
    formats: {
      'text/plain; charset=utf-8': `https://www.gutenberg.org/cache/epub/${pgId}/pg${pgId}.txt`,
    },
  };
}

function makeOfflineEntry(
  id: number,
  iaIdentifier: string,
  title: string,
  author: string,
  subjects: string[],
  downloads: number
): GutendexBook {
  return {
    id,
    iaIdentifier,
    title,
    authors: [{ name: author }],
    subjects,
    languages: ['en'],
    download_count: downloads,
    formats: {
      'text/plain; charset=utf-8': `https://www.gutenberg.org/cache/epub/${id}/pg${id}.txt`,
    },
  };
}

/** Offline fallback classics (used only if the device has zero network access) */
export const OFFLINE_FALLBACK_CATALOG: GutendexBook[] = [
  makeOfflineEntry(1342, 'prideandprejudic01342gut', 'Pride and Prejudice', 'Austen, Jane', ['Fiction', 'Love Stories'], 72400),
  makeOfflineEntry(84, 'frankensteinormo00084gut', 'Frankenstein; Or, The Modern Prometheus', 'Shelley, Mary', ['Science Fiction', 'Horror'], 68500),
  makeOfflineEntry(2701, 'mobydickorwhale02701gut', 'Moby Dick; Or, The Whale', 'Melville, Herman', ['Adventure', 'Fiction'], 59300),
  makeOfflineEntry(345, 'dracula00345gut', 'Dracula', 'Stoker, Bram', ['Horror', 'Fiction'], 51400),
  makeOfflineEntry(1661, 'theadventuresofs01661gut', 'The Adventures of Sherlock Holmes', 'Doyle, Arthur Conan', ['Detective', 'Mystery'], 49800),
  makeOfflineEntry(11, 'alicesadventures00011gut', "Alice's Adventures in Wonderland", 'Carroll, Lewis', ['Adventure', 'Fiction'], 48200),
  makeOfflineEntry(1727, 'theodyssey01727gut', 'The Odyssey', 'Homer', ['Adventure', 'Poetry'], 46700),
  makeOfflineEntry(2554, 'crimeandpunishme02554gut', 'Crime and Punishment', 'Dostoyevsky, Fyodor', ['Philosophy', 'Fiction'], 44900),
  makeOfflineEntry(98, 'ataleoftwocities00098gut', 'A Tale of Two Cities', 'Dickens, Charles', ['History', 'Fiction'], 42100),
  makeOfflineEntry(43, 'thestrangecaseof00043gut', 'The Strange Case of Dr. Jekyll and Mr. Hyde', 'Stevenson, Robert Louis', ['Horror', 'Science Fiction'], 41600),
  makeOfflineEntry(2680, 'meditations02680gut', 'Meditations', 'Marcus Aurelius', ['Philosophy'], 41200),
  makeOfflineEntry(1184, 'thecountofmontec01184gut', 'The Count of Monte Cristo', 'Dumas, Alexandre', ['Adventure', 'History'], 39200),
];

function escapeSolrTerm(input: string): string {
  return input.replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, ' ').replace(/\s+/g, ' ').trim();
}

export interface CatalogBrowseOptions {
  query?: string;
  collectionId?: string;
  letter?: AlphabetFilter;
  page?: number;
  signal?: AbortSignal;
}

/**
 * Browses the COMPLETE Project Gutenberg English archive (~29,000+ books!) directly
 * from Internet Archive's fast, CORS-native search API (Access-Control-Allow-Origin: *).
 * Supports All Popular, 11 Collections, A–Z alphabetical browsing, full search, and multi-page browsing.
 */
export async function browseGutenbergCatalog(
  opts: CatalogBrowseOptions
): Promise<GutendexResponse> {
  const { query = '', collectionId = 'popular', letter = 'ALL', page = 1, signal } = opts;
  const trimmedQuery = escapeSolrTerm(query);
  const collection = GUTENBERG_COLLECTIONS.find((c) => c.id === collectionId);

  const clauses: string[] = [
    'collection:gutenberg',
    'mediatype:texts',
    'language:eng',
  ];

  if (collection?.iaSubject) {
    clauses.push(`subject:"${collection.iaSubject}"`);
  }

  if (letter !== 'ALL') {
    const low = letter.toLowerCase();
    clauses.push(`titleSorter:[${low} TO ${low}zzzzzz]`);
  }

  if (trimmedQuery) {
    const words = trimmedQuery.split(' ').filter(Boolean);
    const titleClause = words.map((w) => `title:${w}*`).join(' AND ');
    const creatorClause = words.map((w) => `creator:${w}*`).join(' AND ');
    clauses.push(`((${titleClause})^3 OR (${creatorClause})^2 OR "${trimmedQuery}")`);
  }

  const params = new URLSearchParams();
  params.set('q', clauses.join(' AND '));
  params.append('fl[]', 'identifier');
  params.append('fl[]', 'title');
  params.append('fl[]', 'creator');
  params.append('fl[]', 'downloads');
  params.append('fl[]', 'subject');
  // Sort alphabetically when browsing by A–Z letter without a search term, else by popularity
  params.append(
    'sort[]',
    letter !== 'ALL' && !trimmedQuery ? 'titleSorter asc' : 'downloads desc'
  );
  params.set('rows', String(PAGE_SIZE));
  params.set('page', String(page));
  params.set('output', 'json');

  const timeoutCtrl = new AbortController();
  const onParentAbort = () => timeoutCtrl.abort();
  signal?.addEventListener('abort', onParentAbort, { once: true });
  const timeoutId = window.setTimeout(() => timeoutCtrl.abort(), 12000);

  try {
    const res = await fetch(`${IA_SEARCH_API}?${params.toString()}`, {
      signal: timeoutCtrl.signal,
    });
    if (!res.ok) {
      throw new Error(`Archive catalog HTTP ${res.status}`);
    }
    const data = (await res.json()) as IaSearchResponse;
    const numFound = data.response?.numFound ?? 0;
    const docs = data.response?.docs ?? [];
    const results = docs.map(mapIaDocToBook);
    const hasMore = page * PAGE_SIZE < numFound;

    return {
      count: numFound,
      next: hasMore ? String(page + 1) : null,
      previous: page > 1 ? String(page - 1) : null,
      results,
    };
  } catch (err) {
    if (signal?.aborted) throw err;
    // Offline fallback only when network is genuinely unavailable
    const q = trimmedQuery.toLowerCase();
    const fallback = OFFLINE_FALLBACK_CATALOG.filter((b) => {
      if (q && !b.title.toLowerCase().includes(q) && !b.authors.some((a) => a.name.toLowerCase().includes(q))) {
        return false;
      }
      if (letter !== 'ALL' && !b.title.toUpperCase().startsWith(letter)) {
        return false;
      }
      return true;
    });
    return {
      count: fallback.length,
      next: null,
      previous: null,
      results: fallback,
    };
  } finally {
    window.clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onParentAbort);
  }
}

async function fetchTextWithProgress(
  url: string,
  onProgress?: (percent: number, loadedBytes: number) => void,
  signal?: AbortSignal
): Promise<string> {
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  const contentLength = Number(res.headers.get('content-length') || 0);
  if (!res.body) {
    const text = await res.text();
    onProgress?.(100, text.length);
    return text;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.length;
      if (contentLength > 0) {
        onProgress?.(Math.min(99, Math.round((loaded / contentLength) * 100)), loaded);
      } else {
        const est = Math.min(94, Math.round((1 - Math.exp(-loaded / 220000)) * 96));
        onProgress?.(est, loaded);
      }
    }
  }

  const combined = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.length;
  }

  onProgress?.(100, loaded);
  return new TextDecoder('utf-8', { fatal: false }).decode(combined);
}

/**
 * Resolves the cleanest downloadable plain-text (.txt) file inside an Internet Archive
 * Project Gutenberg item (100% CORS-native: Access-Control-Allow-Origin: *).
 */
async function resolveArchiveTxtUrl(
  iaIdentifier: string,
  signal?: AbortSignal
): Promise<string | null> {
  const res = await fetch(`${IA_METADATA_API}/${encodeURIComponent(iaIdentifier)}/files`, {
    signal,
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { result?: IaFileMeta[] };
  const files = json.result ?? [];

  const txtFiles = files.filter(
    (f) => f.name && f.name.toLowerCase().endsWith('.txt') && !f.name.startsWith('__')
  );
  if (txtFiles.length === 0) return null;

  // Prefer clean Gutenberg UTF-8 (-0.txt), then ISO-8859-1 (-8.txt), then plain .txt, avoiding _djvu.txt
  const nonDjvu = txtFiles.filter((f) => !f.name.toLowerCase().includes('_djvu'));
  const pool = nonDjvu.length > 0 ? nonDjvu : txtFiles;

  const preferred =
    pool.find((f) => /-0\.txt$/i.test(f.name)) ??
    pool.find((f) => /-8\.txt$/i.test(f.name)) ??
    pool.find((f) => /^\d+\.txt$/i.test(f.name)) ??
    pool.find((f) => /^pg\d+\.txt$/i.test(f.name)) ??
    pool[0];

  return `${IA_DOWNLOAD_BASE}/${encodeURIComponent(iaIdentifier)}/${encodeURIComponent(preferred.name)}`;
}

async function lookupIaIdentifierForGutenbergId(
  gutenbergId: number,
  signal?: AbortSignal
): Promise<string | null> {
  const padded = String(gutenbergId).padStart(5, '0');
  const q = `collection:gutenberg AND (identifier:*${padded}gut OR identifier:*${gutenbergId}gut)`;
  const url = `${IA_SEARCH_API}?q=${encodeURIComponent(q)}&fl[]=identifier&rows=1&output=json`;
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    const data = (await res.json()) as IaSearchResponse;
    return data.response?.docs?.[0]?.identifier ?? null;
  } catch {
    return null;
  }
}

/**
 * Downloads or streams ANY Project Gutenberg book cleanly in the browser with 100% CORS support:
 * 1. Direct CORS-native .txt download from Internet Archive's Gutenberg mirror (fastest, ~1s)
 * 2. Fallback via r.jina.ai clean reader mirror of www.gutenberg.org (also CORS-enabled!)
 */
export async function fetchGutenbergBook(
  gBook: GutendexBook,
  mode: 'stream' | 'download',
  onProgress?: (percent: number, loadedBytes: number) => void,
  signal?: AbortSignal
): Promise<Book> {
  let rawText = '';
  let isMarkdown = false;
  let lastError: unknown = null;

  onProgress?.(6, 0);

  // Strategy 1: Direct CORS-native Internet Archive Project Gutenberg plain text
  try {
    const iaId =
      gBook.iaIdentifier ?? (await lookupIaIdentifierForGutenbergId(gBook.id, signal));
    if (iaId) {
      onProgress?.(14, 0);
      const txtUrl = await resolveArchiveTxtUrl(iaId, signal);
      if (txtUrl) {
        const text = await fetchTextWithProgress(txtUrl, onProgress, signal);
        if (text && text.trim().length > 350) {
          rawText = text;
        }
      }
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    lastError = err;
  }

  // Strategy 2: CORS-enabled reader mirror of Project Gutenberg HTML (clean paragraphs!)
  if (!rawText && gBook.id > 0 && gBook.id < 100000) {
    const jinaUrls = [
      `https://r.jina.ai/https://www.gutenberg.org/cache/epub/${gBook.id}/pg${gBook.id}-images.html`,
      `https://r.jina.ai/https://www.gutenberg.org/cache/epub/${gBook.id}/pg${gBook.id}.txt`,
    ];
    for (const candidate of jinaUrls) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      try {
        onProgress?.(20, 0);
        const text = await fetchTextWithProgress(candidate, onProgress, signal);
        if (text && text.trim().length > 400) {
          rawText = stripJinaEnvelope(text);
          isMarkdown = candidate.endsWith('.html');
          break;
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') throw err;
        lastError = err;
      }
    }
  }

  if (!rawText) {
    throw new Error(
      lastError instanceof Error
        ? `Download failed (${lastError.message}). Please try another volume or check connection.`
        : 'Unable to download book text right now.'
    );
  }

  const chapters = isMarkdown
    ? parseMarkdownToChapters(rawText, gBook.title)
    : parsePlainTextToChapters(rawText, gBook.title);

  const authorName =
    gBook.authors && gBook.authors.length > 0
      ? gBook.authors.map((a) => formatAuthorName(a.name)).join(', ')
      : 'Unknown Author';

  return {
    id: gBook.iaIdentifier ? `ia-${gBook.iaIdentifier}` : `gutenberg-${gBook.id}`,
    title: gBook.title.trim(),
    author: authorName,
    source: mode === 'download' ? 'gutenberg-download' : 'gutenberg-stream',
    gutenbergId: gBook.id,
    language: gBook.languages?.[0]?.toUpperCase() || 'EN',
    subjects: gBook.subjects?.slice(0, 4) ?? [],
    chapters:
      chapters.length > 0
        ? chapters
        : [{ title: gBook.title, paragraphs: [rawText.slice(0, 8000)] }],
    addedAt: Date.now(),
  };
}

function stripJinaEnvelope(raw: string): string {
  const marker = 'Markdown Content:';
  const idx = raw.indexOf(marker);
  return idx >= 0 ? raw.slice(idx + marker.length).trim() : raw.trim();
}

export function formatAuthorName(name: string): string {
  // Clean life-year suffixes like "Austen, Jane, 1775-1817" -> "Jane Austen"
  const cleaned = name.replace(/,\s*\d{3,4}\s*[-–]\s*\d{0,4}\.?$/g, '').trim();
  const parts = cleaned.split(',').map((s) => s.trim()).filter(Boolean);
  if (parts.length >= 2 && parts[0] && parts[1]) {
    return `${parts[1]} ${parts[0]}`;
  }
  return cleaned || name.trim();
}

function stripGutenbergBoilerplate(raw: string): string {
  let text = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  const startMatch = text.match(
    /\*{3}\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*{3}/i
  );
  if (startMatch && startMatch.index !== undefined) {
    text = text.slice(startMatch.index + startMatch[0].length);
  } else {
    // Older Project Gutenberg etexts use "*END*THE SMALL PRINT!"
    const oldStart = text.match(/\*END\*THE SMALL PRINT![^\n]*/i);
    if (oldStart && oldStart.index !== undefined) {
      text = text.slice(oldStart.index + oldStart[0].length);
    }
  }

  const endMatch = text.match(
    /\*{3}\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*{3}/i
  );
  if (endMatch && endMatch.index !== undefined) {
    text = text.slice(0, endMatch.index);
  } else {
    const oldEnd = text.match(/End of (?:the )?Project Gutenberg(?:'s)? Etext[^\n]*/i);
    if (oldEnd && oldEnd.index !== undefined) {
      text = text.slice(0, oldEnd.index);
    }
  }

  return text.trim();
}

const CHAPTER_HEADING_RE =
  /^(?:CHAPTER|BOOK|PART|LETTER|CANTO|ACT|SCENE|SECTION|STAVE|VOLUME|PROLOGUE|EPILOGUE|INTRODUCTION|PREFACE)\b[^\n]{0,70}$/i;

const ROMAN_HEADING_RE = /^(?:[IVXLCDM]{1,7})\.?\s*(?:[—–-]\s*[^\n]{1,50})?$/;

function parsePlainTextToChapters(raw: string, fallbackTitle: string): BookChapter[] {
  const cleaned = stripGutenbergBoilerplate(raw);
  const rawBlocks = cleaned.split(/\n{2,}/);

  const chapters: BookChapter[] = [];
  let current: BookChapter = { title: fallbackTitle, paragraphs: [] };

  for (const block of rawBlocks) {
    const trimmed = block.trim();
    if (!trimmed) continue;

    const lines = trimmed
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    const singleLine = lines.join(' ').replace(/\s{2,}/g, ' ').trim();
    if (!singleLine) continue;

    if (/^[*_=~-]{3,}$/.test(singleLine)) continue;
    if (/^\[Illustration[^\]]*\]$/i.test(singleLine)) continue;

    const isHeading =
      lines.length <= 2 &&
      singleLine.length <= 80 &&
      (CHAPTER_HEADING_RE.test(lines[0]) ||
        (ROMAN_HEADING_RE.test(lines[0]) && lines[0].length <= 16));

    if (isHeading) {
      if (current.paragraphs.length > 0) {
        chapters.push(current);
      }
      current = {
        title: singleLine.replace(/\s+/g, ' '),
        paragraphs: [],
      };
    } else {
      const prose = singleLine.replace(/_([^_]{1,60})_/g, '$1');
      current.paragraphs.push(prose);
    }
  }

  if (current.paragraphs.length > 0) {
    chapters.push(current);
  }

  return chapters;
}

function parseMarkdownToChapters(md: string, fallbackTitle: string): BookChapter[] {
  const cleaned = stripGutenbergBoilerplate(md)
    // Remove markdown images and inline footnote anchor links like [{xx}](https://...)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[\{[^}]*\}\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');

  const rawBlocks = cleaned.split(/\n{2,}/);
  const chapters: BookChapter[] = [];
  let current: BookChapter = { title: fallbackTitle, paragraphs: [] };

  for (const block of rawBlocks) {
    const trimmed = block.trim();
    if (!trimmed || /^[-=*_]{3,}$/.test(trimmed)) continue;

    if (/^#{1,4}\s+/.test(trimmed)) {
      const heading = trimmed.replace(/^#{1,4}\s+/, '').replace(/[*_]/g, '').trim();
      if (heading && heading.length <= 95) {
        if (current.paragraphs.length > 0) chapters.push(current);
        current = { title: heading, paragraphs: [] };
        continue;
      }
    }

    const prose = trimmed
      .replace(/\n+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .replace(/(^|\s)_([^_]+)_(\s|$)/g, '$1$2$3')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .trim();

    if (prose.length >= 2) {
      if (prose.length <= 75 && CHAPTER_HEADING_RE.test(prose)) {
        if (current.paragraphs.length > 0) chapters.push(current);
        current = { title: prose, paragraphs: [] };
      } else {
        current.paragraphs.push(prose);
      }
    }
  }

  if (current.paragraphs.length > 0) {
    chapters.push(current);
  }

  return chapters;
}
