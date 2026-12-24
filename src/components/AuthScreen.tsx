import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Download,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Palette,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserCheck
} from 'lucide-react';
import { APP_CONFIG, buildFlatNumber, getAllTowerFloors, getUnitsForFloor } from '../config/app';
import { useAppStore } from '../store/useAppStore';
import {
  createEmailPasswordAccount,
  isFirebaseConfigured,
  loginWithEmailPassword,
  loginWithGoogle,
  resendVerificationEmail,
  resetUserPassword
} from '../lib/firebase';
import { unlockAudio } from '../lib/utils';
import { InstallModal } from './InstallPrompt';
import { ThemeModal } from './ThemeModal';

export const AuthScreen: React.FC = () => {
  const {
    loginAsRole,
    logout,
    authLoading,
    emailUnverified,
    unauthorizedEmail,
    occupiedFlats,
    checkVerificationNow,
    submitAccessRequest,
    state,
    showToast
  } = useAppStore();
  const [showInstall, setShowInstall] = useState(false);
  const [showTheme, setShowTheme] = useState(false);
  const [authTab, setAuthTab] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Access request form (for verified users not yet added by Admin)
  const [reqTower, setReqTower] = useState<string>('A');
  const [reqFloor, setReqFloor] = useState<number>(1);
  const [reqUnit, setReqUnit] = useState<number>(1);
  const [reqName, setReqName] = useState('');
  const [reqPhone, setReqPhone] = useState('');
  const [reqOcc, setReqOcc] = useState<'Owner' | 'Rented'>('Owner');

  const handleGoogleLogin = async () => {
    unlockAudio();
    setErr(null);
    setBusy(true);
    try {
      await loginWithGoogle();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Google Sign-In failed.';
      setErr(msg.replace('Firebase: ', ''));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    unlockAudio();
    if (!email.trim() || !password) return;
    setErr(null);
    setBusy(true);
    try {
      if (authTab === 'signin') {
        await loginWithEmailPassword(email, password);
      } else {
        await createEmailPasswordAccount(email, password);
        showToast('Account created! Checking society registration…', 'info');
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Authentication failed.';
      setErr(msg.replace('Firebase: ', ''));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email.trim()) {
      setErr('Enter your email above first, then click Forgot Password.');
      return;
    }
    try {
      await resetUserPassword(email);
      showToast('Password reset link sent to your email!', 'success');
    } catch {
      setErr('Could not send reset email. Check the address.');
    }
  };

  // Loading state while verifying Firebase session
  if (authLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F4F6F8]">
        <Loader2 className="h-8 w-8 animate-spin text-brand-700" />
        <p className="mt-3 text-xs font-semibold text-slate-500">Checking Dheeraj Savera access…</p>
      </div>
    );
  }

  // Unverified email/password signup -> strictly blocked until user clicks verification link in inbox!
  if (emailUnverified) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 to-amber-50/40 p-4">
        <div className="w-full max-w-md rounded-3xl border border-amber-200 bg-white p-7 text-center shadow-card">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <Mail className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-extrabold text-slate-900">Verify Your Email First</h2>
          <p className="mt-2 text-sm text-slate-600">
            We sent a free verification link to <strong className="text-slate-900">{emailUnverified}</strong>.
          </p>
          <p className="mt-3 rounded-2xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
            Click the link in your inbox (check Spam too) to prove you own this email. This prevents anyone else from
            claiming your flat.
          </p>
          <div className="mt-5 space-y-2.5">
            <button
              onClick={checkVerificationNow}
              className="w-full rounded-2xl bg-brand-700 px-4 py-3 text-sm font-bold text-white hover:bg-brand-800"
            >
              I Verified My Email — Continue
            </button>
            <button
              onClick={async () => {
                try {
                  await resendVerificationEmail();
                  showToast('Verification link re-sent!', 'success');
                } catch {
                  showToast('Wait a minute before resending', 'info');
                }
              }}
              className="w-full rounded-2xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Resend Verification Email
            </button>
            <button
              onClick={logout}
              className="w-full rounded-2xl px-4 py-2 text-xs font-semibold text-rose-600 hover:underline"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Signed in with verified email NOT added by Society Admin yet -> ONLY allow selecting unregistered flats!
  if (unauthorizedEmail) {
    const existingReq = state.accessRequests.find(
      (r) => r.email.toLowerCase() === unauthorizedEmail.toLowerCase() && r.status === 'pending'
    );
    const chosenFlat = buildFlatNumber(reqTower, reqFloor, reqUnit);
    const occupiedSet = new Set(occupiedFlats.map((f) => f.toUpperCase()));
    const isChosenTaken = occupiedSet.has(chosenFlat.toUpperCase());

    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 to-teal-50/40 p-4">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-card">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h2 className="text-center text-xl font-extrabold text-slate-900">
            {existingReq ? 'Waiting for Admin Approval' : 'Request Flat Access'}
          </h2>
          <p className="mt-1.5 text-center text-xs text-slate-600">
            Verified email: <strong className="text-slate-900">{unauthorizedEmail}</strong>
          </p>

          {existingReq ? (
            <div className="mt-4 rounded-2xl bg-emerald-50 p-4 text-center text-xs leading-relaxed text-emerald-900">
              Your request for <strong>Flat {existingReq.flatNumber}</strong> ({existingReq.name} •{' '}
              {existingReq.occupancy}) has been sent live to <strong>{state.settings.societyName} Admin</strong>. Once
              approved, this screen will unlock your flat automatically!
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!reqName.trim() || !reqPhone.trim() || isChosenTaken) return;
                submitAccessRequest({
                  flatNumber: chosenFlat,
                  tower: reqTower,
                  name: reqName.trim(),
                  email: unauthorizedEmail,
                  phone: reqPhone.trim(),
                  occupancy: reqOcc
                });
              }}
              className="mt-4 space-y-3"
            >
              <p className="rounded-xl bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-600">
                Only <strong>unregistered flats</strong> can be requested here. If your spouse/family is already
                registered on your flat, ask the Admin to add your email to their flat.
              </p>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">Tower</label>
                  <select
                    value={reqTower}
                    onChange={(e) => setReqTower(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-bold"
                  >
                    {APP_CONFIG.towers.map((t) => (
                      <option key={t} value={t}>
                        Tower {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">Floor</label>
                  <select
                    value={reqFloor}
                    onChange={(e) => setReqFloor(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-bold"
                  >
                    {getAllTowerFloors().map((f) => (
                      <option key={f} value={f}>
                        F{f}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">Flat</label>
                  <select
                    value={reqUnit}
                    onChange={(e) => setReqUnit(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-bold"
                  >
                    {getUnitsForFloor(reqTower, state.settings.towerFlatsPerFloor).map((u) => {
                      const num = buildFlatNumber(reqTower, reqFloor, u);
                      const taken = occupiedSet.has(num.toUpperCase());
                      return (
                        <option key={u} value={u} disabled={taken}>
                          {reqFloor}
                          {String(u).padStart(2, '0')}
                          {taken ? ' (Registered)' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>
              {isChosenTaken && (
                <div className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
                  Flat {chosenFlat} is already registered. Pick another unregistered flat or ask Admin to add your email.
                </div>
              )}
              <input
                required
                value={reqName}
                onChange={(e) => setReqName(e.target.value)}
                placeholder="Your Full Name *"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-600"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  value={reqPhone}
                  onChange={(e) => setReqPhone(e.target.value)}
                  placeholder="Phone Number *"
                  className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-brand-600"
                />
                <select
                  value={reqOcc}
                  onChange={(e) => setReqOcc(e.target.value as 'Owner' | 'Rented')}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold"
                >
                  <option value="Owner">Owner</option>
                  <option value="Rented">Rented (Tenant)</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={isChosenTaken}
                className="w-full rounded-2xl bg-brand-700 px-4 py-3 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-50"
              >
                {isChosenTaken ? `Flat ${chosenFlat} Already Registered` : `Send Request for Flat ${chosenFlat}`}
              </button>
            </form>
          )}

          <button
            onClick={logout}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-4 w-4" />
            Sign Out &amp; Try Another Email
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-gradient-to-br from-slate-50 via-teal-50/40 to-slate-100">
      {/* Top-right Theme Toggle button */}
      <button
        onClick={() => setShowTheme(true)}
        className="safe-top fixed right-4 top-4 z-20 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/90 px-3 py-1.5 text-xs font-bold text-slate-700 shadow-sm backdrop-blur hover:bg-slate-50"
        title="Choose Theme"
      >
        <Palette className="h-3.5 w-3.5 text-brand-700" />
        Theme
      </button>

      <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4 pb-6 pt-14">
        {/* Brand Header */}
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-700 to-brand-500 shadow-lg shadow-brand-700/25">
            <ShieldCheck className="h-9 w-9 text-white" />
          </div>
          <h1 className="text-4xl font-black tracking-tight text-slate-900 sm:text-5xl">
            {APP_CONFIG.appName}
          </h1>
          <p className="mt-1.5 text-lg font-bold tracking-wide text-brand-700">
            {state.settings.societyName}
          </p>
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-brand-800 shadow-sm ring-1 ring-slate-200">
            <Lock className="h-3 w-3 text-brand-700" />
            Private Society Access • Admin-Verified Only
          </span>
        </div>

        {/* Main Card */}
        <div className="w-full overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-6 shadow-card">
          {isFirebaseConfigured ? (
            <>
              <div className="mb-5 text-center">
                <h2 className="text-lg font-extrabold text-slate-900">Sign In to Your Flat or Gate</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Use the email registered by <strong>Dheeraj Savera Admin</strong>.
                </p>
              </div>

              {/* Google Sign-In (1-tap free login) */}
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleLogin}
                className="flex w-full items-center justify-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-800 shadow-sm transition hover:bg-slate-50 disabled:opacity-60"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M23.74 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.58a5.63 5.63 0 0 1-2.44 3.69v3.06h3.95c2.31-2.13 3.65-5.26 3.65-8.96z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.3 0 6.07-1.09 8.09-2.96l-3.95-3.06c-1.09.73-2.49 1.17-4.14 1.17-3.18 0-5.88-2.15-6.84-5.04H1.08v3.16A12 12 0 0 0 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.16 14.11a7.21 7.21 0 0 1 0-4.22V6.73H1.08a12 12 0 0 0 0 10.54l4.08-3.16z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.85c1.79 0 3.4.62 4.67 1.83l3.5-3.5C18.06 1.19 15.3 0 12 0A12 12 0 0 0 1.08 6.73l4.08 3.16c.96-2.89 3.66-5.04 6.84-5.04z"
                  />
                </svg>
                Continue with Google
              </button>

              <div className="my-4 flex items-center gap-3 text-[11px] font-semibold uppercase text-slate-400">
                <div className="h-px flex-1 bg-slate-200" />
                or email
                <div className="h-px flex-1 bg-slate-200" />
              </div>

              <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('signin');
                    setErr(null);
                  }}
                  className={`rounded-lg py-1.5 text-xs font-bold transition ${
                    authTab === 'signin' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('signup');
                    setErr(null);
                  }}
                  className={`rounded-lg py-1.5 text-xs font-bold transition ${
                    authTab === 'signup' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                  }`}
                >
                  First-Time Setup
                </button>
              </div>

              <form onSubmit={handleEmailSubmit} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Registered Email</label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="your.email@gmail.com"
                      className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  />
                </div>

                {err && (
                  <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{err}</div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-700 py-3 text-sm font-bold text-white transition hover:bg-brand-800 disabled:opacity-60"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {authTab === 'signin' ? 'Sign In' : 'Create Password for Registered Email'}
                </button>
              </form>

              {authTab === 'signin' && (
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  className="mt-3 block w-full text-center text-xs font-semibold text-brand-700 hover:underline"
                >
                  Forgot password?
                </button>
              )}

              <p className="mt-4 rounded-xl bg-slate-50 p-3 text-center text-[11px] text-slate-500">
                Your role (<strong>Resident</strong>, <strong>Guard</strong>, or <strong>Admin</strong>) is assigned
                automatically by the Society Admin.
              </p>
            </>
          ) : (
            // Local offline preview mode (only shown when Firebase keys are missing)
            <div className="space-y-3">
              <h2 className="text-center text-base font-bold text-slate-900">Local Preview Mode</h2>
              <button
                onClick={() => {
                  unlockAudio();
                  loginAsRole('resident');
                }}
                className="flex w-full items-center justify-between rounded-2xl border border-slate-200 p-4 text-left hover:border-brand-400"
              >
                <span className="flex items-center gap-3 text-sm font-bold text-slate-900">
                  <UserCheck className="h-5 w-5 text-brand-700" /> Resident Preview (A-402)
                </span>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </button>
              <button
                onClick={() => {
                  unlockAudio();
                  loginAsRole('guard');
                }}
                className="flex w-full items-center justify-between rounded-2xl border border-slate-200 p-4 text-left hover:border-slate-500"
              >
                <span className="flex items-center gap-3 text-sm font-bold text-slate-900">
                  <Shield className="h-5 w-5 text-slate-800" /> Guard Preview
                </span>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </button>
              <button
                onClick={() => {
                  unlockAudio();
                  loginAsRole('admin');
                }}
                className="flex w-full items-center justify-between rounded-2xl border border-slate-200 p-4 text-left hover:border-sky-400"
              >
                <span className="flex items-center gap-3 text-sm font-bold text-slate-900">
                  <Building2 className="h-5 w-5 text-sky-700" /> Admin Preview
                </span>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </button>
            </div>
          )}

          <button
            onClick={() => setShowInstall(true)}
            className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-brand-700" />
            Install App on iPhone or Android
          </button>
        </div>

        <p className="mt-auto pt-12 text-center text-[10px] font-medium tracking-wide text-slate-400">
          Developer: Hemant Daukar
        </p>
      </div>

      {showInstall && <InstallModal onClose={() => setShowInstall(false)} />}
      {showTheme && <ThemeModal onClose={() => setShowTheme(false)} />}
    </div>
  );
};
