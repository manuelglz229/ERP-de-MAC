import JsBarcode from 'jsbarcode';
import { getCurrentLanguage } from '../i18n/I18nContext';

export interface Gs1CountryPrefixOption {
  prefix: string;
  country: string;
  countryEn?: string;
  rangeLabel: string;
  rangeLabelEn?: string;
  aliases?: string[];
}

export const GS1_COUNTRY_PREFIXES: Gs1CountryPrefixOption[] = [
  { prefix: '840', country: 'España', countryEn: 'Spain', rangeLabel: '84 (GS1 España)', rangeLabelEn: '84 (GS1 Spain)', aliases: ['Spain'] },
  { prefix: '560', country: 'Portugal', countryEn: 'Portugal', rangeLabel: '560 (GS1 Portugal)' },
  { prefix: '300', country: 'Francia', countryEn: 'France', rangeLabel: '30–37 (GS1 Francia)', rangeLabelEn: '30–37 (GS1 France)', aliases: ['France'] },
  { prefix: '800', country: 'Italia', countryEn: 'Italy', rangeLabel: '80–83 (GS1 Italia)', rangeLabelEn: '80–83 (GS1 Italy)', aliases: ['Italy'] },
  { prefix: '400', country: 'Alemania', countryEn: 'Germany', rangeLabel: '40–44 (GS1 Alemania)', rangeLabelEn: '40–44 (GS1 Germany)', aliases: ['Germany'] },
  { prefix: '500', country: 'Reino Unido', countryEn: 'United Kingdom', rangeLabel: '50 (GS1 Reino Unido)', rangeLabelEn: '50 (GS1 United Kingdom)', aliases: ['United Kingdom', 'UK'] },
  { prefix: '540', country: 'Bélgica', countryEn: 'Belgium', rangeLabel: '54 (GS1 Bélgica / Lux.)', rangeLabelEn: '54 (GS1 Belgium / Lux.)', aliases: ['Bélgica', 'Luxemburgo', 'Belgium', 'Luxembourg'] },
  { prefix: '870', country: 'Países Bajos', countryEn: 'Netherlands', rangeLabel: '87 (GS1 Países Bajos)', rangeLabelEn: '87 (GS1 Netherlands)', aliases: ['Netherlands'] },
  { prefix: '760', country: 'Suiza', countryEn: 'Switzerland', rangeLabel: '76 (GS1 Suiza)', rangeLabelEn: '76 (GS1 Switzerland)', aliases: ['Switzerland'] },
  { prefix: '900', country: 'Austria', countryEn: 'Austria', rangeLabel: '90–91 (GS1 Austria)' },
  { prefix: '570', country: 'Dinamarca', countryEn: 'Denmark', rangeLabel: '57 (GS1 Dinamarca)', rangeLabelEn: '57 (GS1 Denmark)', aliases: ['Denmark'] },
  { prefix: '730', country: 'Suecia', countryEn: 'Sweden', rangeLabel: '73 (GS1 Suecia)', rangeLabelEn: '73 (GS1 Sweden)', aliases: ['Sweden'] },
  { prefix: '700', country: 'Noruega', countryEn: 'Norway', rangeLabel: '70 (GS1 Noruega)', rangeLabelEn: '70 (GS1 Norway)', aliases: ['Norway'] },
  { prefix: '640', country: 'Finlandia', countryEn: 'Finland', rangeLabel: '64 (GS1 Finlandia)', rangeLabelEn: '64 (GS1 Finland)', aliases: ['Finland'] },
  { prefix: '590', country: 'Polonia', countryEn: 'Poland', rangeLabel: '590 (GS1 Polonia)', rangeLabelEn: '590 (GS1 Poland)', aliases: ['Poland'] },
  { prefix: '539', country: 'Irlanda', countryEn: 'Ireland', rangeLabel: '539 (GS1 Irlanda)', rangeLabelEn: '539 (GS1 Ireland)', aliases: ['Ireland'] },
  {
    prefix: '000',
    country: 'Estados Unidos / Canadá',
    countryEn: 'United States / Canada',
    rangeLabel: '00–13 (GS1 Norteamérica)',
    rangeLabelEn: '00–13 (GS1 North America)',
    aliases: ['Estados Unidos', 'Canadá', 'EE. UU.', 'USA', 'United States', 'Canada'],
  },
  { prefix: '750', country: 'México', countryEn: 'Mexico', rangeLabel: '750 (GS1 México)', rangeLabelEn: '750 (GS1 Mexico)', aliases: ['Mexico'] },
  { prefix: '789', country: 'Brasil', countryEn: 'Brazil', rangeLabel: '789–790 (GS1 Brasil)', rangeLabelEn: '789–790 (GS1 Brazil)', aliases: ['Brazil'] },
  { prefix: '690', country: 'China', countryEn: 'China', rangeLabel: '690–699 (GS1 China)' },
  { prefix: '450', country: 'Japón', countryEn: 'Japan', rangeLabel: '45 / 49 (GS1 Japón)', rangeLabelEn: '45 / 49 (GS1 Japan)', aliases: ['Japan'] },
  { prefix: '880', country: 'Corea del Sur', countryEn: 'South Korea', rangeLabel: '880 (GS1 Corea del Sur)', rangeLabelEn: '880 (GS1 South Korea)', aliases: ['South Korea'] },
  { prefix: '890', country: 'India', countryEn: 'India', rangeLabel: '890 (GS1 India)' },
  { prefix: '868', country: 'Turquía', countryEn: 'Turkey', rangeLabel: '868–869 (GS1 Turquía)', rangeLabelEn: '868–869 (GS1 Turkey)', aliases: ['Turkey'] },
];

