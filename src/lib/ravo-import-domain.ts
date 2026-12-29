export type ImportFileType = 'json' | 'text' | 'pdf' | 'docx' | 'zip' | 'image';

export interface ImportLimitSpec {
  type: ImportFileType;
  label: string;
  maxMb: number;
  maxBytes: number;
  maxEntries?: number;
  extensions: string[];
}

const MB = 1024 * 1024;

// Server upload middleware currently caps requests at 50 MB for runtime safety.
export const SERVER_UPLOAD_MAX_BYTES = 50 * MB;

export const IMPORT_LIMITS: Record<ImportFileType, ImportLimitSpec> = {
  json: {
    type: 'json',
    label: 'JSON',
    maxMb: 10,
    maxBytes: 10 * MB,
    extensions: ['.json'],
  },
  text: {
    type: 'text',
    label: 'TXT / MD / Código',
    maxMb: 0.1,
    maxBytes: 100 * 1024,
    extensions: ['.txt', '.md', '.js', '.ts', '.tsx', '.jsx', '.py', '.html', '.css', '.csv', '.yml', '.yaml'],
  },
  pdf: {
    type: 'pdf',
    label: 'PDF',
    maxMb: 50,
    maxBytes: 50 * MB,
    extensions: ['.pdf'],
  },
  docx: {
    type: 'docx',
    label: 'DOCX',
    maxMb: 30,
    maxBytes: 30 * MB,
    extensions: ['.docx'],
  },
  zip: {
    type: 'zip',
    label: 'ZIP',
    maxMb: 100,
    maxBytes: 100 * MB,
    maxEntries: 500,
    extensions: ['.zip'],
  },
  image: {
    type: 'image',
    label: 'Imagem',
    maxMb: 10,
    maxBytes: 10 * MB,
    extensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif'],
  },
};

export function inferImportType(filename: string, mimeType = ''): ImportFileType {
  const lower = filename.toLowerCase();
  const mime = mimeType.toLowerCase();

  if (lower.endsWith('.pdf') || mime.includes('pdf')) return 'pdf';
  if (lower.endsWith('.docx') || mime.includes('wordprocessingml')) return 'docx';
  if (lower.endsWith('.zip') || mime.includes('zip')) return 'zip';
  if (lower.endsWith('.json') || mime.includes('json')) return 'json';
  if (/\.(png|jpe?g|webp|gif|svg)$/i.test(lower) || mime.startsWith('image/')) return 'image';
  return 'text';
}

export interface ImportValidationResult {
  allowed: boolean;
  type: ImportFileType;
  maxBytes: number;
  maxEntries?: number;
  error?: string;
  warning?: string;
}

export function validateImportFile(
  type: ImportFileType,
  sizeBytes: number,
  entryCount?: number,
): ImportValidationResult {
  const spec = IMPORT_LIMITS[type];
  if (typeof sizeBytes !== 'number' || !Number.isFinite(sizeBytes) || sizeBytes < 0) {
    return {
      allowed: false,
      type,
      maxBytes: spec.maxBytes,
      maxEntries: spec.maxEntries,
      error: 'Tamanho de ficheiro inválido.',
    };
  }

  if (sizeBytes === 0) {
    return {
      allowed: false,
      type,
      maxBytes: spec.maxBytes,
      maxEntries: spec.maxEntries,
      error: 'O ficheiro está vazio (0 bytes).',
    };
  }

  if (sizeBytes > spec.maxBytes) {
    const maxLabel = spec.maxMb < 1 ? `${Math.round(spec.maxBytes / 1024)} KB` : `${spec.maxMb} MB`;
    return {
      allowed: false,
      type,
      maxBytes: spec.maxBytes,
      maxEntries: spec.maxEntries,
      error: `Ficheiro ${spec.label} excede o limite de ${maxLabel} (recebido ${(sizeBytes / MB).toFixed(2)} MB).`,
    };
  }

  if (spec.maxEntries !== undefined && entryCount !== undefined && entryCount > spec.maxEntries) {
    return {
      allowed: false,
      type,
      maxBytes: spec.maxBytes,
      maxEntries: spec.maxEntries,
      error: `Arquivo ZIP contém ${entryCount} entradas, acima do limite de ${spec.maxEntries} entradas.`,
    };
  }

  const warning =
    sizeBytes > SERVER_UPLOAD_MAX_BYTES
      ? `Nota: o limite de especificação para ${spec.label} é ${spec.maxMb} MB, mas este servidor aceita uploads até 50 MB por pedido.`
      : undefined;

  return {
    allowed: true,
    type,
    maxBytes: spec.maxBytes,
    maxEntries: spec.maxEntries,
    warning,
  };
}
