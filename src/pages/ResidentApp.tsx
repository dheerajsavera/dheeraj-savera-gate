import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Home,
  IndianRupee,
  LogOut,
  MessageSquarePlus,
  Package,
  Palette,
  Phone,
  Plus,
  QrCode,
  Receipt,
  Share2,
  ShieldAlert,
  Star,
  Upload,
  User,
  UserCheck,
  Users,
  Wrench,
  X,
  XCircle
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import {
  buildUpiLink,
  cn,
  compressImageFile,
  formatCurrency,
  formatDate,
  formatRelativeTime,
  formatTime
} from '../lib/utils';
import { registerForPushNotifications } from '../lib/firebase';
import type { AmenityBooking, ComplaintCategory, MaintenanceBill, SOSAlert, VisitorEntry, VisitorType } from '../types';
import { QrCodeView } from '../components/QrCodeView';
import { InstallModal } from '../components/InstallPrompt';
import { ThemeModal } from '../components/ThemeModal';
import { SocietyStatusBar } from '../components/SocietyStatusBar';
import { SocietyFeed } from '../components/SocietyFeed';
import { openPrintableReceipt } from '../lib/receipt';

type ResTab = 'home' | 'gate' | 'help' | 'community' | 'dues' | 'profile';

const VISITOR_TYPES: { id: VisitorType; label: string; icon: React.ReactNode; color: string }[] = [
  { id: 'guest', label: 'Guest', icon: <Users className="h-5 w-5" />, color: 'bg-brand-50 text-brand-700 border-brand-200' },
  { id: 'delivery', label: 'Delivery', icon: <Package className="h-5 w-5" />, color: 'bg-amber-50 text-amber-700 border-amber-200' },
  { id: 'cab', label: 'Cab', icon: <Car className="h-5 w-5" />, color: 'bg-sky-50 text-sky-700 border-sky-200' },
  { id: 'service', label: 'Service', icon: <Wrench className="h-5 w-5" />, color: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
];

const AMENITIES: AmenityBooking['amenity'][] = [
  'Clubhouse Hall',
  'Badminton Court',
  'Swimming Pool',
  'Gym Session',
  'Terrace Lounge'
];

export const ResidentApp: React.FC = () => {
  const {
    state,
    logout,
    createVisitorEntry,
    updateVisitorStatus,
    toggleAssignDailyHelpFlat,
    votePoll,
    addComplaint,
    addBooking,
    cancelBooking,
    submitBillPaymentProof,
    markParcelCollected,
    reportWrongParking,
    resolveParkingAlert,
    updateChildExitPolicy,
    updateAwayMode,
    addCarpool,
    toggleJoinCarpool,
    deleteCarpool,
    triggerSOS,
    addVehicleToCurrentUser,
    addFamilyMemberToCurrentUser,
    showToast
  } = useAppStore();

  const user = state.currentUser!;
  const myFlat = user.flatNumber || 'A-402';

  const [tab, setTab] = useState<ResTab>('home');
  const [commSection, setCommSection] = useState<'feed' | 'notices' | 'polls' | 'complaints' | 'amenities' | 'directory'>('feed');
  const feedSeenKey = `gateflow_feed_seen_${myFlat}`;
  const [lastSeenFeedAt, setLastSeenFeedAt] = useState<number>(() => {
    const saved = Number(localStorage.getItem(`gateflow_feed_seen_${myFlat}`) || '0');
    return Number.isFinite(saved) ? saved : 0;
  });

  // Mark Society Feed read when resident opens Social -> Buzz
  useEffect(() => {
    if (tab === 'community' && commSection === 'feed') {
      const now = Date.now();
      setLastSeenFeedAt(now);
      try {
        localStorage.setItem(feedSeenKey, String(now));
      } catch {}
    }
  }, [tab, commSection, feedSeenKey, state.communityPosts?.length]);

  // Count unread posts OR unread replies (e.g. Admin replying to Manilal's post!)
  const unreadFeedCount = useMemo(() => {
    if (tab === 'community' && commSection === 'feed') return 0;
    let count = 0;
    for (const post of state.communityPosts || []) {
      if (post.authorFlat !== myFlat && post.createdAt > lastSeenFeedAt) {
        count += 1;
      }
      for (const cmt of post.comments || []) {
        if (cmt.flatNumber !== myFlat && cmt.createdAt > lastSeenFeedAt) {
          count += 1;
        }
      }
    }
    return count;
  }, [state.communityPosts, lastSeenFeedAt, myFlat, tab, commSection]);
  const [gateFilter, setGateFilter] = useState<'all' | 'pre_approved' | 'pending' | 'checked_in' | 'checked_out'>('all');
  const [parkPlate, setParkPlate] = useState('');
  const [parkLoc, setParkLoc] = useState('');
  const [cpTo, setCpTo] = useState('');
  const [cpWhen, setCpWhen] = useState('Tomorrow • 8:30 AM');
  const [cpSeats, setCpSeats] = useState(2);
  const [cpNote, setCpNote] = useState('');
  const [awayDateDraft, setAwayDateDraft] = useState('');

  // Modals
  const [preApproveType, setPreApproveType] = useState<VisitorType | null>(null);
  const [activePassModal, setActivePassModal] = useState<VisitorEntry | null>(null);
  const [showSOSModal, setShowSOSModal] = useState(false);
  const [showInstall, setShowInstall] = useState(false);
  const [showTheme, setShowTheme] = useState(false);
  const [payingBill, setPayingBill] = useState<MaintenanceBill | null>(null);
  const [showComplaintModal, setShowComplaintModal] = useState(false);
  const [showBookingModal, setShowBookingModal] = useState(false);

  // Pre-approve form
  const [vName, setVName] = useState('');
  const [vPhone, setVPhone] = useState('');
  const [vCompany, setVCompany] = useState('');
  const [vPurpose, setVPurpose] = useState('');
  const [vVehicle, setVVehicle] = useState('');

  // Payment proof form
  const [utrNumber, setUtrNumber] = useState('');
  const [receiptUrl, setReceiptUrl] = useState<string | undefined>();

  // Complaint form
  const [cTitle, setCTitle] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cCategory, setCCategory] = useState<ComplaintCategory>('Plumbing');

  // Booking form
  const [bAmenity, setBAmenity] = useState<AmenityBooking['amenity']>('Badminton Court');
  const [bDate, setBDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [bSlot, setBSlot] = useState('06:00 PM - 07:00 PM');

  // Profile mini-forms
  const [newVehicle, setNewVehicle] = useState('');
  const [newVehicleType, setNewVehicleType] = useState<'car' | 'bike'>('car');
  const [newFamName, setNewFamName] = useState('');
  const [newFamRel, setNewFamRel] = useState('Spouse');

  const myVisitors = useMemo(
    () => state.visitors.filter((v) => v.flatNumber === myFlat),
    [state.visitors, myFlat]
  );

  const pendingApprovals = useMemo(
    () => myVisitors.filter((v) => v.status === 'pending'),
    [myVisitors]
  );

  const activePasses = useMemo(
    () => myVisitors.filter((v) => v.status === 'pre_approved'),
    [myVisitors]
  );

  const myBills = useMemo(
    () => state.bills.filter((b) => b.flatNumber === myFlat),
    [state.bills, myFlat]
  );

  const myParcels = useMemo(
    () => state.parcels.filter((p) => p.flatNumber === myFlat && p.status === 'at_gate'),
    [state.parcels, myFlat]
  );

  const myParkingAlerts = useMemo(
    () => state.parkingAlerts.filter((a) => a.flatNumber === myFlat && a.status === 'open'),
    [state.parkingAlerts, myFlat]
  );

  const duesCount = myBills.filter((b) => b.status === 'due' || b.status === 'rejected').length;

  const filteredVisitors = myVisitors.filter((v) => (gateFilter === 'all' ? true : v.status === gateFilter));

  const handleCreatePass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!preApproveType || !vName.trim()) return;
    const entry = createVisitorEntry({
      name: vName.trim(),
      phone: vPhone.trim() || '+91 90000 00000',
      type: preApproveType,
      company: vCompany.trim() || undefined,
      purpose: vPurpose.trim() || `${preApproveType.toUpperCase()} visit`,
      vehicleNumber: vVehicle.trim().toUpperCase() || undefined,
      flatNumber: myFlat,
      tower: user.tower || myFlat.split('-')[0] || 'A',
      status: 'pre_approved',
      expectedUntil: Date.now() + 12 * 3600 * 1000
    });
    setPreApproveType(null);
    setVName('');
    setVPhone('');
    setVCompany('');
    setVPurpose('');
    setVVehicle('');
    setActivePassModal(entry);
  };

  const handleCopyPassText = (v: VisitorEntry) => {
    const text = `GateFlow Entry Pass for ${state.settings.societyName}\nGuest: ${v.name}\nFlat: ${v.flatNumber}\nPasscode: ${v.passcode}\nShow this code at Main Gate.`;
    navigator.clipboard?.writeText(text).catch(() => {});
    showToast('Gate pass details copied for WhatsApp!', 'success');
  };

  const handleUploadReceipt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 720, 0.65);
      setReceiptUrl(compressed);
      showToast('Receipt compressed & attached', 'success');
    } catch {
      showToast('Could not process image', 'alert');
    }
  };

  const handleSubmitProof = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingBill || !utrNumber.trim()) return;
    submitBillPaymentProof(payingBill.id, utrNumber.trim().toUpperCase(), receiptUrl);
    setPayingBill(null);
    setUtrNumber('');
    setReceiptUrl(undefined);
  };

  const handleCreateComplaint = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cTitle.trim()) return;
    addComplaint({
      title: cTitle.trim(),
      description: cDesc.trim(),
      category: cCategory,
      flatNumber: myFlat,
      residentName: user.name
    });
    setCTitle('');
    setCDesc('');
    setShowComplaintModal(false);
  };

  const handleBookAmenity = (e: React.FormEvent) => {
    e.preventDefault();
    addBooking({
      amenity: bAmenity,
      date: bDate,
      slot: bSlot,
      flatNumber: myFlat,
      residentName: user.name
    });
    setShowBookingModal(false);
  };

  const handleEnablePush = async () => {
    const res = await registerForPushNotifications();
    showToast(res.message, res.granted ? 'success' : 'info');
  };

  const statusBadge = (status: VisitorEntry['status']) => {
    switch (status) {
      case 'pending':
        return <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">Waiting</span>;
      case 'pre_approved':
        return <span className="rounded-full bg-brand-100 px-2.5 py-0.5 text-[11px] font-bold text-brand-800">Pre-Approved</span>;
      case 'approved':
        return <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">Approved</span>;
      case 'checked_in':
        return <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">Inside</span>;
      case 'checked_out':
        return <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">Exited</span>;
      case 'denied':
        return <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">Denied</span>;
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F8] pb-24">
      {/* Top App Bar */}
      <header className="safe-top sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-700 text-sm font-bold text-white shadow-sm">
              {myFlat}
            </div>
            <div>
              <h1 className="text-sm font-extrabold leading-tight text-slate-900">{state.settings.societyName}</h1>
              <p className="text-xs text-slate-500">
                {user.name} • Resident
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setShowSOSModal(true)}
              className="flex h-9 items-center gap-1 rounded-xl bg-rose-600 px-3 text-xs font-bold text-white shadow-sm transition hover:bg-rose-700"
              title="Emergency SOS"
            >
              <ShieldAlert className="h-4 w-4" />
              SOS
            </button>
            <button
              onClick={() => setShowTheme(true)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-brand-700 hover:bg-slate-50"
              title="Theme & Font Size"
            >
              <Palette className="h-4 w-4" />
            </button>
            <button
              onClick={() => setShowInstall(true)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              title="Install App"
            >
              <Download className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto max-w-2xl px-4 pt-4">
        {/* HOME TAB */}
        {tab === 'home' && (
          <div className="space-y-4">
            {/* LIVE SOCIETY STATUS BAR (Water • Power • Lifts A–E) */}
            <SocietyStatusBar />

            {/* AWAY / VACATION MODE ACTIVE BANNER */}
            {state.flats.find((f) => f.flatNumber === myFlat)?.awayMode && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-900">
                <span>
                  <strong>Away / Vacation Mode ON</strong>
                  {state.flats.find((f) => f.flatNumber === myFlat)?.awayUntil
                    ? ` (until ${state.flats.find((f) => f.flatNumber === myFlat)?.awayUntil})`
                    : ''}{' '}
                  — Guards will double-check visitors &amp; hold parcels.
                </span>
                <button
                  onClick={() => updateAwayMode(myFlat, false)}
                  className="shrink-0 rounded-lg bg-indigo-700 px-2.5 py-1 text-[11px] font-bold text-white"
                >
                  I&apos;m Back
                </button>
              </div>
            )}
            {/* LIVE GATE APPROVAL ALERT */}
            {pendingApprovals.map((v) => (
              <div
                key={v.id}
                className="animate-pulse-ring overflow-hidden rounded-3xl border-2 border-amber-400 bg-white shadow-card"
              >
                <div className="flex items-center justify-between bg-amber-50 px-5 py-2.5">
                  <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-amber-800">
                    <Bell className="h-3.5 w-3.5 animate-bounce" />
                    Visitor Waiting at Gate
                  </span>
                  <span className="text-[11px] font-semibold text-amber-700">{formatRelativeTime(v.createdAt)}</span>
                </div>
                <div className="p-5">
                  <div className="flex items-center gap-4">
                    {v.photoDataUrl ? (
                      <img
                        src={v.photoDataUrl}
                        alt={v.name}
                        className="h-16 w-16 rounded-2xl object-cover ring-2 ring-slate-100"
                      />
                    ) : (
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-xl font-extrabold text-amber-800">
                        {v.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-lg font-extrabold text-slate-900">{v.name}</h3>
                      <p className="text-sm font-medium text-slate-600">
                        {v.company ? `${v.company} • ` : ''}
                        <span className="capitalize">{v.type}</span>
                      </p>
                      <div className="mt-1 flex flex-wrap gap-2 text-xs text-slate-500">
                        {v.vehicleNumber && <span>Vehicle: {v.vehicleNumber}</span>}
                        {v.note && <span>• {v.note}</span>}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <button
                      onClick={() => updateVisitorStatus(v.id, 'denied')}
                      className="flex items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700 transition hover:bg-rose-100 active:scale-[0.98]"
                    >
                      <XCircle className="h-5 w-5" />
                      Deny Entry
                    </button>
                    <button
                      onClick={() => updateVisitorStatus(v.id, 'approved')}
                      className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98]"
                    >
                      <CheckCircle2 className="h-5 w-5" />
                      Allow In
                    </button>
                  </div>
                </div>
              </div>
            ))}

            {/* Wrong Parking Alert for MY Flat */}
            {myParkingAlerts.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between gap-3 rounded-2xl border-2 border-rose-400 bg-rose-50 p-4 shadow-soft"
              >
                <div>
                  <p className="text-xs font-extrabold uppercase text-rose-700">Wrong Parking Alert</p>
                  <p className="text-sm font-bold text-slate-900">
                    Vehicle <span className="font-mono">{a.vehicleNumber}</span>
                  </p>
                  <p className="text-xs text-slate-600">{a.locationNote}</p>
                </div>
                <button
                  onClick={() => resolveParkingAlert(a.id)}
                  className="shrink-0 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white"
                >
                  Moved ✓
                </button>
              </div>
            ))}

            {/* Parcels Waiting at Gate for MY Flat */}
            {myParcels.length > 0 && (
              <section className="space-y-2">
                <h2 className="px-1 text-sm font-bold text-slate-800">Parcels at Main Gate ({myParcels.length})</h2>
                {myParcels.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-soft"
                  >
                    <div className="flex items-center gap-3">
                      {p.photoDataUrl ? (
                        <img src={p.photoDataUrl} alt={p.company} className="h-12 w-12 rounded-xl object-cover" />
                      ) : (
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-200 text-amber-800">
                          <Package className="h-6 w-6" />
                        </div>
                      )}
                      <div>
                        <p className="text-sm font-extrabold text-slate-900">
                          {p.company} • {p.count} parcel(s)
                        </p>
                        <p className="text-xs text-slate-600">
                          {p.note || 'Left at Gate'} • {formatRelativeTime(p.createdAt)}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => markParcelCollected(p.id)}
                      className="shrink-0 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white"
                    >
                      Collected
                    </button>
                  </div>
                ))}
              </section>
            )}

            {/* Quick Pre-Approve Grid */}
            <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-soft">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">Pre-Approve Entry</h2>
                <span className="text-xs font-medium text-brand-700">Instant QR + 6-digit code</span>
              </div>
              <div className="grid grid-cols-4 gap-2.5">
                {VISITOR_TYPES.map((vt) => (
                  <button
                    key={vt.id}
                    onClick={() => setPreApproveType(vt.id)}
                    className={cn(
                      'flex flex-col items-center gap-2 rounded-2xl border py-3.5 text-xs font-bold transition active:scale-95',
                      vt.color
                    )}
                  >
                    {vt.icon}
                    {vt.label}
                  </button>
                ))}
              </div>
            </section>

            {/* Active Pre-Approved Passes */}
            {activePasses.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="px-1 text-sm font-bold text-slate-800">Active Gate Passes</h2>
                {activePasses.slice(0, 2).map((pass) => (
                  <button
                    key={pass.id}
                    onClick={() => setActivePassModal(pass)}
                    className="flex w-full items-center justify-between rounded-2xl border border-brand-200 bg-gradient-to-r from-brand-700 to-brand-600 p-4 text-left text-white shadow-sm transition hover:opacity-95"
                  >
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-100">
                        {pass.type} pass • tap for QR
                      </span>
                      <p className="mt-0.5 text-base font-extrabold">{pass.name}</p>
                      <p className="mt-1 font-mono text-xl font-black tracking-[0.22em] text-brand-100">
                        {pass.passcode}
                      </p>
                    </div>
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/15">
                      <QrCode className="h-7 w-7" />
                    </div>
                  </button>
                ))}
              </section>
            )}

            {/* Quick Broadcast Button (Report issue / Whose car?) */}
            <button
              onClick={() => {
                setTab('community');
                setCommSection('feed');
              }}
              className="flex w-full items-center justify-between rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3 text-left transition hover:bg-brand-100"
            >
              <div>
                <p className="text-xs font-extrabold text-brand-800">Broadcast to Society &amp; Admin</p>
                <p className="text-[11px] text-slate-600">Water/flush issue, snap a photo &amp; ask “Whose car?”</p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-3 py-1.5 text-[11px] font-bold text-white">
                Post
                {unreadFeedCount > 0 && (
                  <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-extrabold text-white">
                    {unreadFeedCount}
                  </span>
                )}
              </span>
            </button>

            {/* Quick Summary Cards */}
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setTab('help')}
                className="rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-soft transition hover:border-brand-300"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500">Daily Help Inside</span>
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                </div>
                <p className="mt-2 text-2xl font-extrabold text-slate-900">
                  {state.dailyHelp.filter((h) => h.isInside && h.assignedFlats.includes(myFlat)).length}
                </p>
                <p className="text-[11px] text-slate-500">Assigned to {myFlat}</p>
              </button>

              <button
                onClick={() => setTab('dues')}
                className="rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-soft transition hover:border-brand-300"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500">Maintenance Dues</span>
                  <IndianRupee className="h-4 w-4 text-brand-700" />
                </div>
                <p className="mt-2 text-2xl font-extrabold text-slate-900">
                  {duesCount > 0 ? formatCurrency(myBills.find((b) => b.status === 'due')?.amount || 0) : 'Paid'}
                </p>
                <p className="text-[11px] text-slate-500">
                  {duesCount > 0 ? 'Zero-fee UPI QR ready' : 'All bills cleared'}
                </p>
              </button>
            </div>

            {/* Latest Notice */}
            {state.notices[0] && (
              <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-soft">
                <div className="mb-1.5 flex items-center justify-between">
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[10px] font-bold uppercase',
                      state.notices[0].priority === 'urgent'
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-brand-100 text-brand-700'
                    )}
                  >
                    {state.notices[0].priority} Notice
                  </span>
                  <button
                    onClick={() => {
                      setTab('community');
                      setCommSection('notices');
                    }}
                    className="text-xs font-semibold text-brand-700"
                  >
                    View all
                  </button>
                </div>
                <h3 className="text-sm font-bold text-slate-900">{state.notices[0].title}</h3>
                <p className="mt-1 line-clamp-2 text-xs text-slate-600">{state.notices[0].body}</p>
              </section>
            )}
          </div>
        )}

        {/* GATE / ACTIVITY TAB */}
        {tab === 'gate' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-slate-900">Gate Activity</h2>
              <button
                onClick={() => setPreApproveType('guest')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-brand-800"
              >
                <Plus className="h-4 w-4" />
                Invite
              </button>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1">
              {(['all', 'pending', 'pre_approved', 'checked_in', 'checked_out'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setGateFilter(f)}
                  className={cn(
                    'shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition',
                    gateFilter === f
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  )}
                >
                  {f === 'all' ? 'All' : f.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              {filteredVisitors.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                  No visitor entries matching this filter.
                </div>
              ) : (
                filteredVisitors.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-soft"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-sm font-bold text-slate-700">
                          {v.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-900">{v.name}</p>
                          <p className="text-xs text-slate-500">
                            {v.company ? `${v.company} • ` : ''}
                            <span className="capitalize">{v.type}</span>
                            {v.vehicleNumber ? ` • ${v.vehicleNumber}` : ''}
                          </p>
                        </div>
                      </div>
                      {statusBadge(v.status)}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {v.checkInAt ? `In ${formatTime(v.checkInAt)}` : formatRelativeTime(v.createdAt)}
                        {v.checkOutAt ? ` • Out ${formatTime(v.checkOutAt)}` : ''}
                      </span>

                      <div className="flex items-center gap-2">
                        {v.status === 'pre_approved' && (
                          <button
                            onClick={() => setActivePassModal(v)}
                            className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2.5 py-1 font-bold text-brand-700 hover:bg-brand-100"
                          >
                            <QrCode className="h-3.5 w-3.5" />
                            Show Pass
                          </button>
                        )}
                        {v.status === 'pending' && (
                          <>
                            <button
                              onClick={() => updateVisitorStatus(v.id, 'denied')}
                              className="rounded-lg bg-rose-50 px-2.5 py-1 font-bold text-rose-700"
                            >
                              Deny
                            </button>
                            <button
                              onClick={() => updateVisitorStatus(v.id, 'approved')}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1 font-bold text-white"
                            >
                              Approve
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* DAILY HELP TAB */}
        {tab === 'help' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">Daily Help &amp; Staff</h2>
              <p className="text-xs text-slate-500">Live entry/exit attendance updated by Security Gate.</p>
            </div>

            <div className="space-y-3">
              {state.dailyHelp.map((h) => {
                const assigned = h.assignedFlats.includes(myFlat);
                return (
                  <div
                    key={h.id}
                    className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-soft"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div
                          className="relative flex h-12 w-12 items-center justify-center rounded-2xl text-sm font-extrabold text-white"
                          style={{ backgroundColor: h.avatarColor }}
                        >
                          {h.name.slice(0, 2).toUpperCase()}
                          <span
                            className={cn(
                              'absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white',
                              h.isInside ? 'bg-emerald-500' : 'bg-slate-300'
                            )}
                          />
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <h3 className="text-sm font-bold text-slate-900">{h.name}</h3>
                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                              {h.role}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                            <span className="flex items-center gap-0.5 font-semibold text-amber-600">
                              <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                              {h.rating}
                            </span>
                            <span>• {h.attendanceDaysThisMonth} days this month</span>
                          </div>
                        </div>
                      </div>

                      <span
                        className={cn(
                          'rounded-full px-2.5 py-1 text-[11px] font-bold',
                          h.isInside ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                        )}
                      >
                        {h.isInside ? 'Inside' : 'Outside'}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                      <span className="text-[11px] text-slate-500">
                        {h.isInside
                          ? `Entered at ${formatTime(h.lastEntryAt)}`
                          : `Last exit ${formatTime(h.lastExitAt)}`}
                      </span>
                      <div className="flex items-center gap-2">
                        <a
                          href={`tel:${h.phone}`}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          Call
                        </a>
                        <button
                          onClick={() => toggleAssignDailyHelpFlat(h.id, myFlat)}
                          className={cn(
                            'rounded-xl px-3 py-1.5 text-xs font-bold transition',
                            assigned
                              ? 'bg-brand-50 text-brand-700 hover:bg-brand-100'
                              : 'bg-slate-900 text-white hover:bg-slate-800'
                          )}
                        >
                          {assigned ? 'My Flat ✓' : '+ Add to Flat'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* COMMUNITY TAB */}
        {tab === 'community' && (
          <div className="space-y-4">
            <h2 className="text-lg font-extrabold text-slate-900">Community</h2>

            <div className="flex gap-1 overflow-x-auto rounded-2xl bg-slate-200/70 p-1">
              {(
                [
                  { id: 'feed', label: 'Buzz' },
                  { id: 'notices', label: 'Notices' },
                  { id: 'polls', label: 'Polls' },
                  { id: 'complaints', label: 'Help' },
                  { id: 'amenities', label: 'Book' },
                  { id: 'directory', label: 'More' }
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  onClick={() => setCommSection(item.id)}
                  className={cn(
                    'relative flex-1 shrink-0 rounded-xl px-2.5 py-2 text-[11px] font-bold transition',
                    commSection === item.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  )}
                >
                  {item.label}
                  {item.id === 'feed' && unreadFeedCount > 0 && (
                    <span className="absolute right-0.5 top-0.5 h-2.5 w-2.5 rounded-full bg-rose-600 ring-2 ring-white" />
                  )}
                </button>
              ))}
            </div>

            {commSection === 'feed' && <SocietyFeed />}

            {commSection === 'notices' && (
              <div className="space-y-3">
                {state.notices.map((n) => (
                  <div key={n.id} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-soft">
                    <div className="mb-2 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            'rounded-full px-2 py-0.5 text-[10px] font-bold uppercase',
                            n.priority === 'urgent'
                              ? 'bg-rose-100 text-rose-700'
                              : n.priority === 'important'
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-slate-100 text-slate-600'
                          )}
                        >
                          {n.priority}
                        </span>
                        <span className="text-[11px] font-medium text-slate-500">{n.category}</span>
                      </div>
                      <span className="text-[11px] text-slate-400">{formatRelativeTime(n.createdAt)}</span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">{n.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{n.body}</p>
                    {n.attachmentType === 'image' && n.attachmentDataUrl && (
                      <a href={n.attachmentDataUrl} target="_blank" rel="noreferrer" className="mt-2.5 block">
                        <img
                          src={n.attachmentDataUrl}
                          alt={n.attachmentName || 'Notice image'}
                          className="max-h-60 w-full rounded-xl object-cover ring-1 ring-slate-200"
                        />
                      </a>
                    )}
                    <div className="mt-2 flex flex-wrap gap-2">
                      {n.attachmentType === 'pdf' && n.attachmentDataUrl && (
                        <a
                          href={n.attachmentDataUrl}
                          download={n.attachmentName || 'notice.pdf'}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-800 hover:bg-brand-100"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {n.attachmentName || 'Download PDF'}
                        </a>
                      )}
                      {n.attachmentLink && (
                        <a
                          href={n.attachmentLink}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-800 hover:bg-sky-100"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Open Attached Document →
                        </a>
                      )}
                    </div>
                    <p className="mt-2.5 text-[11px] font-medium text-slate-400">— {n.authorName}</p>
                  </div>
                ))}
              </div>
            )}

            {commSection === 'polls' && (
              <div className="space-y-3">
                {state.polls.map((poll) => {
                  const totalVotes = poll.options.reduce((sum, o) => sum + o.votes.length, 0);
                  const myVote = poll.options.find((o) => o.votes.includes(user.id))?.id;
                  return (
                    <div key={poll.id} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-soft">
                      <h3 className="text-sm font-bold text-slate-900">{poll.question}</h3>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {totalVotes} vote(s) • Ends {formatDate(poll.closesAt)}
                      </p>
                      <div className="mt-3 space-y-2">
                        {poll.options.map((opt) => {
                          const pct = totalVotes ? Math.round((opt.votes.length / totalVotes) * 100) : 0;
                          const selected = myVote === opt.id;
                          return (
                            <button
                              key={opt.id}
                              onClick={() => votePoll(poll.id, opt.id, user.id)}
                              className={cn(
                                'relative w-full overflow-hidden rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition',
                                selected ? 'border-brand-500 text-brand-900' : 'border-slate-200 text-slate-700 hover:border-slate-300'
                              )}
                            >
                              <div
                                className={cn(
                                  'absolute inset-y-0 left-0 transition-all duration-300',
                                  selected ? 'bg-brand-100' : 'bg-slate-100'
                                )}
                                style={{ width: `${pct}%` }}
                              />
                              <div className="relative flex items-center justify-between">
                                <span className="flex items-center gap-1.5">
                                  {selected && <Check className="h-3.5 w-3.5 text-brand-700" />}
                                  {opt.text}
                                </span>
                                <span className="font-bold">{pct}%</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {commSection === 'complaints' && (
              <div className="space-y-3">
                <button
                  onClick={() => setShowComplaintModal(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-700 px-4 py-3 text-xs font-bold text-white shadow-sm hover:bg-brand-800"
                >
                  <MessageSquarePlus className="h-4 w-4" />
                  Raise Helpdesk Ticket
                </button>

                {state.complaints
                  .filter((c) => c.flatNumber === myFlat)
                  .map((c) => (
                    <div key={c.id} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-soft">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-slate-500">{c.category}</span>
                        <span
                          className={cn(
                            'rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase',
                            c.status === 'resolved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : c.status === 'in_progress'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-sky-100 text-sky-800'
                          )}
                        >
                          {c.status.replace('_', ' ')}
                        </span>
                      </div>
                      <h3 className="mt-1 text-sm font-bold text-slate-900">{c.title}</h3>
                      <p className="mt-1 text-xs text-slate-600">{c.description}</p>
                      {c.adminReply && (
                        <div className="mt-2.5 rounded-xl bg-brand-50 p-2.5 text-xs text-brand-900">
                          <strong>Admin Reply:</strong> {c.adminReply}
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            )}

            {commSection === 'directory' && (
              <div className="space-y-4">
                {/* Society Carpool Board */}
                <div className="rounded-2xl border border-brand-200 bg-white p-4 shadow-soft">
                  <div className="mb-2 flex items-center gap-2">
                    <Car className="h-4 w-4 text-brand-700" />
                    <h3 className="text-sm font-bold text-slate-900">Society Carpool Board</h3>
                  </div>
                  <p className="mb-3 text-[11px] text-slate-500">
                    Share rides to office, metro or airport strictly with verified neighbours.
                  </p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!cpTo.trim()) return;
                      addCarpool({
                        postedByName: user.name,
                        flatNumber: myFlat,
                        from: state.settings.societyName,
                        to: cpTo.trim(),
                        whenText: cpWhen.trim() || 'Today',
                        seatsTotal: Math.max(1, Number(cpSeats) || 2),
                        note: cpNote.trim() || undefined
                      });
                      setCpTo('');
                      setCpNote('');
                    }}
                    className="space-y-2 rounded-xl bg-slate-50 p-3"
                  >
                    <input
                      required
                      value={cpTo}
                      onChange={(e) => setCpTo(e.target.value)}
                      placeholder="Destination (e.g. BKC / Andheri / Airport)"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        value={cpWhen}
                        onChange={(e) => setCpWhen(e.target.value)}
                        placeholder="When?"
                        className="col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      />
                      <input
                        type="number"
                        min={1}
                        max={6}
                        value={cpSeats}
                        onChange={(e) => setCpSeats(Number(e.target.value) || 1)}
                        placeholder="Seats"
                        className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                      />
                    </div>
                    <input
                      value={cpNote}
                      onChange={(e) => setCpNote(e.target.value)}
                      placeholder="Note (e.g. Own car • fuel split ₹80)"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                    <button className="w-full rounded-xl bg-brand-700 py-2 text-xs font-bold text-white">
                      + Post Carpool Ride
                    </button>
                  </form>

                  <div className="mt-3 space-y-2">
                    {state.carpools.map((r) => {
                      const seatsLeft = Math.max(0, r.seatsTotal - r.seatsTakenByFlats.length);
                      const joined = r.seatsTakenByFlats.includes(myFlat);
                      const isMine = r.flatNumber === myFlat;
                      return (
                        <div key={r.id} className="rounded-xl border border-slate-200 bg-white p-3 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-extrabold text-slate-900">
                                {r.from} → {r.to}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {r.whenText} • Flat {r.flatNumber} ({r.postedByName})
                              </p>
                              {r.note && <p className="mt-0.5 text-[11px] text-slate-600">{r.note}</p>}
                            </div>
                            <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-800">
                              {seatsLeft} left
                            </span>
                          </div>
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <span className="text-[10px] text-slate-400">
                              {r.seatsTakenByFlats.length > 0 ? `Joined: ${r.seatsTakenByFlats.join(', ')}` : 'No riders yet'}
                            </span>
                            {isMine ? (
                              <button
                                onClick={() => deleteCarpool(r.id)}
                                className="rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700"
                              >
                                Remove
                              </button>
                            ) : (
                              <button
                                disabled={!joined && seatsLeft === 0}
                                onClick={() => toggleJoinCarpool(r.id, myFlat)}
                                className={cn(
                                  'rounded-lg px-3 py-1 text-[11px] font-bold disabled:opacity-40',
                                  joined ? 'bg-slate-200 text-slate-800' : 'bg-emerald-600 text-white'
                                )}
                              >
                                {joined ? 'Leave Seat' : 'Reserve Seat'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Report Wrong Parking */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!parkPlate.trim()) return;
                    reportWrongParking(parkPlate, parkLoc || 'Blocking parking slot');
                    setParkPlate('');
                    setParkLoc('');
                  }}
                  className="rounded-2xl border border-rose-200 bg-white p-4 shadow-soft"
                >
                  <div className="mb-2 flex items-center gap-2">
                    <Car className="h-4 w-4 text-rose-600" />
                    <h3 className="text-sm font-bold text-slate-900">Wrong Parking Alert</h3>
                  </div>
                  <p className="mb-2.5 text-[11px] text-slate-500">
                    Alerts the owner&apos;s flat privately without showing their phone number.
                  </p>
                  <div className="space-y-2">
                    <input
                      required
                      value={parkPlate}
                      onChange={(e) => setParkPlate(e.target.value)}
                      placeholder="Vehicle No. (e.g. MH 02 MJ 4821)"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs"
                    />
                    <input
                      value={parkLoc}
                      onChange={(e) => setParkLoc(e.target.value)}
                      placeholder="Where? (e.g. Blocking slot A-402)"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                    <button className="w-full rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white">
                      Send Wrong Parking Alert
                    </button>
                  </div>
                </form>

                {/* Emergency & Vendor Directory */}
                <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-soft">
                  <h3 className="mb-3 text-sm font-bold text-slate-900">Emergency &amp; Vendor Directory</h3>
                  <div className="space-y-2">
                    {state.vendors.map((vnd) => (
                      <div key={vnd.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
                        <div>
                          <p className="text-xs font-bold text-slate-900">{vnd.name}</p>
                          <p className="text-[11px] text-slate-500">
                            {vnd.category} • {vnd.note || vnd.phone}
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
              </div>
            )}

            {commSection === 'amenities' && (
              <div className="space-y-3">
                <button
                  onClick={() => setShowBookingModal(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-700 px-4 py-3 text-xs font-bold text-white shadow-sm hover:bg-brand-800"
                >
                  <Calendar className="h-4 w-4" />
                  Book Society Amenity
                </button>

                {state.bookings
                  .filter((b) => b.flatNumber === myFlat)
                  .map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-soft"
                    >
                      <div>
                        <p className="text-sm font-bold text-slate-900">{b.amenity}</p>
                        <p className="text-xs text-slate-500">
                          {b.date} • {b.slot}
                        </p>
                      </div>
                      {b.status === 'confirmed' ? (
                        <button
                          onClick={() => cancelBooking(b.id)}
                          className="rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700"
                        >
                          Cancel
                        </button>
                      ) : (
                        <span className="text-xs font-semibold text-slate-400">Cancelled</span>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}

        {/* DUES TAB (Zero-fee UPI QR + Receipt Upload) */}
        {tab === 'dues' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">Maintenance &amp; Dues</h2>
              <p className="text-xs text-slate-500">0% transaction fees — pay directly via society UPI QR &amp; upload UTR.</p>
            </div>

            {myBills.map((bill) => (
              <div key={bill.id} className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-soft">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs font-semibold text-slate-500">{bill.monthLabel}</p>
                    <p className="mt-0.5 text-2xl font-extrabold text-slate-900">{formatCurrency(bill.amount)}</p>
                    <p className="text-xs text-slate-500">Due: {bill.dueDate}</p>
                  </div>
                  <span
                    className={cn(
                      'rounded-full px-3 py-1 text-[11px] font-bold',
                      bill.status === 'paid'
                        ? 'bg-emerald-100 text-emerald-800'
                        : bill.status === 'verification_pending'
                        ? 'bg-amber-100 text-amber-800'
                        : bill.status === 'rejected'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-slate-900 text-white'
                    )}
                  >
                    {bill.status === 'verification_pending'
                      ? 'Verifying'
                      : bill.status.toUpperCase()}
                  </span>
                </div>

                <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3">
                  {bill.breakdown.map((item) => (
                    <div key={item.label} className="flex justify-between text-xs text-slate-600">
                      <span>{item.label}</span>
                      <span className="font-semibold text-slate-800">{formatCurrency(item.amount)}</span>
                    </div>
                  ))}
                </div>

                {bill.rejectReason && (
                  <div className="mt-3 rounded-xl bg-rose-50 p-3 text-xs text-rose-700">
                    Rejected: {bill.rejectReason}. Please re-submit proof.
                  </div>
                )}

                {bill.status === 'paid' && (
                  <div className="mt-3 space-y-2">
                    <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">
                      <Receipt className="h-4 w-4" />
                      Paid • UTR: {bill.utrNumber || 'Verified'} • by {bill.verifiedBy || 'Admin'}
                    </div>
                    <button
                      onClick={() =>
                        openPrintableReceipt({
                          bill,
                          societyName: state.settings.societyName,
                          residentName: user.name
                        })
                      }
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-brand-200 bg-brand-50 py-2.5 text-xs font-bold text-brand-800 hover:bg-brand-100"
                    >
                      <Download className="h-4 w-4" />
                      Download PDF Receipt
                    </button>
                  </div>
                )}

                {bill.status === 'verification_pending' && (
                  <div className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                    Proof submitted (UTR: <strong>{bill.utrNumber}</strong>). Waiting for Admin verification.
                  </div>
                )}

                {(bill.status === 'due' || bill.status === 'rejected') && (
                  <button
                    onClick={() => setPayingBill(bill)}
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-700 px-4 py-3 text-sm font-bold text-white transition hover:bg-brand-800"
                  >
                    <QrCode className="h-4 w-4" />
                    Pay with Zero-Fee UPI QR
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* PROFILE TAB */}
        {tab === 'profile' && (
          <div className="space-y-4">
            <div className="flex items-center gap-4 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-soft">
              <div
                className="flex h-14 w-14 items-center justify-center rounded-2xl text-lg font-extrabold text-white"
                style={{ backgroundColor: user.avatarColor }}
              >
                {user.avatarInitials}
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-lg font-extrabold text-slate-900">{user.name}</h2>
                <p className="text-xs text-slate-500">
                  Flat {myFlat} • {user.email}
                </p>
                <p className="text-xs text-slate-500">{user.phone}</p>
              </div>
            </div>

            {/* My Flat Summary (synced from Admin records) */}
            {(() => {
              const myFlatInfo = state.flats.find((f) => f.flatNumber === myFlat);
              if (!myFlatInfo) return null;
              return (
                <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-soft">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">My Flat Record ({myFlat})</h3>
                    <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700">
                      {myFlatInfo.occupancy === 'Tenant' ? 'Rented' : myFlatInfo.occupancy}
                    </span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-xl bg-slate-50 px-3 py-2">
                      <p className="text-[10px] font-semibold uppercase text-slate-400">Family Members</p>
                      <p className="font-bold text-slate-900">{myFlatInfo.membersCount}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 px-3 py-2">
                      <p className="text-[10px] font-semibold uppercase text-slate-400">Vehicles</p>
                      <p className="font-bold text-slate-900">
                        {myFlatInfo.vehiclesCount ?? myFlatInfo.vehicles.length}
                      </p>
                    </div>
                  </div>
                  {(myFlatInfo.memberEmails || []).length > 0 && (
                    <div className="mt-2.5 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                      <p className="text-[10px] font-semibold uppercase text-slate-400">
                        Authorized Logins ({(myFlatInfo.memberEmails || []).length})
                      </p>
                      <p className="mt-0.5 break-all font-medium text-slate-700">
                        {(myFlatInfo.memberEmails || []).join(', ')}
                      </p>
                    </div>
                  )}
                  <div className="mt-2.5 rounded-xl bg-slate-50 px-3 py-2.5 text-xs">
                    <p className="mb-1.5 text-[10px] font-semibold uppercase text-slate-400">
                      Child Exit Permission (Main Gate)
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'ask', label: 'Ask First' },
                          { id: 'allowed', label: 'Allowed' },
                          { id: 'blocked', label: 'No Alone' }
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          onClick={() => updateChildExitPolicy(myFlat, opt.id)}
                          className={cn(
                            'rounded-lg py-1.5 text-[11px] font-bold transition',
                            (myFlatInfo.childExitPolicy || 'ask') === opt.id
                              ? opt.id === 'allowed'
                                ? 'bg-emerald-600 text-white'
                                : opt.id === 'blocked'
                                ? 'bg-rose-600 text-white'
                                : 'bg-amber-500 text-white'
                              : 'bg-white text-slate-600 ring-1 ring-slate-200'
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {/* Away / Vacation Mode */}
                  <div className="mt-2.5 rounded-xl bg-slate-50 px-3 py-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-[10px] font-semibold uppercase text-slate-400">Away / Vacation Mode</p>
                        <p className="text-[11px] text-slate-600">
                          {myFlatInfo.awayMode ? 'Active — Guards double-check visitors' : 'Off — Normal gate approvals'}
                        </p>
                      </div>
                      <button
                        onClick={() => updateAwayMode(myFlat, !myFlatInfo.awayMode, awayDateDraft)}
                        className={cn(
                          'rounded-full px-3.5 py-1.5 text-[11px] font-extrabold transition',
                          myFlatInfo.awayMode ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-700'
                        )}
                      >
                        {myFlatInfo.awayMode ? 'ON' : 'OFF'}
                      </button>
                    </div>
                    {!myFlatInfo.awayMode && (
                      <input
                        type="date"
                        value={awayDateDraft}
                        onChange={(e) => setAwayDateDraft(e.target.value)}
                        className="mt-2 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px]"
                        title="Optional return date"
                      />
                    )}
                  </div>

                  {/* Subtle reminder of Silent Duress feature */}
                  <div className="mt-2.5 rounded-xl bg-slate-50 px-3 py-2 text-[10px] leading-relaxed text-slate-500">
                    <strong className="text-slate-700">Hidden Safety Feature:</strong> During an incoming gate ring,
                    press &amp; hold <strong>ALLOW IN</strong> for 1.5s to approve quietly while sending a{' '}
                    <strong>Silent Duress</strong> alert to Security &amp; Admin.
                  </div>

                  {myFlatInfo.medicalEmergencyNote && (
                    <div className="mt-2.5 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-800">
                      <strong>Medical / Emergency Note:</strong> {myFlatInfo.medicalEmergencyNote}
                      {myFlatInfo.emergencyContact && (
                        <p className="mt-0.5 text-[11px]">Emergency Contact: {myFlatInfo.emergencyContact}</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Push, Install & Theme Actions */}
            <div className="grid grid-cols-3 gap-2.5">
              <button
                onClick={handleEnablePush}
                className="flex items-center justify-center gap-1.5 rounded-2xl border border-brand-200 bg-brand-50 px-2 py-3 text-xs font-bold text-brand-800 hover:bg-brand-100"
              >
                <Bell className="h-4 w-4" />
                Alerts
              </button>
              <button
                onClick={() => setShowTheme(true)}
                className="flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-2 py-3 text-xs font-bold text-slate-800 hover:bg-slate-50"
              >
                <Palette className="h-4 w-4 text-brand-700" />
                Theme
              </button>
              <button
                onClick={() => setShowInstall(true)}
                className="flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-2 py-3 text-xs font-bold text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-4 w-4" />
                Install
              </button>
            </div>

            {/* Vehicles */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-soft">
              <h3 className="text-sm font-bold text-slate-900">My Vehicles</h3>
              <div className="mt-2.5 space-y-2">
                {(user.vehicles || []).map((v) => (
                  <div key={v.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
                    <span className="font-mono font-bold text-slate-800">{v.number}</span>
                    <span className="capitalize text-slate-500">{v.type}</span>
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newVehicle.trim()) return;
                  addVehicleToCurrentUser(newVehicle, newVehicleType);
                  setNewVehicle('');
                }}
                className="mt-3 flex gap-2"
              >
                <input
                  value={newVehicle}
                  onChange={(e) => setNewVehicle(e.target.value)}
                  placeholder="KA 01 AB 1234"
                  className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-brand-600"
                />
                <select
                  value={newVehicleType}
                  onChange={(e) => setNewVehicleType(e.target.value as 'car' | 'bike')}
                  className="rounded-xl border border-slate-200 bg-white px-2 text-xs"
                >
                  <option value="car">Car</option>
                  <option value="bike">Bike</option>
                </select>
                <button className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white">Add</button>
              </form>
            </div>

            {/* Family Members */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-soft">
              <h3 className="text-sm font-bold text-slate-900">Family Members</h3>
              <div className="mt-2.5 space-y-2">
                {(user.family || []).map((f) => (
                  <div key={f.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
                    <span className="font-semibold text-slate-800">{f.name}</span>
                    <span className="text-slate-500">{f.relation}</span>
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newFamName.trim()) return;
                  addFamilyMemberToCurrentUser(newFamName, newFamRel);
                  setNewFamName('');
                }}
                className="mt-3 flex gap-2"
              >
                <input
                  value={newFamName}
                  onChange={(e) => setNewFamName(e.target.value)}
                  placeholder="Member name"
                  className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-brand-600"
                />
                <input
                  value={newFamRel}
                  onChange={(e) => setNewFamRel(e.target.value)}
                  placeholder="Relation"
                  className="w-24 rounded-xl border border-slate-200 px-2 py-2 text-xs outline-none"
                />
                <button className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white">Add</button>
              </form>
            </div>

            <button
              onClick={logout}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-rose-600 hover:bg-rose-50"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>

            <p className="pb-4 pt-12 text-center text-[10px] font-medium tracking-wide text-slate-400">
              Developer: Hemant Daukar
            </p>
          </div>
        )}
      </main>

      {/* Bottom Tab Bar */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto grid max-w-2xl grid-cols-6 px-1 py-1.5">
          {(
            [
              { id: 'home', label: 'Home', icon: Home, badge: pendingApprovals.length },
              { id: 'gate', label: 'Activity', icon: Clock, badge: 0 },
              { id: 'help', label: 'Help', icon: UserCheck, badge: 0 },
              { id: 'community', label: 'Social', icon: Users, badge: unreadFeedCount },
              { id: 'dues', label: 'Dues', icon: IndianRupee, badge: duesCount },
              { id: 'profile', label: 'Profile', icon: User, badge: 0 }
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
                  active ? 'text-brand-700' : 'text-slate-400 hover:text-slate-600'
                )}
              >
                <Icon className={cn('h-5 w-5', active && 'stroke-[2.4]')} />
                {item.label}
                {item.badge > 0 && (
                  <span className="absolute right-3 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-extrabold text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Pre-Approve Visitor Modal */}
      {preApproveType && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-4 backdrop-blur-sm sm:items-center">
          <form
            onSubmit={handleCreatePass}
            className="w-full max-w-md animate-slide-up rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-extrabold capitalize text-slate-900">Pre-Approve {preApproveType}</h3>
              <button
                type="button"
                onClick={() => setPreApproveType(null)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Visitor Name *</label>
                <input
                  required
                  value={vName}
                  onChange={(e) => setVName(e.target.value)}
                  placeholder="e.g. Rahul Verma"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-600"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Phone</label>
                  <input
                    value={vPhone}
                    onChange={(e) => setVPhone(e.target.value)}
                    placeholder="+91 98..."
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Company (opt)</label>
                  <input
                    value={vCompany}
                    onChange={(e) => setVCompany(e.target.value)}
                    placeholder={preApproveType === 'delivery' ? 'Swiggy / Amazon' : preApproveType === 'cab' ? 'Uber / Ola' : 'Guest'}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-600"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Vehicle No.</label>
                  <input
                    value={vVehicle}
                    onChange={(e) => setVVehicle(e.target.value)}
                    placeholder="KA 01 ..."
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Purpose</label>
                  <input
                    value={vPurpose}
                    onChange={(e) => setVPurpose(e.target.value)}
                    placeholder="Dinner / Parcel"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-600"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="mt-5 w-full rounded-2xl bg-brand-700 px-4 py-3 text-sm font-bold text-white hover:bg-brand-800"
            >
              Generate QR &amp; 6-Digit Passcode
            </button>
          </form>
        </div>
      )}

      {/* Active Gate Pass QR Modal */}
      {activePassModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm animate-slide-up overflow-hidden rounded-3xl bg-white text-center shadow-2xl">
            <div className="bg-brand-700 px-6 py-5 text-white">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold uppercase">
                  {activePassModal.type} Pass
                </span>
                <button onClick={() => setActivePassModal(null)} className="rounded-full p-1 hover:bg-white/20">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <h3 className="mt-2 text-xl font-extrabold">{activePassModal.name}</h3>
              <p className="text-xs text-brand-100">
                Flat {activePassModal.flatNumber} • {state.settings.societyName}
              </p>
            </div>
            <div className="flex flex-col items-center p-6">
              <QrCodeView value={`GATEFLOW:${activePassModal.passcode}:${activePassModal.flatNumber}`} size={185} />
              <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-400">6-Digit Gate Passcode</p>
              <p className="mt-1 font-mono text-3xl font-black tracking-[0.25em] text-slate-900">
                {activePassModal.passcode}
              </p>
              <button
                onClick={() => handleCopyPassText(activePassModal)}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-bold text-white hover:bg-slate-800"
              >
                <Share2 className="h-4 w-4" />
                Copy Pass for WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Zero-Fee UPI Payment Modal */}
      {payingBill && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/70 p-4 backdrop-blur-sm sm:items-center">
          <div className="max-h-[90vh] w-full max-w-md animate-slide-up overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">Zero-Fee UPI Payment</h3>
                <p className="text-xs text-slate-500">
                  {payingBill.monthLabel} • {formatCurrency(payingBill.amount)}
                </p>
              </div>
              <button onClick={() => setPayingBill(null)} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex flex-col items-center rounded-2xl bg-slate-50 p-4">
              <QrCodeView
                value={buildUpiLink({
                  upiId: state.settings.upiId,
                  payeeName: state.settings.upiName,
                  amount: payingBill.amount,
                  note: `${payingBill.flatNumber} ${payingBill.monthLabel}`
                })}
                size={165}
              />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(state.settings.upiId).catch(() => {});
                  showToast('UPI ID copied!', 'success');
                }}
                className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold text-slate-700 ring-1 ring-slate-200"
              >
                {state.settings.upiId}
                <Copy className="h-3.5 w-3.5 text-brand-700" />
              </button>
              <a
                href={buildUpiLink({
                  upiId: state.settings.upiId,
                  payeeName: state.settings.upiName,
                  amount: payingBill.amount,
                  note: `${payingBill.flatNumber} ${payingBill.monthLabel}`
                })}
                className="mt-2 text-xs font-bold text-brand-700 hover:underline"
              >
                Open in GPay / PhonePe / Paytm →
              </a>
            </div>

            <form onSubmit={handleSubmitProof} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">UTR / UPI Reference No. *</label>
                <input
                  required
                  value={utrNumber}
                  onChange={(e) => setUtrNumber(e.target.value)}
                  placeholder="e.g. 635501928374"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-600"
                />
              </div>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-xs font-semibold text-slate-600 hover:bg-slate-100">
                <Upload className="h-4 w-4 text-brand-700" />
                {receiptUrl ? 'Screenshot attached ✓ (auto-compressed)' : 'Attach Payment Screenshot (optional)'}
                <input type="file" accept="image/*" onChange={handleUploadReceipt} className="hidden" />
              </label>
              <button
                type="submit"
                className="w-full rounded-2xl bg-brand-700 px-4 py-3 text-sm font-bold text-white hover:bg-brand-800"
              >
                Submit Proof for Verification
              </button>
            </form>
          </div>
        </div>
      )}

      {/* SOS Emergency Modal */}
      {showSOSModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-rose-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm animate-slide-up rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2 text-rose-700">
                <AlertTriangle className="h-6 w-6" />
                <h3 className="text-lg font-extrabold">Emergency SOS</h3>
              </div>
              <button onClick={() => setShowSOSModal(false)} className="rounded-full p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-4 text-xs text-slate-600">
              Tap below to send an instant siren alert to <strong>Security Gate</strong> and <strong>Admin</strong> with Flat <strong>{myFlat}</strong>.
            </p>
            <div className="grid grid-cols-2 gap-3">
              {(['Medical', 'Security', 'Fire', 'Lift Stuck'] as SOSAlert['type'][]).map((t) => (
                <button
                  key={t}
                  onClick={() => {
                    triggerSOS(t, `${t} emergency reported from Flat ${myFlat}`);
                    setShowSOSModal(false);
                  }}
                  className="rounded-2xl border-2 border-rose-200 bg-rose-50 px-3 py-4 text-sm font-extrabold text-rose-700 transition hover:bg-rose-600 hover:text-white"
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Raise Complaint Modal */}
      {showComplaintModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-4 backdrop-blur-sm sm:items-center">
          <form onSubmit={handleCreateComplaint} className="w-full max-w-md animate-slide-up rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">Raise Helpdesk Ticket</h3>
              <button type="button" onClick={() => setShowComplaintModal(false)} className="p-1 text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3">
              <select
                value={cCategory}
                onChange={(e) => setCCategory(e.target.value as ComplaintCategory)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
              >
                {(['Plumbing', 'Electrical', 'Security', 'Cleanliness', 'Lift', 'Parking', 'Other'] as const).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <input
                required
                value={cTitle}
                onChange={(e) => setCTitle(e.target.value)}
                placeholder="Short title (e.g. Tap leaking in utility)"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-600"
              />
              <textarea
                rows={3}
                value={cDesc}
                onChange={(e) => setCDesc(e.target.value)}
                placeholder="Describe the issue..."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-600"
              />
            </div>
            <button type="submit" className="mt-4 w-full rounded-2xl bg-brand-700 py-3 text-sm font-bold text-white">
              Submit Ticket
            </button>
          </form>
        </div>
      )}

      {/* Book Amenity Modal */}
      {showBookingModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-4 backdrop-blur-sm sm:items-center">
          <form onSubmit={handleBookAmenity} className="w-full max-w-md animate-slide-up rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">Book Amenity</h3>
              <button type="button" onClick={() => setShowBookingModal(false)} className="p-1 text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3">
              <select
                value={bAmenity}
                onChange={(e) => setBAmenity(e.target.value as AmenityBooking['amenity'])}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
              >
                {AMENITIES.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
              <input
                type="date"
                value={bDate}
                onChange={(e) => setBDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
              <select
                value={bSlot}
                onChange={(e) => setBSlot(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
              >
                <option>06:00 AM - 07:00 AM</option>
                <option>07:00 AM - 08:00 AM</option>
                <option>05:00 PM - 06:00 PM</option>
                <option>06:00 PM - 07:00 PM</option>
                <option>07:00 PM - 09:00 PM</option>
              </select>
            </div>
            <button type="submit" className="mt-4 w-full rounded-2xl bg-brand-700 py-3 text-sm font-bold text-white">
              Confirm Booking
            </button>
          </form>
        </div>
      )}

      {showInstall && <InstallModal onClose={() => setShowInstall(false)} />}
      {showTheme && <ThemeModal onClose={() => setShowTheme(false)} />}
    </div>
  );
};