function normalizeText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Resolves the 3-digit GS1 country prefix matching a country name (defaults to '840' for España).
 */
export function resolveGs1PrefixForCountry(country?: string): string {
  if (!country?.trim()) return '840';
  const target = normalizeText(country);
  const hit = GS1_COUNTRY_PREFIXES.find(
    (entry) =>
      normalizeText(entry.country) === target ||
      (entry.aliases || []).some((alias) => normalizeText(alias) === target)
  );
  return hit ? hit.prefix : '840';
}

/**
 * Computes a deterministic 4-digit GS1 company code ('1000'-'9999') for a brand,
 * manufacturer, or workspace, or normalizes a user-provided numeric company code.
 */
export function deriveGs1CompanyCode(seed?: string): string {
  const raw = (seed || '').trim();
  if (!raw) return '1001';
  const pureDigits = raw.replace(/\D/g, '');
  if (/^\d{4,}$/.test(raw)) {
    return pureDigits.slice(0, 4);
  }
  let hash = 2166136261;
  const normalized = raw.toUpperCase();
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const codeNum = 1000 + (Math.abs(hash) % 9000);
  return String(codeNum).padStart(4, '0');
}

/**
 * Computes the EAN-13 (GTIN-13) check digit from the first 12 digits using GS1 Modulo 10.
 */
export function computeEan13CheckDigit(first12: string): string {
  const digits = first12.replace(/\D/g, '').slice(0, 12);
  if (digits.length !== 12) return '';
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const n = Number(digits[i]);
    sum += i % 2 === 0 ? n : n * 3;
  }
  const check = (10 - (sum % 10)) % 10;
  return String(check);
}

/**
 * Validates whether a string is a structurally valid EAN-13 (GTIN-13) code with valid Modulo 10 check digit.
 */
