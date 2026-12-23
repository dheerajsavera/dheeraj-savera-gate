import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BellRing, CheckCircle2, PhoneCall, ShieldCheck, Volume2, XCircle } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { startContinuousRing, stopContinuousRing, unlockAudio } from '../lib/utils';
import { haptic } from '../lib/haptics';
import { showLocalBrowserNotification } from '../lib/firebase';
import { APP_CONFIG } from '../config/app';

/**
 * Full-screen incoming-call style Gate Approval takeover.
 * Rings NON-STOP (looping chime + vibration + repeating OS notification)
 * until the resident taps ALLOW IN or DENY ENTRY.
 */
export const IncomingCallOverlay: React.FC = () => {
  const { state, updateVisitorStatus, triggerSilentDuress } = useAppStore();
  const user = state.currentUser;
  const [elapsedSec, setElapsedSec] = useState(0);
  const [soundReady, setSoundReady] = useState(true);
  const holdTimerRef = useRef<number | null>(null);
  const duressFiredRef = useRef(false);

  const pendingVisitors = useMemo(() => {
    if (!user || user.role !== 'resident') return [];
    const flat = user.flatNumber || 'A-402';
    return state.visitors.filter((v) => v.flatNumber === flat && v.status === 'pending');
  }, [state.visitors, user]);

  const current = pendingVisitors[0] || null;

  // Non-stop ringing + vibration + repeating background notification
  useEffect(() => {
    if (!current) {
      stopContinuousRing();
      setElapsedSec(0);
      return;
    }

    if (state.settings.soundAlertsEnabled) {
      startContinuousRing('gate', APP_CONFIG.ringIntervalMs);
    }

    // Live waiting timer
    const tick = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - current.createdAt) / 1000));
    }, 1000);
    setElapsedSec(Math.max(0, Math.floor((Date.now() - current.createdAt) / 1000)));

    // Repeat OS/browser push notification while still pending
    const repeatNotif = window.setInterval(() => {
      showLocalBrowserNotification(
        `WAITING AT GATE • ${current.flatNumber}`,
        `${current.name}${current.company ? ` (${current.company})` : ''} — Tap to Approve or Deny`
      );
    }, APP_CONFIG.bgReminderIntervalMs);

    return () => {
      stopContinuousRing();
      window.clearInterval(tick);
      window.clearInterval(repeatNotif);
    };
  }, [current?.id, current?.createdAt, state.settings.soundAlertsEnabled]);

  // Unlock browser audio on any click if blocked initially
  useEffect(() => {
    if (!current) return;
    const handleUnlock = () => {
      unlockAudio();
      setSoundReady(true);
    };
    window.addEventListener('pointerdown', handleUnlock, { once: true });
    return () => window.removeEventListener('pointerdown', handleUnlock);
  }, [current?.id]);

  if (!current) return null;

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const secs = String(elapsedSec % 60).padStart(2, '0');

  const handleDecision = (status: 'approved' | 'denied') => {
    stopContinuousRing();
    haptic(status === 'approved' ? 'success' : 'error');
    updateVisitorStatus(current.id, status);
  };

  // Hidden Silent Duress: long-press ALLOW IN for 1.5s -> looks normal to an intruder,
  // approves entry & secretly dispatches Guard + Admin!
  const startAllowHold = () => {
    duressFiredRef.current = false;
    holdTimerRef.current = window.setTimeout(() => {
      duressFiredRef.current = true;
      triggerSilentDuress(current.name);
      stopContinuousRing();
      updateVisitorStatus(current.id, 'approved');
    }, 1500);
  };

  const endAllowHold = () => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex flex-col justify-between bg-gradient-to-b from-slate-950 via-brand-950 to-slate-950 px-6 py-10 text-white"
      role="alertdialog"
      aria-live="assertive"
      aria-label="Incoming gate visitor approval"
    >
      {/* Top Status */}
      <div className="safe-top flex flex-col items-center text-center">
        <div className="inline-flex items-center gap-2 rounded-full bg-amber-500/20 px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300 ring-1 ring-amber-400/40">
          <BellRing className="h-4 w-4 animate-bounce" />
          Ringing Continuously • Flat {current.flatNumber}
        </div>
        <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-brand-200/80">
          <ShieldCheck className="h-3.5 w-3.5" />
          {state.settings.societyName} • Main Gate Intercom
        </p>
        {pendingVisitors.length > 1 && (
          <p className="mt-1 rounded-full bg-white/10 px-3 py-0.5 text-[11px] font-bold text-white">
            Visitor 1 of {pendingVisitors.length} waiting
          </p>
        )}
      </div>

      {/* Visitor Photo / Avatar Center */}
      <div className="flex flex-col items-center text-center">
        <div className="relative mb-6">
          <div className="absolute -inset-4 animate-ping rounded-full bg-brand-400/20" />
          <div className="absolute -inset-2 animate-pulse rounded-full bg-amber-400/25" />
          {current.photoDataUrl ? (
            <img
              src={current.photoDataUrl}
              alt={current.name}
              className="relative h-36 w-36 rounded-full border-4 border-white/90 object-cover shadow-2xl"
            />
          ) : (
            <div className="relative flex h-36 w-36 items-center justify-center rounded-full border-4 border-white/80 bg-gradient-to-br from-brand-500 to-emerald-700 text-4xl font-black text-white shadow-2xl">
              {current.name.slice(0, 2).toUpperCase()}
            </div>
          )}
        </div>

        <h2 className="text-3xl font-extrabold tracking-tight">{current.name}</h2>
        <p className="mt-1.5 text-base font-semibold text-brand-200">
          {current.company ? `${current.company} • ` : ''}
          <span className="capitalize">{current.type}</span>
        </p>

        <div className="mt-3 flex flex-wrap justify-center gap-2 text-xs font-medium text-slate-300">
          {current.vehicleNumber && (
            <span className="rounded-full bg-white/10 px-3 py-1 font-mono">{current.vehicleNumber}</span>
          )}
          {current.note && <span className="rounded-full bg-white/10 px-3 py-1">{current.note}</span>}
          <span className="rounded-full bg-white/10 px-3 py-1 font-mono">
            Waiting {mins}:{secs}
          </span>
        </div>

        {!soundReady && (
          <button
            onClick={() => {
              unlockAudio();
              startContinuousRing('gate', APP_CONFIG.ringIntervalMs);
              setSoundReady(true);
            }}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-1.5 text-xs font-bold text-white"
          >
            <Volume2 className="h-4 w-4" /> Tap to Enable Ring Sound
          </button>
        )}
      </div>

      {/* Bottom Giant Answer Controls */}
      <div className="safe-bottom mx-auto w-full max-w-sm">
        <p className="mb-4 text-center text-xs font-medium text-slate-300">
          Alert will keep ringing until you respond
        </p>
        <div className="grid grid-cols-2 gap-4">
          <button
            onClick={() => handleDecision('denied')}
            className="flex flex-col items-center justify-center gap-2 rounded-3xl bg-rose-600 py-5 text-sm font-extrabold text-white shadow-xl shadow-rose-900/50 transition hover:bg-rose-500 active:scale-95"
          >
            <XCircle className="h-9 w-9" />
            DENY ENTRY
          </button>
          <button
            onPointerDown={startAllowHold}
            onPointerUp={endAllowHold}
            onPointerLeave={endAllowHold}
            onPointerCancel={endAllowHold}
            onClick={() => {
              if (duressFiredRef.current) {
                duressFiredRef.current = false;
                return;
              }
              handleDecision('approved');
            }}
            className="animate-pulse-green flex flex-col items-center justify-center gap-2 rounded-3xl bg-emerald-500 py-5 text-sm font-extrabold text-white shadow-xl shadow-emerald-900/50 transition hover:bg-emerald-400 active:scale-95"
          >
            <CheckCircle2 className="h-9 w-9" />
            ALLOW IN
          </button>
        </div>

        <a
          href={`tel:${APP_CONFIG.securityDeskPhone}`}
          className="mt-5 flex items-center justify-center gap-2 text-xs font-semibold text-brand-200 hover:text-white"
        >
          <PhoneCall className="h-3.5 w-3.5" />
          Call Security Desk ({APP_CONFIG.securityDeskPhone})
        </a>
      </div>
    </div>
  );
};
