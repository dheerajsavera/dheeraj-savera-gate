import React, { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, X } from 'lucide-react';

interface CameraCaptureModalProps {
  onCapture: (compressedDataUrl: string) => void;
  onClose: () => void;
}

/**
 * In-app live camera preview for Guards (fast 1-tap visitor snapshot).
 * Automatically compresses to 360px JPEG (~15–35 KB) so free Firestore stays $0 forever.
 */
export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({ onCapture, onClose }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const startCamera = async () => {
      try {
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 640 }, height: { ideal: 640 } },
          audio: false
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setError(null);
      } catch {
        if (active) {
          setError('Camera permission unavailable. Use the regular upload button instead.');
        }
      }
    };

    if (typeof navigator.mediaDevices?.getUserMedia === 'function') {
      startCamera();
    } else {
      setError('Live camera preview is not supported in this browser.');
    }

    return () => {
      active = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [facing]);

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const maxDim = 360;
    const ratio = Math.min(maxDim / video.videoWidth, maxDim / video.videoHeight);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * ratio);
    canvas.height = Math.round(video.videoHeight * ratio);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const compressed = canvas.toDataURL('image/jpeg', 0.55);
    if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    onCapture(compressed);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm animate-slide-up overflow-hidden rounded-3xl bg-slate-900 text-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <span className="flex items-center gap-2 text-sm font-bold">
            <Camera className="h-4 w-4 text-brand-400" />
            Snap Visitor Photo
          </span>
          <button onClick={onClose} className="rounded-full p-1.5 text-slate-400 hover:bg-white/10 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4">
          {error ? (
            <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 text-center text-xs text-amber-200">
              {error}
            </div>
          ) : (
            <div className="relative overflow-hidden rounded-2xl bg-black">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="aspect-square w-full object-cover"
              />
              <button
                type="button"
                onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))}
                className="absolute right-3 top-3 rounded-full bg-black/50 p-2 text-white backdrop-blur hover:bg-black/75"
                title="Flip camera"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>
          )}

          {!error && (
            <button
              type="button"
              onClick={handleSnap}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-extrabold text-white shadow-lg transition hover:bg-emerald-400 active:scale-95"
            >
              <Camera className="h-5 w-5" />
              Capture Photo (~25 KB)
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