export function validateEan13(code: string): { valid: boolean; reason?: string; gs1Country?: string } {
  const isEn = getCurrentLanguage() === 'en';
  const clean = code.trim();
  if (!/^\d{13}$/.test(clean)) {
    return {
      valid: false,
      reason: isEn
        ? 'EAN-13 code must contain exactly 13 numeric digits.'
        : 'El código EAN-13 debe tener exactamente 13 dígitos numéricos.',
    };
  }
  const expectedCheck = computeEan13CheckDigit(clean.slice(0, 12));
  if (clean[12] !== expectedCheck) {
    return {
      valid: false,
      reason: isEn
        ? `Invalid check digit (expected ${expectedCheck}, received ${clean[12]}).`
        : `Dígito de control inválido (esperado ${expectedCheck}, recibido ${clean[12]}).`,
    };
  }
  const p2 = clean.slice(0, 2);
  const p3 = clean.slice(0, 3);
  const matchedEntry = GS1_COUNTRY_PREFIXES.find((c) => c.prefix === p3);
  const matchedCountry = matchedEntry
    ? (isEn ? matchedEntry.countryEn || matchedEntry.country : matchedEntry.country)
    : (p2 === '84' ? (isEn ? 'Spain' : 'España') : undefined);
  return { valid: true, gs1Country: matchedCountry };
}

/**
 * Generates a standard 13-digit EAN-13 (GTIN-13) following the 4 official GS1 blocks:
 * - 3 digits: Prefijo GS1 (país/región, ej. '840' para España -> empieza por 84)
 * - 4 digits: Código de empresa (marca, fabricante o empresa)
 * - 5 digits: Código de producto (2 dígitos categoría + 3 dígitos orden de referencia/variante)
 * - 1 digit : Dígito de control (Módulo 10)
 */
export function generateStructuredEan13(options: {
  gs1Prefix?: string;
  companyCode?: string;
  companySeed?: string;
  categoryNum?: number;
  sequenceOrder: number;
}): {
  code: string;
  parts: {
    gs1Prefix: string;
    companyCode: string;
    productCode: string;
    categoryPart: string;
    sequencePart: string;
    checkDigit: string;
  };
} {
  const rawPrefix = (options.gs1Prefix || '840').replace(/\D/g, '').slice(0, 3);
  const gs1Prefix = rawPrefix.length === 3 ? rawPrefix : '840';

  const explicitCompanyDigits = (options.companyCode || '').replace(/\D/g, '').slice(0, 4);
  const companyCode =
    explicitCompanyDigits.length > 0
      ? explicitCompanyDigits.padStart(4, '0')
      : deriveGs1CompanyCode(options.companySeed);

  const categoryPart = String(Math.max(0, Math.min(99, Math.floor(options.categoryNum || 0)))).padStart(2, '0');
  const seqNorm = ((Math.max(1, Math.floor(options.sequenceOrder)) - 1) % 999) + 1;
  const sequencePart = String(seqNorm).padStart(3, '0');
  const productCode = `${categoryPart}${sequencePart}`;

  const first12 = `${gs1Prefix}${companyCode}${productCode}`;
  const checkDigit = computeEan13CheckDigit(first12);
  const code = `${first12}${checkDigit}`;

  return {
    code,
    parts: {
      gs1Prefix,
      companyCode,
      productCode,
      categoryPart,
      sequencePart,
      checkDigit,
    },
  };
}

/**
 * Generates a structured SKU from workspace pattern tokens:
 * Supported tokens: {PREFIX}, {CAT}, {SUBCAT}, {FAM}, {LINE}, {BRAND}, {SEQ}, {RAND}
 */
