import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Baby,
  BellRing,
  Camera,
  Car,
  CheckCircle2,
  Clock,
  Delete,
  LogIn,
  LogOut,
  MoreHorizontal,
  Package,
  Palette,
  Phone,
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
import { getSavedGuardLang, saveGuardLang, t, type GuardLang } from '../lib/i18n';
import type { VisitorEntry, VisitorType } from '../types';
import { QrScannerModal } from '../components/QrScannerModal';
import { CameraCaptureModal } from '../components/CameraCaptureModal';
import { ThemeModal } from '../components/ThemeModal';
import { SocietyStatusBar } from '../components/SocietyStatusBar';

type GuardTab = 'verify' | 'entry' | 'parcel' | 'inside' | 'help' | 'tools';

function isOverstaying(v: VisitorEntry): boolean {
  if (!v.checkInAt || v.status !== 'checked_in') return false;
  const mins = (Date.now() - v.checkInAt) / 60000;
  if (v.type === 'delivery' || v.type === 'cab') return mins >= 30;
  return mins >= 120;
}

export const GuardApp: React.FC = () => {
  const {
    state,
    logout,
    createVisitorEntry,
    updateVisitorStatus,
    verifyPasscodeCheckIn,
    toggleDailyHelpPresence,
    updateSOSStatus,
    logParcel,
    markParcelCollected,
    reportWrongParking,
    resolveParkingAlert,
    showToast
  } = useAppStore();

  const user = state.currentUser!;
  const [lang, setLang] = useState<GuardLang>(getSavedGuardLang);
  const [tab, setTab] = useState<GuardTab>('verify');
  const [code, setCode] = useState('');
  const [verifyMsg, setVerifyMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [showScanner, setShowScanner] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const [cameraMode, setCameraMode] = useState<'visitor' | 'parcel'>('visitor');
  const [showTheme, setShowTheme] = useState(false);
  const [search, setSearch] = useState('');

  // Shared Tower (A–E) → Floor (1–7) → Flat picker
  const [selTower, setSelTower] = useState<string>('A');
  const [selFloor, setSelFloor] = useState<number>(4);
  const [selUnit, setSelUnit] = useState<number>(2);
  const vFlat = buildFlatNumber(selTower, selFloor, selUnit);

  // Walk-in form
  const [vName, setVName] = useState('');
  const [vPhone, setVPhone] = useState('');
  const [vType, setVType] = useState<VisitorType>('delivery');
  const [vCompany, setVCompany] = useState('');
  const [vVehicle, setVVehicle] = useState('');
  const [vNote, setVNote] = useState('');
  const [vPhoto, setVPhoto] = useState<string | undefined>();

  // Parcel form
  const [pCompany, setPCompany] = useState('Amazon');
  const [pCount, setPCount] = useState(1);
  const [pNote, setPNote] = useState('');
  const [pPhoto, setPPhoto] = useState<string | undefined>();

  // Tools: Child exit lookup & Wrong parking
  const [checkFlat, setCheckFlat] = useState('A-402');
  const [parkPlate, setParkPlate] = useState('');
  const [parkLoc, setParkLoc] = useState('');

  const switchLang = (l: GuardLang) => {
    setLang(l);
    saveGuardLang(l);
  };

  const activeSOS = useMemo(() => state.sosAlerts.filter((s) => s.status === 'active'), [state.sosAlerts]);
  const pendingList = useMemo(() => state.visitors.filter((v) => v.status === 'pending'), [state.visitors]);
  const waitingParcels = useMemo(() => state.parcels.filter((p) => p.status === 'at_gate'), [state.parcels]);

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

  const childFlatInfo = state.flats.find((f) => f.flatNumber === checkFlat);
  const childPolicy = childFlatInfo?.childExitPolicy || 'ask';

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
    const digits = decoded.match(/\d{6}/)?.[0] || decoded;
    handleVerify(digits);
  };

  const handlePhotoCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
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

  const handleLogParcel = (e: React.FormEvent) => {
    e.preventDefault();
    logParcel({
      flatNumber: vFlat,
      company: pCompany.trim() || 'Courier',
      count: Math.max(1, Number(pCount) || 1),
      note: pNote.trim() || 'At Main Gate desk',
      photoDataUrl: pPhoto,
      loggedByGuard: user.name
    });
    setPNote('');
    setPPhoto(undefined);
    setPCount(1);
  };

  const renderFlatPicker = () => (
    <div className="mb-4 space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-slate-700">{t(lang, 'selectFlat')}</span>
        <span className="rounded-lg bg-brand-700 px-2.5 py-0.5 text-xs font-extrabold text-white">{vFlat}</span>
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {APP_CONFIG.towers.map((tw) => (
          <button
            type="button"
            key={tw}
            onClick={() => setSelTower(tw)}
            className={cn(
              'rounded-xl py-2 text-xs font-extrabold transition',
              selTower === tw ? 'bg-slate-900 text-white shadow-sm' : 'bg-white text-slate-600 ring-1 ring-slate-200'
            )}
          >
            {tw}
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
                selUnit === u ? 'bg-emerald-600 text-white shadow-sm' : 'bg-white text-slate-700 ring-1 ring-slate-200'
              )}
            >
              {label}
            </button>
          );
        })}
      </div>
      {state.flats.find((f) => f.flatNumber === vFlat)?.awayMode && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">
          ⚠️ Flat {vFlat} is on <strong>VACATION / AWAY MODE</strong>
          {state.flats.find((f) => f.flatNumber === vFlat)?.awayUntil
            ? ` (until ${state.flats.find((f) => f.flatNumber === vFlat)?.awayUntil})`
            : ''}
          . Double-check visitor or hold parcel at gate!
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-100 pb-24">
      {/* Header with EN / हिंदी / मराठी toggle */}
      <header className="safe-top sticky top-0 z-30 bg-slate-900 text-white shadow-md">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold leading-tight">
                {user.gateName || 'Main Gate'} • {t(lang, 'securityDesk')}
              </h1>
              <p className="text-[11px] text-slate-300">
                {user.name} • {state.settings.societyName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Language Switcher */}
            <div className="flex rounded-xl bg-white/10 p-0.5 text-[10px] font-extrabold">
              {(
                [
                  { id: 'en', label: 'EN' },
                  { id: 'hi', label: 'हिं' },
                  { id: 'mr', label: 'म' }
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  onClick={() => switchLang(item.id)}
                  className={cn(
                    'rounded-lg px-2 py-1 transition',
                    lang === item.id ? 'bg-white text-slate-900' : 'text-slate-200 hover:text-white'
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <button
              onClick={() => setShowTheme(true)}
              className="rounded-xl bg-white/10 p-2 text-white hover:bg-white/20"
              title="Choose Theme"
            >
              <Palette className="h-4 w-4" />
            </button>
            <button
              onClick={logout}
              className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-2.5 py-2 text-[11px] font-bold text-white hover:bg-white/20"
            >
              <LogOut className="h-3.5 w-3.5" />
              {t(lang, 'signOut')}
            </button>
          </div>
        </div>
      </header>

      {/* SOS Banner */}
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
                    {sos.residentName} • {sos.message}
                  </p>
                </div>
              </div>
              <button
                onClick={() => updateSOSStatus(sos.id, 'acknowledged')}
                className="rounded-xl bg-white px-4 py-2 text-xs font-extrabold text-rose-700"
              >
                {t(lang, 'sosAck')}
              </button>
            </div>
          ))}
        </div>
      )}

      <main className="mx-auto max-w-3xl px-4 pt-4">
        <SocietyStatusBar compact />

        {pendingList.length > 0 && tab !== 'inside' && (
          <button
            onClick={() => setTab('inside')}
            className="mb-4 flex w-full items-center justify-between rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-left"
          >
            <span className="flex items-center gap-2 text-xs font-extrabold text-amber-900">
              <Clock className="h-4 w-4 text-amber-600" />
              {pendingList.length} • {t(lang, 'waitingApproval')}
            </span>
            <span className="text-xs font-bold text-amber-700">→</span>
          </button>
        )}

        {/* TAB 1: PASSCODE / QR */}
        {tab === 'verify' && (
          <div className="mx-auto max-w-sm space-y-4">
            <div className="rounded-3xl bg-white p-5 shadow-soft">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">{t(lang, 'enterPasscode')}</h2>
                  <p className="text-xs text-slate-500">{t(lang, 'passcodeSub')}</p>
                </div>
                <button
                  onClick={() => setShowScanner(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-3 py-2 text-xs font-bold text-white shadow-sm hover:bg-brand-800"
                >
                  <QrCode className="h-4 w-4" />
                  {t(lang, 'scanQr')}
                </button>
              </div>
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
              <div className="grid grid-cols-3 gap-2.5">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                  <button
                    key={d}
                    onClick={() => handleDigit(d)}
                    className="h-14 rounded-2xl bg-slate-100 text-xl font-extrabold text-slate-900 hover:bg-slate-200 active:scale-95"
                  >
                    {d}
                  </button>
                ))}
                <button
                  onClick={() => setCode((c) => c.slice(0, -1))}
                  className="flex h-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-600 active:scale-95"
                >
                  <Delete className="h-6 w-6" />
                </button>
                <button
                  onClick={() => handleDigit('0')}
                  className="h-14 rounded-2xl bg-slate-100 text-xl font-extrabold text-slate-900 active:scale-95"
                >
                  0
                </button>
                <button
                  onClick={() => handleVerify()}
                  className="flex h-14 items-center justify-center rounded-2xl bg-emerald-600 text-xs font-extrabold text-white shadow-sm active:scale-95"
                >
                  {t(lang, 'check')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: WALK-IN ENTRY */}
        {tab === 'entry' && (
          <form onSubmit={handleWalkInSubmit} className="rounded-3xl bg-white p-5 shadow-soft">
            <h2 className="text-lg font-extrabold text-slate-900">{t(lang, 'newWalkIn')}</h2>
            <p className="mb-4 text-xs text-slate-500">{t(lang, 'newWalkInSub')}</p>

            <div className="mb-4 grid grid-cols-4 gap-2">
              {(['delivery', 'cab', 'guest', 'service'] as VisitorType[]).map((tp) => (
                <button
                  type="button"
                  key={tp}
                  onClick={() => setVType(tp)}
                  className={cn(
                    'rounded-xl border py-2.5 text-xs font-bold transition',
                    vType === tp ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-600'
                  )}
                >
                  {t(lang, tp)}
                </button>
              ))}
            </div>

            {renderFlatPicker()}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">{t(lang, 'visitorName')}</label>
                <input
                  required
                  value={vName}
                  onChange={(e) => setVName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">{t(lang, 'phone')}</label>
                <input
                  value={vPhone}
                  onChange={(e) => setVPhone(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">{t(lang, 'company')}</label>
                <input
                  value={vCompany}
                  onChange={(e) => setVCompany(e.target.value)}
                  placeholder="Swiggy / Zomato / Amazon"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">{t(lang, 'vehicleNo')}</label>
                <input
                  value={vVehicle}
                  onChange={(e) => setVVehicle(e.target.value)}
                  placeholder="MH 02 ..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-600"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-700">{t(lang, 'gateNote')}</label>
                <input
                  value={vNote}
                  onChange={(e) => setVNote(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-600"
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setCameraMode('visitor');
                  setShowCamera(true);
                }}
                className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-xs font-bold text-white"
              >
                <Camera className="h-4 w-4 text-brand-300" />
                {vPhoto ? t(lang, 'retakePhoto') : t(lang, 'snapPhoto')}
              </button>
              <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-slate-300 bg-slate-50 px-3.5 py-3 text-xs font-bold text-slate-700">
                <Upload className="h-4 w-4" />
                {t(lang, 'gallery')}
                <input type="file" accept="image/*" capture="environment" onChange={handlePhotoCapture} className="hidden" />
              </label>
              {vPhoto && <img src={vPhoto} alt="Visitor" className="h-12 w-12 rounded-xl object-cover ring-2 ring-brand-500" />}
            </div>

            <button
              type="submit"
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-700 px-4 py-3.5 text-sm font-extrabold text-white shadow-sm hover:bg-brand-800"
            >
              <LogIn className="h-4 w-4" />
              {t(lang, 'sendRequest')} {vFlat}
            </button>
          </form>
        )}

        {/* TAB 3: PARCELS (Leave at Gate) */}
        {tab === 'parcel' && (
          <div className="space-y-4">
            <form onSubmit={handleLogParcel} className="rounded-3xl bg-white p-5 shadow-soft">
              <h2 className="text-lg font-extrabold text-slate-900">{t(lang, 'leaveAtGate')}</h2>
              <p className="mb-3 text-xs text-slate-500">{t(lang, 'parcelSub')}</p>
              {renderFlatPicker()}
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  value={pCompany}
                  onChange={(e) => setPCompany(e.target.value)}
                  placeholder="Amazon / Flipkart / Swiggy"
                  className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm sm:col-span-2"
                />
                <input
                  type="number"
                  min={1}
                  value={pCount}
                  onChange={(e) => setPCount(Number(e.target.value) || 1)}
                  placeholder={t(lang, 'parcelCount')}
                  className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                />
              </div>
              <input
                value={pNote}
                onChange={(e) => setPNote(e.target.value)}
                placeholder="Shelf / desk location note..."
                className="mt-3 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
              />
              <div className="mt-3 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setCameraMode('parcel');
                    setShowCamera(true);
                  }}
                  className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white"
                >
                  <Camera className="h-4 w-4 text-amber-300" />
                  {pPhoto ? t(lang, 'retakePhoto') : t(lang, 'snapPhoto')}
                </button>
                {pPhoto && <img src={pPhoto} alt="Parcel" className="h-11 w-11 rounded-xl object-cover ring-2 ring-amber-400" />}
              </div>
              <button
                type="submit"
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-600 py-3 text-sm font-extrabold text-white hover:bg-amber-700"
              >
                <Package className="h-4 w-4" />
                {t(lang, 'saveParcel')} ({vFlat})
              </button>
            </form>

            <h3 className="px-1 text-xs font-extrabold uppercase tracking-wider text-slate-600">
              {t(lang, 'parcelsWaiting')} ({waitingParcels.length})
            </h3>
            {waitingParcels.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-white p-4 shadow-soft">
                <div className="flex items-center gap-3">
                  {p.photoDataUrl ? (
                    <img src={p.photoDataUrl} alt={p.company} className="h-12 w-12 rounded-xl object-cover" />
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                      <Package className="h-6 w-6" />
                    </div>
                  )}
                  <div>
                    <p className="text-sm font-extrabold text-slate-900">
                      Flat {p.flatNumber} • {p.company} ({p.count})
                    </p>
                    <p className="text-xs text-slate-500">
                      {p.note || 'At Gate'} • {formatRelativeTime(p.createdAt)}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => markParcelCollected(p.id)}
                  className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white"
                >
                  {t(lang, 'markCollected')}
                </button>
              </div>
            ))}
          </div>
        )}

        {/* TAB 4: INSIDE & OVERSTAY */}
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
                  {t(lang, 'waitingApproval')} ({pendingList.length})
                </h3>
                {pendingList.map((v) => (
                  <div key={v.id} className="flex items-center justify-between rounded-2xl border-2 border-amber-300 bg-amber-50/70 p-4">
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {v.name} → <span className="text-brand-800">{v.flatNumber}</span>
                      </p>
                      <p className="text-xs text-slate-600">
                        {v.company || v.type} • {formatRelativeTime(v.createdAt)}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-200 px-2.5 py-1 text-[10px] font-extrabold text-amber-900">
                      <BellRing className="h-3 w-3 animate-bounce" />
                      {t(lang, 'ringing')}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <h3 className="px-1 text-xs font-extrabold uppercase tracking-wider text-slate-600">
                {t(lang, 'currentlyInside')} ({insideList.length})
              </h3>
              {insideList.length === 0 ? (
                <div className="rounded-2xl bg-white p-6 text-center text-xs text-slate-500">{t(lang, 'noVisitors')}</div>
              ) : (
                insideList.map((v) => {
                  const overstay = isOverstaying(v);
                  const minsInside = v.checkInAt ? Math.floor((Date.now() - v.checkInAt) / 60000) : 0;
                  return (
                    <div
                      key={v.id}
                      className={cn(
                        'flex items-center justify-between rounded-2xl border bg-white p-4 shadow-soft',
                        overstay ? 'border-2 border-rose-500' : 'border-slate-200'
                      )}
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
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-sm font-bold text-slate-900">{v.name}</p>
                            {overstay && (
                              <span className="animate-pulse rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                                {t(lang, 'overstay')} • {minsInside}m
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500">
                            Flat {v.flatNumber} • {v.company || v.type} • {formatTime(v.checkInAt)}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() => updateVisitorStatus(v.id, 'checked_out')}
                        className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        {t(lang, 'exit')}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="space-y-2">
              <h3 className="px-1 text-xs font-extrabold uppercase tracking-wider text-slate-500">{t(lang, 'recentLogs')}</h3>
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

        {/* TAB 5: STAFF */}
        {tab === 'help' && (
          <div className="space-y-3">
            <h2 className="text-lg font-extrabold text-slate-900">{t(lang, 'staffAttendance')}</h2>
            {state.dailyHelp.map((h) => (
              <div key={h.id} className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-soft">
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
                      Code: <strong className="font-mono">{h.passcode}</strong> • {h.assignedFlats.join(', ')}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => toggleDailyHelpPresence(h.id)}
                  className={cn(
                    'rounded-xl px-4 py-2.5 text-xs font-extrabold transition',
                    h.isInside ? 'bg-rose-50 text-rose-700' : 'bg-emerald-600 text-white'
                  )}
                >
                  {h.isInside ? t(lang, 'markExit') : t(lang, 'markEntry')}
                </button>
              </div>
            ))}
          </div>
        )}

        {/* TAB 6: MORE (Child Exit Permission, Wrong Parking, Emergency Directory) */}
        {tab === 'tools' && (
          <div className="space-y-5">
            {/* Child Exit Check */}
            <div className="rounded-3xl bg-white p-5 shadow-soft">
              <div className="mb-3 flex items-center gap-2">
                <Baby className="h-5 w-5 text-brand-700" />
                <h2 className="text-base font-extrabold text-slate-900">{t(lang, 'childExitCheck')}</h2>
              </div>
              <select
                value={checkFlat}
                onChange={(e) => setCheckFlat(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold"
              >
                {state.flats.map((f) => (
                  <option key={f.flatNumber} value={f.flatNumber}>
                    {f.flatNumber}
                  </option>
                ))}
              </select>
              <div
                className={cn(
                  'mt-3 rounded-2xl p-4 text-center text-sm font-extrabold',
                  childPolicy === 'allowed'
                    ? 'bg-emerald-100 text-emerald-900'
                    : childPolicy === 'blocked'
                    ? 'bg-rose-100 text-rose-900'
                    : 'bg-amber-100 text-amber-900'
                )}
              >
                Flat {checkFlat}:{' '}
                {childPolicy === 'allowed'
                  ? t(lang, 'childAllowed')
                  : childPolicy === 'blocked'
                  ? t(lang, 'childBlocked')
                  : t(lang, 'childAsk')}
              </div>
            </div>

            {/* Wrong Parking Alert */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!parkPlate.trim()) return;
                reportWrongParking(parkPlate, parkLoc || 'Blocking gate / driveway');
                setParkPlate('');
                setParkLoc('');
              }}
              className="rounded-3xl bg-white p-5 shadow-soft"
            >
              <div className="mb-3 flex items-center gap-2">
                <Car className="h-5 w-5 text-rose-600" />
                <h2 className="text-base font-extrabold text-slate-900">{t(lang, 'wrongParking')}</h2>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  required
                  value={parkPlate}
                  onChange={(e) => setParkPlate(e.target.value)}
                  placeholder="Vehicle No. (e.g. MH 02 MJ 4821)"
                  className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-mono"
                />
                <input
                  value={parkLoc}
                  onChange={(e) => setParkLoc(e.target.value)}
                  placeholder="Location (e.g. Near Tower B gate)"
                  className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                />
              </div>
              <button
                type="submit"
                className="mt-3 w-full rounded-2xl bg-rose-600 py-3 text-xs font-extrabold text-white"
              >
                {t(lang, 'reportParking')}
              </button>
              {state.parkingAlerts
                .filter((a) => a.status === 'open')
                .map((a) => (
                  <div key={a.id} className="mt-2.5 flex items-center justify-between rounded-xl bg-rose-50 px-3 py-2 text-xs">
                    <span>
                      <strong className="font-mono">{a.vehicleNumber}</strong> → {a.flatNumber || 'Unknown'} ({a.locationNote})
                    </span>
                    <button
                      type="button"
                      onClick={() => resolveParkingAlert(a.id)}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-bold text-white"
                    >
                      Done
                    </button>
                  </div>
                ))}
            </form>

            {/* Emergency & Vendor Directory */}
            <div className="rounded-3xl bg-white p-5 shadow-soft">
              <h2 className="mb-3 text-base font-extrabold text-slate-900">{t(lang, 'emergencyContacts')}</h2>
              <div className="space-y-2">
                {state.vendors.map((vnd) => (
                  <div key={vnd.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
                    <div>
                      <p className="text-xs font-bold text-slate-900">{vnd.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {vnd.category} • {vnd.phone}
                      </p>
                    </div>
                    <a
                      href={`tel:${vnd.phone}`}
                      className="inline-flex items-center gap-1 rounded-xl bg-brand-700 px-3 py-1.5 text-xs font-bold text-white"
                    >
                      <Phone className="h-3.5 w-3.5" /> Call
                    </a>
                  </div>
                ))}
              </div>
            </div>

            <p className="pb-4 pt-8 text-center text-[10px] font-medium tracking-wide text-slate-400">
              Developer: Hemant Daukar
            </p>
          </div>
        )}
      </main>

      {/* Guard 6-Tab Bottom Nav */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white shadow-lg">
        <div className="mx-auto grid max-w-3xl grid-cols-6 px-1 py-1.5">
          {(
            [
              { id: 'verify', label: t(lang, 'tabPasscode'), icon: QrCode },
              { id: 'entry', label: t(lang, 'tabEntry'), icon: UserPlus },
              { id: 'parcel', label: t(lang, 'tabParcel'), icon: Package, badge: waitingParcels.length },
              { id: 'inside', label: t(lang, 'tabInside'), icon: Users, badge: insideList.length + pendingList.length },
              { id: 'help', label: t(lang, 'tabHelp'), icon: UserCheck },
              { id: 'tools', label: t(lang, 'tabTools'), icon: MoreHorizontal }
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={cn(
                  'relative flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-bold transition',
                  active ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
                {'badge' in item && item.badge > 0 && (
                  <span className="absolute right-2 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[9px] font-extrabold text-white">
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
            if (cameraMode === 'parcel') {
              setPPhoto(dataUrl);
            } else {
              setVPhoto(dataUrl);
            }
            setShowCamera(false);
            showToast('Photo snapped & compressed!', 'success');
          }}
          onClose={() => setShowCamera(false)}
        />
      )}
    </div>
  );
};
