import { Book, PageContent, PaginatedLineBlock } from '../types/folio';

export interface PaginationMetrics {
  /** Available width in CSS px for one reading column */
  columnWidth: number;
  /** Available height in CSS px for one reading column */
  columnHeight: number;
  fontSize: number;
  lineHeight: number;
  fontFamily: string;
  /** Optional extra tracking in px per character for pixel/terminal fonts */
  letterSpacingPx?: number;
}

let measureCtx: CanvasRenderingContext2D | null = null;

function getMeasureContext(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!measureCtx) {
    const canvas = document.createElement('canvas');
    measureCtx = canvas.getContext('2d');
  }
  return measureCtx;
}

/**
 * Splits a single paragraph into wrapped visual lines that fit strictly within maxWidth,
 * using CanvasRenderingContext2D.measureText for sub-millisecond accuracy.
 */
function wrapParagraph(
  text: string,
  maxWidth: number,
  firstLineIndent: number,
  ctx: CanvasRenderingContext2D | null,
  avgCharWidth: number,
  letterSpacingPx: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const measure = (s: string) => {
    const base = ctx ? ctx.measureText(s).width : s.length * avgCharWidth;
    return base + Math.max(0, s.length - 1) * letterSpacingPx;
  };

  const lines: string[] = [];
  let currentLine = '';
  let isFirstLine = true;

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const limit = Math.max(80, maxWidth - (isFirstLine ? firstLineIndent : 0));
    const candidate = currentLine ? `${currentLine} ${word}` : word;

    if (measure(candidate) <= limit || !currentLine) {
      currentLine = candidate;
    } else {
      lines.push(currentLine);
      currentLine = word;
      isFirstLine = false;
    }
  }

  if (currentLine) {
    lines.push(currentLine);
  }

  return lines;
}

/**
 * Dynamically paginates an entire book into exact, non-scrolling pages sized to the
 * measured e-ink reading column dimensions.
 */
export function paginateBook(book: Book, metrics: PaginationMetrics): {
  pages: PageContent[];
  totalChars: number;
} {
  const {
    columnWidth,
    columnHeight,
    fontSize,
    lineHeight,
    fontFamily,
    letterSpacingPx = 0,
  } = metrics;
  const safeWidth = Math.max(160, columnWidth - 8); // safety buffer for subpixel kerning & wide glyphs
  const linePx = fontSize * lineHeight;
  const paragraphGap = Math.round(fontSize * 0.42);
  const headingHeight = Math.round(fontSize * 1.45 + fontSize * 1.15);
  const firstLineIndent = Math.round(fontSize * 1.15);
  // Reserve slight bottom breathing room so descenders never clip
  const usableHeight = Math.max(linePx * 3, columnHeight - 10);

  const ctx = getMeasureContext();
  if (ctx) {
    ctx.font = `400 ${fontSize}px ${fontFamily}`;
  }
  const avgCharWidth = fontSize * 0.52;

  const pages: PageContent[] = [];
  let charCursor = 0;

  let currentBlocks: PaginatedLineBlock[] = [];
  let currentHeight = 0;
  let pageStartOffset = 0;
  let activeChapterIdx = 0;
  let activeChapterTitle = book.chapters[0]?.title || book.title;

  const flushPage = (chapterIdx: number, chapterTitle: string) => {
    if (currentBlocks.length === 0) return;
    pages.push({
      index: pages.length,
      chapterIndex: chapterIdx,
      chapterTitle,
      blocks: currentBlocks,
      startOffset: pageStartOffset,
      endOffset: charCursor,
    });
    currentBlocks = [];
    currentHeight = 0;
    pageStartOffset = charCursor;
  };

  for (let cIdx = 0; cIdx < book.chapters.length; cIdx++) {
    const chapter = book.chapters[cIdx];

    // Start each new chapter cleanly on a fresh page (except very first empty page)
    if (currentBlocks.length > 0) {
      flushPage(activeChapterIdx, activeChapterTitle);
    }

    activeChapterIdx = cIdx;
    activeChapterTitle = chapter.title;
    pageStartOffset = charCursor;

    // Add chapter heading block measured with the active font
    const headingText = chapter.title;
    let headingMeasuredW = headingText.length * fontSize * 0.68;
    if (ctx) {
      ctx.font = `700 ${Math.round(fontSize * 1.12)}px ${fontFamily}`;
      headingMeasuredW =
        ctx.measureText(headingText).width + Math.max(0, headingText.length - 1) * letterSpacingPx;
      ctx.font = `400 ${fontSize}px ${fontFamily}`;
    }
    const headingLines = Math.max(1, Math.ceil(headingMeasuredW / safeWidth));
    const totalHeadingPx = headingHeight + (headingLines - 1) * (fontSize * 1.35);

    currentBlocks.push({
      type: 'chapter-heading',
      text: headingText,
    });
    currentHeight += totalHeadingPx;

    for (let pIdx = 0; pIdx < chapter.paragraphs.length; pIdx++) {
      const para = chapter.paragraphs[pIdx].trim();
      if (!para) continue;

      const isFirstParaInChapter = pIdx === 0;
      const lines = wrapParagraph(
        para,
        safeWidth,
        isFirstParaInChapter ? 0 : firstLineIndent,
        ctx,
        avgCharWidth,
        letterSpacingPx
      );

      if (lines.length === 0) continue;

      let lineIdx = 0;
      while (lineIdx < lines.length) {
        const remainingPx = usableHeight - currentHeight;
        const maxLinesFit = Math.floor(remainingPx / linePx);

        if (maxLinesFit <= 0) {
          flushPage(cIdx, chapter.title);
          continue;
        }

        const sliceCount = Math.min(maxLinesFit, lines.length - lineIdx);
        const chunkLines = lines.slice(lineIdx, lineIdx + sliceCount);
        const chunkText = chunkLines.join(' ');

        currentBlocks.push({
          type: 'paragraph',
          text: chunkText,
          isFirstOfParagraph: lineIdx === 0 && !isFirstParaInChapter,
        });

        currentHeight += sliceCount * linePx;
        charCursor += chunkText.length + 1;
        lineIdx += sliceCount;

        if (lineIdx < lines.length) {
          // Paragraph continues onto the next page
          flushPage(cIdx, chapter.title);
        } else {
          // Paragraph finished: add vertical paragraph spacing
          currentHeight += paragraphGap;
        }
      }
    }
  }

  flushPage(activeChapterIdx, activeChapterTitle);

  if (pages.length === 0) {
    pages.push({
      index: 0,
      chapterIndex: 0,
      chapterTitle: book.title,
      blocks: [{ type: 'chapter-heading', text: book.title }],
      startOffset: 0,
      endOffset: 1,
    });
  }

  return { pages, totalChars: Math.max(1, charCursor) };
}

/** Finds the page index corresponding to a normalized 0..1 reading ratio. */
export function findPageForRatio(pages: PageContent[], totalChars: number, ratio: number): number {
  if (pages.length <= 1) return 0;
  const targetOffset = Math.max(0, Math.min(1, ratio)) * totalChars;
  for (let i = 0; i < pages.length; i++) {
    if (pages[i].endOffset >= targetOffset) {
      return i;
    }
  }
  return pages.length - 1;
}
