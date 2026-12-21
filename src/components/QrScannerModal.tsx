import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, X } from 'lucide-react';

interface QrScannerModalProps {
  onScan: (text: string) => void;
  onClose: () => void;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({ onScan, onClose }) => {
  const [error, setError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const containerId = 'gateflow-qr-reader';

  useEffect(() => {
    let mounted = true;
    const html5QrCode = new Html5Qrcode(containerId);
    scannerRef.current = html5QrCode;

    html5QrCode
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          if (!mounted) return;
          html5QrCode
            .stop()
            .catch(() => {})
            .finally(() => onScan(decodedText));
        },
        () => {}
      )
      .catch(() => {
        if (mounted) {
          setError('Camera unavailable or permission denied. Use the 6-digit passcode keypad instead.');
        }
      });

    return () => {
      mounted = false;
      if (scannerRef.current?.isScanning) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, [onScan]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm animate-slide-up overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <Camera className="h-5 w-5 text-brand-700" />
            Scan Visitor QR Pass
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5">
          {error ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-center text-sm text-amber-800">
              {error}
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl bg-slate-900">
              <div id={containerId} className="w-full" />
            </div>
          )}
          <p className="mt-3 text-center text-xs text-slate-500">
            Point camera at the resident’s GateFlow QR pass to check in instantly.
          </p>
        </div>
      </div>
    </div>
  );
};
