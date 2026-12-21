import { Book, BookChapter, GutendexBook, GutendexResponse } from '../types/folio';

const GUTENDEX_API = 'https://gutendex.com/books/';

export interface GutenbergCollection {
  id: string;
  label: string;
  topic?: string;
}

export const GUTENBERG_COLLECTIONS: GutenbergCollection[] = [
  { id: 'popular', label: 'TOP POPULAR' },
  { id: 'scifi', label: 'SCI-FI', topic: 'science fiction' },
  { id: 'horror', label: 'GOTHIC & HORROR', topic: 'horror' },
  { id: 'adventure', label: 'ADVENTURE', topic: 'adventure' },
  { id: 'philosophy', label: 'PHILOSOPHY', topic: 'philosophy' },
  { id: 'mystery', label: 'MYSTERY', topic: 'detective' },
  { id: 'romance', label: 'ROMANCE', topic: 'love stories' },
  { id: 'history', label: 'HISTORY', topic: 'history' },
  { id: 'poetry', label: 'POETRY', topic: 'poetry' },
  { id: 'fantasy', label: 'FANTASY & MYTH', topic: 'mythology' },
];

export const ALPHABET_FILTERS = ['ALL', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')] as const;
export type AlphabetFilter = (typeof ALPHABET_FILTERS)[number];

function makeCatalogEntry(
  id: number,
  title: string,
  author: string,
  subjects: string[],
  downloads: number
): GutendexBook {
  return {
    id,
    title,
    authors: [{ name: author }],
    subjects,
    languages: ['en'],
    download_count: downloads,
    formats: {
      'text/plain; charset=utf-8': `https://www.gutenberg.org/ebooks/${id}.txt.utf-8`,
      'text/plain': `https://www.gutenberg.org/cache/epub/${id}/pg${id}.txt`,
    },
  };
}

/**
 * Curated A–Z Master Index of verified Project Gutenberg public-domain classics.
 * Guarantees instant, authentic alphabetical browsing across A–Z while seamlessly
 * merging with live Gutendex API catalog results.
 */
export const CURATED_GUTENBERG_AZ: GutendexBook[] = [
  makeCatalogEntry(11, "Alice's Adventures in Wonderland", 'Carroll, Lewis', ['Fantasy', 'Adventure'], 48200),
  makeCatalogEntry(132, 'The Art of War', 'Sunzi, active 6th century B.C.', ['Philosophy', 'History'], 35100),
  makeCatalogEntry(16328, 'Beowulf: An Anglo-Saxon Epic Poem', 'Anonymous', ['Poetry', 'Mythology'], 24100),
  makeCatalogEntry(140, 'The Jungle Book', 'Kipling, Rudyard', ['Adventure', 'Classics'], 19400),
  makeCatalogEntry(2554, 'Crime and Punishment', 'Dostoyevsky, Fyodor', ['Philosophy', 'Psychological Fiction'], 44900),
  makeCatalogEntry(1184, 'The Count of Monte Cristo', 'Dumas, Alexandre', ['Adventure', 'History'], 39200),
  makeCatalogEntry(345, 'Dracula', 'Stoker, Bram', ['Horror', 'Gothic Fiction'], 51400),
  makeCatalogEntry(1952, 'The Yellow Wallpaper', 'Gilman, Charlotte Perkins', ['Horror', 'Psychological Fiction'], 31800),
  makeCatalogEntry(158, 'Emma', 'Austen, Jane', ['Love Stories', 'Classics'], 28400),
  makeCatalogEntry(84, 'Frankenstein; Or, The Modern Prometheus', 'Shelley, Mary Wollstonecraft', ['Science Fiction', 'Horror'], 68500),
  makeCatalogEntry(1400, 'Great Expectations', 'Dickens, Charles', ['Classics', 'Bildungsromans'], 33700),
  makeCatalogEntry(829, "Gulliver's Travels", 'Swift, Jonathan', ['Adventure', 'Satire'], 22600),
  makeCatalogEntry(219, 'Heart of Darkness', 'Conrad, Joseph', ['Adventure', 'Classics'], 27900),
  makeCatalogEntry(6130, 'The Iliad', 'Homer', ['Poetry', 'Mythology'], 29100),
  makeCatalogEntry(1260, 'Jane Eyre: An Autobiography', 'Brontë, Charlotte', ['Love Stories', 'Gothic Fiction'], 38600),
  makeCatalogEntry(1532, 'King Lear', 'Shakespeare, William', ['Drama', 'Poetry'], 18900),
  makeCatalogEntry(135, 'Les Misérables', 'Hugo, Victor', ['History', 'Classics'], 36400),
  makeCatalogEntry(2701, 'Moby Dick; Or, The Whale', 'Melville, Herman', ['Adventure', 'Sea Stories'], 59300),
  makeCatalogEntry(2680, 'Meditations', 'Marcus Aurelius, Emperor of Rome', ['Philosophy', 'Stoicism'], 41200),
  makeCatalogEntry(5200, 'Metamorphosis', 'Kafka, Franz', ['Psychological Fiction', 'Classics'], 43800),
  makeCatalogEntry(600, 'Notes from the Underground', 'Dostoyevsky, Fyodor', ['Philosophy', 'Classics'], 21500),
  makeCatalogEntry(1727, 'The Odyssey', 'Homer', ['Mythology', 'Poetry', 'Adventure'], 46700),
  makeCatalogEntry(1342, 'Pride and Prejudice', 'Austen, Jane', ['Love Stories', 'Classics'], 72400),
  makeCatalogEntry(174, 'The Picture of Dorian Gray', 'Wilde, Oscar', ['Horror', 'Gothic Fiction', 'Philosophy'], 47300),
  makeCatalogEntry(2853, 'Quo Vadis: A Narrative of the Time of Nero', 'Sienkiewicz, Henryk', ['History', 'Adventure'], 12400),
  makeCatalogEntry(1497, 'The Republic', 'Plato', ['Philosophy', 'Political Science'], 32900),
  makeCatalogEntry(1513, 'Romeo and Juliet', 'Shakespeare, William', ['Love Stories', 'Poetry'], 58100),
  makeCatalogEntry(1661, 'The Adventures of Sherlock Holmes', 'Doyle, Arthur Conan', ['Detective', 'Mystery'], 49800),
  makeCatalogEntry(43, 'The Strange Case of Dr. Jekyll and Mr. Hyde', 'Stevenson, Robert Louis', ['Horror', 'Science Fiction'], 41600),
  makeCatalogEntry(98, 'A Tale of Two Cities', 'Dickens, Charles', ['History', 'Classics'], 42100),
  makeCatalogEntry(35, 'The Time Machine', 'Wells, H. G.', ['Science Fiction', 'Adventure'], 31200),
  makeCatalogEntry(120, 'Treasure Island', 'Stevenson, Robert Louis', ['Adventure', 'Pirates'], 34800),
  makeCatalogEntry(4300, 'Ulysses', 'Joyce, James', ['Classics', 'Modernism'], 26300),
  makeCatalogEntry(18857, 'A Journey to the Centre of the Earth', 'Verne, Jules', ['Science Fiction', 'Adventure'], 21900),
  makeCatalogEntry(164, 'Twenty Thousand Leagues Under the Seas', 'Verne, Jules', ['Science Fiction', 'Adventure'], 33400),
  makeCatalogEntry(2600, 'War and Peace', 'Tolstoy, Leo, graf', ['History', 'Classics'], 37500),
  makeCatalogEntry(36, 'The War of the Worlds', 'Wells, H. G.', ['Science Fiction', 'Horror'], 30400),
  makeCatalogEntry(768, 'Wuthering Heights', 'Brontë, Emily', ['Love Stories', 'Gothic Fiction'], 35900),
  makeCatalogEntry(1170, 'Anabasis (Xenophon)', 'Xenophon', ['History', 'Adventure'], 11200),
  makeCatalogEntry(1998, 'Thus Spake Zarathustra', 'Nietzsche, Friedrich Wilhelm', ['Philosophy'], 29700),
];

function stripLeadingArticle(title: string): string {
  return title.replace(/^(?:The|A|An)\s+/i, '').trim();
}

export interface CatalogBrowseOptions {
  query?: string;
  collectionId?: string;
  letter?: AlphabetFilter;
  page?: number;
  signal?: AbortSignal;
}

export function getInstantCuratedCatalog(opts: Omit<CatalogBrowseOptions, 'page' | 'signal'>): GutendexBook[] {
  const { query = '', collectionId = 'popular', letter = 'ALL' } = opts;
  const trimmedQuery = query.trim().toLowerCase();
  const collection = GUTENBERG_COLLECTIONS.find((c) => c.id === collectionId);

  const matches = CURATED_GUTENBERG_AZ.filter((b) => {
    if (trimmedQuery) {
      const hitTitle = b.title.toLowerCase().includes(trimmedQuery);
      const hitAuthor = b.authors.some((a) => a.name.toLowerCase().includes(trimmedQuery));
      if (!hitTitle && !hitAuthor) return false;
    }
    if (collection?.topic) {
      const token = collection.topic.toLowerCase().split(' ')[0];
      const hitTopic = b.subjects.some((s) => s.toLowerCase().includes(token));
      if (!hitTopic) return false;
    }
    if (letter !== 'ALL') {
      const primary = stripLeadingArticle(b.title).toUpperCase();
      const raw = b.title.toUpperCase();
      const authorLast = (b.authors[0]?.name || '').toUpperCase();
      if (!primary.startsWith(letter) && !raw.startsWith(letter) && !authorLast.startsWith(letter)) {
        return false;
      }
    }
    return true;
  });

  return matches.sort((a, b) =>
    letter !== 'ALL'
      ? stripLeadingArticle(a.title).localeCompare(stripLeadingArticle(b.title))
      : b.download_count - a.download_count
  );
}

export async function browseGutenbergCatalog(
  opts: CatalogBrowseOptions
): Promise<GutendexResponse> {
  const { query = '', collectionId = 'popular', letter = 'ALL', page = 1, signal } = opts;
  const trimmedQuery = query.trim();
  const collection = GUTENBERG_COLLECTIONS.find((c) => c.id === collectionId);

  const curatedMatches = getInstantCuratedCatalog({ query, collectionId, letter });

  const params = new URLSearchParams();
  params.set('languages', 'en');
  if (trimmedQuery) {
    params.set('search', trimmedQuery);
  } else if (letter !== 'ALL') {
    params.set('search', letter);
  }
  if (collection?.topic) {
    params.set('topic', collection.topic);
  }
  if (page > 1) {
    params.set('page', String(page));
  }

  let liveResponse: GutendexResponse | null = null;
  const timeoutCtrl = new AbortController();
  const onParentAbort = () => timeoutCtrl.abort();
  signal?.addEventListener('abort', onParentAbort, { once: true });
  const timeoutId = window.setTimeout(() => timeoutCtrl.abort(), 4500);

  try {
    const res = await fetch(`${GUTENDEX_API}?${params.toString()}`, {
      signal: timeoutCtrl.signal,
    });
    if (res.ok) {
      liveResponse = (await res.json()) as GutendexResponse;
    }
  } catch (err) {
    if (signal?.aborted) throw err;
    // Timeout or network/CORS failure: cleanly fall back to curated Project Gutenberg index
  } finally {
    window.clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onParentAbort);
  }

  if (liveResponse) {
    const seen = new Set<number>();
    const combined: GutendexBook[] = [];

    if (letter !== 'ALL' && !trimmedQuery) {
      const liveFiltered = liveResponse.results.filter((b) => {
        const clean = stripLeadingArticle(b.title).toUpperCase();
        return clean.startsWith(letter) || b.title.toUpperCase().startsWith(letter);
      });
      for (const item of [...curatedMatches, ...liveFiltered]) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          combined.push(item);
        }
      }
      combined.sort((a, b) =>
        stripLeadingArticle(a.title).localeCompare(stripLeadingArticle(b.title))
      );
      return {
        count: combined.length,
        next: liveResponse.next,
        previous: liveResponse.previous,
        results: combined,
      };
    }

    // For Popular / Collections / Search: live Gutendex results merged with curated matches
    for (const item of [...liveResponse.results, ...(page === 1 ? curatedMatches : [])]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        combined.push(item);
      }
    }
    return {
      count: Math.max(liveResponse.count, combined.length),
      next: liveResponse.next,
      previous: liveResponse.previous,
      results: combined,
    };
  }

  return {
    count: curatedMatches.length,
    next: null,
    previous: null,
    results: curatedMatches,
  };
}

