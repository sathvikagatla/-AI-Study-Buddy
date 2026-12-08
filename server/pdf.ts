import type { DocumentChunk } from './gemini.ts';

interface PdfParseV2Instance {
  getText(): Promise<{
    text?: string;
    total?: number;
    pages?: Array<{ num?: number; text?: string }>;
  }>;
  destroy?(): Promise<void>;
}

interface PdfParseModuleShape {
  PDFParse?: new (options: { data: Uint8Array }) => PdfParseV2Instance;
  default?: (buffer: Buffer) => Promise<{ text?: string; numpages?: number }>;
}

export interface ExtractedPdfResult {
  text: string;
  pageCount: number;
  wordCount: number;
  chunks: DocumentChunk[];
  ocrNote: string;
}

export function isValidPdfBuffer(buffer: Buffer): boolean {
  if (!buffer || buffer.length < 5) return false;
  const header = buffer.subarray(0, 1024).toString('latin1');
  return header.includes('%PDF-');
}

export async function extractPdfContent(buffer: Buffer): Promise<ExtractedPdfResult> {
  if (!isValidPdfBuffer(buffer)) {
    throw new Error('The uploaded file does not appear to be a valid PDF document.');
  }

  const mod = (await import('pdf-parse')) as unknown as PdfParseModuleShape;
  const pageTexts: { page: number; text: string }[] = [];
  let fullText = '';
  let pageCount = 1;

  if (typeof mod.PDFParse === 'function') {
    const parser = new mod.PDFParse({ data: new Uint8Array(buffer) });
    try {
      const result = await parser.getText();
      pageCount = Math.max(1, result.total || result.pages?.length || 1);
      if (Array.isArray(result.pages) && result.pages.length > 0) {
        result.pages.forEach((p, idx) => {
          const cleaned = normalizeText(p.text || '');
          pageTexts.push({ page: p.num || idx + 1, text: cleaned });
        });
        fullText = pageTexts.map((p) => `[Page ${p.page}]\n${p.text}`).join('\n\n');
      } else {
        fullText = normalizeText(result.text || '');
        splitIntoSyntheticPages(fullText, pageCount).forEach((t, idx) => {
          pageTexts.push({ page: idx + 1, text: t });
        });
      }
    } finally {
      if (typeof parser.destroy === 'function') {
        await parser.destroy().catch(() => undefined);
      }
    }
  } else if (typeof mod.default === 'function') {
    const result = await mod.default(buffer);
    pageCount = Math.max(1, result.numpages || 1);
    fullText = normalizeText(result.text || '');
    splitIntoSyntheticPages(fullText, pageCount).forEach((t, idx) => {
      pageTexts.push({ page: idx + 1, text: t });
    });
  } else {
    throw new Error('PDF parser module could not be initialized.');
  }

  const words = fullText.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  let ocrNote = '';

  if (wordCount < 15) {
    ocrNote =
      'Minimal selectable text was detected in this PDF. It may be a scanned image PDF — OCR service is not configured on this server, so text extraction may be limited.';
  }

  const chunks = buildChunks(pageTexts);

  return {
    text: fullText.slice(0, 450000),
    pageCount,
    wordCount,
    chunks,
    ocrNote,
  };
}

function normalizeText(input: string): string {
  return input
    .replace(/\r\n/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function splitIntoSyntheticPages(text: string, pageCount: number): string[] {
  if (!text) return [''];
  if (pageCount <= 1) return [text];
  const chunkLen = Math.max(400, Math.ceil(text.length / pageCount));
  const pages: string[] = [];
  for (let i = 0; i < text.length; i += chunkLen) {
    pages.push(text.slice(i, i + chunkLen));
  }
  return pages;
}

function buildChunks(pages: { page: number; text: string }[]): DocumentChunk[] {
  const MAX_CHUNK_CHARS = 1400;
  const OVERLAP = 200;
  const chunks: DocumentChunk[] = [];
  let index = 0;

  for (const pageObj of pages) {
    const text = pageObj.text.trim();
    if (!text) continue;
    if (text.length <= MAX_CHUNK_CHARS) {
      chunks.push({ index: index++, page: pageObj.page, text });
      continue;
    }
    let start = 0;
    while (start < text.length) {
      const end = Math.min(text.length, start + MAX_CHUNK_CHARS);
      const slice = text.slice(start, end).trim();
      if (slice.length > 0) {
        chunks.push({ index: index++, page: pageObj.page, text: slice });
      }
      if (end >= text.length) break;
      start = Math.max(start + 1, end - OVERLAP);
    }
  }
  return chunks;
}

const STOP_WORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'for', 'with',
  'by', 'from', 'as', 'that', 'this', 'it', 'be', 'are', 'was', 'were', 'what', 'how', 'why',
  'when', 'where', 'who', 'explain', 'define', 'summarize', 'about', 'into', 'can', 'you',
  'me', 'please', 'does', 'do', 'give', 'list',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
}

export function retrieveRelevantChunks(
  chunks: DocumentChunk[],
  query: string,
  topK = 8
): DocumentChunk[] {
  if (chunks.length <= topK) return chunks;
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) {
    // Broad overview request: sample evenly across the entire document
    const step = Math.max(1, Math.floor(chunks.length / topK));
    const sampled: DocumentChunk[] = [];
    for (let i = 0; i < chunks.length && sampled.length < topK; i += step) {
      sampled.push(chunks[i]);
    }
    return sampled;
  }

  const df = new Map<string, number>();
  const chunkTokens = chunks.map((c) => {
    const tokens = tokenize(c.text);
    const unique = new Set(tokens);
    unique.forEach((t) => df.set(t, (df.get(t) || 0) + 1));
    return tokens;
  });

  const N = chunks.length;
  const scored = chunks.map((chunk, idx) => {
    const tokens = chunkTokens[idx];
    const tf = new Map<string, number>();
    tokens.forEach((t) => tf.set(t, (tf.get(t) || 0) + 1));

    let score = 0;
    for (const qt of queryTokens) {
      const freq = tf.get(qt) || 0;
      if (freq > 0) {
        const idf = Math.log(1 + N / (1 + (df.get(qt) || 1)));
        score += (1 + Math.log(freq)) * idf;
      }
      // Prefix partial match for morphological variants
      if (freq === 0 && qt.length >= 4) {
        for (const [ct, cfreq] of tf.entries()) {
          if (ct.startsWith(qt) || qt.startsWith(ct)) {
            score += 0.35 * Math.min(3, cfreq);
            break;
          }
        }
      }
    }
    return { chunk, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, topK).filter((s) => s.score > 0);
  if (top.length < 3) {
    const fallbackStep = Math.max(1, Math.floor(chunks.length / topK));
    const result: DocumentChunk[] = [...top.map((t) => t.chunk)];
    for (let i = 0; i < chunks.length && result.length < topK; i += fallbackStep) {
      if (!result.some((r) => r.index === chunks[i].index)) {
        result.push(chunks[i]);
      }
    }
    return result.sort((a, b) => a.index - b.index);
  }
  return top.map((t) => t.chunk).sort((a, b) => a.index - b.index);
}