export function generateStructuredSku(options: {
  pattern?: string;
  prefix?: string;
  categoryCode?: string;
  subcategoryCode?: string;
  familyCode?: string;
  lineCode?: string;
  brandName?: string;
  sequence?: number;
}): string {
  const cleanToken = (val: string | undefined, fallback: string, maxLen: number) =>
    (val || fallback).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, maxLen) || fallback;

  const pattern = (options.pattern || '{PREFIX}-{CAT}-{SEQ}').trim();
  const prefix = cleanToken(options.prefix, 'CLB', 6);
  const catRaw = options.categoryCode || options.subcategoryCode || options.familyCode || options.lineCode;
  const cat = cleanToken(catRaw, 'GEN', 4);
  const subcat = cleanToken(options.subcategoryCode, cat, 4);
  const fam = cleanToken(options.familyCode, subcat, 4);
  const line = cleanToken(options.lineCode, fam, 4);
  const brand = cleanToken(options.brandName, 'BRD', 3);
  const seq = String(options.sequence ?? Math.floor(100 + Math.random() * 900)).padStart(4, '0');
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();

  let result = pattern
    .replace('{PREFIX}', prefix)
    .replace('{CAT}', cat)
    .replace('{SUBCAT}', subcat)
    .replace('{FAM}', fam)
    .replace('{LINE}', line)
    .replace('{BRAND}', brand)
    .replace('{SEQ}', seq)
    .replace('{RAND}', rand);

  // Append family or line suffix automatically when the default pattern omits them and the user selected deeper classification
  if (pattern === '{PREFIX}-{CAT}-{SEQ}') {
    const extraSegments = [
      options.familyCode ? cleanToken(options.familyCode, '', 3) : '',
      options.lineCode ? cleanToken(options.lineCode, '', 3) : '',
    ].filter(Boolean);
    if (extraSegments.length > 0) {
      result = `${prefix}-${cat}-${extraSegments.join('-')}-${seq}`;
    }
  }

  return result;
}

export function generateInternalRef(index: number): string {
  const year = new Date().getFullYear().toString().slice(-2);
  return `REF-${year}-${String(index).padStart(4, '0')}`;
}

const TAXONOMY_CODE_STOPWORDS = new Set([
  'DE',
  'DEL',
  'LA',
  'LAS',
  'EL',
  'LOS',
  'Y',
  'E',
  'EN',
  'CON',
  'PARA',
  'POR',
  'THE',
  'AND',
  'OF',
  'FOR',
  'WITH',
  'IN',
]);

/**
 * Generates an uppercase 3-4 char SKU taxonomy code from a category/level name,
 * avoiding collisions with already existing sibling/catalog codes when provided.
 */
export function suggestTaxonomyCode(name: string, existingCodes: string[] = []): string {
  const normalized = name
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ');

  const allWords = normalized.split(/\s+/).filter(Boolean);
  if (allWords.length === 0) return '';

  const meaningful = allWords.filter((w) => !TAXONOMY_CODE_STOPWORDS.has(w));
  const words = meaningful.length > 0 ? meaningful : allWords;

  let base = '';
  if (words.length === 1) {
    base = words[0].slice(0, 3);
  } else if (words.length === 2) {
    base = `${words[0].slice(0, 2)}${words[1].slice(0, 1)}`;
    if (base.length < 3) base = `${words[0]}${words[1]}`.slice(0, 3);
  } else {
    base = words.map((w) => w[0]).join('').slice(0, 3);
  }

  if (base.length < 2) {
    base = words.join('').slice(0, 3);
  }

  const taken = new Set(
    existingCodes.map((c) => c.trim().toUpperCase()).filter(Boolean)
  );
  if (!taken.has(base)) return base;

  const joined = words.join('');
  if (joined.length > 3) {
    const fourChar = joined.slice(0, 4);
    if (!taken.has(fourChar)) return fourChar;
  }

  for (let i = 2; i <= 99; i += 1) {
    const candidate = `${base.slice(0, 3)}${i}`;
    if (!taken.has(candidate)) return candidate;
  }
  return base;
}

export function renderBarcodeToSvgElement(svgEl: SVGSVGElement, value: string): boolean {
  if (!value.trim()) return false;
  try {
    const isValidEan = /^\d{13}$/.test(value) && validateEan13(value).valid;
    JsBarcode(svgEl, value, {
      format: isValidEan ? 'EAN13' : 'CODE128',
      lineColor: '#0f172a',
      background: '#ffffff',
      width: 2,
      height: 54,
      displayValue: true,
      fontSize: 13,
      font: 'JetBrains Mono, monospace',
      margin: 8,
    });
    return true;
  } catch {
    return false;
  }
}

export function downloadSvgAsPng(svgEl: SVGSVGElement, filename: string): void {
  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(svgEl);
  const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = img.width * 2 || 480;
    canvas.height = img.height * 2 || 180;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = filename;
      a.click();
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}
