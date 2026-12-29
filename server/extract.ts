import path from 'node:path';
import AdmZip from 'adm-zip';
import mammoth from 'mammoth';
import { extractImageWithGemini, extractPdfWithGemini, hasGeminiKey } from './ai.ts';
import { isPrivateOrLocalUrl } from './security.ts';
import type { ImportedFile } from './types.ts';

const CODE_EXTENSIONS = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
  '.html', '.css', '.json', '.md', '.txt', '.py',
  '.cs', '.cpp', '.h', '.yml', '.yaml', '.sql', '.sh',
]);

export async function extractUploadedFile(params: {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
}): Promise<{
  kind: ImportedFile['kind'];
  extractedText: string;
  summary: string;
  entries?: string[];
  codeFilesToImport?: Array<{ path: string; content: string }>;
}> {
  const ext = path.extname(params.originalname).toLowerCase();

  // ZIP archive
  if (ext === '.zip' || params.mimetype.includes('zip')) {
    const zip = new AdmZip(params.buffer);
    const zipEntries = zip.getEntries();
    const entryNames: string[] = [];
    const codeFiles: Array<{ path: string; content: string }> = [];
    const textSnippets: string[] = [];

    for (const entry of zipEntries) {
      if (entry.isDirectory) continue;
      const rawName = entry.entryName.replace(/\\/g, '/').replace(/^\/+/, '');
      if (
        !rawName ||
        rawName.includes('\0') ||
        /^[a-zA-Z]:/.test(rawName) ||
        rawName.split('/').some((seg) => seg === '..')
      ) {
        continue;
      }
      if (rawName.includes('node_modules/') || rawName.includes('.git/')) continue;
      entryNames.push(rawName);

      const entryExt = path.extname(rawName).toLowerCase();
      if (CODE_EXTENSIONS.has(entryExt) && entry.header.size < 250_000) {
        try {
          const data = entry.getData();
          if (data.length > 250_000) continue;
          const content = data.toString('utf8');
          codeFiles.push({ path: rawName, content });
          if (textSnippets.length < 8) {
            textSnippets.push(`--- ${rawName} ---\n${content.slice(0, 1200)}`);
          }
        } catch {
          // Ignore binary/invalid UTF-8
        }
      }
    }

    return {
      kind: 'zip',
      entries: entryNames.slice(0, 200),
      extractedText: textSnippets.join('\n\n') || `Arquivo ZIP com ${entryNames.length} ficheiros.`,
      summary: `Arquivo ZIP analisado: ${entryNames.length} ficheiros detetados, ${codeFiles.length} ficheiros de código legíveis importáveis.`,
      codeFilesToImport: codeFiles.slice(0, 40),
    };
  }

  // DOCX document
  if (
    ext === '.docx' ||
    params.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const result = await mammoth.extractRawText({ buffer: params.buffer });
    const text = result.value.trim();
    return {
      kind: 'docx',
      extractedText: text.slice(0, 50_000),
      summary: `Documento DOCX extraído (${text.length} caracteres).`,
    };
  }

  // PDF document
  if (ext === '.pdf' || params.mimetype === 'application/pdf') {
    if (hasGeminiKey() && params.buffer.length <= 15 * 1024 * 1024) {
      try {
        const extracted = await extractPdfWithGemini(
          params.buffer.toString('base64'),
          params.originalname,
        );
        return {
          kind: 'pdf',
          extractedText: extracted,
          summary: `PDF analisado com Gemini AI (${params.originalname}).`,
        };
      } catch (err) {
        const fallbackText = extractAsciiTextFromPdfBuffer(params.buffer);
        return {
          kind: 'pdf',
          extractedText:
            fallbackText ||
            `Erro na análise IA do PDF (${err instanceof Error ? err.message : 'erro desconhecido'}).`,
          summary: `PDF recebido (${Math.round(params.buffer.length / 1024)} KB) com extração básica.`,
        };
      }
    }
    const basicText = extractAsciiTextFromPdfBuffer(params.buffer);
    return {
      kind: 'pdf',
      extractedText:
        basicText ||
        `PDF carregado (${Math.round(params.buffer.length / 1024)} KB). Ative a chave Gemini para leitura semântica completa.`,
      summary: `PDF recebido (${Math.round(params.buffer.length / 1024)} KB).`,
    };
  }

  // Images
  if (params.mimetype.startsWith('image/') || ['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
    const mime = params.mimetype || 'image/png';
    if (hasGeminiKey() && params.buffer.length <= 10 * 1024 * 1024) {
      try {
        const visionText = await extractImageWithGemini(
          params.buffer.toString('base64'),
          mime,
          params.originalname,
        );
        return {
          kind: 'image',
          extractedText: visionText,
          summary: `Imagem analisada com visão Gemini AI (${params.originalname}).`,
        };
      } catch (err) {
        return {
          kind: 'image',
          extractedText: `Imagem armazenada. Nota da análise: ${err instanceof Error ? err.message : 'erro'}.`,
          summary: `Imagem carregada (${Math.round(params.buffer.length / 1024)} KB).`,
        };
      }
    }
    return {
      kind: 'image',
      extractedText: `Imagem ${params.originalname} (${Math.round(params.buffer.length / 1024)} KB) guardada no projeto.`,
      summary: `Imagem carregada (${Math.round(params.buffer.length / 1024)} KB).`,
    };
  }

  // Plain text / code
  const text = params.buffer.toString('utf8');
  const isCode = CODE_EXTENSIONS.has(ext) && !['.txt', '.md'].includes(ext);
  return {
    kind: isCode ? 'code' : 'text',
    extractedText: text.slice(0, 60_000),
    summary: `${isCode ? 'Código' : 'Texto'} importado (${text.split('\n').length} linhas).`,
    codeFilesToImport: isCode ? [{ path: params.originalname, content: text }] : undefined,
  };
}

function extractAsciiTextFromPdfBuffer(buf: Buffer): string {
  const raw = buf.toString('latin1');
  const matches = raw.match(/\(([^()]{3,120})\)/g);
  if (!matches) return '';
  return matches
    .map((m) => m.slice(1, -1).replace(/\\[nrt]/g, ' '))
    .filter((s) => /[a-zA-ZÀ-ÿ0-9]{2,}/.test(s))
    .slice(0, 250)
    .join(' ')
    .slice(0, 8000);
}

export async function extractFromPublicUrl(rawUrl: string): Promise<{
  title: string;
  extractedText: string;
  summary: string;
}> {
  if (isPrivateOrLocalUrl(rawUrl)) {
    throw new Error('URL bloqueada pelo RAVO SHIELD (endereços privados ou locais não são permitidos).');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(rawUrl, {
      signal: controller.signal,
      headers: { 'User-Agent': 'RAVO-STUDIO-Importer/4.0' },
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status} ao aceder ao URL.`);
    }
    const html = await resp.text();
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : rawUrl;
    const stripped = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 15000);

    return {
      title,
      extractedText: stripped,
      summary: `Link importado: ${title} (${stripped.length} caracteres extraídos).`,
    };
  } finally {
    clearTimeout(timer);
  }
}
