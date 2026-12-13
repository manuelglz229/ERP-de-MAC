export interface ImageUploadOptions {
  maxDimension?: number;
  maxDataUrlLength?: number;
  preserveTransparency?: boolean;
}

const SUPPORTED_IMAGE_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/svg+xml',
];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('No se pudo leer el archivo seleccionado.'));
      }
    };
    reader.onerror = () => reject(new Error('Error al leer el archivo de imagen.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('El archivo no es una imagen válida.'));
    img.src = src;
  });
}

/**
 * Compresses and resizes a user-selected image file into a compact Data URL
 * guaranteed to fit inside Firestore document limits.
 */
export async function compressImageFileToDataUrl(
  file: File,
  options: ImageUploadOptions = {}
): Promise<string> {
  const maxDimension = options.maxDimension ?? 960;
  const maxDataUrlLength = options.maxDataUrlLength ?? 160000;
  const preserveTransparency = options.preserveTransparency ?? false;

  const isImage =
    file.type.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|svg)$/i.test(file.name);
  if (!isImage) {
    throw new Error('Formato no compatible. Selecciona una imagen JPG, PNG, WebP o SVG.');
  }
  if (file.type && !SUPPORTED_IMAGE_TYPES.includes(file.type) && !file.type.startsWith('image/')) {
    throw new Error('Tipo de imagen no compatible.');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('La imagen original supera 15 MB. Selecciona una fotografía más ligera.');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);

  const img = await loadImageElement(rawDataUrl);
  const srcWidth = img.naturalWidth || img.width || 800;
  const srcHeight = img.naturalHeight || img.height || 800;

  let scale = Math.min(1, maxDimension / Math.max(srcWidth, srcHeight));
  let quality = 0.82;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo procesar la imagen de forma segura en este navegador.');
  }

  const mimeForLossless =
    (preserveTransparency || isSvg) &&
    (file.type === 'image/png' || file.type === 'image/webp' || isSvg);

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const targetW = Math.max(1, Math.round(srcWidth * scale));
    const targetH = Math.max(1, Math.round(srcHeight * scale));
    canvas.width = targetW;
    canvas.height = targetH;

    ctx.clearRect(0, 0, targetW, targetH);
    if (!mimeForLossless) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Prefer WebP for transparent logos when supported, otherwise JPEG
    let candidate = '';
    if (mimeForLossless) {
      candidate = canvas.toDataURL('image/webp', quality);
      if (!candidate.startsWith('data:image/webp')) {
        candidate = canvas.toDataURL('image/png');
      }
      if (candidate.length > maxDataUrlLength) {
        candidate = canvas.toDataURL('image/jpeg', quality);
      }
    } else {
      candidate = canvas.toDataURL('image/jpeg', quality);
    }

    if (candidate.length <= maxDataUrlLength) {
      return candidate;
    }

    quality = Math.max(0.45, quality - 0.1);
    scale = scale * 0.78;
  }

  throw new Error('No fue posible comprimir la imagen por debajo del límite permitido. Prueba con otra foto.');
}

export async function readAttachmentFileToDataUrl(file: File, maxBytes = 420000): Promise<string> {
  if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/i.test(file.name)) {
    return compressImageFileToDataUrl(file, { maxDimension: 960, maxDataUrlLength: 160000 });
  }
  const allowedMimes = new Set([
    'application/pdf',
    'text/plain',
    'text/csv',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ]);
  if (!allowedMimes.has(file.type) && !/\.(pdf|txt|csv|xlsx?|docx?)$/i.test(file.name)) {
    throw new Error('Formato no permitido por seguridad. Usa PDF, CSV, TXT, Word, Excel o imagen.');
  }
  if (file.size > maxBytes) {
    throw new Error('El archivo supera 420 KB. Súbelo al módulo Documentación o usa un enlace.');
  }
  return readFileAsDataUrl(file);
}
