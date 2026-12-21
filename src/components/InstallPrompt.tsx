import React, { useEffect, useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const InstallModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches;

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-4 backdrop-blur-sm sm:items-center">
      <div className="w-full max-w-md animate-slide-up rounded-3xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-700 text-white">
              <Smartphone className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">Install GateFlow</h3>
              <p className="text-xs text-slate-500">$0 lifetime — no App Store fees</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        {isStandalone ? (
          <div className="mt-5 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-800">
            GateFlow is already installed on your home screen!
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {/* iPhone PWA Instructions */}
            <div
              className={`rounded-2xl border p-4 ${
                isIOS ? 'border-brand-300 bg-brand-50' : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900">iPhone (iOS Web App / PWA)</span>
                {isIOS && (
                  <span className="rounded-full bg-brand-700 px-2 py-0.5 text-[10px] font-semibold text-white">
                    Your Device
                  </span>
                )}
              </div>
              <ol className="mt-2 space-y-1.5 text-xs text-slate-600">
                <li className="flex items-center gap-1.5">
                  1. Open this link in <strong>Safari</strong>
                </li>
                <li className="flex items-center gap-1.5">
                  2. Tap <Share className="inline h-3.5 w-3.5 text-brand-700" /> <strong>Share</strong> at the bottom
                </li>
                <li>
                  3. Tap <strong>“Add to Home Screen”</strong> → <strong>Add</strong>
                </li>
                <li>4. Open from Home Screen to enable free Web Push alerts (iOS 16.4+)</li>
              </ol>
            </div>

            {/* Android Instructions */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900">Android (PWA or Native APK)</span>
              </div>
              <p className="mt-1.5 text-xs text-slate-600">
                Install immediately as a Web App below, or install the standalone <strong>GateFlow.apk</strong> built
                via Capacitor (free sideload, native FCM push & ringtone).
              </p>
              {deferredPrompt && (
                <button
                  onClick={handleInstall}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-800"
                >
                  <Download className="h-4 w-4" />
                  Install Web App Now
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
