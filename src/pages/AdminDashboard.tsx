import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Megaphone,
  MessageSquare,
  Palette,
  PhoneCall,
  Plus,
  Receipt,
  RefreshCw,
  Settings,
  Shield,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  XCircle
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { APP_CONFIG, buildFlatNumber, getAllTowerFloors, getUnitsForFloor } from '../config/app';
import { cn, compressImageFile, exportToCsv, formatCurrency, formatRelativeTime, formatTime } from '../lib/utils';
import { downloadFlatsSampleTemplate, exportFlatsToExcel, parseFlatsSpreadsheet } from '../lib/excel';
import { openPrintableReceipt } from '../lib/receipt';
import type { ComplaintStatus, FlatDirectoryItem, HelpRole, NoticePriority, SocietyExpense, VendorContact } from '../types';
import { isFirebaseConfigured } from '../lib/firebase';
import { ThemeModal } from '../components/ThemeModal';
import { SocietyFeed } from '../components/SocietyFeed';

type AdminTab = 'overview' | 'approvals' | 'feed' | 'residents' | 'guards' | 'admins' | 'notices' | 'complaints' | 'billing' | 'vendors' | 'staff' | 'settings';

export const AdminDashboard: React.FC = () => {
  const {
    state,
    logout,
    addNotice,
    deleteNotice,
    addPoll,
    updateComplaint,
    createBillForAllFlats,
    verifyBillPayment,
    addExpense,
    deleteExpense,
    addVendor,
    deleteVendor,
    addFlat,
    updateFlat,
    toggleFlatPosting,
    bulkImportFlats,
    vacateFlat,
    approveAccessRequest,
    rejectAccessRequest,
    addGuard,
    deleteGuard,
    addCoAdmin,
    deleteCoAdmin,
    isSuperAdmin,
    seedCloudDirectory,
    addDailyHelp,
    updateSOSStatus,
    updateUtilityStatus,
    updateSettings,
    pruneOldVisitorPhotos,
    resetDemoData,
    showToast
  } = useAppStore();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [showTheme, setShowTheme] = useState(false);

  // Notice form (+ free Image / PDF / Google Drive link attachment)
  const [nTitle, setNTitle] = useState('');
  const [nBody, setNBody] = useState('');
  const [nPriority, setNPriority] = useState<NoticePriority>('normal');
  const [nCat, setNCat] = useState<'General' | 'Maintenance' | 'Event' | 'Security' | 'Water & Power'>('General');
  const [nAttachUrl, setNAttachUrl] = useState<string | undefined>();
  const [nAttachType, setNAttachType] = useState<'image' | 'pdf' | undefined>();
  const [nAttachName, setNAttachName] = useState<string | undefined>();
  const [nAttachLink, setNAttachLink] = useState('');

  // Poll form
  const [pollQ, setPollQ] = useState('');
  const [pollOpts, setPollOpts] = useState('Yes\nNo');

  // Billing sub-tabs & expense form
  const [billSection, setBillSection] = useState<'bills' | 'defaulters' | 'ledger'>('bills');
  const [expTitle, setExpTitle] = useState('');
  const [expCat, setExpCat] = useState<SocietyExpense['category']>('Security Salary');
  const [expAmt, setExpAmt] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Vendor form
  const [vndName, setVndName] = useState('');
  const [vndCat, setVndCat] = useState<VendorContact['category']>('Plumber');
  const [vndPhone, setVndPhone] = useState('');
  const [vndNote, setVndNote] = useState('');

  // Billing form
  const [billMonth, setBillMonth] = useState('January 2027');
  const [billAmount, setBillAmount] = useState('3500');
  const [billDue, setBillDue] = useState('2027-01-31');

  // Flat form (Tower / Floor / Flat dropdowns — zero typing errors!) + search + inline edit
  const [fTower, setFTower] = useState<string>('A');
  const [fFloor, setFFloor] = useState<number>(1);
  const [fUnit, setFUnit] = useState<number>(1);
  const fNum = buildFlatNumber(fTower, fFloor, fUnit);
  const [fOwner, setFOwner] = useState('');
  const [fPhone, setFPhone] = useState('');
  const [fEmail, setFEmail] = useState('');
  const [fOcc, setFOcc] = useState<'Owner' | 'Rented' | 'Vacant'>('Owner');
  const [flatSearch, setFlatSearch] = useState('');
  const [editingFlat, setEditingFlat] = useState<FlatDirectoryItem | null>(null);
  const [editVehiclesText, setEditVehiclesText] = useState('');
  const [editMemberEmailsText, setEditMemberEmailsText] = useState('');
  const [excelPreview, setExcelPreview] = useState<FlatDirectoryItem[] | null>(null);
  const [importingExcel, setImportingExcel] = useState(false);

  // Co-Admin form (Main Super Admin only)
  const [aName, setAName] = useState('');
  const [aEmail, setAEmail] = useState('');
  const [aPhone, setAPhone] = useState('');
  const [aDesig, setADesig] = useState('Committee Member');

  // Guard account form
  const [gName, setGName] = useState('');
  const [gEmail, setGEmail] = useState('');
  const [gPhone, setGPhone] = useState('');
  const [gGate, setGGate] = useState('Main Gate #1');

  // Staff form
  const [sName, setSName] = useState('');
  const [sRole, setSRole] = useState<HelpRole>('Maid');
  const [sPhone, setSPhone] = useState('');

  // Complaint reply drafts
  const [replies, setReplies] = useState<Record<string, string>>({});

  // Settings drafts
  const [upiDraft, setUpiDraft] = useState(state.settings.upiId);
  const [upiNameDraft, setUpiNameDraft] = useState(state.settings.upiName);
  const [retentionDraft, setRetentionDraft] = useState(String(state.settings.photoRetentionDays));
  const [towerUnitsDraft, setTowerUnitsDraft] = useState<Record<string, number>>(
    state.settings.towerFlatsPerFloor || { A: 4, B: 4, C: 4, D: 4, E: 4 }
  );

  const kpis = useMemo(() => {
    return {
      totalFlats: state.flats.length,
      insideVisitors: state.visitors.filter((v) => v.status === 'checked_in' || v.status === 'approved').length,
      pendingApprovals: state.visitors.filter((v) => v.status === 'pending').length,
      openTickets: state.complaints.filter((c) => c.status !== 'resolved').length,
      pendingProofs: state.bills.filter((b) => b.status === 'verification_pending').length,
      staffOnSite: state.dailyHelp.filter((h) => h.isInside).length,
      collected: state.bills.filter((b) => b.status === 'paid').reduce((s, b) => s + b.amount, 0)
    };
  }, [state]);

  const activeSOS = state.sosAlerts.filter((a) => a.status === 'active');

  const handleExportVisitors = () => {
    exportToCsv(
      `gateflow-visitors-${new Date().toISOString().slice(0, 10)}.csv`,
      state.visitors.map((v) => ({
        Name: v.name,
        Flat: v.flatNumber,
        Type: v.type,
        Company: v.company || '',
        Vehicle: v.vehicleNumber || '',
        Status: v.status,
        CheckIn: v.checkInAt ? new Date(v.checkInAt).toLocaleString() : '',
        CheckOut: v.checkOutAt ? new Date(v.checkOutAt).toLocaleString() : ''
      }))
    );
  };

  const pendingRequests = state.accessRequests.filter((r) => r.status === 'pending');
  const openPostsCount = (state.communityPosts || []).filter((p) => !p.resolved).length;

  const navItems: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'approvals', label: 'Approvals', icon: CheckCircle2, badge: pendingRequests.length },
    { id: 'feed', label: 'Society Feed', icon: Megaphone, badge: openPostsCount },
    { id: 'residents', label: 'Flats & Residents', icon: Building2 },
    { id: 'guards', label: 'Security Guards', icon: Shield, badge: state.guards.length },
    { id: 'admins', label: 'Admins', icon: ShieldCheck, badge: state.admins.length },
    { id: 'notices', label: 'Notices & Polls', icon: Megaphone },
    { id: 'complaints', label: 'Helpdesk', icon: MessageSquare, badge: kpis.openTickets },
    { id: 'billing', label: 'Billing & Ledger', icon: IndianRupee, badge: kpis.pendingProofs },
    { id: 'vendors', label: 'Directory', icon: PhoneCall },
    { id: 'staff', label: 'Daily Help', icon: Users },
    { id: 'settings', label: 'Settings', icon: Settings }
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#F4F6F8] md:flex-row">
      {/* Sidebar */}
      <aside className="flex w-full shrink-0 flex-col border-b border-slate-200 bg-white md:w-64 md:border-b-0 md:border-r">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-700 text-sm font-black text-white">
              GF
            </div>
            <div>
              <p className="text-sm font-extrabold text-slate-900">Admin Console</p>
              <p className="text-[11px] text-slate-500">{state.settings.societyName}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setShowTheme(true)}
              className="rounded-lg p-1.5 text-brand-700 hover:bg-slate-100 md:hidden"
              title="Theme & Font Size"
            >
              <Palette className="h-4 w-4" />
            </button>
            <button onClick={logout} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 md:hidden">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        <nav className="flex gap-1 overflow-x-auto p-3 md:flex-1 md:flex-col">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={cn(
                  'flex shrink-0 items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition',
                  active ? 'bg-sky-700 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
                )}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[10px] font-extrabold',
                      active ? 'bg-white/25 text-white' : 'bg-rose-100 text-rose-700'
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="hidden border-t border-slate-100 p-4 md:block">
          <button
            onClick={() => setShowTheme(true)}
            className="mb-2.5 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Palette className="h-3.5 w-3.5 text-brand-700" />
            Theme &amp; Font Size
          </button>
          <div className="mb-3 rounded-xl bg-slate-50 p-3 text-[11px] text-slate-600">
            <p className="font-bold text-slate-800">{isFirebaseConfigured ? 'Firebase Active' : 'Local Sync Mode'}</p>
            <p className="mt-0.5">Running at $0/month</p>
          </div>
          <button
            onClick={logout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 md:p-8">
        {activeSOS.length > 0 && (
          <div className="mb-6 space-y-2">
            {activeSOS.map((sos) => (
              <div
                key={sos.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-rose-600 p-4 text-white shadow-md"
              >
                <div className="flex items-center gap-3">
                  <AlertTriangle className="h-6 w-6" />
                  <div>
                    <p className="text-sm font-extrabold">EMERGENCY {sos.type.toUpperCase()} — Flat {sos.flatNumber}</p>
                    <p className="text-xs text-rose-100">{sos.residentName} • {sos.message}</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => updateSOSStatus(sos.id, 'resolved')}
                    className="rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-rose-700"
                  >
                    Mark Resolved
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-extrabold text-slate-900">Society Overview</h1>
                <p className="text-sm text-slate-500">Live gate activity, billing proofs &amp; helpdesk health.</p>
              </div>
              <button
                onClick={handleExportVisitors}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-50"
              >
                <Download className="h-4 w-4" />
                Export Visitor CSV
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {[
                { label: 'Active Flats', value: kpis.totalFlats, sub: `${state.flats.filter((f) => f.awayMode).length} on Vacation/Away`, color: 'text-slate-900', go: 'residents' as AdminTab },
                { label: 'Pending Approvals', value: pendingRequests.length, sub: 'New resident requests', color: pendingRequests.length > 0 ? 'text-amber-600' : 'text-slate-900', go: 'approvals' as AdminTab },
                { label: 'Visitors Inside', value: kpis.insideVisitors, sub: `${kpis.pendingApprovals} waiting approval`, color: 'text-brand-700', go: 'overview' as AdminTab },
                { label: 'Dues Collected', value: formatCurrency(kpis.collected), sub: `${kpis.pendingProofs} awaiting check`, color: 'text-sky-700', go: 'billing' as AdminTab }
              ].map((card) => (
                <button
                  key={card.label}
                  onClick={() => setTab(card.go)}
                  className="rounded-2xl border border-slate-200/80 bg-white p-5 text-left shadow-soft transition hover:border-brand-300"
                >
                  <p className="text-xs font-semibold text-slate-500">{card.label}</p>
                  <p className={cn('mt-2 text-3xl font-extrabold', card.color)}>{card.value}</p>
                  <p className="mt-1 text-[11px] text-slate-400">{card.sub}</p>
                </button>
              ))}
            </div>

            {/* LIVE SOCIETY STATUS CONTROL (Water • Power • Lifts A–E) */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-soft">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Live Society Status Bar</h2>
                  <p className="text-[11px] text-slate-500">Tap to update Water, Power, or Lifts A–E live for all residents &amp; guards.</p>
                </div>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {(state.utilityStatuses || []).map((u) => (
                  <div key={u.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-900">{u.label}</span>
                      <span
                        className={cn(
                          'h-2.5 w-2.5 rounded-full',
                          u.state === 'normal' ? 'bg-emerald-500' : u.state === 'maintenance' ? 'bg-amber-500' : 'bg-rose-600'
                        )}
                      />
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-1">
                      {(['normal', 'maintenance', 'down'] as const).map((st) => (
                        <button
                          key={st}
                          onClick={() => {
                            const note =
                              st !== 'normal'
                                ? window.prompt(`Optional ETA / note for ${u.label} (e.g. ETA 4:00 PM):`, u.note || '') ?? u.note
                                : '';
                            updateUtilityStatus(u.id, st, note);
                          }}
                          className={cn(
                            'rounded-lg py-1 text-[10px] font-bold capitalize transition',
                            u.state === st
                              ? st === 'normal'
                                ? 'bg-emerald-600 text-white'
                                : st === 'maintenance'
                                ? 'bg-amber-500 text-white'
                                : 'bg-rose-600 text-white'
                              : 'bg-white text-slate-600 ring-1 ring-slate-200'
                          )}
                        >
                          {st === 'maintenance' ? 'Maint.' : st}
                        </button>
                      ))}
                    </div>
                    {u.note && u.state !== 'normal' && (
                      <p className="mt-1.5 text-[10px] font-medium text-slate-600">{u.note}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-soft">
                <h2 className="mb-3 text-sm font-bold text-slate-900">Recent Gate Entries</h2>
                <div className="divide-y divide-slate-100">
                  {state.visitors.slice(0, 6).map((v) => (
                    <div key={v.id} className="flex items-center justify-between py-2.5 text-xs">
                      <div>
                        <p className="font-bold text-slate-900">
                          {v.name} <span className="font-normal text-slate-500">({v.company || v.type})</span>
                        </p>
                        <p className="text-slate-500">
                          Flat {v.flatNumber} • {v.checkInAt ? formatTime(v.checkInAt) : formatRelativeTime(v.createdAt)}
                        </p>
                      </div>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold capitalize text-slate-700">
                        {v.status.replace('_', ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-soft">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">Pending Payment Proofs</h2>
                  <button onClick={() => setTab('billing')} className="text-xs font-bold text-sky-700">
                    Open Billing →
                  </button>
                </div>
                {state.bills.filter((b) => b.status === 'verification_pending').length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">All UPI receipts are verified!</p>
                ) : (
                  <div className="space-y-2.5">
                    {state.bills
                      .filter((b) => b.status === 'verification_pending')
                      .map((b) => (
                        <div key={b.id} className="flex items-center justify-between rounded-xl bg-amber-50 p-3 text-xs">
                          <div>
                            <p className="font-bold text-slate-900">
                              Flat {b.flatNumber} • {formatCurrency(b.amount)}
                            </p>
                            <p className="text-slate-600">UTR: {b.utrNumber}</p>
                          </div>
                          <button
                            onClick={() => verifyBillPayment(b.id, true)}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white"
                          >
                            Approve
                          </button>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* DEDICATED APPROVALS TAB (Always visible — live real-time resident requests!) */}
        {tab === 'approvals' && (
          <div className="space-y-5">
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900">Resident Approvals</h1>
              <p className="text-sm text-slate-500">
                Real-time requests from residents who signed up for unregistered flats.
              </p>
            </div>

            {pendingRequests.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
                <p className="mt-2 text-sm font-bold text-slate-800">No pending requests right now</p>
                <p className="mt-1 text-xs text-slate-500">
                  When a resident requests an unregistered flat, it appears here live in real time!
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {pendingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 shadow-soft"
                  >
                    <div className="text-xs">
                      <p className="text-sm font-extrabold text-slate-900">
                        Flat {req.flatNumber} • {req.name}{' '}
                        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 ring-1 ring-slate-200">
                          {req.occupancy}
                        </span>
                      </p>
                      <p className="mt-0.5 font-medium text-slate-700">
                        {req.email} • {req.phone}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">{formatRelativeTime(req.createdAt)}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => rejectAccessRequest(req.id)}
                        className="rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100"
                      >
                        Reject
                      </button>
                      <button
                        onClick={() => approveAccessRequest(req.id, 'add_member')}
                        className="rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-sky-700"
                      >
                        + Add to Family
                      </button>
                      <button
                        onClick={() => approveAccessRequest(req.id, 'replace')}
                        className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        Approve
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {state.accessRequests.filter((r) => r.status !== 'pending').length > 0 && (
              <div className="space-y-2">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Past Decisions</h2>
                {state.accessRequests
                  .filter((r) => r.status !== 'pending')
                  .map((req) => (
                    <div
                      key={req.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs"
                    >
                      <span>
                        <strong>Flat {req.flatNumber}</strong> — {req.name} ({req.email})
                      </span>
                      <span
                        className={cn(
                          'rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase',
                          req.status === 'approved' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        )}
                      >
                        {req.status}
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}

        {/* LIVE SOCIETY FEED (Alerts from residents: water/flush, "Whose car?", photos, replies) */}
        {tab === 'feed' && (
          <div className="space-y-4">
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900">Society Feed &amp; Alerts</h1>
              <p className="text-sm text-slate-500">
                Broadcasts posted by residents (water issues, car photos, lost &amp; found) — reply as Admin or mark resolved.
              </p>
            </div>
            <SocietyFeed isAdminView />
          </div>
        )}

        {/* FLATS & RESIDENTS (Admin-only add/edit resident details, family, vehicles, medical notes & move-out) */}
        {tab === 'residents' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="text-2xl font-extrabold text-slate-900">Flats &amp; Residents</h1>
                <p className="text-sm text-slate-500">
                  Add multiple family emails (husband &amp; wife), import Excel sheets, manage Owner/Rented, vehicles, medical notes &amp; move-outs.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={downloadFlatsSampleTemplate}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                  Sample Excel
                </button>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800">
                  <Upload className="h-4 w-4" />
                  Import Excel / CSV
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      try {
                        const rows = await parseFlatsSpreadsheet(file);
                        if (!rows.length) {
                          showToast('No valid flat rows found in file', 'alert');
                          return;
                        }
                        setExcelPreview(rows);
                      } catch {
                        showToast('Could not read Excel file — use the sample template', 'alert');
                      }
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => exportFlatsToExcel(state.flats)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-4 w-4 text-sky-700" />
                  Export Excel
                </button>
              </div>
            </div>

            {/* PENDING ACCESS REQUESTS QUEUE */}
            {pendingRequests.length > 0 && (
              <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 shadow-soft">
                <h2 className="mb-3 text-sm font-extrabold text-amber-900">
                  Pending Access Requests ({pendingRequests.length})
                </h2>
                <div className="space-y-2.5">
                  {pendingRequests.map((req) => (
                    <div
                      key={req.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-3.5 shadow-sm"
                    >
                      <div className="text-xs">
                        <p className="font-extrabold text-slate-900">
                          Flat {req.flatNumber} • {req.name}{' '}
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                            {req.occupancy}
                          </span>
                        </p>
                        <p className="text-slate-600">
                          {req.email} • {req.phone}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => rejectAccessRequest(req.id)}
                          className="rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                        >
                          Reject
                        </button>
                        <button
                          onClick={() => approveAccessRequest(req.id, 'add_member')}
                          className="rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700"
                          title="Keep existing owner/spouse on this flat and add this email too"
                        >
                          + Add to Family
                        </button>
                        <button
                          onClick={() => approveAccessRequest(req.id, 'replace')}
                          className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          Approve
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!fOwner.trim() || !fEmail.trim()) return;
                addFlat({
                  flatNumber: fNum,
                  tower: fTower,
                  floor: fFloor,
                  ownerName: fOwner.trim(),
                  phone: fPhone.trim() || '+91 98200 00000',
                  email: fEmail.trim().toLowerCase(),
                  memberEmails: [fEmail.trim().toLowerCase()],
                  occupancy: fOcc,
                  membersCount: fOcc === 'Vacant' ? 0 : 2,
                  vehiclesCount: 0,
                  vehicles: []
                });
                setFOwner('');
                setFPhone('');
                setFEmail('');
              }}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-soft"
            >
              <div className="grid grid-cols-3 gap-2 sm:flex sm:items-center sm:gap-2">
                <div className="sm:w-28">
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Tower</label>
                  <select
                    value={fTower}
                    onChange={(e) => {
                      setFTower(e.target.value);
                      setFUnit(1);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold outline-none focus:border-sky-600"
                  >
                    {APP_CONFIG.towers.map((tw) => (
                      <option key={tw} value={tw}>
                        Tower {tw}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:w-28">
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Floor</label>
                  <select
                    value={fFloor}
                    onChange={(e) => setFFloor(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold outline-none focus:border-sky-600"
                  >
                    {getAllTowerFloors().map((fl) => (
                      <option key={fl} value={fl}>
                        Floor {fl}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:w-28">
                  <label className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Flat No.</label>
                  <select
                    value={fUnit}
                    onChange={(e) => setFUnit(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold outline-none focus:border-sky-600"
                  >
                    {getUnitsForFloor(fTower, state.settings.towerFlatsPerFloor).map((u) => (
                      <option key={u} value={u}>
                        {buildFlatNumber(fTower, fFloor, u)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-3 flex items-end sm:ml-auto">
                  <span className="inline-flex items-center rounded-xl bg-sky-50 px-3 py-2 text-xs font-extrabold text-sky-800 ring-1 ring-sky-200">
                    Selected: {fNum}
                  </span>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-5">
                <input
                  required
                  value={fOwner}
                  onChange={(e) => setFOwner(e.target.value)}
                  placeholder="Resident Name *"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-sky-600"
                />
                <input
                  required
                  type="email"
                  value={fEmail}
                  onChange={(e) => setFEmail(e.target.value)}
                  placeholder="Login Gmail *"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-sky-600"
                />
                <input
                  value={fPhone}
                  onChange={(e) => setFPhone(e.target.value)}
                  placeholder="Phone"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-sky-600"
                />
                <select
                  value={fOcc}
                  onChange={(e) => setFOcc(e.target.value as 'Owner' | 'Rented' | 'Vacant')}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                >
                  <option value="Owner">Owner</option>
                  <option value="Rented">Rented</option>
                  <option value="Vacant">Vacant</option>
                </select>
                <button className="inline-flex items-center justify-center gap-1 rounded-xl bg-sky-700 px-4 py-2 text-xs font-bold text-white hover:bg-sky-800">
                  <Plus className="h-4 w-4" />
                  Save {fNum}
                </button>
              </div>
            </form>

            <input
              value={flatSearch}
              onChange={(e) => setFlatSearch(e.target.value)}
              placeholder="Search flat (e.g. A-101), name, email, vehicle or medical note..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs outline-none focus:border-sky-600"
            />

            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-soft">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-bold">Flat</th>
                    <th className="px-4 py-3 font-bold">Resident</th>
                    <th className="px-4 py-3 font-bold">Type</th>
                    <th className="px-4 py-3 font-bold">Family / Vehicles</th>
                    <th className="px-4 py-3 font-bold">Medical / Emergency</th>
                    <th className="px-4 py-3 font-bold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {state.flats
                    .filter((f) =>
                      `${f.flatNumber} ${f.ownerName} ${f.email} ${f.phone} ${f.vehicles.join(' ')} ${f.medicalEmergencyNote || ''}`
                        .toLowerCase()
                        .includes(flatSearch.toLowerCase())
                    )
                    .map((f) => (
                      <tr key={f.flatNumber} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-extrabold text-slate-900">
                          {f.flatNumber}
                          {f.postingDisabled && (
                            <span className="ml-1.5 rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-extrabold text-rose-700">
                              MUTED
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-800">{f.ownerName}</p>
                          <p className="text-[11px] text-slate-500">
                            {(f.memberEmails && f.memberEmails.length > 0 ? f.memberEmails : f.email ? [f.email] : []).join(', ') || '—'}
                          </p>
                          <p className="text-[11px] text-slate-500">{f.phone || '—'}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              'rounded-full px-2.5 py-0.5 font-bold',
                              f.occupancy === 'Vacant'
                                ? 'bg-slate-100 text-slate-500'
                                : f.occupancy === 'Rented' || f.occupancy === 'Tenant'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                            )}
                          >
                            {f.occupancy === 'Tenant' ? 'Rented' : f.occupancy}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          <p>{f.membersCount || 0} member(s)</p>
                          <p className="font-mono text-[11px] text-slate-500">
                            {f.vehiclesCount ?? f.vehicles.length} veh: {f.vehicles.join(', ') || '—'}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          {f.medicalEmergencyNote ? (
                            <span className="inline-block rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700">
                              {f.medicalEmergencyNote}
                            </span>
                          ) : (
                            <span className="text-slate-400">None</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <button
                            onClick={() => {
                              setEditingFlat(f);
                              setEditVehiclesText(f.vehicles.join(', '));
                              const extra = (f.memberEmails || []).filter(
                                (em) => em.toLowerCase() !== (f.email || '').toLowerCase()
                              );
                              setEditMemberEmailsText(extra.join(', '));
                            }}
                            className="rounded-lg bg-sky-50 px-2.5 py-1 font-bold text-sky-700 hover:bg-sky-100"
                          >
                            Manage
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            {excelPreview && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-sm">
                <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
                  <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
                    <div>
                      <h3 className="text-lg font-extrabold text-slate-900">
                        Preview Excel Import ({excelPreview.length} flats)
                      </h3>
                      <p className="text-xs text-slate-500">
                        Existing flats matching these numbers will be updated; new flats will be added.
                      </p>
                    </div>
                  </div>
                  <div className="flex-1 overflow-auto p-4">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-slate-50 text-slate-500">
                        <tr>
                          <th className="px-2 py-2 font-bold">Flat</th>
                          <th className="px-2 py-2 font-bold">Name</th>
                          <th className="px-2 py-2 font-bold">All Login Emails</th>
                          <th className="px-2 py-2 font-bold">Phone</th>
                          <th className="px-2 py-2 font-bold">Type</th>
                          <th className="px-2 py-2 font-bold">Vehicles</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {excelPreview.slice(0, 50).map((row) => (
                          <tr key={row.flatNumber}>
                            <td className="px-2 py-2 font-extrabold">{row.flatNumber}</td>
                            <td className="px-2 py-2">{row.ownerName}</td>
                            <td className="px-2 py-2 text-slate-600">{(row.memberEmails || []).join(', ') || '—'}</td>
                            <td className="px-2 py-2">{row.phone || '—'}</td>
                            <td className="px-2 py-2">{row.occupancy}</td>
                            <td className="px-2 py-2 font-mono">{row.vehicles.join(', ') || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {excelPreview.length > 50 && (
                      <p className="mt-2 text-center text-xs text-slate-400">
                        Showing first 50 of {excelPreview.length} rows…
                      </p>
                    )}
                  </div>
                  <div className="flex justify-end gap-2 border-t border-slate-100 px-6 py-4">
                    <button
                      type="button"
                      onClick={() => setExcelPreview(null)}
                      className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={importingExcel}
                      onClick={async () => {
                        setImportingExcel(true);
                        await bulkImportFlats(excelPreview);
                        setImportingExcel(false);
                        setExcelPreview(null);
                      }}
                      className="rounded-xl bg-emerald-700 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                    >
                      {importingExcel ? 'Importing…' : `Import ${excelPreview.length} Flats`}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {editingFlat && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const parsedVehicles = editVehiclesText
                      .split(',')
                      .map((v) => v.trim().toUpperCase())
                      .filter(Boolean);
                    const primaryLower = editingFlat.email.trim().toLowerCase();
                    const extraEmails = editMemberEmailsText
                      .split(/[,;\n]+/)
                      .map((em) => em.trim().toLowerCase())
                      .filter((em) => em.includes('@'));
                    const allMemberEmails = Array.from(
                      new Set([...(primaryLower ? [primaryLower] : []), ...extraEmails])
                    );
                    updateFlat(editingFlat.flatNumber, {
                      ownerName: editingFlat.ownerName,
                      email: primaryLower,
                      memberEmails: allMemberEmails,
                      phone: editingFlat.phone,
                      occupancy: editingFlat.occupancy,
                      membersCount: Number(editingFlat.membersCount) || 0,
                      vehiclesCount: Number(editingFlat.vehiclesCount ?? parsedVehicles.length),
                      vehicles: parsedVehicles,
                      medicalEmergencyNote: editingFlat.medicalEmergencyNote || '',
                      emergencyContact: editingFlat.emergencyContact || ''
                    });
                    setEditingFlat(null);
                  }}
                  className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-extrabold text-slate-900">Manage Flat {editingFlat.flatNumber}</h3>
                    {editingFlat.occupancy !== 'Vacant' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Move out ${editingFlat.ownerName} from ${editingFlat.flatNumber} and revoke their app access? Their full history will be kept permanently.`)) {
                            const note = window.prompt('Optional move-out note (e.g. Lease ended / Sold flat):', '') || undefined;
                            vacateFlat(editingFlat.flatNumber, note);
                            setEditingFlat(null);
                          }
                        }}
                        className="rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                      >
                        Move Out / Vacate
                      </button>
                    )}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      required
                      value={editingFlat.ownerName}
                      onChange={(e) => setEditingFlat({ ...editingFlat, ownerName: e.target.value })}
                      placeholder="Owner / Tenant Name"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                    <select
                      value={editingFlat.occupancy === 'Tenant' ? 'Rented' : editingFlat.occupancy}
                      onChange={(e) =>
                        setEditingFlat({ ...editingFlat, occupancy: e.target.value as 'Owner' | 'Rented' | 'Vacant' })
                      }
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold"
                    >
                      <option value="Owner">Owner</option>
                      <option value="Rented">Rented (Tenant)</option>
                      <option value="Vacant">Vacant</option>
                    </select>
                    <input
                      type="email"
                      value={editingFlat.email}
                      onChange={(e) => setEditingFlat({ ...editingFlat, email: e.target.value })}
                      placeholder="Login Gmail (verified)"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                    <input
                      value={editingFlat.phone}
                      onChange={(e) => setEditingFlat({ ...editingFlat, phone: e.target.value })}
                      placeholder="Phone Number"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-600">Total Family Members</label>
                      <input
                        type="number"
                        min={0}
                        value={editingFlat.membersCount}
                        onChange={(e) => setEditingFlat({ ...editingFlat, membersCount: Number(e.target.value) || 0 })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-600">Total Vehicles</label>
                      <input
                        type="number"
                        min={0}
                        value={editingFlat.vehiclesCount ?? editingFlat.vehicles.length}
                        onChange={(e) =>
                          setEditingFlat({ ...editingFlat, vehiclesCount: Number(e.target.value) || 0 })
                        }
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-600">
                      Spouse / Family Login Emails (comma separated — both phones ring!)
                    </label>
                    <input
                      value={editMemberEmailsText}
                      onChange={(e) => setEditMemberEmailsText(e.target.value)}
                      placeholder="wife@gmail.com, son@gmail.com"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-600">
                      Vehicle Numbers (comma separated)
                    </label>
                    <input
                      value={editVehiclesText}
                      onChange={(e) => setEditVehiclesText(e.target.value)}
                      placeholder="MH 02 MJ 4821, MH 02 EW 9012"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs"
                    />
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs">
                    <div>
                      <p className="font-bold text-slate-800">Society Feed Posting Access</p>
                      <p className="text-[11px] text-slate-500">
                        {editingFlat.postingDisabled ? 'Muted — cannot post in Buzz feed' : 'Allowed to post broadcasts'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !editingFlat.postingDisabled;
                        toggleFlatPosting(editingFlat.flatNumber, next, next ? 'Muted by Society Admin' : '');
                        setEditingFlat({ ...editingFlat, postingDisabled: next });
                      }}
                      className={cn(
                        'rounded-xl px-3 py-1.5 text-xs font-bold',
                        editingFlat.postingDisabled ? 'bg-emerald-600 text-white' : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                      )}
                    >
                      {editingFlat.postingDisabled ? 'Restore' : 'Mute Flat'}
                    </button>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-rose-700">
                      Medical / Emergency Note (private — shown on SOS only)
                    </label>
                    <textarea
                      rows={2}
                      value={editingFlat.medicalEmergencyNote || ''}
                      onChange={(e) => setEditingFlat({ ...editingFlat, medicalEmergencyNote: e.target.value })}
                      placeholder="e.g. Senior citizen — cardiac patient, wheelchair needed"
                      className="w-full rounded-xl border border-rose-200 bg-rose-50/40 px-3 py-2 text-xs"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-600">Emergency Contact</label>
                    <input
                      value={editingFlat.emergencyContact || ''}
                      onChange={(e) => setEditingFlat({ ...editingFlat, emergencyContact: e.target.value })}
                      placeholder="e.g. Son Rohan +91 98201..."
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>

                  {(editingFlat.previousResidents || []).length > 0 && (
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                      <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                        Permanent Past Residents Archive ({(editingFlat.previousResidents || []).length})
                      </p>
                      <div className="space-y-2 text-[11px] text-slate-700">
                        {(editingFlat.previousResidents || []).map((pr, idx) => (
                          <div key={idx} className="rounded-xl bg-white p-2.5 ring-1 ring-slate-200">
                            <div className="flex flex-wrap justify-between gap-1">
                              <span>
                                <strong>{pr.name}</strong> ({pr.occupancy})
                              </span>
                              <span className="text-[10px] font-semibold text-slate-400">
                                Left {new Date(pr.movedOutAt).toLocaleDateString()}
                              </span>
                            </div>
                            <p className="mt-0.5 text-slate-500">
                              {pr.phone || '—'} • {(pr.memberEmails && pr.memberEmails.length > 0 ? pr.memberEmails : [pr.email]).filter(Boolean).join(', ') || '—'}
                            </p>
                            {(pr.membersCount !== undefined || (pr.vehicles || []).length > 0) && (
                              <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                                {pr.membersCount ?? 0} member(s) • Vehicles: {(pr.vehicles || []).join(', ') || 'None'}
                              </p>
                            )}
                            {pr.moveOutNote && (
                              <p className="mt-0.5 italic text-slate-500">Note: {pr.moveOutNote}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditingFlat(null)}
                      className="flex-1 rounded-xl border border-slate-200 py-2.5 text-xs font-bold text-slate-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="flex-1 rounded-xl bg-sky-700 py-2.5 text-xs font-bold text-white"
                    >
                      Save Flat Details
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* SECURITY GUARDS (Admin-only guard access control) */}
        {tab === 'guards' && (
          <div className="space-y-5">
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900">Security Guards</h1>
              <p className="text-sm text-slate-500">
                Guards added here are <strong>locked strictly to the Security Guard screen</strong> — they cannot view
                Admin, billing, or switch portals.
              </p>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!gName.trim() || !gEmail.trim()) return;
                addGuard({
                  name: gName.trim(),
                  email: gEmail.trim().toLowerCase(),
                  phone: gPhone.trim() || '+91 98200 00112',
                  gateName: gGate.trim() || 'Main Gate #1'
                });
                setGName('');
                setGEmail('');
                setGPhone('');
              }}
              className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-soft sm:grid-cols-5"
            >
              <input
                required
                value={gName}
                onChange={(e) => setGName(e.target.value)}
                placeholder="Guard Name"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                required
                type="email"
                value={gEmail}
                onChange={(e) => setGEmail(e.target.value)}
                placeholder="Guard Login Gmail *"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                value={gPhone}
                onChange={(e) => setGPhone(e.target.value)}
                placeholder="Phone"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                value={gGate}
                onChange={(e) => setGGate(e.target.value)}
                placeholder="Gate Name"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <button className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white">
                + Add Guard
              </button>
            </form>

            <div className="grid gap-3 sm:grid-cols-2">
              {state.guards.map((g) => (
                <div
                  key={g.id}
                  className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-soft"
                >
                  <div>
                    <p className="text-sm font-extrabold text-slate-900">{g.name}</p>
                    <p className="text-xs text-slate-600">{g.email}</p>
                    <p className="text-[11px] text-slate-500">
                      {g.gateName} • {g.phone}
                    </p>
                  </div>
                  <button
                    onClick={() => deleteGuard(g.id)}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Revoke
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ADMINS MANAGEMENT (Only Main Super Admin can grant/revoke Co-Admin access) */}
        {tab === 'admins' && (
          <div className="space-y-5">
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900">Admins &amp; Committee</h1>
              <p className="text-sm text-slate-500">
                The <strong>Main Admin</strong> can grant or revoke full Admin access for Chairman, Treasurer, Secretary,
                or Committee members.
              </p>
            </div>

            {isSuperAdmin ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!aName.trim() || !aEmail.trim()) return;
                  addCoAdmin({
                    name: aName.trim(),
                    email: aEmail.trim().toLowerCase(),
                    phone: aPhone.trim(),
                    designation: aDesig.trim() || 'Committee Member'
                  });
                  setAName('');
                  setAEmail('');
                  setAPhone('');
                }}
                className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-soft sm:grid-cols-5"
              >
                <input
                  required
                  value={aName}
                  onChange={(e) => setAName(e.target.value)}
                  placeholder="Admin Name"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  required
                  type="email"
                  value={aEmail}
                  onChange={(e) => setAEmail(e.target.value)}
                  placeholder="Login Gmail *"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  value={aPhone}
                  onChange={(e) => setAPhone(e.target.value)}
                  placeholder="Phone"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  value={aDesig}
                  onChange={(e) => setADesig(e.target.value)}
                  placeholder="Role (e.g. Chairman)"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <button className="rounded-xl bg-sky-700 px-4 py-2 text-xs font-bold text-white hover:bg-sky-800">
                  + Grant Admin
                </button>
              </form>
            ) : (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-semibold text-amber-800">
                Only the Main Super Admin (<strong>dheerajsavera.chs@gmail.com</strong>) can add or remove Co-Admins.
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              {state.admins.map((a) => (
                <div
                  key={a.email}
                  className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-soft"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-extrabold text-slate-900">{a.name}</p>
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[10px] font-bold',
                          a.isSuperAdmin ? 'bg-sky-100 text-sky-800' : 'bg-slate-100 text-slate-700'
                        )}
                      >
                        {a.isSuperAdmin ? 'Main Admin' : a.designation}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">{a.email}</p>
                    {a.phone && <p className="text-[11px] text-slate-500">{a.phone}</p>}
                  </div>
                  {!a.isSuperAdmin && isSuperAdmin && (
                    <button
                      onClick={() => deleteCoAdmin(a.email)}
                      className="inline-flex items-center gap-1 rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* NOTICES & POLLS */}
        {tab === 'notices' && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-4">
              <h1 className="text-2xl font-extrabold text-slate-900">Notices</h1>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!nTitle.trim()) return;
                  addNotice({
                    title: nTitle.trim(),
                    body: nBody.trim(),
                    category: nCat,
                    priority: nPriority,
                    authorName: state.currentUser?.name || 'Admin',
                    attachmentDataUrl: nAttachUrl,
                    attachmentType: nAttachType,
                    attachmentName: nAttachName,
                    attachmentLink: nAttachLink.trim() || undefined
                  });
                  setNTitle('');
                  setNBody('');
                  setNAttachUrl(undefined);
                  setNAttachType(undefined);
                  setNAttachName(undefined);
                  setNAttachLink('');
                }}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-soft"
              >
                <h2 className="text-sm font-bold text-slate-900">Publish Announcement (with Image / PDF)</h2>
                <input
                  required
                  value={nTitle}
                  onChange={(e) => setNTitle(e.target.value)}
                  placeholder="Notice headline"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-sky-600"
                />
                <textarea
                  required
                  rows={3}
                  value={nBody}
                  onChange={(e) => setNBody(e.target.value)}
                  placeholder="Details for all residents..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-sky-600"
                />
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={nCat}
                    onChange={(e) => setNCat(e.target.value as typeof nCat)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                  >
                    <option>General</option>
                    <option>Maintenance</option>
                    <option>Event</option>
                    <option>Security</option>
                    <option>Water &amp; Power</option>
                  </select>
                  <select
                    value={nPriority}
                    onChange={(e) => setNPriority(e.target.value as NoticePriority)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                  >
                    <option value="normal">Normal</option>
                    <option value="important">Important</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>

                {/* Image / PDF Attachment (stored free in Firestore; large PDFs via Google Drive link) */}
                <div className="space-y-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100">
                      <Upload className="h-3.5 w-3.5 text-brand-700" />
                      Attach Image or PDF (≤700 KB)
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          if (file.type.startsWith('image/')) {
                            try {
                              const compressed = await compressImageFile(file, 960, 0.72);
                              setNAttachUrl(compressed);
                              setNAttachType('image');
                              setNAttachName(file.name);
                              showToast('Image compressed & attached ✓', 'success');
                            } catch {
                              showToast('Could not read image', 'alert');
                            }
                          } else if (file.type === 'application/pdf') {
                            if (file.size > 700 * 1024) {
                              showToast('PDF is over 700 KB — paste a free Google Drive link below!', 'alert');
                              return;
                            }
                            const reader = new FileReader();
                            reader.onload = () => {
                              setNAttachUrl(reader.result as string);
                              setNAttachType('pdf');
                              setNAttachName(file.name);
                              showToast(`PDF attached: ${file.name}`, 'success');
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                      />
                    </label>
                    {nAttachName && (
                      <button
                        type="button"
                        onClick={() => {
                          setNAttachUrl(undefined);
                          setNAttachType(undefined);
                          setNAttachName(undefined);
                        }}
                        className="text-xs font-bold text-rose-600 hover:underline"
                      >
                        Remove {nAttachName}
                      </button>
                    )}
                  </div>
                  {nAttachType === 'image' && nAttachUrl && (
                    <img src={nAttachUrl} alt="Notice attachment" className="max-h-36 rounded-xl object-contain" />
                  )}
                  <input
                    value={nAttachLink}
                    onChange={(e) => setNAttachLink(e.target.value)}
                    placeholder="Or paste Google Drive PDF / circular link (optional, for large files)"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-sky-600"
                  />
                </div>

                <button className="w-full rounded-xl bg-sky-700 py-2.5 text-xs font-bold text-white">
                  Publish to Residents
                </button>
              </form>

              <div className="space-y-2.5">
                {state.notices.map((n) => (
                  <div key={n.id} className="flex items-start justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-soft">
                    <div className="min-w-0 flex-1">
                      <span className="text-[10px] font-bold uppercase text-sky-700">{n.priority} • {n.category}</span>
                      <p className="text-sm font-bold text-slate-900">{n.title}</p>
                      <p className="mt-1 text-xs text-slate-600">{n.body}</p>
                      {n.attachmentType === 'image' && n.attachmentDataUrl && (
                        <img src={n.attachmentDataUrl} alt={n.attachmentName || 'Attachment'} className="mt-2 max-h-40 rounded-xl object-cover" />
                      )}
                      {n.attachmentType === 'pdf' && n.attachmentDataUrl && (
                        <a
                          href={n.attachmentDataUrl}
                          download={n.attachmentName || 'notice.pdf'}
                          className="mt-2 inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-800"
                        >
                          <Download className="h-3.5 w-3.5" /> {n.attachmentName || 'Download PDF'}
                        </a>
                      )}
                      {n.attachmentLink && (
                        <a
                          href={n.attachmentLink}
                          target="_blank"
                          rel="noreferrer"
                          className="ml-2 mt-2 inline-block text-xs font-bold text-sky-700 hover:underline"
                        >
                          Open External Link →
                        </a>
                      )}
                    </div>
                    <button onClick={() => deleteNotice(n.id)} className="shrink-0 p-1.5 text-slate-400 hover:text-rose-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <h2 className="text-2xl font-extrabold text-slate-900">Community Polls</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const opts = pollOpts.split('\n').map((s) => s.trim()).filter(Boolean);
                  if (!pollQ.trim() || opts.length < 2) return;
                  addPoll(pollQ.trim(), opts, state.currentUser?.name || 'Admin');
                  setPollQ('');
                  setPollOpts('Yes\nNo');
                }}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-soft"
              >
                <h3 className="text-sm font-bold text-slate-900">Create New Poll</h3>
                <input
                  required
                  value={pollQ}
                  onChange={(e) => setPollQ(e.target.value)}
                  placeholder="Poll question..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-sky-600"
                />
                <textarea
                  rows={3}
                  value={pollOpts}
                  onChange={(e) => setPollOpts(e.target.value)}
                  placeholder="One option per line"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-sky-600"
                />
                <button className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white">Launch Poll</button>
              </form>
              {state.polls.map((p) => (
                <div key={p.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-soft">
                  <p className="text-sm font-bold text-slate-900">{p.question}</p>
                  <div className="mt-2 space-y-1 text-xs text-slate-600">
                    {p.options.map((o) => (
                      <div key={o.id} className="flex justify-between">
                        <span>{o.text}</span>
                        <span className="font-bold">{o.votes.length} votes</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* COMPLAINTS */}
        {tab === 'complaints' && (
          <div className="space-y-4">
            <h1 className="text-2xl font-extrabold text-slate-900">Helpdesk Tickets</h1>
            {state.complaints.map((c) => (
              <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-500">
                      Flat {c.flatNumber} • {c.residentName} • {c.category}
                    </p>
                    <h3 className="text-base font-bold text-slate-900">{c.title}</h3>
                    <p className="mt-1 text-xs text-slate-600">{c.description}</p>
                  </div>
                  <select
                    value={c.status}
                    onChange={(e) => updateComplaint(c.id, e.target.value as ComplaintStatus, replies[c.id])}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold"
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>
                <div className="mt-3 flex gap-2">
                  <input
                    value={replies[c.id] ?? c.adminReply ?? ''}
                    onChange={(e) => setReplies((prev) => ({ ...prev, [c.id]: e.target.value }))}
                    placeholder="Add admin update for resident..."
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-sky-600"
                  />
                  <button
                    onClick={() => updateComplaint(c.id, c.status, replies[c.id] ?? c.adminReply ?? '')}
                    className="rounded-xl bg-sky-700 px-4 py-2 text-xs font-bold text-white"
                  >
                    Save Reply
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ZERO-FEE BILLING, DEFAULTER LIST & ACCOUNTING LEDGER */}
        {tab === 'billing' && (() => {
          const totalIncome = state.bills.filter((b) => b.status === 'paid').reduce((s, b) => s + b.amount, 0);
          const totalExpenses = state.expenses.reduce((s, e) => s + e.amount, 0);
          const netBalance = totalIncome - totalExpenses;
          const unpaidBills = state.bills.filter((b) => b.status === 'due' || b.status === 'rejected');

          return (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl font-extrabold text-slate-900">Billing, Defaulters &amp; Accounting</h1>
                <p className="text-sm text-slate-500">Zero-fee UPI verification, PDF receipts, unpaid defaulters &amp; society ledger.</p>
              </div>

              {/* Sub-tab Strip */}
              <div className="flex gap-1.5 rounded-2xl bg-slate-200/70 p-1 sm:w-fit">
                {(
                  [
                    { id: 'bills', label: `Bills & Receipts (${state.bills.length})` },
                    { id: 'defaulters', label: `Defaulters (${unpaidBills.length})` },
                    { id: 'ledger', label: 'Income & Expenses' }
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setBillSection(s.id)}
                    className={cn(
                      'rounded-xl px-4 py-2 text-xs font-bold transition',
                      billSection === s.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    )}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {billSection === 'bills' && (
                <>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      createBillForAllFlats(billMonth, Number(billAmount) || 3500, billDue);
                    }}
                    className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-soft sm:grid-cols-4"
                  >
                    <input
                      required
                      value={billMonth}
                      onChange={(e) => setBillMonth(e.target.value)}
                      placeholder="Month label"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                    <input
                      required
                      type="number"
                      value={billAmount}
                      onChange={(e) => setBillAmount(e.target.value)}
                      placeholder="Amount (INR)"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                    <input
                      type="date"
                      value={billDue}
                      onChange={(e) => setBillDue(e.target.value)}
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                    <button className="rounded-xl bg-sky-700 px-4 py-2 text-xs font-bold text-white">
                      Generate for All Flats
                    </button>
                  </form>

                  <div className="space-y-3">
                    {state.bills.map((b) => (
                      <div key={b.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-soft">
                        <div>
                          <p className="text-sm font-extrabold text-slate-900">
                            Flat {b.flatNumber} — {b.monthLabel} ({formatCurrency(b.amount)})
                          </p>
                          <p className="text-xs text-slate-500">
                            Due: {b.dueDate}
                            {b.utrNumber ? ` • UTR: ${b.utrNumber}` : ''}
                          </p>
                          {b.receiptDataUrl && (
                            <a
                              href={b.receiptDataUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-1 inline-block text-xs font-bold text-sky-700 hover:underline"
                            >
                              View Uploaded Screenshot →
                            </a>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {b.status === 'verification_pending' ? (
                            <>
                              <button
                                onClick={() => verifyBillPayment(b.id, false)}
                                className="inline-flex items-center gap-1 rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700"
                              >
                                <XCircle className="h-4 w-4" /> Reject
                              </button>
                              <button
                                onClick={() => verifyBillPayment(b.id, true)}
                                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white"
                              >
                                <CheckCircle2 className="h-4 w-4" /> Verify Paid
                              </button>
                            </>
                          ) : b.status === 'paid' ? (
                            <button
                              onClick={() =>
                                openPrintableReceipt({
                                  bill: b,
                                  societyName: state.settings.societyName,
                                  residentName: state.flats.find((f) => f.flatNumber === b.flatNumber)?.ownerName
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-xl bg-brand-50 px-3 py-2 text-xs font-bold text-brand-800 hover:bg-brand-100"
                            >
                              <Receipt className="h-3.5 w-3.5" /> PDF Receipt
                            </button>
                          ) : (
                            <span
                              className={cn(
                                'rounded-full px-3 py-1 text-[11px] font-bold uppercase',
                                b.status === 'rejected' ? 'bg-rose-100 text-rose-800' : 'bg-slate-100 text-slate-700'
                              )}
                            >
                              {b.status}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {billSection === 'defaulters' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4">
                    <div>
                      <p className="text-xs font-bold uppercase text-rose-700">Total Pending Dues</p>
                      <p className="text-2xl font-extrabold text-rose-900">
                        {formatCurrency(unpaidBills.reduce((s, b) => s + b.amount, 0))}
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        const msg = `${state.settings.societyName} Maintenance Reminder\nPending flats:\n${unpaidBills
                          .map((b) => `- Flat ${b.flatNumber}: ${formatCurrency(b.amount)} (${b.monthLabel})`)
                          .join('\n')}\nPay via UPI: ${state.settings.upiId}`;
                        navigator.clipboard?.writeText(msg).catch(() => {});
                        showToast('Defaulter reminder copied for WhatsApp!', 'success');
                      }}
                      className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white"
                    >
                      Copy WhatsApp Reminder
                    </button>
                  </div>
                  {unpaidBills.map((b) => {
                    const flat = state.flats.find((f) => f.flatNumber === b.flatNumber);
                    return (
                      <div key={b.id} className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-soft">
                        <div>
                          <p className="text-sm font-extrabold text-slate-900">
                            Flat {b.flatNumber} — {flat?.ownerName || 'Resident'}
                          </p>
                          <p className="text-xs text-slate-500">
                            {b.monthLabel} • Due {b.dueDate} • {flat?.phone || '—'}
                          </p>
                        </div>
                        <span className="rounded-xl bg-rose-100 px-3 py-1.5 text-sm font-extrabold text-rose-800">
                          {formatCurrency(b.amount)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {billSection === 'ledger' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                      <p className="text-[11px] font-bold uppercase text-emerald-700">Income (Paid)</p>
                      <p className="mt-1 text-xl font-extrabold text-emerald-900">{formatCurrency(totalIncome)}</p>
                    </div>
                    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
                      <p className="text-[11px] font-bold uppercase text-rose-700">Expenses</p>
                      <p className="mt-1 text-xl font-extrabold text-rose-900">{formatCurrency(totalExpenses)}</p>
                    </div>
                    <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4">
                      <p className="text-[11px] font-bold uppercase text-sky-700">Net Balance</p>
                      <p className="mt-1 text-xl font-extrabold text-sky-900">{formatCurrency(netBalance)}</p>
                    </div>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!expTitle.trim() || !expAmt) return;
                      addExpense({
                        title: expTitle.trim(),
                        category: expCat,
                        amount: Number(expAmt) || 0,
                        date: expDate,
                        addedBy: state.currentUser?.name || 'Admin'
                      });
                      setExpTitle('');
                      setExpAmt('');
                    }}
                    className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-soft sm:grid-cols-5"
                  >
                    <input
                      required
                      value={expTitle}
                      onChange={(e) => setExpTitle(e.target.value)}
                      placeholder="Expense (e.g. Watchman Salary)"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs sm:col-span-2"
                    />
                    <select
                      value={expCat}
                      onChange={(e) => setExpCat(e.target.value as SocietyExpense['category'])}
                      className="rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs"
                    >
                      {(['Security Salary', 'Electricity', 'Lift AMC', 'Water', 'Repairs', 'Housekeeping', 'Event', 'Other'] as const).map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <input
                      required
                      type="number"
                      value={expAmt}
                      onChange={(e) => setExpAmt(e.target.value)}
                      placeholder="Amount ₹"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                    <button className="rounded-xl bg-slate-900 py-2 text-xs font-bold text-white">+ Add Expense</button>
                  </form>

                  <div className="space-y-2">
                    {state.expenses.map((exp) => (
                      <div key={exp.id} className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-soft">
                        <div>
                          <p className="text-sm font-bold text-slate-900">{exp.title}</p>
                          <p className="text-xs text-slate-500">
                            {exp.category} • {exp.date}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-extrabold text-rose-700">- {formatCurrency(exp.amount)}</span>
                          <button onClick={() => deleteExpense(exp.id)} className="text-slate-400 hover:text-rose-600">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* EMERGENCY & VENDOR DIRECTORY */}
        {tab === 'vendors' && (
          <div className="space-y-5">
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900">Emergency &amp; Vendor Directory</h1>
              <p className="text-sm text-slate-500">Visible to all Dheeraj Savera residents &amp; security guards with 1-tap call.</p>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!vndName.trim() || !vndPhone.trim()) return;
                addVendor({
                  name: vndName.trim(),
                  category: vndCat,
                  phone: vndPhone.trim(),
                  note: vndNote.trim() || undefined
                });
                setVndName('');
                setVndPhone('');
                setVndNote('');
              }}
              className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-soft sm:grid-cols-5"
            >
              <input
                required
                value={vndName}
                onChange={(e) => setVndName(e.target.value)}
                placeholder="Name / Service"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <select
                value={vndCat}
                onChange={(e) => setVndCat(e.target.value as VendorContact['category'])}
                className="rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs"
              >
                {(['Emergency', 'Plumber', 'Electrician', 'Lift', 'Security', 'Housekeeping', 'Committee', 'Hospital'] as const).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <input
                required
                value={vndPhone}
                onChange={(e) => setVndPhone(e.target.value)}
                placeholder="Phone"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                value={vndNote}
                onChange={(e) => setVndNote(e.target.value)}
                placeholder="Hours / Note"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <button className="rounded-xl bg-sky-700 py-2 text-xs font-bold text-white">+ Add Contact</button>
            </form>

            <div className="grid gap-3 sm:grid-cols-2">
              {state.vendors.map((v) => (
                <div key={v.id} className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-soft">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{v.name}</p>
                    <p className="text-xs text-slate-500">
                      {v.category} • {v.phone} {v.note ? `• ${v.note}` : ''}
                    </p>
                  </div>
                  <button onClick={() => deleteVendor(v.id)} className="text-slate-400 hover:text-rose-600">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* DAILY HELP ROSTER */}
        {tab === 'staff' && (
          <div className="space-y-5">
            <h1 className="text-2xl font-extrabold text-slate-900">Daily Help Roster</h1>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!sName.trim()) return;
                addDailyHelp({
                  name: sName.trim(),
                  role: sRole,
                  phone: sPhone.trim() || '+91 98000 00000',
                  avatarColor: '#0F766E',
                  assignedFlats: []
                });
                setSName('');
                setSPhone('');
              }}
              className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-soft sm:grid-cols-4"
            >
              <input
                required
                value={sName}
                onChange={(e) => setSName(e.target.value)}
                placeholder="Staff Name"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <select
                value={sRole}
                onChange={(e) => setSRole(e.target.value as HelpRole)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                {(['Maid', 'Cook', 'Driver', 'Milkman', 'Gardener', 'Electrician'] as HelpRole[]).map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <input
                value={sPhone}
                onChange={(e) => setSPhone(e.target.value)}
                placeholder="Phone"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <button className="rounded-xl bg-sky-700 py-2 text-xs font-bold text-white">+ Add Staff</button>
            </form>

            <div className="grid gap-3 sm:grid-cols-2">
              {state.dailyHelp.map((h) => (
                <div key={h.id} className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-soft">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{h.name} ({h.role})</p>
                    <p className="text-xs text-slate-500">
                      Passcode: <strong className="font-mono">{h.passcode}</strong> • {h.phone}
                    </p>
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
              ))}
            </div>
          </div>
        )}

        {/* SETTINGS */}
        {tab === 'settings' && (
          <div className="max-w-xl space-y-5">
            <h1 className="text-2xl font-extrabold text-slate-900">Free-Tier &amp; Society Settings</h1>
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Society UPI ID (0% fee billing)</label>
                <input
                  value={upiDraft}
                  onChange={(e) => setUpiDraft(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Payee Name</label>
                <input
                  value={upiNameDraft}
                  onChange={(e) => setUpiNameDraft(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Auto-delete visitor photos after (days)
                </label>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={retentionDraft}
                  onChange={(e) => setRetentionDraft(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Keeps Firebase / free-tier storage below limits permanently.
                </p>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Flats per Floor by Tower (7 Floors each)
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {(['A', 'B', 'C', 'D', 'E'] as const).map((t) => (
                    <div key={t} className="text-center">
                      <span className="mb-1 block text-[11px] font-bold text-slate-500">
                        {t} {(t === 'B' || t === 'D') ? '✓' : ''}
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={12}
                        value={towerUnitsDraft[t] ?? 4}
                        onChange={(e) =>
                          setTowerUnitsDraft((prev) => ({ ...prev, [t]: Math.max(1, Number(e.target.value) || 4) }))
                        }
                        className="w-full rounded-xl border border-slate-200 px-2 py-1.5 text-center text-sm font-bold"
                      />
                    </div>
                  ))}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  Towers B &amp; D are confirmed at 4/floor. Adjust A, C, or E anytime you confirm them.
                </p>
              </div>
              <button
                onClick={() =>
                  updateSettings({
                    upiId: upiDraft.trim(),
                    upiName: upiNameDraft.trim(),
                    photoRetentionDays: Number(retentionDraft) || 14,
                    towerFlatsPerFloor: towerUnitsDraft
                  })
                }
                className="rounded-xl bg-sky-700 px-5 py-2.5 text-xs font-bold text-white"
              >
                Save Settings
              </button>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                onClick={seedCloudDirectory}
                className="inline-flex items-center gap-2 rounded-xl bg-sky-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-sky-800"
              >
                <RefreshCw className="h-4 w-4" />
                Sync All 140 Flats &amp; Guards to Firebase
              </button>
              <button
                onClick={pruneOldVisitorPhotos}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <Trash2 className="h-4 w-4 text-amber-600" />
                Clean Expired Photos Now
              </button>
              <button
                onClick={() => setShowTheme(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <Palette className="h-4 w-4 text-brand-700" />
                Theme &amp; Font Size
              </button>
              <button
                onClick={resetDemoData}
                className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                <RefreshCw className="h-4 w-4" />
                Reset Demo Data
              </button>
            </div>
            <p className="pt-12 text-center text-[10px] font-medium tracking-wide text-slate-400">
              Developer: Hemant Daukar
            </p>
          </div>
        )}
      </main>
      {showTheme && <ThemeModal onClose={() => setShowTheme(false)} />}
    </div>
  );
};
