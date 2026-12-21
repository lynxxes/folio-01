import JSZip from 'jszip';
import { Book, BookChapter } from '../types/folio';

function resolvePath(baseDir: string, relative: string): string {
  const cleanRel = decodeURIComponent(relative.split('#')[0]);
  if (!baseDir) return cleanRel.replace(/^\//, '');
  const stack = baseDir.split('/').filter(Boolean);
  for (const part of cleanRel.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') stack.pop();
    else stack.push(part);
  }
  return stack.join('/');
}

function cleanText(text: string): string {
  return text.replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();
}

export async function importEpubFile(
  file: File,
  onProgress?: (percent: number, status: string) => void
): Promise<Book> {
  onProgress?.(10, 'UNPACKING ARCHIVE');
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);

  onProgress?.(24, 'READING CONTAINER');
  const containerEntry = zip.file('META-INF/container.xml');
  if (!containerEntry) {
    throw new Error('Invalid EPUB: missing META-INF/container.xml');
  }

  const parser = new DOMParser();
  const containerXml = parser.parseFromString(await containerEntry.async('text'), 'application/xml');
  const rootfileEl = containerXml.querySelector('rootfile');
  const opfPath = rootfileEl?.getAttribute('full-path');
  if (!opfPath) {
    throw new Error('Invalid EPUB: missing OPF rootfile path');
  }

  const opfEntry = zip.file(opfPath);
  if (!opfEntry) {
    throw new Error(`Invalid EPUB: OPF file not found (${opfPath})`);
  }

  onProgress?.(38, 'PARSING METADATA');
  const opfDoc = parser.parseFromString(await opfEntry.async('text'), 'application/xml');
  const opfDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/')) : '';

  // Metadata lookup (handles dc: namespace prefixes safely)
  const getMeta = (localName: string): string => {
    const els = Array.from(opfDoc.getElementsByTagName('*'));
    const match = els.find((el) => el.localName === localName && el.textContent?.trim());
    return match ? cleanText(match.textContent || '') : '';
  };

  const title = getMeta('title') || file.name.replace(/\.epub$/i, '');
  const author = getMeta('creator') || 'Unknown Author';
  const language = (getMeta('language') || 'EN').slice(0, 2).toUpperCase();

  // Manifest map: id -> { href, mediaType }
  const manifest = new Map<string, { href: string; mediaType: string }>();
  const itemEls = Array.from(opfDoc.getElementsByTagName('*')).filter((el) => el.localName === 'item');
  for (const item of itemEls) {
    const id = item.getAttribute('id');
    const href = item.getAttribute('href');
    const mediaType = item.getAttribute('media-type') || '';
    if (id && href) {
      manifest.set(id, { href, mediaType });
    }
  }

  // Spine itemrefs
  const itemrefEls = Array.from(opfDoc.getElementsByTagName('*')).filter(
    (el) => el.localName === 'itemref'
  );
  const spineIds = itemrefEls
    .map((el) => el.getAttribute('idref'))
    .filter((id): id is string => Boolean(id));

  const chapters: BookChapter[] = [];
  const totalSpine = Math.max(1, spineIds.length);

  for (let i = 0; i < spineIds.length; i++) {
    const entryMeta = manifest.get(spineIds[i]);
    if (!entryMeta) continue;
    if (!/html|xml/i.test(entryMeta.mediaType) && !/\.(x?html?|xml)$/i.test(entryMeta.href)) {
      continue;
    }

    const fullPath = resolvePath(opfDir, entryMeta.href);
    const zipEntry = zip.file(fullPath);
    if (!zipEntry) continue;

    const pct = 42 + Math.round(((i + 1) / totalSpine) * 52);
    onProgress?.(pct, `EXTRACTING SPINE ${i + 1}/${totalSpine}`);

    const rawHtml = await zipEntry.async('text');
    const doc = parser.parseFromString(rawHtml, 'text/html');

    // Strip non-reading nodes
    doc.querySelectorAll('script, style, nav, svg, noscript').forEach((n) => n.remove());

    const headingEl = doc.body?.querySelector('h1, h2, h3');
    const chapterTitle =
      cleanText(headingEl?.textContent || '') ||
      cleanText(doc.title || '') ||
      `Section ${chapters.length + 1}`;

    const paragraphs: string[] = [];
    const blocks = doc.body?.querySelectorAll('p, blockquote, li, h2, h3, h4, div') ?? [];

    const seen = new Set<Element>();
    blocks.forEach((el) => {
      if (seen.has(el)) return;
      // Avoid double-reading container divs that hold child <p> elements
      if (el.tagName.toLowerCase() === 'div' && el.querySelector('p, div, blockquote, h1, h2, h3')) {
        return;
      }
      if (el === headingEl) return;

      const text = cleanText(el.textContent || '');
      if (text.length >= 2) {
        paragraphs.push(text);
        el.querySelectorAll('*').forEach((child) => seen.add(child));
      }
    });

    // Fallback if body used plain text/br without <p> tags
    if (paragraphs.length === 0 && doc.body) {
      const fallbackText = cleanText(doc.body.textContent || '');
      if (fallbackText.length > 20 && fallbackText !== chapterTitle) {
        paragraphs.push(fallbackText);
      }
    }

    if (paragraphs.length > 0) {
      chapters.push({
        title: chapterTitle.slice(0, 90),
        paragraphs,
      });
    }
  }

  if (chapters.length === 0) {
    throw new Error('Could not extract readable text from this EPUB (it may be DRM-protected or image-only).');
  }

  onProgress?.(100, 'INDEXING PAGES');

  const safeSlug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32);
  return {
    id: `epub-${safeSlug}-${Date.now().toString(36)}`,
    title,
    author,
    source: 'epub',
    language,
    chapters,
    addedAt: Date.now(),
  };
}
