import { jsPDF } from 'jspdf';
import type { PublicCatalog, PublicCatalogProductSnapshot } from '../types/catalog';
import { computePriceWithVat, slugify } from './formatters';
import { sanitizeMediaSrc } from './urlSecurity';

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function hexToRgb(hex?: string, fallback: Rgb = { r: 15, g: 23, b: 42 }): Rgb {
  if (!hex) return fallback;
  const clean = hex.trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

/**
 * Normalizes text for jsPDF's built-in Latin-1/WinAnsi fonts so accents render cleanly
 * without garbled glyphs for Unicode dashes, bullets, or currency signs.
 */
function pdfText(input?: string | null): string {
  if (!input) return '';
  return String(input)
    .replace(/\u20AC/g, 'EUR')
    .replace(/\u00A3/g, 'GBP')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u00B7|\u2022/g, '|')
    .replace(/\u00D7/g, 'x')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function formatPdfMoney(amount: number, currency = 'EUR', lang: 'es' | 'en' = 'es'): string {
  const val = Number.isFinite(amount) ? Number(amount) : 0;
  const formatted = val.toLocaleString(lang === 'en' ? 'en-GB' : 'es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${formatted} ${(currency || 'EUR').toUpperCase()}`;
}

async function loadImageAsJpegDataUrl(rawUrl?: string): Promise<{ dataUrl: string; width: number; height: number } | null> {
  const safe = sanitizeMediaSrc(rawUrl);
  if (!safe) return null;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, 3500);

    img.onload = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      try {
        const w = img.naturalWidth || img.width || 400;
        const h = img.naturalHeight || img.height || 300;
        const maxSide = 640;
        const scale = Math.min(1, maxSide / Math.max(w, h));
        const cw = Math.max(1, Math.round(w * scale));
        const ch = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, cw, ch);
        ctx.drawImage(img, 0, 0, cw, ch);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        resolve({ dataUrl, width: cw, height: ch });
      } catch {
        resolve(null);
      }
    };

    img.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(null);
    };

    img.src = safe;
  });
}

function getEffectiveItemDisplayPrice(
  basePrice: number,
  vatRate = 21,
  discountPct = 0,
  includeVat = false
): number {
  const discounted = basePrice * (1 - (discountPct || 0) / 100);
  return includeVat ? computePriceWithVat(basePrice, vatRate, discountPct) : discounted;
}

