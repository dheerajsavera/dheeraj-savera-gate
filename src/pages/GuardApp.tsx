import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Camera,
  CheckCircle2,
  Clock,
  Delete,
  LogIn,
  LogOut,
  Palette,
  QrCode,
  Search,
  Shield,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  XCircle
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { APP_CONFIG, buildFlatNumber, getAllTowerFloors, getUnitsForFloor } from '../config/app';
import { cn, compressImageFile, formatRelativeTime, formatTime } from '../lib/utils';
import type { VisitorType } from '../types';
import { QrScannerModal } from '../components/QrScannerModal';
import { CameraCaptureModal } from '../components/CameraCaptureModal';
import { ThemeModal } from '../components/ThemeModal';

type GuardTab = 'verify' | 'entry' | 'inside' | 'help';

export const GuardApp: React.FC = () => {
  const {
    state,
    logout,
    createVisitorEntry,
    updateVisitorStatus,
    verifyPasscodeCheckIn,
    toggleDailyHelpPresence,
    updateSOSStatus,
    showToast
  } = useAppStore();

  const user = state.currentUser!;
  const [tab, setTab] = useState<GuardTab>('verify');
  const [code, setCode] = useState('');
  const [verifyMsg, setVerifyMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [showScanner, setShowScanner] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const [showTheme, setShowTheme] = useState(false);
  const [search, setSearch] = useState('');

  // Walk-in visitor form + Tower (A–E) → Floor (1–7) → Flat (01–04) quick selector
  const [selTower, setSelTower] = useState<string>('A');
  const [selFloor, setSelFloor] = useState<number>(4);
  const [selUnit, setSelUnit] = useState<number>(2);
  const vFlat = buildFlatNumber(selTower, selFloor, selUnit);

  const [vName, setVName] = useState('');
  const [vPhone, setVPhone] = useState('');
  const [vType, setVType] = useState<VisitorType>('delivery');
  const [vCompany, setVCompany] = useState('');
  const [vVehicle, setVVehicle] = useState('');
  const [vNote, setVNote] = useState('');
  const [vPhoto, setVPhoto] = useState<string | undefined>();

  const activeSOS = useMemo(
    () => state.sosAlerts.filter((s) => s.status === 'active'),
    [state.sosAlerts]
  );

  const pendingList = useMemo(
    () => state.visitors.filter((v) => v.status === 'pending'),
    [state.visitors]
  );

  const insideList = useMemo(
    () =>
      state.visitors.filter(
        (v) =>
          (v.status === 'checked_in' || v.status === 'approved') &&
          `${v.name} ${v.flatNumber} ${v.vehicleNumber || ''} ${v.company || ''}`
            .toLowerCase()
            .includes(search.toLowerCase())
      ),
    [state.visitors, search]
  );

  const recentLogs = useMemo(
    () =>
      state.visitors.filter((v) =>
        `${v.name} ${v.flatNumber} ${v.vehicleNumber || ''}`.toLowerCase().includes(search.toLowerCase())
      ),
    [state.visitors, search]
  );

  const handleDigit = (d: string) => {
    setVerifyMsg(null);
    if (code.length < 6) setCode((c) => c + d);
  };

  const handleVerify = (rawCode?: string) => {
    const target = (rawCode || code).replace(/\D/g, '').slice(0, 6);
    if (target.length !== 6) {
      setVerifyMsg({ ok: false, text: 'Enter all 6 digits of the gate passcode.' });
      return;
    }
    const res = verifyPasscodeCheckIn(target);
    setVerifyMsg({ ok: res.ok, text: res.message });
    if (res.ok) setCode('');
  };

  const handleScanSuccess = (decoded: string) => {
    setShowScanner(false);
    // Expected format: GATEFLOW:123456:A-402 or raw 6-digit code
    const digits = decoded.match(/\d{6}/)?.[0] || decoded;
    handleVerify(digits);
  };

  const handlePhotoCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      // Compress aggressively (<40 KB) so free cloud storage lasts forever
      const compressed = await compressImageFile(file, 360, 0.55);
      setVPhoto(compressed);
      showToast('Photo captured & compressed', 'success');
    } catch {
      showToast('Could not read photo', 'alert');
    }
  };

  const handleWalkInSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vName.trim()) return;
    createVisitorEntry({
      name: vName.trim(),
      phone: vPhone.trim() || '+91 90000 00000',
      type: vType,
      company: vCompany.trim() || undefined,
      purpose: `${vType.toUpperCase()} at Gate`,
      flatNumber: vFlat,
      tower: vFlat.split('-')[0] || 'A',
      vehicleNumber: vVehicle.trim().toUpperCase() || undefined,
      photoDataUrl: vPhoto,
      requestedByGuard: user.name,
      note: vNote.trim() || undefined,
      status: 'pending'
    });
    setVName('');
    setVPhone('');
    setVCompany('');
    setVVehicle('');
    setVNote('');
    setVPhoto(undefined);
    setTab('inside');
  };

  return (
    <div className="min-h-screen bg-slate-100 pb-24">
      {/* High-contrast Guard Header */}
      <header className="safe-top sticky top-0 z-30 bg-slate-900 text-white shadow-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold">{user.gateName || 'Main Gate'} • Security Desk</h1>
              <p className="text-xs text-slate-300">
                {user.name} • {state.settings.societyName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowTheme(true)}
              className="inline-flex items-center justify-center rounded-xl bg-white/10 p-2 text-white hover:bg-white/20"
              title="Choose Theme"
            >
              <Palette className="h-4 w-4" />
            </button>
            <button
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* EMERGENCY SOS BANNER */}
      {activeSOS.length > 0 && (
        <div className="mx-auto max-w-3xl px-4 pt-3">
          {activeSOS.map((sos) => (
            <div
              key={sos.id}
              className="animate-pulse-ring mb-2 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-rose-600 p-4 text-white shadow-lg"
            >
              <div className="flex items-center gap-3">
                <AlertTriangle className="h-7 w-7 shrink-0" />
                <div>
                  <p className="text-sm font-extrabold uppercase">SOS: {sos.type} — Flat {sos.flatNumber}</p>
                  <p className="text-xs text-rose-100">
                    {sos.residentName} • {sos.phone} • {formatRelativeTime(sos.createdAt)}
                  </p>
                </div>
              </div>
              <button
                onClick={() => updateSOSStatus(sos.id, 'acknowledged')}
                className="rounded-xl bg-white px-4 py-2 text-xs font-extrabold text-rose-700"
              >
                Acknowledge
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto max-w-3xl px-4 pt-4">
        {/* Live Pending Status Bar */}
        {pendingList.length > 0 && tab !== 'inside' && (
          <button
            onClick={() => setTab('inside')}
            className="mb-4 flex w-full items-center justify-between rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-left"
          >
            <span className="flex items-center gap-2 text-xs font-extrabold text-amber-900">
              <Clock className="h-4 w-4 text-amber-600" />
              {pendingList.length} visitor(s) waiting for resident approval
            </span>
            <span className="text-xs font-bold text-amber-700">View →</span>
          </button>
        )}

        {/* TAB 1: PASSCODE / QR VERIFY */}
        {tab === 'verify' && (
          <div className="mx-auto max-w-sm space-y-4">
            <div className="rounded-3xl bg-white p-5 shadow-soft">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">Enter Gate Passcode</h2>
                  <p className="text-xs text-slate-500">Works for Guests, Deliveries &amp; Daily Help</p>
                </div>
                <button
                  onClick={() => setShowScanner(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-3 py-2 text-xs font-bold text-white shadow-sm hover:bg-brand-800"
                >
                  <QrCode className="h-4 w-4" />
                  Scan QR
                </button>
              </div>

              {/* 6-digit display */}
              <div className="mb-4 grid grid-cols-6 gap-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className={cn(
                      'flex h-12 items-center justify-center rounded-xl border-2 font-mono text-xl font-black',
                      code[i] ? 'border-brand-600 bg-brand-50 text-brand-900' : 'border-slate-200 bg-slate-50 text-slate-300'
                    )}
                  >
                    {code[i] || '•'}
                  </div>
                ))}
              </div>

              {verifyMsg && (
                <div
                  className={cn(
                    'mb-4 flex items-center gap-2 rounded-2xl p-3 text-xs font-bold',
                    verifyMsg.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700'
                  )}
                >
                  {verifyMsg.ok ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <XCircle className="h-4 w-4 shrink-0" />}
                  {verifyMsg.text}
                </div>
              )}

              {/* Touch Keypad */}
              <div className="grid grid-cols-3 gap-2.5">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                  <button
                    key={d}
                    onClick={() => handleDigit(d)}
                    className="h-14 rounded-2xl bg-slate-100 text-xl font-extrabold text-slate-900 transition hover:bg-slate-200 active:scale-95"
                  >
                    {d}
                  </button>
                ))}
                <button
                  onClick={() => setCode((c) => c.slice(0, -1))}
                  className="flex h-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-600 hover:bg-slate-200 active:scale-95"
                >
                  <Delete className="h-6 w-6" />
                </button>
                <button
                  onClick={() => handleDigit('0')}
                  className="h-14 rounded-2xl bg-slate-100 text-xl font-extrabold text-slate-900 hover:bg-slate-200 active:scale-95"
                >
                  0
                </button>
                <button
                  onClick={() => handleVerify()}
                  className="flex h-14 items-center justify-center rounded-2xl bg-emerald-600 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-700 active:scale-95"
                >
                  CHECK
                </button>
              </div>
            </div>

            {/* Quick demo hint */}
            <div className="rounded-2xl bg-white/70 p-3 text-center text-[11px] text-slate-500 ring-1 ring-slate-200">
              Try demo passcodes: <strong>735190</strong> (Guest Karan) or <strong>112233</strong> (Maid Lakshmi)
            </div>
          </div>
        )}

        {/* TAB 2: WALK-IN ENTRY */}
        {tab === 'entry' && (
          <form onSubmit={handleWalkInSubmit} className="rounded-3xl bg-white p-5 shadow-soft">
            <h2 className="text-lg font-extrabold text-slate-900">New Walk-In Visitor</h2>
            <p className="mb-4 text-xs text-slate-500">Sends an instant chime &amp; approval card to the Resident’s app.</p>

            {/* Visitor Type */}
            <div className="mb-4 grid grid-cols-4 gap-2">
              {(['delivery', 'cab', 'guest', 'service'] as VisitorType[]).map((t) => (
                <button
                  type="button"
                  key={t}
                  onClick={() => setVType(t)}
                  className={cn(
                    'rounded-xl border py-2.5 text-xs font-bold capitalize transition',
                    vType === t ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-600'
                  )}
                >
                  {t}
                </button>
              ))}
            </div>

            {/* Fast Tower A-E / Floor 1-7 / Flat Picker */}
            <div className="mb-4 space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">Select Flat (Towers A–E • 7 Floors)</span>
                <span className="rounded-lg bg-brand-700 px-2.5 py-0.5 text-xs font-extrabold text-white">
                  {vFlat}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {APP_CONFIG.towers.map((t) => (
                  <button
                    type="button"
                    key={t}
                    onClick={() => setSelTower(t)}
                    className={cn(
                      'rounded-xl py-2 text-xs font-extrabold transition',
                      selTower === t ? 'bg-slate-900 text-white shadow-sm' : 'bg-white text-slate-600 ring-1 ring-slate-200'
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {getAllTowerFloors().map((fl) => (
                  <button
                    type="button"
                    key={fl}
                    onClick={() => setSelFloor(fl)}
                    className={cn(
                      'rounded-lg py-1.5 text-xs font-bold transition',
                      selFloor === fl ? 'bg-brand-700 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'
                    )}
                  >
                    F{fl}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {getUnitsForFloor(selTower, state.settings.towerFlatsPerFloor).map((u) => {
                  const label = buildFlatNumber(selTower, selFloor, u);
                  return (
                    <button
                      type="button"
                      key={u}
                      onClick={() => setSelUnit(u)}
                      className={cn(
                        'rounded-xl py-2 text-xs font-extrabold transition',
                        selUnit === u
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-white text-slate-700 ring-1 ring-slate-200'
                      )}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Visitor Name *</label>
                <input
                  required
                  value={vName}
                  onChange={(e) => setVName(e.target.value)}
                  placeholder="e.g. Mahesh Kumar"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Phone</label>
                <input
                  value={vPhone}
                  onChange={(e) => setVPhone(e.target.value)}
                  placeholder="+91 98..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Company</label>
                <input
                  value={vCompany}
                  onChange={(e) => setVCompany(e.target.value)}
                  placeholder="Swiggy / Zomato / Amazon"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Vehicle No.</label>
                <input
                  value={vVehicle}
                  onChange={(e) => setVVehicle(e.target.value)}
                  placeholder="KA 01 ..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Gate Note</label>
                <input
                  value={vNote}
                  onChange={(e) => setVNote(e.target.value)}
                  placeholder="1 parcel / Waiting"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-600"
                />
              </div>
            </div>

            {/* Photo capture: In-app live camera + file fallback (compressed <35 KB) */}
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowCamera(true)}
                className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-xs font-bold text-white hover:bg-slate-800"
              >
                <Camera className="h-4 w-4 text-brand-300" />
                {vPhoto ? 'Retake Live Photo' : 'Snap Visitor Photo (Camera)'}
              </button>
              <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-slate-300 bg-slate-50 px-3.5 py-3 text-xs font-bold text-slate-700 hover:bg-slate-100">
                <Upload className="h-4 w-4" />
                Gallery
                <input type="file" accept="image/*" capture="environment" onChange={handlePhotoCapture} className="hidden" />
              </label>
              {vPhoto && (
                <img src={vPhoto} alt="Visitor preview" className="h-12 w-12 rounded-xl object-cover ring-2 ring-brand-500" />
              )}
            </div>

            <button
              type="submit"
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-700 px-4 py-3.5 text-sm font-extrabold text-white shadow-sm hover:bg-brand-800"
            >
              <LogIn className="h-4 w-4" />
              Send Approval Request to Flat {vFlat}
            </button>
          </form>
        )}

        {/* TAB 3: INSIDE & PENDING LOG */}
        {tab === 'inside' && (
          <div className="space-y-4">
            <div className="relative">
              <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, flat or vehicle..."
                className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-brand-600"
              />
            </div>

            {pendingList.length > 0 && (
              <div className="space-y-2">
                <h3 className="px-1 text-xs font-extrabold uppercase tracking-wider text-amber-700">
                  Waiting Resident Approval ({pendingList.length})
                </h3>
                {pendingList.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between rounded-2xl border-2 border-amber-300 bg-amber-50/70 p-4"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {v.name} → <span className="text-brand-800">{v.flatNumber}</span>
                      </p>
                      <p className="text-xs text-slate-600">
                        {v.company || v.type} • Waiting {formatRelativeTime(v.createdAt)}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-200 px-2.5 py-1 text-[10px] font-extrabold text-amber-900">
                      <BellRing className="h-3 w-3 animate-bounce" />
                      RINGING
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <h3 className="px-1 text-xs font-extrabold uppercase tracking-wider text-slate-600">
                Currently Inside ({insideList.length})
              </h3>
              {insideList.length === 0 ? (
                <div className="rounded-2xl bg-white p-6 text-center text-xs text-slate-500">No visitors currently inside.</div>
              ) : (
                insideList.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-soft"
                  >
                    <div className="flex items-center gap-3">
                      {v.photoDataUrl ? (
                        <img src={v.photoDataUrl} alt={v.name} className="h-11 w-11 rounded-xl object-cover" />
                      ) : (
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-100 text-xs font-extrabold text-sky-800">
                          {v.flatNumber}
                        </div>
                      )}
                      <div>
                        <p className="text-sm font-bold text-slate-900">{v.name}</p>
                        <p className="text-xs text-slate-500">
                          Flat {v.flatNumber} • {v.company || v.type} • In {formatTime(v.checkInAt)}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => updateVisitorStatus(v.id, 'checked_out')}
                      className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-700"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Exit
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-2">
              <h3 className="px-1 text-xs font-extrabold uppercase tracking-wider text-slate-500">Recent Gate History</h3>
              {recentLogs.slice(0, 8).map((v) => (
                <div key={v.id} className="flex items-center justify-between rounded-xl bg-white px-4 py-3 text-xs ring-1 ring-slate-200">
                  <div>
                    <span className="font-bold text-slate-900">{v.name}</span>
                    <span className="text-slate-500"> • {v.flatNumber} • {v.type}</span>
                  </div>
                  <span className="font-semibold capitalize text-slate-600">{v.status.replace('_', ' ')}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: DAILY HELP CHECK-IN/OUT */}
        {tab === 'help' && (
          <div className="space-y-3">
            <h2 className="text-lg font-extrabold text-slate-900">Daily Help Attendance</h2>
            {state.dailyHelp.map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-soft"
              >
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-12 w-12 items-center justify-center rounded-2xl text-sm font-extrabold text-white"
                    style={{ backgroundColor: h.avatarColor }}
                  >
                    {h.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {h.name} <span className="text-xs font-medium text-slate-500">({h.role})</span>
                    </p>
                    <p className="text-xs text-slate-500">
                      Code: <strong className="font-mono">{h.passcode}</strong> • Flats: {h.assignedFlats.join(', ')}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => toggleDailyHelpPresence(h.id)}
                  className={cn(
                    'rounded-xl px-4 py-2.5 text-xs font-extrabold transition',
                    h.isInside
                      ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                      : 'bg-emerald-600 text-white hover:bg-emerald-700'
                  )}
                >
                  {h.isInside ? 'Mark Exit' : 'Mark Entry'}
                </button>
              </div>
            ))}
            <p className="pb-4 pt-12 text-center text-[10px] font-medium tracking-wide text-slate-400">
              Developer: Hemant Daukar
            </p>
          </div>
        )}
      </main>

      {/* Guard Bottom Navigation */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white shadow-lg">
        <div className="mx-auto grid max-w-3xl grid-cols-4 px-2 py-2">
          {(
            [
              { id: 'verify', label: 'Passcode', icon: QrCode },
              { id: 'entry', label: 'New Entry', icon: UserPlus },
              { id: 'inside', label: 'Inside', icon: Users, badge: insideList.length + pendingList.length },
              { id: 'help', label: 'Staff', icon: UserCheck }
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={cn(
                  'relative flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-bold transition',
                  active ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'
                )}
              >
                <Icon className="h-5 w-5" />
                {item.label}
                {'badge' in item && item.badge > 0 && (
                  <span className="absolute right-4 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[9px] font-extrabold text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {showScanner && <QrScannerModal onScan={handleScanSuccess} onClose={() => setShowScanner(false)} />}
      {showTheme && <ThemeModal onClose={() => setShowTheme(false)} />}
      {showCamera && (
        <CameraCaptureModal
          onCapture={(dataUrl) => {
            setVPhoto(dataUrl);
            setShowCamera(false);
            showToast('Visitor photo snapped & compressed!', 'success');
          }}
          onClose={() => setShowCamera(false)}
        />
      )}
    </div>
  );
};
