const SAFE_EXTERNAL_PROTOCOLS = new Set(['http:', 'https:']);

const SAFE_RASTER_DATA_URL_RE =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=\s]+$/i;

const SAFE_DOWNLOAD_DATA_URL_RE =
  /^data:(image\/(png|jpeg|jpg|webp|gif)|application\/pdf|text\/plain|text\/csv|application\/vnd\.ms-excel|application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document);base64,[a-zA-Z0-9+/=\s]+$/i;

const VALID_SLUG_RE = /^[a-zA-Z0-9_-]{1,120}$/;

export function isValidCatalogSlug(slug: string | null | undefined): slug is string {
  return typeof slug === 'string' && VALID_SLUG_RE.test(slug.trim());
}

/**
 * Allows only safe http(s) URLs for external anchor links, blocking javascript:, data:, vbscript:, etc.
 */
export function sanitizeExternalHref(rawUrl?: string | null): string | undefined {
  if (!rawUrl) return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;

  const lowerNormalized = trimmed.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
  if (
    lowerNormalized.startsWith('javascript:') ||
    lowerNormalized.startsWith('vbscript:') ||
    lowerNormalized.startsWith('data:') ||
    lowerNormalized.startsWith('file:')
  ) {
    return undefined;
  }

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (!SAFE_EXTERNAL_PROTOCOLS.has(parsed.protocol)) return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

/**
 * Allows safe image sources: local app assets (/src/assets/images/...), http(s) URLs,
 * or raster image Data URLs (explicitly blocking SVG/HTML data URLs).
 */
export function sanitizeMediaSrc(rawUrl?: string | null): string | undefined {
  if (!rawUrl) return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;

  if (trimmed.startsWith('/src/assets/images/') && !trimmed.includes('..') && !trimmed.includes('\\')) {
    return trimmed;
  }

  if (SAFE_RASTER_DATA_URL_RE.test(trimmed)) {
    return trimmed;
  }

  const lowerNormalized = trimmed.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
  if (
    lowerNormalized.startsWith('javascript:') ||
    lowerNormalized.startsWith('vbscript:') ||
    lowerNormalized.startsWith('data:')
  ) {
    return undefined;
  }

  try {
    const parsed = new URL(trimmed);
    if (!SAFE_EXTERNAL_PROTOCOLS.has(parsed.protocol)) return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

/**
 * Allows safe download targets (http(s) or strictly allowlisted raster/document MIME base64 data URLs).
 */
export function sanitizeDownloadHref(rawUrl?: string | null): string | undefined {
  if (!rawUrl) return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;

  if (SAFE_DOWNLOAD_DATA_URL_RE.test(trimmed)) {
    return trimmed;
  }

  const lowerNormalized = trimmed.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
  if (
    lowerNormalized.startsWith('javascript:') ||
    lowerNormalized.startsWith('vbscript:') ||
    lowerNormalized.startsWith('data:')
  ) {
    return undefined;
  }

  try {
    const parsed = new URL(trimmed);
    if (!SAFE_EXTERNAL_PROTOCOLS.has(parsed.protocol)) return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

const FORBIDDEN_IMPORT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Strips prototype-pollution keys from parsed spreadsheet rows.
 */
export function sanitizeImportedRow(row: Record<string, unknown>): Record<string, unknown> {
  const safe: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const [k, v] of Object.entries(row)) {
    const cleanKey = String(k).trim();
    if (!cleanKey || FORBIDDEN_IMPORT_KEYS.has(cleanKey)) continue;
    safe[cleanKey] = v;
  }
  return { ...safe };
}
