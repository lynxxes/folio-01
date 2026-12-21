import { Book, BookChapter, GutendexBook, GutendexResponse } from '../types/folio';

const GUTENDEX_API = 'https://gutendex.com/books/';

export async function searchGutenbergCatalog(
  query: string,
  page = 1,
  signal?: AbortSignal
): Promise<GutendexResponse> {
  const params = new URLSearchParams();
  if (query.trim()) {
    params.set('search', query.trim());
  }
  if (page > 1) {
    params.set('page', String(page));
  }
  params.set('languages', 'en');

  const url = `${GUTENDEX_API}?${params.toString()}`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Catalog HTTP ${res.status}`);
  }
  return (await res.json()) as GutendexResponse;
}

function selectBestTextUrl(gBook: GutendexBook): { url: string; isHtml: boolean } {
  const formats = gBook.formats || {};
  const entries = Object.entries(formats);

  // Prefer plain text UTF-8 without .zip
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

  // Fallback canonical Project Gutenberg cache URL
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
        // Asymptotic progress estimate when Content-Length is omitted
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
 * Fetches full Gutenberg book text, automatically trying CORS-safe mirror/proxies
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

  const chapters = isHtml || rawText.trimStart().startsWith('<')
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
    chapters: chapters.length > 0 ? chapters : [{ title: gBook.title, paragraphs: [rawText.slice(0, 5000)] }],
    addedAt: Date.now(),
  };
}

export function formatAuthorName(name: string): string {
  // Convert "Melville, Herman" -> "Herman Melville"
  const parts = name.split(',').map((s) => s.trim());
  if (parts.length === 2 && parts[0] && parts[1]) {
    return `${parts[1]} ${parts[0]}`;
  }
  return name.trim();
}

function stripGutenbergBoilerplate(raw: string): string {
  let text = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  const startMatch = text.match(/\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i);
  if (startMatch && startMatch.index !== undefined) {
    text = text.slice(startMatch.index + startMatch[0].length);
  }

  const endMatch = text.match(/\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i);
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

    // Unwrap hard 72-char Gutenberg line breaks into clean prose
    const lines = trimmed.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;

    const singleLine = lines.join(' ').replace(/\s{2,}/g, ' ').trim();
    if (!singleLine) continue;

    // Skip ASCII divider lines or illustration tags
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
      // Clean Gutenberg italics underscores lightly while keeping readability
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

  // Remove boilerplate elements
  doc.querySelectorAll('script, style, nav, .pg-boilerplate, #pg-header, #pg-footer').forEach((el) => el.remove());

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