export async function exportCatalogToPdf(
  catalog: PublicCatalog,
  lang: 'es' | 'en' = 'es'
): Promise<void> {
  const t = (es: string, en: string) => (lang === 'en' ? en : es);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const footerReserved = 14;

  const primary = hexToRgb(catalog.branding?.primaryColor, { r: 15, g: 23, b: 42 });
  const accent = hexToRgb(catalog.branding?.accentColor, { r: 29, g: 78, b: 216 });
  const visible = catalog.visibleFields;

  // Preload logo, cover image, and product thumbnails in parallel
  const uniqueUrls = new Set<string>();
  if (catalog.branding?.logoUrl) uniqueUrls.add(catalog.branding.logoUrl);
  if (catalog.coverImageUrl) uniqueUrls.add(catalog.coverImageUrl);
  if (visible.photo) {
    catalog.items.forEach((it) => {
      if (it.mainImageUrl) uniqueUrls.add(it.mainImageUrl);
    });
  }

  const imageMap = new Map<string, { dataUrl: string; width: number; height: number }>();
  await Promise.all(
    Array.from(uniqueUrls).map(async (url) => {
      const loaded = await loadImageAsJpegDataUrl(url);
      if (loaded) imageMap.set(url, loaded);
    })
  );

  let y = 14;

  const drawContinuationHeader = () => {
    doc.setFillColor(primary.r, primary.g, primary.b);
    doc.rect(0, 0, pageWidth, 2.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(pdfText(catalog.name), marginX, 9);
    if (catalog.clientName) {
      doc.text(
        pdfText(`${t('Cliente', 'Client')}: ${catalog.clientName}`),
        pageWidth - marginX,
        9,
        { align: 'right' }
      );
    }
    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, 11.5, pageWidth - marginX, 11.5);
    y = 17;
  };

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - footerReserved) {
      doc.addPage();
      drawContinuationHeader();
    }
  };

  // --- COVER / HEADER BANNER ---
  doc.setFillColor(primary.r, primary.g, primary.b);
  doc.rect(0, 0, pageWidth, 34, 'F');

  const logoLoaded = catalog.branding?.logoUrl ? imageMap.get(catalog.branding.logoUrl) : undefined;
  let titleLeft = marginX;
  if (logoLoaded) {
    const maxLogoH = 18;
    const ratio = logoLoaded.width / Math.max(1, logoLoaded.height);
    const drawW = Math.min(26, maxLogoH * ratio);
    const drawH = drawW / Math.max(0.2, ratio);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(marginX, 8, drawW + 3, drawH + 3, 1.5, 1.5, 'F');
    doc.addImage(logoLoaded.dataUrl, 'JPEG', marginX + 1.5, 9.5, drawW, drawH);
    titleLeft = marginX + drawW + 7;
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  const coverTitle = pdfText(catalog.coverTitle || catalog.name);
  doc.text(coverTitle.slice(0, 68), titleLeft, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(226, 232, 240);
  const subParts = [
    catalog.coverSubtitle ? pdfText(catalog.coverSubtitle) : '',
    pdfText(new Date().toLocaleDateString(lang === 'en' ? 'en-GB' : 'es-ES')),
  ].filter(Boolean);
  doc.text(subParts.join(' | ').slice(0, 105), titleLeft, 23);

  if (catalog.branding?.bannerText) {
    doc.setFontSize(8);
    doc.setTextColor(203, 213, 225);
    doc.text(pdfText(catalog.branding.bannerText).slice(0, 105), titleLeft, 29);
  }

  y = 40;

  // Client Account & Applied Tariff Banner (if personalized or tariff-assigned)
  if (catalog.clientName || catalog.tariffName) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(marginX, y, contentWidth, 14, 2, 2, 'FD');

    doc.setFillColor(accent.r, accent.g, accent.b);
    doc.rect(marginX, y, 2, 14, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    const accountHeading = catalog.clientName
      ? `${t('Cuenta de cliente', 'Client account')}: ${pdfText(catalog.clientName)}${catalog.clientCode ? ` (${pdfText(catalog.clientCode)})` : ''}`
      : t('Condiciones comerciales del catálogo', 'Catalog pricing terms');
    doc.text(accountHeading, marginX + 5, y + 5.6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    const rateInfo = [
      catalog.tariffName ? `${t('Tarifa aplicada', 'Applied rate list')}: ${pdfText(catalog.tariffName)}` : '',
      visible.includeVat ? t('Precios con IVA incluido', 'Prices include VAT') : t('Precios base sin IVA', 'Base prices excl. VAT'),
    ]
      .filter(Boolean)
      .join(' | ');
    doc.text(rateInfo, marginX + 5, y + 10.8);
    y += 19;
  }

  // Optional cover hero strip + presentation
  const coverLoaded = catalog.coverImageUrl ? imageMap.get(catalog.coverImageUrl) : undefined;
  if (coverLoaded) {
    const imgH = 38;
    doc.addImage(coverLoaded.dataUrl, 'JPEG', marginX, y, contentWidth, imgH);
    y += imgH + 5;
  }

  if (catalog.companyPresentation) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    const presLines = doc.splitTextToSize(pdfText(catalog.companyPresentation), contentWidth);
    ensureSpace(presLines.length * 4.5 + 4);
    doc.text(presLines, marginX, y);
    y += presLines.length * 4.5 + 5;
  }

  // --- SECTIONS & ITEMS ---
  const itemMap = new Map(catalog.items.map((it) => [it.id, it]));
  const sections = (catalog.sections || [])
    .map((sec) => ({
      ...sec,
      products: sec.productIds
        .map((pid) => itemMap.get(pid))
        .filter((p): p is PublicCatalogProductSnapshot => Boolean(p)),
    }))
    .filter((sec) => sec.products.length > 0);

  sections.forEach((sec, secIdx) => {
    ensureSpace(24);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(primary.r, primary.g, primary.b);
    doc.text(`${String(secIdx + 1).padStart(2, '0')}. ${pdfText(sec.title)}`, marginX, y);
    y += 4.5;

    if (sec.subtitle) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(pdfText(sec.subtitle), marginX, y);
      y += 4;
    }

    doc.setDrawColor(accent.r, accent.g, accent.b);
    doc.setLineWidth(0.5);
    doc.line(marginX, y, marginX + 26, y);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(marginX + 26, y, pageWidth - marginX, y);
    y += 5;

    sec.products.forEach((item) => {
      const hasVariants = visible.variants && Boolean(item.variants && item.variants.length > 0);
      const specParts = visible.specs
        ? [
            item.material || '',
            item.dimensions || '',
            ...(item.specifications || []).slice(0, 3).map((s) => `${s.key}: ${s.value}`),
          ].filter(Boolean)
        : [];
      const descText = visible.description && item.shortDescription ? pdfText(item.shortDescription) : '';
      const infoWidth = visible.photo ? contentWidth - 64 : contentWidth - 36;
      const descLines = descText ? doc.splitTextToSize(descText, infoWidth).slice(0, 2) : [];
      const specLine = specParts.length > 0 ? pdfText(specParts.join(' | ')).slice(0, 95) : '';

      const variantLineText = hasVariants
        ? (item.variants || [])
            .slice(0, 3)
            .map((v) => {
              const label = Object.values(v.attributes).join('/');
              const vFinal = getEffectiveItemDisplayPrice(
                v.price,
                item.vatRate,
                item.discountPct,
                visible.includeVat
              );
              return `${pdfText(label)}: ${formatPdfMoney(vFinal, item.currency, lang)}`;
            })
            .join(' | ')
        : '';
      const variantLines = variantLineText ? doc.splitTextToSize(variantLineText, infoWidth).slice(0, 2) : [];

      const rowHeight = Math.max(
        visible.photo ? 26 : 18,
        14 + descLines.length * 4 + (specLine ? 4 : 0) + variantLines.length * 3.8 + 4
      );

      ensureSpace(rowHeight + 3);

      // Card container
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(marginX, y, contentWidth, rowHeight, 1.5, 1.5, 'FD');

      let textX = marginX + 4;
      if (visible.photo) {
        const thumbBoxX = marginX + 3;
        const thumbBoxY = y + 3;
        const thumbW = 24;
        const thumbH = 19;
        const loadedThumb = item.mainImageUrl ? imageMap.get(item.mainImageUrl) : undefined;
        if (loadedThumb) {
          doc.addImage(loadedThumb.dataUrl, 'JPEG', thumbBoxX, thumbBoxY, thumbW, thumbH);
        } else {
          doc.setFillColor(241, 245, 249);
          doc.roundedRect(thumbBoxX, thumbBoxY, thumbW, thumbH, 1, 1, 'F');
        }
        textX = marginX + 31;
      }

      let curY = y + 5.5;
      // Top metadata line (Brand · SKU · Ref · Availability)
      const metaBits = [
        visible.brand && item.brandName ? pdfText(item.brandName) : '',
        visible.sku && item.sku ? `SKU: ${pdfText(item.sku)}` : '',
        visible.internalRef && item.internalRef ? `Ref: ${pdfText(item.internalRef)}` : '',
        visible.ean13 && item.ean13 ? `EAN: ${pdfText(item.ean13)}` : '',
      ].filter(Boolean);

      if (metaBits.length > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.text(metaBits.join(' | ').slice(0, 75), textX, curY);
        curY += 4;
      }

      // Product Name
      if (visible.name) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(15, 23, 42);
        doc.text(pdfText(item.name).slice(0, 62), textX, curY);
        curY += 4.3;
      }

      // Description
      if (descLines.length > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(71, 85, 105);
        doc.text(descLines, textX, curY);
        curY += descLines.length * 3.8 + 0.5;
      }

      // Specs
      if (specLine) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.text(specLine, textX, curY);
        curY += 3.8;
      }

      // Variants
      if (variantLines.length > 0) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.3);
        doc.setTextColor(accent.r, accent.g, accent.b);
        doc.text(variantLines, textX, curY);
      }

      // Right column: Price & Availability
      const rightX = pageWidth - marginX - 4;
      if (visible.price) {
        const finalPrice = getEffectiveItemDisplayPrice(
          item.salePrice,
          item.vatRate,
          item.discountPct,
          visible.includeVat
        );
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text(formatPdfMoney(finalPrice, item.currency, lang), rightX, y + 7.5, { align: 'right' });

        let priceSubY = y + 11.8;
        if (visible.discount && item.discountPct && item.discountPct > 0) {
          const origPrice = getEffectiveItemDisplayPrice(
            item.salePrice,
            item.vatRate,
            0,
            visible.includeVat
          );
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.5);
          doc.setTextColor(148, 163, 184);
          doc.text(
            `${formatPdfMoney(origPrice, item.currency, lang)} (-${item.discountPct}%)`,
            rightX,
            priceSubY,
            { align: 'right' }
          );
          priceSubY += 3.8;
        }

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        const unitAndVat = [
          visible.salesUnit ? pdfText(item.salesUnit || t('Ud.', 'Unit')) : '',
          visible.includeVat ? t('IVA incl.', 'VAT incl.') : t('Sin IVA', 'Excl. VAT'),
        ]
          .filter(Boolean)
          .join(' | ');
        doc.text(unitAndVat, rightX, priceSubY, { align: 'right' });

        if (visible.availability) {
          const availLabel =
            item.status === 'active'
              ? t('Disponible', 'Available')
              : item.status === 'discontinued'
                ? t('Descatalogado', 'Discontinued')
                : t('Consultar', 'Inquire');
          doc.setTextColor(
            item.status === 'active' ? 4 : 180,
            item.status === 'active' ? 120 : 83,
            item.status === 'active' ? 87 : 9
          );
          doc.text(availLabel, rightX, priceSubY + 4, { align: 'right' });
        }
      }

      y += rowHeight + 3;
    });

    y += 4;
  });

  // --- COMMERCIAL TERMS & CONTACT BLOCK ---
  if (catalog.contactInfo || catalog.commercialTerms) {
    const contactText = pdfText(catalog.contactInfo || '');
    const termsText = pdfText(catalog.commercialTerms || '');
    const colW = (contentWidth - 8) / 2;
    const contactLines = contactText ? doc.splitTextToSize(contactText, colW) : [];
    const termsLines = termsText ? doc.splitTextToSize(termsText, colW) : [];
    const blockH = Math.max(18, Math.max(contactLines.length, termsLines.length) * 4 + 12);

    ensureSpace(blockH + 4);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(marginX, y, contentWidth, blockH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(t('Contacto comercial', 'Sales contact'), marginX + 4, y + 6);
    doc.text(t('Condiciones comerciales', 'Commercial terms'), marginX + 4 + colW + 4, y + 6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    if (contactLines.length > 0) doc.text(contactLines, marginX + 4, y + 10.5);
    if (termsLines.length > 0) doc.text(termsLines, marginX + 4 + colW + 4, y + 10.5);
  }

  // Page numbers on all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, pageHeight - 10, pageWidth - marginX, pageHeight - 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      pdfText(`${catalog.name}${catalog.clientName ? ` | ${catalog.clientName}` : ''}`),
      marginX,
      pageHeight - 5.5
    );
    doc.text(
      `${t('Página', 'Page')} ${p} / ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 5.5,
      { align: 'right' }
    );
  }

  const baseName = slugify(catalog.slug || catalog.name) || 'catalogo';
  doc.save(`${baseName}.pdf`);
}
