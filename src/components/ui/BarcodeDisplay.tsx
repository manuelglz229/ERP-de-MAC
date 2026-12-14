import React, { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import { Camera, Download, ImagePlus, Printer, QrCode, X } from 'lucide-react';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { downloadSvgAsPng, renderBarcodeToSvgElement, validateEan13 } from '../../utils/barcode';
import { useI18n } from '../../i18n/I18nContext';

interface BarcodeDisplayProps {
  value: string;
  label?: string;
  sku?: string;
  priceLabel?: string;
  isTestBarcode?: boolean;
}

export const BarcodeDisplay: React.FC<BarcodeDisplayProps> = ({
  value,
  label,
  sku,
  priceLabel,
}) => {
  const { tr } = useI18n();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [rendered, setRendered] = useState(false);
  const [viewMode, setViewMode] = useState<'barcode' | 'qr'>('barcode');
  const [qrDataUrl, setQrDataUrl] = useState('');

  const trimmedValue = value.trim();

  useEffect(() => {
    if (svgRef.current && trimmedValue) {
      setRendered(renderBarcodeToSvgElement(svgRef.current, trimmedValue));
    } else {
      setRendered(false);
    }
  }, [trimmedValue, viewMode]);

  useEffect(() => {
    let active = true;
    if (!trimmedValue) {
      setQrDataUrl('');
      return;
    }
    void QRCode.toDataURL(trimmedValue, {
      width: 360,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [trimmedValue]);

  const eanCheck = trimmedValue && /^\d{13}$/.test(trimmedValue) ? validateEan13(trimmedValue) : null;

  if (!trimmedValue) {
    return (
      <div className="border border-dashed border-slate-300 rounded-lg p-4 text-xs text-slate-500 text-center">
        {tr(
          'Introduce o genera un código EAN-13 o SKU para visualizar el código de barras y QR.',
          'Enter or generate an EAN-13 or SKU code to preview the barcode and QR code.'
        )}
      </div>
    );
  }

  return (
    <div className="border border-slate-200 rounded-lg bg-white p-3.5 space-y-2.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {label && <p className="text-sm font-semibold text-slate-900 truncate">{label}</p>}
          <p className="text-xs text-slate-500 font-mono tabular-nums truncate">
            {sku ? `SKU: ${sku}` : ''} {priceLabel ? `· ${priceLabel}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {eanCheck?.valid && eanCheck.gs1Country && (
            <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
              GS1 {eanCheck.gs1Country}
            </span>
          )}
          <div className="inline-flex p-0.5 bg-slate-100 rounded-md border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode('barcode')}
              className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors ${
                viewMode === 'barcode'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tr('Barras', 'Barcode')}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('qr')}
              className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors ${
                viewMode === 'qr'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              QR
            </button>
          </div>
        </div>
      </div>

      {viewMode === 'barcode' ? (
        <div className="flex justify-center bg-white py-1.5 border border-slate-100 rounded">
          <svg ref={svgRef} className="max-w-full h-auto" />
        </div>
      ) : (
        <div className="flex items-center justify-center gap-4 bg-white py-2 px-3 border border-slate-100 rounded">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`${tr('Código QR', 'QR Code')} ${trimmedValue}`}
              className="w-28 h-28 rounded border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-28 h-28 flex items-center justify-center text-xs text-slate-400">
              {tr('Generando QR...', 'Generating QR...')}
            </div>
          )}
          <div className="text-left space-y-1 min-w-0">
            <p className="text-xs font-semibold text-slate-900">
              {tr('QR escaneable del producto', 'Scannable product QR')}
            </p>
            <p className="text-[11px] font-mono text-slate-600 break-all">{trimmedValue}</p>
            <p className="text-[11px] text-slate-500">
              {tr(
                'Descárgalo en el móvil para mostrarlo ante la cámara del escáner.',
                'Download it to your phone to show it to the scanner camera.'
              )}
            </p>
          </div>
        </div>
      )}

      {eanCheck && !eanCheck.valid && (
        <p className="text-xs text-rose-600">{eanCheck.reason}</p>
      )}

      {(rendered || qrDataUrl) && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {rendered && viewMode === 'barcode' && (
            <button
              type="button"
              onClick={() => {
                if (svgRef.current) {
                  downloadSvgAsPng(svgRef.current, `barcode-${trimmedValue}.png`);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              {tr('Descargar barras', 'Download barcode')}
            </button>
          )}
          {qrDataUrl && (
            <a
              href={qrDataUrl}
              download={`qr-${trimmedValue}.png`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors whitespace-nowrap"
            >
              <QrCode className="w-3.5 h-3.5" />
              {tr('Descargar QR (PNG)', 'Download QR (PNG)')}
            </a>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            {tr('Imprimir etiqueta', 'Print label')}
          </button>
        </div>
      )}
    </div>
  );
};

function createZxingMultiReader(): BrowserMultiFormatReader {
  const hints = new Map<DecodeHintType, unknown>();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.CODE_128,
    BarcodeFormat.UPC_A,
    BarcodeFormat.UPC_E,
    BarcodeFormat.CODE_39,
    BarcodeFormat.ITF,
    BarcodeFormat.QR_CODE,
  ]);
  hints.set(DecodeHintType.TRY_HARDER, true);
  return new BrowserMultiFormatReader(hints);
}

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  open,
  onClose,
  onDetected,
}) => {
  const { tr } = useI18n();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [manualCode, setManualCode] = useState('');

  useEffect(() => {
    if (!open) return;
    setStatusMsg(tr('Iniciando cámara...', 'Starting camera...'));
    let stream: MediaStream | null = null;
    let rafId = 0;
    let active = true;
    let lastFrameAt = 0;
    const zxingReader = createZxingMultiReader();

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatusMsg(
          tr(
            'Este navegador no permite acceso a cámara. Sube una imagen o escribe el código.',
            'This browser does not allow camera access. Upload an image or type the code.'
          )
        );
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const DetectorCtor = (
          window as unknown as {
            BarcodeDetector?: new (opts: { formats: string[] }) => {
              detect: (el: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
            };
          }
        ).BarcodeDetector;

        const detector = DetectorCtor
          ? new DetectorCtor({ formats: ['ean_13', 'ean_8', 'code_128', 'upc_a', 'qr_code'] })
          : null;

        setStatusMsg(
          tr(
            'Cámara activa: enfoca el código de barras EAN-13, Code 128 o código QR...',
            'Camera active: point at an EAN-13 barcode, Code 128, or QR code...'
          )
        );

        const scan = async (now: number) => {
          if (!active || !videoRef.current) return;
          const video = videoRef.current;

          if (video.readyState >= 2 && video.videoWidth > 0 && now - lastFrameAt > 95) {
            lastFrameAt = now;

            if (detector) {
              try {
                const barcodes = await detector.detect(video);
                if (barcodes.length > 0 && barcodes[0].rawValue) {
                  onDetected(barcodes[0].rawValue.trim());
                  onClose();
                  return;
                }
              } catch {
                // Continue with ZXing + jsQR
              }
            }

            try {
              const canvas = canvasRef.current || document.createElement('canvas');
              canvasRef.current = canvas;
              if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
                canvas.width = video.videoWidth;
                canvas.height = video.videoHeight;
              }
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

                try {
                  const res = zxingReader.decodeFromCanvas(canvas);
                  const text = res.getText()?.trim();
                  if (text) {
                    onDetected(text);
                    onClose();
                    return;
                  }
                } catch {
                  // Not found on this frame
                }

                const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const qr = jsQR(imgData.data, imgData.width, imgData.height, {
                  inversionAttempts: 'attemptBoth',
                });
                if (qr?.data?.trim()) {
                  onDetected(qr.data.trim());
                  onClose();
                  return;
                }
              }
            } catch {
              // Keep scanning
            }
          }

          rafId = requestAnimationFrame(scan);
        };
        rafId = requestAnimationFrame(scan);
      } catch {
        setStatusMsg(
          tr(
            'Permiso de cámara denegado o sin cámara. Sube una imagen o escribe el código.',
            'Camera permission denied or unavailable. Upload an image or type the code.'
          )
        );
      }
    }

    void start();
    return () => {
      active = false;
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [open, onClose, onDetected, tr]);

  const handleImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const url = URL.createObjectURL(file);
    try {
      const zxingReader = createZxingMultiReader();
      try {
        const res = await zxingReader.decodeFromImageUrl(url);
        const text = res.getText()?.trim();
        if (text) {
          onDetected(text);
          onClose();
          return;
        }
      } catch {
        // Fallback to jsQR canvas check
      }

      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Load error'));
        img.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const qr = jsQR(data.data, data.width, data.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (qr?.data?.trim()) {
          onDetected(qr.data.trim());
          onClose();
          return;
        }
      }
      setStatusMsg(
        tr(
          'No se detectó ningún EAN-13, Code 128 o QR legible en esa imagen.',
          'No readable EAN-13, Code 128, or QR code was detected in that image.'
        )
      );
    } catch {
      setStatusMsg(
        tr('No se pudo analizar la imagen seleccionada.', 'Could not analyze the selected image.')
      );
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-slate-700" />
            <h3 className="text-base font-semibold text-slate-900">
              {tr('Escáner EAN-13, barras y QR', 'EAN-13, barcode & QR scanner')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="aspect-video bg-slate-950 rounded-lg overflow-hidden relative flex items-center justify-center">
          <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
          <div className="pointer-events-none absolute inset-x-8 top-1/2 -translate-y-1/2 h-16 border border-white/35 rounded-lg" />
        </div>

        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-slate-600 flex-1">{statusMsg}</p>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleImageFile(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0"
          >
            <ImagePlus className="w-3.5 h-3.5" />
            {tr('Subir imagen', 'Upload image')}
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (manualCode.trim()) {
              onDetected(manualCode.trim());
              onClose();
            }
          }}
          className="flex items-center gap-2 pt-2 border-t border-slate-100"
        >
          <input
            type="text"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder={tr('O escribe SKU / EAN-13...', 'Or type SKU / EAN-13...')}
            className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 font-mono"
          />
          <button
            type="submit"
            className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
          >
            {tr('Buscar', 'Search')}
          </button>
        </form>
      </div>
    </div>
  );
};
