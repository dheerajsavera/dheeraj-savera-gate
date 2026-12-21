import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Download,
  Shield,
  ShieldCheck,
  Smartphone,
  UserCheck
} from 'lucide-react';
import { APP_CONFIG, buildFlatNumber, getAllTowerFloors, getUnitsForFloor } from '../config/app';
import { useAppStore } from '../store/useAppStore';
import { isFirebaseConfigured } from '../lib/firebase';
import { unlockAudio } from '../lib/utils';
import { InstallModal } from './InstallPrompt';

export const AuthScreen: React.FC = () => {
  const { loginAsRole, registerResident, state } = useAppStore();
  const [mode, setMode] = useState<'roles' | 'register'>('roles');
  const [showInstall, setShowInstall] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [tower, setTower] = useState<string>('A');
  const [floor, setFloor] = useState<number>(1);
  const [unit, setUnit] = useState<number>(1);

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    unlockAudio();
    const formatted = buildFlatNumber(tower, floor, unit);
    registerResident({
      name,
      email: email || `${name.toLowerCase().replace(/\s+/g, '.')}@dheerajsavera.local`,
      phone: phone || '+91 98200 00000',
      tower,
      flatNumber: formatted
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-teal-50/40 to-slate-100">
      <div className="mx-auto flex min-h-screen max-w-5xl flex-col items-center justify-center px-4 py-10">
        {/* Top Brand Header */}
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-700 to-brand-500 shadow-lg shadow-brand-700/25">
            <ShieldCheck className="h-9 w-9 text-white" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            {APP_CONFIG.appName}
          </h1>
          <p className="mt-1.5 text-sm font-medium text-slate-600">
            {state.settings.societyName} • Towers A–E ({APP_CONFIG.floorsPerTower} Floors)
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-brand-800 shadow-sm ring-1 ring-slate-200">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              Android APK + iPhone Web App
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200">
              <Smartphone className="h-3.5 w-3.5 text-brand-700" />
              {isFirebaseConfigured ? 'Firebase Cloud Sync' : 'Live Local Sync (Free)'}
            </span>
          </div>
        </div>

        {/* Main Card */}
        <div className="w-full max-w-3xl overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-card">
          {mode === 'roles' ? (
            <div className="p-6 sm:p-8">
              <div className="mb-6 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">Choose a Portal to Enter</h2>
                  <p className="text-sm text-slate-500">
                    Tip: Open <strong>Resident</strong> in one tab &amp; <strong>Guard</strong> in another to test real-time gate alerts!
                  </p>
                </div>
                <button
                  onClick={() => setShowInstall(true)}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-semibold text-brand-800 transition hover:bg-brand-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  Install on Phone
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <button
                  onClick={() => {
                    unlockAudio();
                    loginAsRole('resident');
                  }}
                  className="group flex flex-col rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-brand-50/30 p-5 text-left transition hover:-translate-y-0.5 hover:border-brand-400 hover:shadow-md"
                >
                  <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-100 text-brand-700 transition group-hover:bg-brand-700 group-hover:text-white">
                    <UserCheck className="h-6 w-6" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">Resident App</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Priya Sharma • Flat A-402. Gate approvals, guest QR passes, daily help, UPI dues &amp; notices.
                  </p>
                  <div className="mt-auto flex items-center gap-1 pt-4 text-xs font-bold text-brand-700">
                    Enter as Resident <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-1" />
                  </div>
                </button>

                <button
                  onClick={() => {
                    unlockAudio();
                    loginAsRole('guard');
                  }}
                  className="group flex flex-col rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 p-5 text-left transition hover:-translate-y-0.5 hover:border-slate-500 hover:shadow-md"
                >
                  <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900 text-white transition group-hover:bg-brand-700">
                    <Shield className="h-6 w-6" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">Security Guard</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Ramesh Kumar • Main Gate #1. QR scan, passcode keypad, visitor check-in &amp; staff log.
                  </p>
                  <div className="mt-auto flex items-center gap-1 pt-4 text-xs font-bold text-slate-800">
                    Enter as Guard <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-1" />
                  </div>
                </button>

                <button
                  onClick={() => {
                    unlockAudio();
                    loginAsRole('admin');
                  }}
                  className="group flex flex-col rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-sky-50/40 p-5 text-left transition hover:-translate-y-0.5 hover:border-sky-400 hover:shadow-md"
                >
                  <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-sky-100 text-sky-700 transition group-hover:bg-sky-700 group-hover:text-white">
                    <Building2 className="h-6 w-6" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">Admin Panel</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Vikram Mehta • Secretary. Notices, polls, complaints, flat directory &amp; UPI bill verification.
                  </p>
                  <div className="mt-auto flex items-center gap-1 pt-4 text-xs font-bold text-sky-700">
                    Enter as Admin <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-1" />
                  </div>
                </button>
              </div>

              <div className="mt-6 flex flex-col items-center justify-between gap-3 border-t border-slate-100 pt-5 sm:flex-row">
                <p className="text-xs text-slate-500">
                  Zero SMS fees • Zero payment gateway fees • Free Firebase Spark &amp; Capacitor Android ready
                </p>
                <button
                  onClick={() => setMode('register')}
                  className="text-xs font-bold text-brand-700 hover:underline"
                >
                  + Register New Resident Flat
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleRegister} className="p-6 sm:p-8">
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">Register Resident Account</h2>
                  <p className="text-xs text-slate-500">Email login — no paid SMS OTP needed.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setMode('roles')}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                >
                  ← Back
                </button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Full Name *</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Ananya Iyer"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Phone Number</label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98450 12345"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Email (Free Login)</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ananya@example.com"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Tower</label>
                    <select
                      value={tower}
                      onChange={(e) => setTower(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-2 py-2.5 text-sm outline-none focus:border-brand-600"
                    >
                      {APP_CONFIG.towers.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Floor</label>
                    <select
                      value={floor}
                      onChange={(e) => setFloor(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-200 bg-white px-2 py-2.5 text-sm outline-none focus:border-brand-600"
                    >
                      {getAllTowerFloors().map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Flat</label>
                    <select
                      value={unit}
                      onChange={(e) => setUnit(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-200 bg-white px-2 py-2.5 text-sm outline-none focus:border-brand-600"
                    >
                      {getUnitsForFloor(tower, state.settings.towerFlatsPerFloor).map((u) => (
                        <option key={u} value={u}>
                          {floor}{String(u).padStart(2, '0')}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
              <button
                type="submit"
                className="mt-6 w-full rounded-xl bg-brand-700 px-4 py-3 text-sm font-bold text-white transition hover:bg-brand-800"
              >
                Create Account &amp; Enter App
              </button>
            </form>
          )}
        </div>
      </div>

      {showInstall && <InstallModal onClose={() => setShowInstall(false)} />}
    </div>
  );
};