function selectBestTextUrl(gBook: GutendexBook): { url: string; isHtml: boolean } {
  const formats = gBook.formats || {};
  const entries = Object.entries(formats);

  const findMatch = (prefix: string) =>
    entries.find(
      ([mime, url]) =>
        mime.toLowerCase().startsWith(prefix) &&
        !url.toLowerCase().endsWith('.zip')
    )?.[1];

  const utf8Txt = findMatch('text/plain; charset=utf-8');
  if (utf8Txt) return { url: utf8Txt, isHtml: false };

  const asciiTxt = findMatch('text/plain; charset=us-ascii');
  if (asciiTxt) return { url: asciiTxt, isHtml: false };

  const anyTxt = findMatch('text/plain');
  if (anyTxt) return { url: anyTxt, isHtml: false };

  const htmlUrl = findMatch('text/html');
  if (htmlUrl) return { url: htmlUrl, isHtml: true };

  return {
    url: `https://www.gutenberg.org/cache/epub/${gBook.id}/pg${gBook.id}.txt`,
    isHtml: false,
  };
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
 * Fetches full Gutenberg book text, automatically trying CORS-safe mirrors/proxies
 * when www.gutenberg.org blocks direct browser CORS requests.
 */
export async function fetchGutenbergBook(
  gBook: GutendexBook,
  mode: 'stream' | 'download',
  onProgress?: (percent: number, loadedBytes: number) => void,
  signal?: AbortSignal
): Promise<Book> {
  const { url: primaryUrl, isHtml } = selectBestTextUrl(gBook);
  const httpsPrimary = primaryUrl.replace(/^http:\/\//i, 'https://');
  const cacheFallback = `https://www.gutenberg.org/cache/epub/${gBook.id}/pg${gBook.id}.txt`;

  const candidates = [
    httpsPrimary,
    `https://corsproxy.io/?${encodeURIComponent(httpsPrimary)}`,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(httpsPrimary)}`,
    `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(cacheFallback)}`,
  ];

  let rawText = '';
  let lastError: unknown = null;

  for (const candidate of candidates) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    try {
      onProgress?.(5, 0);
      const text = await fetchTextWithProgress(candidate, onProgress, signal);
      if (text && text.trim().length > 400) {
        rawText = text;
        break;
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') throw err;
      lastError = err;
    }
  }

  if (!rawText) {
    throw new Error(
      lastError instanceof Error
        ? `Unable to retrieve book text (${lastError.message}). Check connection or try another title.`
        : 'Unable to retrieve book text from Project Gutenberg.'
    );
  }

  const chapters =
    isHtml || rawText.trimStart().startsWith('<')
      ? parseHtmlToChapters(rawText, gBook.title)
      : parsePlainTextToChapters(rawText, gBook.title);

  const authorName =
    gBook.authors && gBook.authors.length > 0
      ? gBook.authors.map((a) => formatAuthorName(a.name)).join(', ')
      : 'Unknown Author';

  return {
    id: `gutenberg-${gBook.id}`,
    title: gBook.title.trim(),
    author: authorName,
    source: mode === 'download' ? 'gutenberg-download' : 'gutenberg-stream',
    gutenbergId: gBook.id,
    language: gBook.languages?.[0]?.toUpperCase() || 'EN',
    subjects: gBook.subjects?.slice(0, 4) ?? [],
    chapters:
      chapters.length > 0
        ? chapters
        : [{ title: gBook.title, paragraphs: [rawText.slice(0, 5000)] }],
    addedAt: Date.now(),
  };
}

export function formatAuthorName(name: string): string {
  const parts = name.split(',').map((s) => s.trim());
  if (parts.length === 2 && parts[0] && parts[1]) {
    return `${parts[1]} ${parts[0]}`;
  }
  return name.trim();
}

function stripGutenbergBoilerplate(raw: string): string {
  let text = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  const startMatch = text.match(
    /\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i
  );
  if (startMatch && startMatch.index !== undefined) {
    text = text.slice(startMatch.index + startMatch[0].length);
  }

  const endMatch = text.match(
    /\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i
  );
  if (endMatch && endMatch.index !== undefined) {
    text = text.slice(0, endMatch.index);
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

function parseHtmlToChapters(html: string, fallbackTitle: string): BookChapter[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');

  doc
    .querySelectorAll('script, style, nav, .pg-boilerplate, #pg-header, #pg-footer')
    .forEach((el) => el.remove());

  const chapters: BookChapter[] = [];
  let current: BookChapter = { title: fallbackTitle, paragraphs: [] };

  const nodes = doc.body?.querySelectorAll('h1, h2, h3, p, blockquote') ?? [];
  nodes.forEach((node) => {
    const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text || text.length < 2) return;
    const tag = node.tagName.toLowerCase();
    if ((tag === 'h1' || tag === 'h2' || tag === 'h3') && text.length < 100) {
      if (current.paragraphs.length > 0) {
        chapters.push(current);
      }
      current = { title: text, paragraphs: [] };
    } else {
      current.paragraphs.push(text);
    }
  });

  if (current.paragraphs.length > 0) {
    chapters.push(current);
  }

  return chapters;
}
