import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { INITIAL_STATE } from '../data/seed';
import type {
  AccessRequest,
  AdminProfile,
  AmenityBooking,
  AppState,
  CarpoolRide,
  ChildExitPolicy,
  CommunityPost,
  Complaint,
  ComplaintStatus,
  DailyHelp,
  FlatDirectoryItem,
  GuardProfile,
  MaintenanceBill,
  Notice,
  ParcelEntry,
  ParkingAlert,
  PastResidentRecord,
  Poll,
  PostCategory,
  PostComment,
  SOSAlert,
  SocietyExpense,
  SocietySettings,
  SocietyUtilityStatus,
  UserProfile,
  UserRole,
  UtilityState,
  VendorContact,
  VisitorEntry,
  VisitorStatus
} from '../types';
import { generateId, generatePasscode, getInitials, playAlertSound, stopContinuousRing } from '../lib/utils';
import { haptic } from '../lib/haptics';
import {
  getFirebaseServices,
  isFirebaseConfigured,
  logoutFirebase,
  onAuthStateChanged,
  reloadCurrentUser,
  showLocalBrowserNotification
} from '../lib/firebase';
import { APP_CONFIG } from '../config/app';
import { collection, deleteDoc, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, setDoc, updateDoc, where } from 'firebase/firestore';

const STORAGE_KEY = 'dheeraj_savera_state_v7';
const CHANNEL_NAME = 'dheeraj_savera_realtime_sync';
const SOCIETY_PATH = `societies/${APP_CONFIG.societyId}`;

function isRealRegisteredEmail(email?: string): boolean {
  const e = (email || '').trim().toLowerCase();
  return Boolean(e && e.includes('@') && !e.endsWith('@dheerajsavera.local') && !e.endsWith('@resident.local'));
}

function computeOccupiedFlatNumbers(flats: FlatDirectoryItem[]): string[] {
  return Array.from(
    new Set(
      flats
        .filter((f) => {
          if (f.occupancy === 'Vacant') return false;
          const all = [f.email, ...(f.memberEmails || [])];
          return all.some((em) => isRealRegisteredEmail(em));
        })
        .map((f) => f.flatNumber.toUpperCase())
    )
  ).sort();
}

async function syncOccupiedFlatsList(flats: FlatDirectoryItem[]): Promise<void> {
  if (!isFirebaseConfigured) return;
  try {
    const { db } = getFirebaseServices();
    if (!db) return;
    await setDoc(doc(db, SOCIETY_PATH, 'meta', 'occupiedFlats'), {
      list: computeOccupiedFlatNumbers(flats),
      updatedAt: Date.now()
    });
  } catch (err) {
    console.warn('occupiedFlats sync error:', err);
  }
}

async function syncDocToFirestore(
  colName: string,
  id: string,
  data: object,
  onError?: (msg: string) => void
): Promise<boolean> {
  if (!isFirebaseConfigured) return true;
  try {
    const { db } = getFirebaseServices();
    if (!db) return false;
    // Strip undefined values (Firestore rejects undefined fields)
    const clean = JSON.parse(JSON.stringify(data));
    await setDoc(doc(db, SOCIETY_PATH, colName, id), clean, { merge: true });
    return true;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Cloud sync failed';
    console.warn('Firestore sync error:', colName, id, message);
    onError?.(`Cloud save failed (${colName}): ${message}`);
    return false;
  }
}

async function deleteDocFromFirestore(colName: string, id: string): Promise<void> {
  if (!isFirebaseConfigured) return;
  try {
    const { db } = getFirebaseServices();
    if (!db) return;
    await deleteDoc(doc(db, SOCIETY_PATH, colName, id));
  } catch (err) {
    console.warn('Firestore delete error:', err);
  }
}

async function triggerPushReminderWebhook(visitor: VisitorEntry): Promise<void> {
  const url = import.meta.env.VITE_PUSH_WEBHOOK_URL;
  if (!url) return;
  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        visitorId: visitor.id,
        visitorName: visitor.name,
        company: visitor.company,
        flatNumber: visitor.flatNumber
      })
    });
  } catch {
    // Non-fatal fallback: in-app live sync & ring still work
  }
}

interface StoreContextValue {
  state: AppState;
  authLoading: boolean;
  emailUnverified: string | null;
  unauthorizedEmail: string | null;
  occupiedFlats: string[];
  checkVerificationNow: () => Promise<void>;
  loginAsRole: (role: UserRole) => void;
  loginAsUser: (userId: string) => void;
  registerResident: (data: { name: string; email: string; phone: string; tower: string; flatNumber: string }) => void;
  logout: () => void;
  // Visitors
  createVisitorEntry: (
    data: Omit<VisitorEntry, 'id' | 'passcode' | 'createdAt' | 'updatedAt'>
  ) => VisitorEntry;
  updateVisitorStatus: (id: string, status: VisitorStatus) => void;
  verifyPasscodeCheckIn: (passcode: string) => { ok: boolean; visitor?: VisitorEntry; help?: DailyHelp; message: string };
  // Daily help
  toggleDailyHelpPresence: (id: string) => void;
  addDailyHelp: (data: Omit<DailyHelp, 'id' | 'passcode' | 'isInside' | 'rating' | 'attendanceDaysThisMonth' | 'verified'>) => void;
  toggleAssignDailyHelpFlat: (helpId: string, flatNumber: string) => void;
  // Notices & Polls
  addNotice: (data: Omit<Notice, 'id' | 'createdAt'>) => void;
  deleteNotice: (id: string) => void;
  addPoll: (question: string, options: string[], createdBy: string) => void;
  votePoll: (pollId: string, optionId: string, userId: string) => void;
  // Complaints
  addComplaint: (data: Omit<Complaint, 'id' | 'status' | 'createdAt' | 'updatedAt'>) => void;
  updateComplaint: (id: string, status: ComplaintStatus, adminReply?: string) => void;
  // Bookings
  addBooking: (data: Omit<AmenityBooking, 'id' | 'status' | 'createdAt'>) => void;
  cancelBooking: (id: string) => void;
  // Bills (Zero-fee UPI mode) & Accounting
  createBillForAllFlats: (monthLabel: string, amount: number, dueDate: string) => void;
  submitBillPaymentProof: (billId: string, utrNumber: string, receiptDataUrl?: string) => void;
  verifyBillPayment: (billId: string, approve: boolean, rejectReason?: string) => void;
  addExpense: (data: Omit<SocietyExpense, 'id' | 'createdAt'>) => void;
  deleteExpense: (id: string) => void;
  // Parcels ("Leave at Gate")
  logParcel: (data: Omit<ParcelEntry, 'id' | 'status' | 'createdAt'>) => void;
  markParcelCollected: (id: string) => void;
  // Emergency & Vendor Directory
  addVendor: (data: Omit<VendorContact, 'id'>) => void;
  deleteVendor: (id: string) => void;
  // Wrong Parking Alerts (privacy-safe plate lookup)
  reportWrongParking: (vehicleNumber: string, locationNote: string, photoDataUrl?: string) => ParkingAlert;
  resolveParkingAlert: (id: string) => void;
  // Child Exit Permission & Away / Vacation Mode
  updateChildExitPolicy: (flatNumber: string, policy: ChildExitPolicy) => void;
  updateAwayMode: (flatNumber: string, awayMode: boolean, awayUntil?: string) => void;
  // Live Society Status Bar (Water, Power, Lifts A–E)
  updateUtilityStatus: (id: string, state: UtilityState, note?: string) => void;
  // Society Broadcast Feed ("Whose car is this?", "Water not coming", etc.)
  addCommunityPost: (data: { category: PostCategory; body: string; photoDataUrl?: string }) => void;
  togglePostMeToo: (postId: string) => void;
  addPostComment: (postId: string, text: string) => void;
  togglePostResolved: (postId: string) => void;
  deleteCommunityPost: (postId: string) => void;
  toggleFlatPosting: (flatNumber: string, disabled: boolean, reason?: string) => void;
  // Society Carpool Board
  addCarpool: (data: Omit<CarpoolRide, 'id' | 'seatsTakenByFlats' | 'createdAt'>) => void;
  toggleJoinCarpool: (rideId: string, flatNumber: string) => void;
  deleteCarpool: (rideId: string) => void;
  // SOS & Hidden Silent Duress Alert
  triggerSOS: (type: SOSAlert['type'], message: string) => void;
  triggerSilentDuress: (visitorName: string) => void;
  updateSOSStatus: (id: string, status: SOSAlert['status']) => void;
  // Flats, Guards, Co-Admins, Access Requests & Move-out (Admin-only mutations)
  addFlat: (flat: FlatDirectoryItem) => void;
  updateFlat: (flatNumber: string, partial: Partial<FlatDirectoryItem>) => void;
  bulkImportFlats: (flats: FlatDirectoryItem[]) => Promise<number>;
  vacateFlat: (flatNumber: string, moveOutNote?: string) => void;
  submitAccessRequest: (data: Omit<AccessRequest, 'id' | 'status' | 'createdAt'>) => void;
  approveAccessRequest: (requestId: string, mode?: 'replace' | 'add_member') => void;
  rejectAccessRequest: (requestId: string) => void;
  addGuard: (data: Omit<GuardProfile, 'id' | 'createdAt' | 'active'>) => void;
  deleteGuard: (id: string) => void;
  addCoAdmin: (data: Omit<AdminProfile, 'id' | 'createdAt' | 'active' | 'isSuperAdmin'>) => void;
  deleteCoAdmin: (email: string) => void;
  isSuperAdmin: boolean;
  seedCloudDirectory: () => Promise<void>;
  addVehicleToCurrentUser: (number: string, type: 'car' | 'bike') => void;
  addFamilyMemberToCurrentUser: (name: string, relation: string, phone?: string) => void;
  updateSettings: (partial: Partial<SocietySettings>) => void;
  pruneOldVisitorPhotos: () => number;
  resetDemoData: () => void;
  toast: { message: string; type: 'info' | 'success' | 'alert' } | null;
  showToast: (message: string, type?: 'info' | 'success' | 'alert') => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return {
      ...INITIAL_STATE,
      ...parsed,
      guards: parsed.guards || INITIAL_STATE.guards,
      admins: parsed.admins || INITIAL_STATE.admins,
      accessRequests: parsed.accessRequests || [],
      expenses: parsed.expenses || INITIAL_STATE.expenses,
      parcels: parsed.parcels || INITIAL_STATE.parcels,
      vendors: parsed.vendors || INITIAL_STATE.vendors,
      parkingAlerts: parsed.parkingAlerts || [],
      communityPosts: parsed.communityPosts || INITIAL_STATE.communityPosts,
      carpools: parsed.carpools || INITIAL_STATE.carpools,
      utilityStatuses: parsed.utilityStatuses || INITIAL_STATE.utilityStatuses,
      flats: (parsed.flats || INITIAL_STATE.flats).map((f) => ({
        ...f,
        memberEmails:
          f.memberEmails && f.memberEmails.length > 0
            ? Array.from(new Set(f.memberEmails.map((e) => e.toLowerCase())))
            : f.email
            ? [f.email.toLowerCase()]
            : []
      })),
      settings: { ...INITIAL_STATE.settings, ...(parsed.settings || {}) }
    };
  } catch {
    return INITIAL_STATE;
  }
}

export const AppStoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AppState>(loadState);
  const [authLoading, setAuthLoading] = useState<boolean>(isFirebaseConfigured);
  const [roleResolvedFor, setRoleResolvedFor] = useState<string | null>(null);
  const [resolvedRole, setResolvedRole] = useState<UserRole | null>(null);
  const [occupiedFlats, setOccupiedFlats] = useState<string[]>([]);
  const [emailUnverified, setEmailUnverified] = useState<string | null>(null);
  const [unauthorizedEmail, setUnauthorizedEmail] = useState<string | null>(null);
  const [firebaseEmail, setFirebaseEmail] = useState<string | null>(null);
  const [firebaseUid, setFirebaseUid] = useState<string | null>(null);
  const [syncTick, setSyncTick] = useState<number>(0);
  const [toast, setToast] = useState<{ message: string; type: 'info' | 'success' | 'alert' } | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, type: 'info' | 'success' | 'alert' = 'info') => {
    setToast({ message, type });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const persistAndBroadcast = useCallback((next: AppState, event?: { kind: string; payload?: Record<string, string> }) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage quota guard
    }
    try {
      channelRef.current?.postMessage({ type: 'STATE_SYNC', state: next, event });
    } catch {
      // Ignore BroadcastChannel unavailability
    }
  }, []);

  const commit = useCallback(
    (updater: (prev: AppState) => AppState, event?: { kind: string; payload?: Record<string, string> }) => {
      setState((prev) => {
        const next = updater(prev);
        persistAndBroadcast(next, event);
        return next;
      });
    },
    [persistAndBroadcast]
  );

  // Real-time cross-tab synchronization (Guard tab <-> Resident tab <-> Admin tab)
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(CHANNEL_NAME);
    channelRef.current = ch;

    ch.onmessage = (msg) => {
      if (msg.data?.type !== 'STATE_SYNC') return;
      const incoming = msg.data.state as AppState;
      const ev = msg.data.event as { kind: string; payload?: Record<string, string> } | undefined;

      setState((prev) => {
        // Keep current tab's signed-in user independent so you can view Guard in Tab 1 & Resident in Tab 2!
        const next = { ...incoming, currentUser: prev.currentUser };
        if (ev && prev.settings.soundAlertsEnabled) {
          if (ev.kind === 'VISITOR_PENDING' && prev.currentUser?.role === 'resident') {
            if (!ev.payload?.flatNumber || ev.payload.flatNumber === prev.currentUser.flatNumber) {
              playAlertSound('gate');
              showLocalBrowserNotification(
                'Gate Approval Needed',
                `${ev.payload?.name || 'Visitor'} is waiting at the gate for ${ev.payload?.flatNumber}`
              );
              showToast(`${ev.payload?.name || 'Visitor'} is waiting at the gate!`, 'alert');
            }
          } else if (ev.kind === 'SOS_TRIGGERED' && prev.currentUser?.role !== 'resident') {
            playAlertSound('sos');
            showLocalBrowserNotification('EMERGENCY SOS ALERT', `SOS from Flat ${ev.payload?.flatNumber}`);
            showToast(`SOS Alert from Flat ${ev.payload?.flatNumber}!`, 'alert');
          } else if (ev.kind === 'VISITOR_DECISION' && prev.currentUser?.role === 'guard') {
            playAlertSound('success');
            showToast(
              `${ev.payload?.name} was ${ev.payload?.status === 'approved' ? 'APPROVED' : 'DENIED'} by ${ev.payload?.flatNumber}`,
              ev.payload?.status === 'approved' ? 'success' : 'alert'
            );
          }
        }
        return next;
      });
    };

    return () => {
      ch.close();
      channelRef.current = null;
    };
  }, [showToast]);

  // Step 1: Deterministic direct Firestore role lookup (fixes login race condition completely!)
  useEffect(() => {
    if (!isFirebaseConfigured || !firebaseEmail) {
      setRoleResolvedFor(null);
      setResolvedRole(null);
      return;
    }

    let cancelled = false;
    const emailLower = firebaseEmail.toLowerCase();

    const lookupRole = async () => {
      const { db } = getFirebaseServices();
      if (!db) {
        if (!cancelled) {
          setResolvedRole(null);
          setRoleResolvedFor(emailLower);
          setAuthLoading(false);
        }
        return;
      }

      try {
        // 1. Main Super Admin
        if (APP_CONFIG.superAdminEmails.map((e) => e.toLowerCase()).includes(emailLower)) {
          if (!cancelled) {
            setResolvedRole('admin');
            setRoleResolvedFor(emailLower);
            setAuthLoading(false);
          }
          return;
        }

        // 2. Co-Admin (direct doc lookup by lowercase email)
        const adminSnap = await getDoc(doc(db, SOCIETY_PATH, 'admins', emailLower)).catch(() => null);
        if (adminSnap?.exists() && (adminSnap.data() as AdminProfile).active !== false) {
          const coAdmin = adminSnap.data() as AdminProfile;
          if (!cancelled) {
            setState((prev) => ({
              ...prev,
              admins: [coAdmin, ...prev.admins.filter((a) => a.email.toLowerCase() !== emailLower)]
            }));
            setResolvedRole('admin');
            setRoleResolvedFor(emailLower);
            setAuthLoading(false);
          }
          return;
        }

        // 3. Guard lookup
        const guardSnap = await getDocs(
          query(collection(db, SOCIETY_PATH, 'guards'), where('email', '==', emailLower))
        ).catch(() => null);
        const activeGuard = guardSnap?.docs
          .map((d) => d.data() as GuardProfile)
          .find((g) => g.active !== false);
        if (activeGuard) {
          if (!cancelled) {
            setState((prev) => ({
              ...prev,
              guards: [activeGuard, ...prev.guards.filter((g) => g.email.toLowerCase() !== emailLower)]
            }));
            setResolvedRole('guard');
            setRoleResolvedFor(emailLower);
            setAuthLoading(false);
          }
          return;
        }

        // 4. Flat Resident lookup — run BOTH primary `email` AND `memberEmails` array queries!
        const [byPrimary, byMember] = await Promise.all([
          getDocs(query(collection(db, SOCIETY_PATH, 'flats'), where('email', '==', emailLower))).catch(() => null),
          getDocs(query(collection(db, SOCIETY_PATH, 'flats'), where('memberEmails', 'array-contains', emailLower))).catch(
            () => null
          )
        ]);

        const matchedMap = new Map<string, FlatDirectoryItem>();
        for (const snap of [byPrimary, byMember]) {
          snap?.docs.forEach((d) => {
            const f = d.data() as FlatDirectoryItem;
            if (f.flatNumber && f.occupancy !== 'Vacant') matchedMap.set(f.flatNumber, f);
          });
        }

        if (matchedMap.size > 0) {
          const matchedFlats = Array.from(matchedMap.values());
          if (!cancelled) {
            setState((prev) => ({ ...prev, flats: matchedFlats }));
            setResolvedRole('resident');
            setRoleResolvedFor(emailLower);
            setAuthLoading(false);
          }
          return;
        }

        // 5. Truly unregistered email -> keep waiting in realtime & show unregistered flat selector
        if (!cancelled) {
          setResolvedRole(null);
          setRoleResolvedFor(emailLower);
          setAuthLoading(false);
        }
      } catch (err) {
        console.warn('Role lookup error:', err);
        if (!cancelled) {
          setResolvedRole(null);
          setRoleResolvedFor(emailLower);
          setAuthLoading(false);
        }
      }
    };

    lookupRole();
    return () => {
      cancelled = true;
    };
  }, [firebaseEmail]);

  // Keep real-time Firestore listeners alive when returning from iPhone background / offline -> online
  useEffect(() => {
    if (!isFirebaseConfigured || !firebaseEmail) return;
    const reconnect = () => {
      if (document.visibilityState === 'visible') {
        setSyncTick((n) => n + 1);
      }
    };
    const onOnline = () => setSyncTick((n) => n + 1);
    document.addEventListener('visibilitychange', reconnect);
    window.addEventListener('online', onOnline);
    return () => {
      document.removeEventListener('visibilitychange', reconnect);
      window.removeEventListener('online', onOnline);
    };
  }, [firebaseEmail]);

  // Step 2: Live Firebase Firestore real-time listeners (auto-reconnecting, never silently dies!)
  useEffect(() => {
    if (!isFirebaseConfigured || !firebaseEmail) return;
    const { db } = getFirebaseServices();
    if (!db) return;

    const retryTimers: number[] = [];
    const emailLower = firebaseEmail.toLowerCase();
    const isSuper = APP_CONFIG.superAdminEmails.map((e) => e.toLowerCase()).includes(emailLower);
    const isAdmin = isSuper || resolvedRole === 'admin';
    const isResident = resolvedRole === 'resident';
    // When resident's flat is resolved, filter Firestore queries strictly by flatNumber (5x-10x fewer reads!)
    const residentFlat = isResident ? state.flats[0]?.flatNumber : undefined;

    const bindCollection = <T extends { id?: string; flatNumber?: string }>(
      colName: string,
      key: keyof Pick<
        AppState,
        'visitors' | 'dailyHelp' | 'notices' | 'polls' | 'complaints' | 'bookings' | 'bills' | 'expenses' | 'parcels' | 'vendors' | 'parkingAlerts' | 'communityPosts' | 'carpools' | 'utilityStatuses' | 'sosAlerts'
      >,
      sortByCreated = false,
      opts?: { flatOnly?: boolean; maxDocs?: number; keepSeedWhenEmpty?: boolean }
    ) => {
      const base = collection(db, SOCIETY_PATH, colName);
      let source = query(base);
      if (opts?.flatOnly && residentFlat) {
        // No orderBy with where() so zero composite Firestore index is required!
        source = opts.maxDocs
          ? query(base, where('flatNumber', '==', residentFlat), limit(opts.maxDocs))
          : query(base, where('flatNumber', '==', residentFlat));
      } else if (sortByCreated && opts?.maxDocs) {
        // Single-field orderBy guarantees newest docs are always fetched live (no composite index needed!)
        source = query(base, orderBy('createdAt', 'desc'), limit(opts.maxDocs));
      } else if (opts?.maxDocs) {
        source = query(base, limit(opts.maxDocs));
      }

      let activeUnsub: (() => void) | null = null;
      let stopped = false;

      const subscribe = () => {
        if (stopped) return;
        let firstLoad = true;
        activeUnsub = onSnapshot(
          source,
          (snap) => {
            if (snap.empty && opts?.keepSeedWhenEmpty) {
              firstLoad = false;
              return;
            }
            const rows = snap.docs.map((d) => d.data() as T);
            if (sortByCreated) {
              rows.sort(
                (a, b) =>
                  ((b as unknown as { createdAt?: number }).createdAt || 0) -
                  ((a as unknown as { createdAt?: number }).createdAt || 0)
              );
            }
            // Live alert toast + chime when a NEW broadcast, reply, or SOS arrives while app is open!
            if (!firstLoad && key === 'communityPosts') {
              const added = snap.docChanges().some((c) => c.type === 'added');
              const modified = snap.docChanges().find((c) => c.type === 'modified');
              if (added) {
                const newest = rows[0] as unknown as CommunityPost | undefined;
                if (newest && newest.authorEmail !== emailLower) {
                  playAlertSound('gate');
                  haptic('warning');
                  showToast(`New post from ${newest.authorFlat}: ${newest.category}`, 'info');
                }
              } else if (modified) {
                const post = modified.doc.data() as unknown as CommunityPost;
                const lastCmt = (post.comments || [])[post.comments.length - 1];
                const myFlatCode = isAdmin ? 'ADMIN' : residentFlat;
                if (lastCmt && lastCmt.flatNumber !== myFlatCode && Date.now() - lastCmt.createdAt < 15000) {
                  playAlertSound('gate');
                  haptic('success');
                  showToast(
                    `${lastCmt.isAdmin ? 'ADMIN' : lastCmt.authorName} replied: "${lastCmt.text.slice(0, 40)}"`,
                    'info'
                  );
                }
              }
            } else if (!firstLoad && key === 'sosAlerts' && (isAdmin || resolvedRole === 'guard') && snap.docChanges().some((c) => c.type === 'added')) {
              const newest = rows[0] as unknown as SOSAlert | undefined;
              if (newest && newest.status === 'active') {
                playAlertSound('sos');
                haptic('error');
                showToast(`SOS ALERT from Flat ${newest.flatNumber}!`, 'alert');
              }
            }
            firstLoad = false;
            setState((prev) => ({ ...prev, [key]: rows }));
          },
          (err) => {
            console.warn(`Live listener error on ${colName}, retrying…`, err.message);
            if (!stopped) {
              const id = window.setTimeout(subscribe, 4000);
              retryTimers.push(id);
            }
          }
        );
      };

      subscribe();
      return () => {
        stopped = true;
        activeUnsub?.();
      };
    };

    const reqSource = isAdmin
      ? collection(db, SOCIETY_PATH, 'accessRequests')
      : query(collection(db, SOCIETY_PATH, 'accessRequests'), where('email', '==', emailLower));
    const guardsSource = isAdmin
      ? collection(db, SOCIETY_PATH, 'guards')
      : query(collection(db, SOCIETY_PATH, 'guards'), where('email', '==', emailLower));
    const adminsSource = isAdmin
      ? collection(db, SOCIETY_PATH, 'admins')
      : doc(db, SOCIETY_PATH, 'admins', emailLower);

    // Privacy-safe flat listeners: Admin gets ALL; non-admin listens to BOTH `email` and `memberEmails`!
    let flatByPrimary: FlatDirectoryItem[] = [];
    let flatByMember: FlatDirectoryItem[] = [];
    const mergeResidentFlats = () => {
      const m = new Map<string, FlatDirectoryItem>();
      [...flatByPrimary, ...flatByMember].forEach((f) => {
        if (f.flatNumber && f.occupancy !== 'Vacant') m.set(f.flatNumber, f);
      });
      const list = Array.from(m.values());
      if (list.length > 0) {
        setState((prev) => ({ ...prev, flats: list }));
        setResolvedRole((prev) => (prev === 'admin' || prev === 'guard' ? prev : 'resident'));
      }
    };

    const unsubs = [
      // Read-optimized subscriptions (residents fetch ONLY their own flat; capped limits keep Spark $0!)
      bindCollection<VisitorEntry>('visitors', 'visitors', true, { flatOnly: isResident, maxDocs: isResident ? 40 : 120, keepSeedWhenEmpty: false }),
      bindCollection<DailyHelp>('dailyHelp', 'dailyHelp', false, { keepSeedWhenEmpty: true }),
      bindCollection<Notice>('notices', 'notices', true, { maxDocs: 30, keepSeedWhenEmpty: true }),
      bindCollection<Poll>('polls', 'polls', true, { maxDocs: 20, keepSeedWhenEmpty: true }),
      bindCollection<Complaint>('complaints', 'complaints', true, { flatOnly: isResident, maxDocs: isResident ? 25 : 80, keepSeedWhenEmpty: false }),
      bindCollection<AmenityBooking>('bookings', 'bookings', true, { flatOnly: isResident, maxDocs: isResident ? 25 : 80, keepSeedWhenEmpty: false }),
      bindCollection<MaintenanceBill>('bills', 'bills', false, { flatOnly: isResident, maxDocs: isResident ? 24 : 200, keepSeedWhenEmpty: true }),
      ...(isAdmin ? [bindCollection<SocietyExpense>('expenses', 'expenses', true, { maxDocs: 100, keepSeedWhenEmpty: true })] : []),
      bindCollection<ParcelEntry>('parcels', 'parcels', true, { flatOnly: isResident, maxDocs: isResident ? 25 : 80, keepSeedWhenEmpty: false }),
      bindCollection<VendorContact>('vendors', 'vendors', false, { keepSeedWhenEmpty: true }),
      bindCollection<ParkingAlert>('parkingAlerts', 'parkingAlerts', true, { maxDocs: 30, keepSeedWhenEmpty: false }),
      bindCollection<CommunityPost>('communityPosts', 'communityPosts', true, { maxDocs: 40, keepSeedWhenEmpty: false }),
      bindCollection<CarpoolRide>('carpools', 'carpools', true, { maxDocs: 30, keepSeedWhenEmpty: true }),
      bindCollection<SocietyUtilityStatus>('utilityStatuses', 'utilityStatuses', false, { keepSeedWhenEmpty: true }),
      bindCollection<SOSAlert>('sosAlerts', 'sosAlerts', true, { maxDocs: 25, keepSeedWhenEmpty: false }),
      // Privacy-safe occupied flats list (only flat numbers — used to hide registered flats on self-request!)
      onSnapshot(
        doc(db, SOCIETY_PATH, 'meta', 'occupiedFlats'),
        (snap) => {
          if (snap.exists()) {
            const list = (snap.data()?.list as string[]) || [];
            setOccupiedFlats(list);
          }
        },
        () => {}
      ),
      ...(isAdmin
        ? [
            onSnapshot(
              collection(db, SOCIETY_PATH, 'flats'),
              (snap) => {
                if (snap.empty) return;
                const rows = snap.docs.map((d) => d.data() as FlatDirectoryItem);
                rows.sort((a, b) => a.flatNumber.localeCompare(b.flatNumber));
                setState((prev) => ({ ...prev, flats: rows }));
                setOccupiedFlats(computeOccupiedFlatNumbers(rows));
              },
              () => {}
            )
          ]
        : [
            onSnapshot(
              query(collection(db, SOCIETY_PATH, 'flats'), where('email', '==', emailLower)),
              (snap) => {
                flatByPrimary = snap.docs.map((d) => d.data() as FlatDirectoryItem);
                mergeResidentFlats();
              },
              () => {}
            ),
            onSnapshot(
              query(collection(db, SOCIETY_PATH, 'flats'), where('memberEmails', 'array-contains', emailLower)),
              (snap) => {
                flatByMember = snap.docs.map((d) => d.data() as FlatDirectoryItem);
                mergeResidentFlats();
              },
              () => {}
            )
          ]),
      onSnapshot(
        guardsSource,
        (snap) => {
          if (isAdmin && snap.empty) return;
          const rows = snap.docs.map((d) => d.data() as GuardProfile);
          setState((prev) => ({ ...prev, guards: rows }));
          if (!isAdmin && rows.some((g) => g.active !== false)) {
            setResolvedRole('guard');
          }
        },
        () => {}
      ),
      onSnapshot(
        reqSource,
        (snap) => {
          const rows = snap.docs.map((d) => d.data() as AccessRequest);
          rows.sort((a, b) => b.createdAt - a.createdAt);
          setState((prev) => ({ ...prev, accessRequests: rows }));
        },
        () => {}
      ),
      isAdmin
        ? onSnapshot(
            adminsSource as ReturnType<typeof collection>,
            (snap) => {
              if (snap.empty) return;
              const rows = snap.docs.map((d) => d.data() as AdminProfile);
              setState((prev) => ({ ...prev, admins: rows }));
            },
            () => {}
          )
        : onSnapshot(
            adminsSource as ReturnType<typeof doc>,
            (snap) => {
              if (!snap.exists()) return;
              const row = snap.data() as AdminProfile;
              if (row.active !== false) {
                setState((prev) => ({
                  ...prev,
                  admins: [row, ...prev.admins.filter((a) => a.email.toLowerCase() !== row.email.toLowerCase())]
                }));
                setResolvedRole('admin');
              }
            },
            () => {}
          ),
      onSnapshot(
        doc(db, SOCIETY_PATH, 'meta', 'settings'),
        (snap) => {
          if (snap.exists()) {
            setState((prev) => ({
              ...prev,
              settings: { ...prev.settings, ...(snap.data() as Partial<SocietySettings>) }
            }));
          }
        },
        () => {}
      )
    ];

    return () => {
      retryTimers.forEach((id) => window.clearTimeout(id));
      unsubs.forEach((u) => u());
    };
  }, [firebaseEmail, resolvedRole, syncTick, resolvedRole === 'resident' ? state.flats[0]?.flatNumber : '']);

  // Listen to real Firebase Auth state + enforce emailVerified === true (stops fake-password squatting!)
  useEffect(() => {
    if (!isFirebaseConfigured) return;
    const { auth } = getFirebaseServices();
    if (!auth) {
      setAuthLoading(false);
      return;
    }

    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (!fbUser || !fbUser.email) {
        setFirebaseEmail(null);
        setFirebaseUid(null);
        setRoleResolvedFor(null);
        setResolvedRole(null);
        setEmailUnverified(null);
        setUnauthorizedEmail(null);
        setState((prev) => ({ ...prev, currentUser: null }));
        setAuthLoading(false);
        return;
      }

      if (!fbUser.emailVerified) {
        setEmailUnverified(fbUser.email.toLowerCase());
        setFirebaseEmail(null);
        setRoleResolvedFor(null);
        setResolvedRole(null);
        setUnauthorizedEmail(null);
        setState((prev) => ({ ...prev, currentUser: null }));
        setAuthLoading(false);
        return;
      }

      setAuthLoading(true);
      setEmailUnverified(null);
      setUnauthorizedEmail(null);
      setFirebaseEmail(fbUser.email.toLowerCase());
      setFirebaseUid(fbUser.uid);
    });

    return () => unsub();
  }, []);

  const checkVerificationNow = useCallback(async () => {
    const verified = await reloadCurrentUser();
    if (verified) {
      const { auth } = getFirebaseServices();
      const u = auth?.currentUser;
      if (u?.email) {
        setEmailUnverified(null);
        setFirebaseEmail(u.email.toLowerCase());
        setFirebaseUid(u.uid);
        showToast('Email verified! Checking society access…', 'success');
      }
    } else {
      showToast('Not verified yet — click the link in your inbox first.', 'info');
    }
  }, [showToast]);

  // Strict Role Resolution: ONLY runs AFTER Firestore lookup finishes (roleResolvedFor === emailLower)!
  useEffect(() => {
    if (!isFirebaseConfigured || !firebaseEmail) return;
    const emailLower = firebaseEmail.toLowerCase();
    if (roleResolvedFor !== emailLower) return;

    const isSuper = APP_CONFIG.superAdminEmails.map((e) => e.toLowerCase()).includes(emailLower);

    if (isSuper) {
      setUnauthorizedEmail(null);
      setState((prev) => ({
        ...prev,
        currentUser: {
          id: firebaseUid || 'usr_super_admin',
          name: 'Main Admin',
          email: firebaseEmail,
          phone: APP_CONFIG.securityDeskPhone,
          role: 'admin',
          avatarInitials: 'SA',
          avatarColor: '#0369A1'
        }
      }));
      return;
    }

    const matchedCoAdmin = state.admins.find((a) => a.active && a.email.toLowerCase() === emailLower);
    if (matchedCoAdmin) {
      setUnauthorizedEmail(null);
      setState((prev) => ({
        ...prev,
        currentUser: {
          id: firebaseUid || matchedCoAdmin.id,
          name: matchedCoAdmin.name,
          email: matchedCoAdmin.email,
          phone: matchedCoAdmin.phone,
          role: 'admin',
          avatarInitials: getInitials(matchedCoAdmin.name),
          avatarColor: '#0284C7'
        }
      }));
      return;
    }

    const matchedGuard = state.guards.find((g) => g.active && g.email.toLowerCase() === emailLower);
    if (matchedGuard) {
      setUnauthorizedEmail(null);
      setState((prev) => ({
        ...prev,
        currentUser: {
          id: matchedGuard.id,
          name: matchedGuard.name,
          email: matchedGuard.email,
          phone: matchedGuard.phone,
          role: 'guard',
          gateName: matchedGuard.gateName,
          avatarInitials: getInitials(matchedGuard.name),
          avatarColor: '#1E293B'
        }
      }));
      return;
    }

    // Match ANY authorized email on the flat (primary owner OR husband/wife/adult family member!)
    const matchedFlat = state.flats.find((f) => {
      const list = (f.memberEmails || []).map((e) => e.toLowerCase());
      return f.email.toLowerCase() === emailLower || list.includes(emailLower);
    });
    if (matchedFlat) {
      setUnauthorizedEmail(null);
      setState((prev) => ({
        ...prev,
        currentUser: {
          id: firebaseUid || `flat_${matchedFlat.flatNumber}_${emailLower}`,
          name: matchedFlat.ownerName,
          email: firebaseEmail,
          phone: matchedFlat.phone,
          role: 'resident',
          tower: matchedFlat.tower,
          flatNumber: matchedFlat.flatNumber,
          avatarInitials: getInitials(matchedFlat.ownerName),
          avatarColor: '#0F766E',
          vehicles: matchedFlat.vehicles.map((num, idx) => ({
            id: `v_${idx}`,
            number: num,
            type: 'car' as const
          })),
          family: []
        }
      }));
      return;
    }

    // Signed in via Firebase, but NOT registered by Admin yet -> strictly deny access!
    setUnauthorizedEmail(firebaseEmail);
    setState((prev) => ({ ...prev, currentUser: null }));
  }, [firebaseEmail, firebaseUid, roleResolvedFor, state.flats, state.guards, state.admins]);

  // Also persist on login/logout without overwriting other tabs' active user
  const updateLocalCurrentUser = useCallback((user: UserProfile | null) => {
    setState((prev) => {
      const next = { ...prev, currentUser: user };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const loginAsRole = useCallback(
    (role: UserRole) => {
      const found = state.users.find((u) => u.role === role) || state.users[0];
      updateLocalCurrentUser(found);
      showToast(`Signed in as ${found.name} (${role})`, 'success');
    },
    [state.users, updateLocalCurrentUser, showToast]
  );

  const loginAsUser = useCallback(
    (userId: string) => {
      const found = state.users.find((u) => u.id === userId);
      if (found) {
        updateLocalCurrentUser(found);
        showToast(`Switched to ${found.name}`, 'success');
      }
    },
    [state.users, updateLocalCurrentUser, showToast]
  );

  const registerResident = useCallback(
    (data: { name: string; email: string; phone: string; tower: string; flatNumber: string }) => {
      const newUser: UserProfile = {
        id: generateId('usr'),
        name: data.name.trim(),
        email: data.email.trim(),
        phone: data.phone.trim(),
        role: 'resident',
        tower: data.tower,
        flatNumber: data.flatNumber.toUpperCase(),
        avatarInitials: getInitials(data.name),
        avatarColor: '#0F766E',
        vehicles: [],
        family: []
      };
      commit((prev) => ({
        ...prev,
        users: [...prev.users, newUser],
        currentUser: newUser,
        flats: prev.flats.some((f) => f.flatNumber === newUser.flatNumber)
          ? prev.flats
          : [
              ...prev.flats,
              {
                flatNumber: newUser.flatNumber!,
                tower: newUser.tower!,
                floor: parseInt(newUser.flatNumber!.split('-')[1]?.[0] || '1', 10) || 1,
                ownerName: newUser.name,
                phone: newUser.phone,
                email: newUser.email,
                occupancy: 'Owner',
                membersCount: 1,
                vehicles: []
              }
            ]
      }));
      showToast(`Welcome, ${newUser.name}!`, 'success');
    },
    [commit, showToast]
  );

  const logout = useCallback(() => {
    setEmailUnverified(null);
    setUnauthorizedEmail(null);
    if (isFirebaseConfigured) {
      logoutFirebase().catch(() => {});
    }
    updateLocalCurrentUser(null);
  }, [updateLocalCurrentUser]);

  const createVisitorEntry = useCallback(
    (data: Omit<VisitorEntry, 'id' | 'passcode' | 'createdAt' | 'updatedAt'>): VisitorEntry => {
      const now = Date.now();
      const entry: VisitorEntry = {
        ...data,
        id: generateId('vis'),
        passcode: generatePasscode(),
        createdAt: now,
        updatedAt: now,
        checkInAt: data.status === 'checked_in' ? now : undefined
      };
      commit(
        (prev) => ({ ...prev, visitors: [entry, ...prev.visitors] }),
        entry.status === 'pending'
          ? { kind: 'VISITOR_PENDING', payload: { name: entry.name, flatNumber: entry.flatNumber } }
          : undefined
      );
      syncDocToFirestore('visitors', entry.id, entry);
      if (entry.status === 'pending') {
        triggerPushReminderWebhook(entry);
        playAlertSound('gate');
        showToast(`Ringing Flat ${entry.flatNumber} until answered…`, 'info');
      } else if (entry.status === 'pre_approved') {
        playAlertSound('success');
        showToast(`Pass created! Code: ${entry.passcode}`, 'success');
      }
      return entry;
    },
    [commit, showToast]
  );

  const updateVisitorStatus = useCallback(
    (id: string, status: VisitorStatus) => {
      const now = Date.now();
      let target: VisitorEntry | undefined;
      commit(
        (prev) => ({
          ...prev,
          visitors: prev.visitors.map((v) => {
            if (v.id !== id) return v;
            target = v;
            return {
              ...v,
              status,
              updatedAt: now,
              checkInAt: status === 'checked_in' || status === 'approved' ? v.checkInAt || now : v.checkInAt,
              checkOutAt: status === 'checked_out' ? now : v.checkOutAt
            };
          })
        }),
        target && (status === 'approved' || status === 'denied')
          ? { kind: 'VISITOR_DECISION', payload: { name: target.name, flatNumber: target.flatNumber, status } }
          : undefined
      );
      if (target) {
        const updatedFields = {
          status,
          updatedAt: now,
          ...(status === 'checked_in' || status === 'approved' ? { checkInAt: target.checkInAt || now } : {}),
          ...(status === 'checked_out' ? { checkOutAt: now } : {})
        };
        if (isFirebaseConfigured) {
          const { db } = getFirebaseServices();
          if (db) {
            updateDoc(doc(db, SOCIETY_PATH, 'visitors', id), updatedFields).catch(() => {});
          }
        }
      }
      if (status === 'approved') {
        stopContinuousRing();
        haptic('success');
        playAlertSound('success');
        showToast('Entry approved — Guard notified', 'success');
      } else if (status === 'denied') {
        stopContinuousRing();
        haptic('error');
        showToast('Entry denied — Guard notified', 'alert');
      } else if (status === 'checked_out') {
        showToast('Visitor checked out', 'info');
      } else if (status === 'checked_in') {
        playAlertSound('success');
        showToast('Visitor checked in', 'success');
      }
    },
    [commit, showToast]
  );

  const verifyPasscodeCheckIn = useCallback(
    (passcode: string) => {
      const code = passcode.replace(/\D/g, '').slice(0, 6);
      const help = state.dailyHelp.find((h) => h.passcode === code);
      if (help) {
        commit((prev) => ({
          ...prev,
          dailyHelp: prev.dailyHelp.map((h) =>
            h.id === help.id
              ? {
                  ...h,
                  isInside: !h.isInside,
                  lastEntryAt: !h.isInside ? Date.now() : h.lastEntryAt,
                  lastExitAt: h.isInside ? Date.now() : h.lastExitAt,
                  attendanceDaysThisMonth: !h.isInside ? h.attendanceDaysThisMonth + 1 : h.attendanceDaysThisMonth
                }
              : h
          )
        }));
        playAlertSound('success');
        return {
          ok: true,
          help,
          message: `${help.name} (${help.role}) marked ${!help.isInside ? 'INSIDE' : 'EXITED'}.`
        };
      }

      const vis = state.visitors.find(
        (v) => v.passcode === code && (v.status === 'pre_approved' || v.status === 'approved')
      );
      if (!vis) {
        return { ok: false, message: `No active pass found for code ${code}.` };
      }
      updateVisitorStatus(vis.id, 'checked_in');
      return {
        ok: true,
        visitor: vis,
        message: `${vis.name} verified & checked in for Flat ${vis.flatNumber}!`
      };
    },
    [state.dailyHelp, state.visitors, commit, updateVisitorStatus]
  );

  const toggleDailyHelpPresence = useCallback(
    (id: string) => {
      const now = Date.now();
      let msg = '';
      let updatedItem: DailyHelp | undefined;
      commit((prev) => ({
        ...prev,
        dailyHelp: prev.dailyHelp.map((h) => {
          if (h.id !== id) return h;
          const entering = !h.isInside;
          msg = `${h.name} marked ${entering ? 'INSIDE' : 'EXITED'}`;
          updatedItem = {
            ...h,
            isInside: entering,
            lastEntryAt: entering ? now : h.lastEntryAt,
            lastExitAt: !entering ? now : h.lastExitAt,
            attendanceDaysThisMonth: entering ? h.attendanceDaysThisMonth + 1 : h.attendanceDaysThisMonth
          };
          return updatedItem;
        })
      }));
      if (updatedItem) syncDocToFirestore('dailyHelp', id, updatedItem);
      playAlertSound('success');
      if (msg) showToast(msg, 'success');
    },
    [commit, showToast]
  );

  const addDailyHelp = useCallback(
    (data: Omit<DailyHelp, 'id' | 'passcode' | 'isInside' | 'rating' | 'attendanceDaysThisMonth' | 'verified'>) => {
      const item: DailyHelp = {
        ...data,
        id: generateId('dh'),
        passcode: generatePasscode(),
        isInside: false,
        rating: 4.5,
        attendanceDaysThisMonth: 0,
        verified: true
      };
      commit((prev) => ({ ...prev, dailyHelp: [item, ...prev.dailyHelp] }));
      syncDocToFirestore('dailyHelp', item.id, item);
      showToast(`${item.name} added (Passcode: ${item.passcode})`, 'success');
    },
    [commit, showToast]
  );

  const toggleAssignDailyHelpFlat = useCallback(
    (helpId: string, flatNumber: string) => {
      commit((prev) => ({
        ...prev,
        dailyHelp: prev.dailyHelp.map((h) => {
          if (h.id !== helpId) return h;
          const exists = h.assignedFlats.includes(flatNumber);
          return {
            ...h,
            assignedFlats: exists ? h.assignedFlats.filter((f) => f !== flatNumber) : [...h.assignedFlats, flatNumber]
          };
        })
      }));
    },
    [commit]
  );

  const addNotice = useCallback(
    (data: Omit<Notice, 'id' | 'createdAt'>) => {
      const notice: Notice = { ...data, id: generateId('not'), createdAt: Date.now() };
      commit((prev) => ({ ...prev, notices: [notice, ...prev.notices] }));
      syncDocToFirestore('notices', notice.id, notice);
      showToast('Notice published to all residents', 'success');
    },
    [commit, showToast]
  );

  const deleteNotice = useCallback(
    (id: string) => {
      commit((prev) => ({ ...prev, notices: prev.notices.filter((n) => n.id !== id) }));
      deleteDocFromFirestore('notices', id);
      showToast('Notice deleted', 'info');
    },
    [commit, showToast]
  );

  const addPoll = useCallback(
    (question: string, options: string[], createdBy: string) => {
      const poll: Poll = {
        id: generateId('poll'),
        question,
        options: options
          .map((t) => t.trim())
          .filter(Boolean)
          .map((text) => ({ id: generateId('opt'), text, votes: [] })),
        createdBy,
        createdAt: Date.now(),
        closesAt: Date.now() + 7 * 24 * 60 * 60 * 1000
      };
      commit((prev) => ({ ...prev, polls: [poll, ...prev.polls] }));
      syncDocToFirestore('polls', poll.id, poll);
      showToast('Poll created', 'success');
    },
    [commit, showToast]
  );

  const votePoll = useCallback(
    (pollId: string, optionId: string, userId: string) => {
      let updatedPoll: Poll | undefined;
      commit((prev) => ({
        ...prev,
        polls: prev.polls.map((p) => {
          if (p.id !== pollId) return p;
          updatedPoll = {
            ...p,
            options: p.options.map((o) => {
              const filtered = o.votes.filter((v) => v !== userId);
              return o.id === optionId ? { ...o, votes: [...filtered, userId] } : { ...o, votes: filtered };
            })
          };
          return updatedPoll;
        })
      }));
      if (updatedPoll) syncDocToFirestore('polls', pollId, updatedPoll);
      showToast('Vote recorded!', 'success');
    },
    [commit, showToast]
  );

  const addComplaint = useCallback(
    (data: Omit<Complaint, 'id' | 'status' | 'createdAt' | 'updatedAt'>) => {
      const now = Date.now();
      const cmp: Complaint = { ...data, id: generateId('cmp'), status: 'open', createdAt: now, updatedAt: now };
      commit((prev) => ({ ...prev, complaints: [cmp, ...prev.complaints] }));
      syncDocToFirestore('complaints', cmp.id, cmp);
      showToast('Helpdesk ticket raised', 'success');
    },
    [commit, showToast]
  );

  const updateComplaint = useCallback(
    (id: string, status: ComplaintStatus, adminReply?: string) => {
      let updatedCmp: Complaint | undefined;
      commit((prev) => ({
        ...prev,
        complaints: prev.complaints.map((c) => {
          if (c.id !== id) return c;
          updatedCmp = { ...c, status, adminReply: adminReply ?? c.adminReply, updatedAt: Date.now() };
          return updatedCmp;
        })
      }));
      if (updatedCmp) syncDocToFirestore('complaints', id, updatedCmp);
      showToast(`Ticket marked ${status.replace('_', ' ')}`, 'success');
    },
    [commit, showToast]
  );

  const addBooking = useCallback(
    (data: Omit<AmenityBooking, 'id' | 'status' | 'createdAt'>) => {
      const bk: AmenityBooking = { ...data, id: generateId('bk'), status: 'confirmed', createdAt: Date.now() };
      commit((prev) => ({ ...prev, bookings: [bk, ...prev.bookings] }));
      syncDocToFirestore('bookings', bk.id, bk);
      showToast(`${data.amenity} booked!`, 'success');
    },
    [commit, showToast]
  );

  const cancelBooking = useCallback(
    (id: string) => {
      commit((prev) => ({
        ...prev,
        bookings: prev.bookings.map((b) => (b.id === id ? { ...b, status: 'cancelled' } : b))
      }));
      syncDocToFirestore('bookings', id, { status: 'cancelled' });
      showToast('Booking cancelled', 'info');
    },
    [commit, showToast]
  );

  const createBillForAllFlats = useCallback(
    (monthLabel: string, amount: number, dueDate: string) => {
      const base = Math.round(amount * 0.74);
      const water = Math.round(amount * 0.17);
      const sinking = amount - base - water;
      commit((prev) => {
        const newBills: MaintenanceBill[] = prev.flats.map((f) => ({
          id: generateId('bill'),
          flatNumber: f.flatNumber,
          monthLabel,
          amount,
          dueDate,
          breakdown: [
            { label: 'Common Area Maintenance', amount: base },
            { label: 'Water & STP Charges', amount: water },
            { label: 'Sinking Fund', amount: sinking }
          ],
          status: 'due'
        }));
        return { ...prev, bills: [...newBills, ...prev.bills] };
      });
      showToast(`Generated ${monthLabel} bills for all flats`, 'success');
    },
    [commit, showToast]
  );

  const submitBillPaymentProof = useCallback(
    (billId: string, utrNumber: string, receiptDataUrl?: string) => {
      commit((prev) => ({
        ...prev,
        bills: prev.bills.map((b) =>
          b.id === billId
            ? {
                ...b,
                status: 'verification_pending',
                utrNumber,
                receiptDataUrl,
                paidAt: Date.now(),
                rejectReason: undefined
              }
            : b
        )
      }));
      syncDocToFirestore('bills', billId, {
        status: 'verification_pending',
        utrNumber,
        receiptDataUrl,
        paidAt: Date.now()
      });
      showToast('Payment proof submitted for admin verification', 'success');
    },
    [commit, showToast]
  );

  const verifyBillPayment = useCallback(
    (billId: string, approve: boolean, rejectReason?: string) => {
      let verifiedBy = 'Admin';
      commit((prev) => {
        verifiedBy = prev.currentUser?.name || 'Admin';
        return {
          ...prev,
          bills: prev.bills.map((b) =>
            b.id === billId
              ? {
                  ...b,
                  status: approve ? 'paid' : 'rejected',
                  verifiedBy,
                  rejectReason: approve ? undefined : rejectReason || 'Could not match UTR transaction'
                }
              : b
          )
        };
      });
      syncDocToFirestore('bills', billId, {
        status: approve ? 'paid' : 'rejected',
        verifiedBy,
        ...(approve ? {} : { rejectReason: rejectReason || 'Could not match UTR transaction' })
      });
      showToast(approve ? 'Payment marked PAID' : 'Payment proof rejected', approve ? 'success' : 'alert');
    },
    [commit, showToast]
  );

  const addExpense = useCallback(
    (data: Omit<SocietyExpense, 'id' | 'createdAt'>) => {
      const exp: SocietyExpense = { ...data, id: generateId('exp'), createdAt: Date.now() };
      commit((prev) => ({ ...prev, expenses: [exp, ...prev.expenses] }));
      syncDocToFirestore('expenses', exp.id, exp);
      showToast('Expense recorded', 'success');
    },
    [commit, showToast]
  );

  const deleteExpense = useCallback(
    (id: string) => {
      commit((prev) => ({ ...prev, expenses: prev.expenses.filter((e) => e.id !== id) }));
      deleteDocFromFirestore('expenses', id);
      showToast('Expense removed', 'info');
    },
    [commit, showToast]
  );

  const logParcel = useCallback(
    (data: Omit<ParcelEntry, 'id' | 'status' | 'createdAt'>) => {
      const parcel: ParcelEntry = { ...data, id: generateId('prc'), status: 'at_gate', createdAt: Date.now() };
      commit((prev) => ({ ...prev, parcels: [parcel, ...prev.parcels] }));
      syncDocToFirestore('parcels', parcel.id, parcel);
      playAlertSound('success');
      showToast(`Parcel logged for Flat ${parcel.flatNumber}`, 'success');
    },
    [commit, showToast]
  );

  const markParcelCollected = useCallback(
    (id: string) => {
      const collectedAt = Date.now();
      commit((prev) => ({
        ...prev,
        parcels: prev.parcels.map((p) => (p.id === id ? { ...p, status: 'collected', collectedAt } : p))
      }));
      syncDocToFirestore('parcels', id, { status: 'collected', collectedAt });
      showToast('Parcel marked collected ✓', 'success');
    },
    [commit, showToast]
  );

  const addVendor = useCallback(
    (data: Omit<VendorContact, 'id'>) => {
      const vendor: VendorContact = { ...data, id: generateId('vnd') };
      commit((prev) => ({ ...prev, vendors: [...prev.vendors, vendor] }));
      syncDocToFirestore('vendors', vendor.id, vendor);
      showToast(`${vendor.name} added to directory`, 'success');
    },
    [commit, showToast]
  );

  const deleteVendor = useCallback(
    (id: string) => {
      commit((prev) => ({ ...prev, vendors: prev.vendors.filter((v) => v.id !== id) }));
      deleteDocFromFirestore('vendors', id);
      showToast('Contact removed', 'info');
    },
    [commit, showToast]
  );

  const reportWrongParking = useCallback(
    (vehicleNumber: string, locationNote: string, photoDataUrl?: string): ParkingAlert => {
      const cleanPlate = vehicleNumber.replace(/\s+/g, '').toUpperCase();
      // Privacy-safe flat match (exposes ONLY flat number, NEVER phone number!)
      const matched = state.flats.find((f) =>
        f.vehicles.some((v) => v.replace(/\s+/g, '').toUpperCase().includes(cleanPlate) || cleanPlate.includes(v.replace(/\s+/g, '').toUpperCase()))
      );
      const alert: ParkingAlert = {
        id: generateId('prk'),
        vehicleNumber: vehicleNumber.trim().toUpperCase(),
        flatNumber: matched?.flatNumber,
        locationNote: locationNote.trim() || 'Wrong parking reported',
        photoDataUrl,
        reportedBy: state.currentUser?.name || 'Resident',
        status: 'open',
        createdAt: Date.now()
      };
      commit((prev) => ({ ...prev, parkingAlerts: [alert, ...prev.parkingAlerts] }));
      syncDocToFirestore('parkingAlerts', alert.id, alert);
      playAlertSound('sos');
      showToast(
        matched ? `Alert sent to Flat ${matched.flatNumber} (phone kept private)` : 'Alert posted to Security & Admin',
        'alert'
      );
      return alert;
    },
    [state.flats, state.currentUser, commit, showToast]
  );

  const resolveParkingAlert = useCallback(
    (id: string) => {
      const resolvedAt = Date.now();
      commit((prev) => ({
        ...prev,
        parkingAlerts: prev.parkingAlerts.map((a) => (a.id === id ? { ...a, status: 'resolved', resolvedAt } : a))
      }));
      syncDocToFirestore('parkingAlerts', id, { status: 'resolved', resolvedAt });
      showToast('Parking issue marked resolved', 'success');
    },
    [commit, showToast]
  );

  const updateChildExitPolicy = useCallback(
    (flatNumber: string, policy: ChildExitPolicy) => {
      let updated: FlatDirectoryItem | undefined;
      commit((prev) => ({
        ...prev,
        flats: prev.flats.map((f) => {
          if (f.flatNumber !== flatNumber) return f;
          updated = { ...f, childExitPolicy: policy };
          return updated;
        })
      }));
      if (updated) syncDocToFirestore('flats', flatNumber, updated);
      haptic('success');
      showToast(`Child exit permission updated: ${policy.toUpperCase()}`, 'success');
    },
    [commit, showToast]
  );

  const updateAwayMode = useCallback(
    (flatNumber: string, awayMode: boolean, awayUntil?: string) => {
      let updated: FlatDirectoryItem | undefined;
      commit((prev) => ({
        ...prev,
        flats: prev.flats.map((f) => {
          if (f.flatNumber !== flatNumber) return f;
          updated = { ...f, awayMode, awayUntil: awayMode ? awayUntil || '' : '' };
          return updated;
        })
      }));
      if (updated) syncDocToFirestore('flats', flatNumber, updated);
      haptic(awayMode ? 'warning' : 'success');
      showToast(
        awayMode ? `Away Mode ON for ${flatNumber} — Guards alerted` : `Welcome back! Away Mode turned OFF`,
        awayMode ? 'info' : 'success'
      );
    },
    [commit, showToast]
  );

  const updateUtilityStatus = useCallback(
    (id: string, nextState: UtilityState, note?: string) => {
      let updated: SocietyUtilityStatus | undefined;
      commit((prev) => ({
        ...prev,
        utilityStatuses: prev.utilityStatuses.map((u) => {
          if (u.id !== id) return u;
          updated = { ...u, state: nextState, note: note ?? (nextState === 'normal' ? '' : u.note), updatedAt: Date.now() };
          return updated;
        })
      }));
      if (updated) syncDocToFirestore('utilityStatuses', id, updated);
      haptic(nextState === 'normal' ? 'success' : 'warning');
      showToast(`${updated?.label || id} marked ${nextState.toUpperCase()}`, nextState === 'down' ? 'alert' : 'info');
    },
    [commit, showToast]
  );

  const addCommunityPost = useCallback(
    (data: { category: PostCategory; body: string; photoDataUrl?: string }) => {
      const user = state.currentUser;
      if (!user) return;
      if (user.role === 'resident') {
        const myFlatRec = state.flats.find((f) => f.flatNumber === user.flatNumber);
        if (myFlatRec?.postingDisabled) {
          showToast(
            `Posting disabled for ${user.flatNumber}${myFlatRec.postingDisabledReason ? `: ${myFlatRec.postingDisabledReason}` : ' by Society Admin'}`,
            'alert'
          );
          return;
        }
      }
      const post: CommunityPost = {
        id: generateId('post'),
        category: data.category,
        body: data.body.trim(),
        photoDataUrl: data.photoDataUrl,
        authorName: user.name,
        authorFlat: user.role === 'admin' ? 'ADMIN' : user.flatNumber || 'Resident',
        authorEmail: user.email.toLowerCase(),
        meTooFlats: [],
        comments: [],
        resolved: false,
        createdAt: Date.now()
      };
      commit((prev) => ({ ...prev, communityPosts: [post, ...prev.communityPosts] }));
      syncDocToFirestore('communityPosts', post.id, post, (msg) => showToast(msg, 'alert')).then((ok) => {
        if (ok) {
          haptic('success');
          showToast('Broadcast sent to entire society & Admin!', 'success');
        }
      });
    },
    [state.currentUser, commit, showToast]
  );

  const togglePostMeToo = useCallback(
    (postId: string) => {
      const flat = state.currentUser?.role === 'admin' ? 'ADMIN' : state.currentUser?.flatNumber || 'Guest';
      let updated: CommunityPost | undefined;
      commit((prev) => ({
        ...prev,
        communityPosts: prev.communityPosts.map((p) => {
          if (p.id !== postId) return p;
          const exists = p.meTooFlats.includes(flat);
          updated = {
            ...p,
            meTooFlats: exists ? p.meTooFlats.filter((f) => f !== flat) : [...p.meTooFlats, flat]
          };
          return updated;
        })
      }));
      if (updated) syncDocToFirestore('communityPosts', postId, updated);
      haptic('light');
    },
    [state.currentUser, commit]
  );

  const addPostComment = useCallback(
    (postId: string, text: string) => {
      const user = state.currentUser;
      if (!user || !text.trim()) return;
      const comment: PostComment = {
        id: generateId('cmt'),
        authorName: user.name,
        flatNumber: user.role === 'admin' ? 'ADMIN' : user.flatNumber || 'Resident',
        isAdmin: user.role === 'admin',
        text: text.trim(),
        createdAt: Date.now()
      };
      let updated: CommunityPost | undefined;
      commit((prev) => ({
        ...prev,
        communityPosts: prev.communityPosts.map((p) => {
          if (p.id !== postId) return p;
          updated = { ...p, comments: [...(p.comments || []), comment] };
          return updated;
        })
      }));
      if (updated) syncDocToFirestore('communityPosts', postId, updated);
      haptic('success');
    },
    [state.currentUser, commit]
  );

  const togglePostResolved = useCallback(
    (postId: string) => {
      let updated: CommunityPost | undefined;
      commit((prev) => ({
        ...prev,
        communityPosts: prev.communityPosts.map((p) => {
          if (p.id !== postId) return p;
          updated = { ...p, resolved: !p.resolved };
          return updated;
        })
      }));
      if (updated) syncDocToFirestore('communityPosts', postId, updated);
      showToast(updated?.resolved ? 'Marked resolved ✓' : 'Reopened post', 'info');
    },
    [commit, showToast]
  );

  const deleteCommunityPost = useCallback(
    (postId: string) => {
      commit((prev) => ({ ...prev, communityPosts: prev.communityPosts.filter((p) => p.id !== postId) }));
      deleteDocFromFirestore('communityPosts', postId);
      showToast('Post deleted', 'info');
    },
    [commit, showToast]
  );

  const toggleFlatPosting = useCallback(
    (flatNumber: string, disabled: boolean, reason?: string) => {
      let updated: FlatDirectoryItem | undefined;
      commit((prev) => ({
        ...prev,
        flats: prev.flats.map((f) => {
          if (f.flatNumber !== flatNumber) return f;
          updated = {
            ...f,
            postingDisabled: disabled,
            postingDisabledReason: disabled ? (reason?.trim() || 'Muted by Society Admin') : ''
          };
          return updated;
        })
      }));
      if (updated) {
        syncDocToFirestore('flats', flatNumber, updated, (msg) => showToast(msg, 'alert'));
      }
      haptic(disabled ? 'warning' : 'success');
      showToast(
        disabled ? `Posting muted for Flat ${flatNumber}` : `Posting restored for Flat ${flatNumber}`,
        disabled ? 'alert' : 'success'
      );
    },
    [commit, showToast]
  );

  const addCarpool = useCallback(
    (data: Omit<CarpoolRide, 'id' | 'seatsTakenByFlats' | 'createdAt'>) => {
      const ride: CarpoolRide = {
        ...data,
        id: generateId('cp'),
        seatsTakenByFlats: [],
        createdAt: Date.now()
      };
      commit((prev) => ({ ...prev, carpools: [ride, ...prev.carpools] }));
      syncDocToFirestore('carpools', ride.id, ride);
      haptic('success');
      showToast('Carpool ride posted for neighbours!', 'success');
    },
    [commit, showToast]
  );

  const toggleJoinCarpool = useCallback(
    (rideId: string, flatNumber: string) => {
      let updated: CarpoolRide | undefined;
      let joined = false;
      commit((prev) => ({
        ...prev,
        carpools: prev.carpools.map((r) => {
          if (r.id !== rideId) return r;
          const exists = r.seatsTakenByFlats.includes(flatNumber);
          if (!exists && r.seatsTakenByFlats.length >= r.seatsTotal) return r;
          joined = !exists;
          updated = {
            ...r,
            seatsTakenByFlats: exists
              ? r.seatsTakenByFlats.filter((f) => f !== flatNumber)
              : [...r.seatsTakenByFlats, flatNumber]
          };
          return updated;
        })
      }));
      if (updated) syncDocToFirestore('carpools', rideId, updated);
      haptic('success');
      showToast(joined ? 'Seat reserved! Check flat number.' : 'Seat released', 'success');
    },
    [commit, showToast]
  );

  const deleteCarpool = useCallback(
    (rideId: string) => {
      commit((prev) => ({ ...prev, carpools: prev.carpools.filter((r) => r.id !== rideId) }));
      deleteDocFromFirestore('carpools', rideId);
      showToast('Carpool ride removed', 'info');
    },
    [commit, showToast]
  );

  // Silent Duress Alert: sends covert emergency alert to Security & Admin with NO siren/popup on resident's screen!
  const triggerSilentDuress = useCallback(
    (visitorName: string) => {
      const user = state.currentUser;
      const flat = state.flats.find((f) => f.flatNumber === user?.flatNumber);
      const alert: SOSAlert = {
        id: generateId('duress'),
        flatNumber: user?.flatNumber || 'Main',
        residentName: user?.name || 'Resident',
        phone: user?.phone || '',
        type: 'Silent Duress',
        silent: true,
        message: `COVERT DURESS triggered while approving "${visitorName}". DO NOT call flat loudly — dispatch guard discreetly!${
          flat?.medicalEmergencyNote ? ` | MEDICAL: ${flat.medicalEmergencyNote}` : ''
        }`,
        status: 'active',
        createdAt: Date.now()
      };
      commit(
        (prev) => ({ ...prev, sosAlerts: [alert, ...prev.sosAlerts] }),
        { kind: 'SOS_TRIGGERED', payload: { flatNumber: alert.flatNumber, type: 'Silent Duress' } }
      );
      syncDocToFirestore('sosAlerts', alert.id, alert);
      // Intentionally subtle single tick ONLY (no loud sound, no red toast!)
      haptic('select');
    },
    [state.currentUser, state.flats, commit]
  );

  const triggerSOS = useCallback(
    (type: SOSAlert['type'], message: string) => {
      const user = state.currentUser;
      const flat = state.flats.find((f) => f.flatNumber === user?.flatNumber);
      const medSuffix = flat?.medicalEmergencyNote
        ? ` | MEDICAL: ${flat.medicalEmergencyNote}${flat.emergencyContact ? ` (${flat.emergencyContact})` : ''}`
        : '';
      const alert: SOSAlert = {
        id: generateId('sos'),
        flatNumber: user?.flatNumber || 'Main',
        residentName: user?.name || 'Resident',
        phone: user?.phone || '',
        type,
        message: `${message}${medSuffix}`,
        status: 'active',
        createdAt: Date.now()
      };
      commit(
        (prev) => ({ ...prev, sosAlerts: [alert, ...prev.sosAlerts] }),
        { kind: 'SOS_TRIGGERED', payload: { flatNumber: alert.flatNumber, type } }
      );
      syncDocToFirestore('sosAlerts', alert.id, alert);
      playAlertSound('sos');
      showToast('SOS Alert sent to Security Gate & Admin!', 'alert');
    },
    [state.currentUser, commit, showToast]
  );

  const updateSOSStatus = useCallback(
    (id: string, status: SOSAlert['status']) => {
      let acknowledgedBy = 'Security';
      commit((prev) => {
        acknowledgedBy = prev.currentUser?.name || 'Security';
        return {
          ...prev,
          sosAlerts: prev.sosAlerts.map((a) =>
            a.id === id ? { ...a, status, acknowledgedBy } : a
          )
        };
      });
      syncDocToFirestore('sosAlerts', id, { status, acknowledgedBy });
      showToast(`SOS alert marked ${status}`, 'success');
    },
    [commit, showToast]
  );

  const addFlat = useCallback(
    (flat: FlatDirectoryItem) => {
      const primary = flat.email.trim().toLowerCase();
      const members = Array.from(
        new Set([...(primary ? [primary] : []), ...(flat.memberEmails || []).map((e) => e.trim().toLowerCase()).filter(Boolean)])
      );
      const normalized: FlatDirectoryItem = {
        ...flat,
        flatNumber: flat.flatNumber.trim().toUpperCase(),
        email: primary || members[0] || '',
        memberEmails: members
      };
      let nextFlats: FlatDirectoryItem[] = [];
      commit((prev) => {
        nextFlats = [normalized, ...prev.flats.filter((f) => f.flatNumber !== normalized.flatNumber)];
        return { ...prev, flats: nextFlats };
      });
      setOccupiedFlats(computeOccupiedFlatNumbers(nextFlats));
      syncDocToFirestore('flats', normalized.flatNumber, normalized, (msg) => showToast(msg, 'alert')).then((ok) => {
        if (ok) showToast(`Flat ${normalized.flatNumber} saved online ✓`, 'success');
      });
      syncOccupiedFlatsList(nextFlats);
    },
    [commit, showToast]
  );

  const updateFlat = useCallback(
    (flatNumber: string, partial: Partial<FlatDirectoryItem>) => {
      let updated: FlatDirectoryItem | undefined;
      let nextFlats: FlatDirectoryItem[] = [];
      commit((prev) => {
        nextFlats = prev.flats.map((f) => {
          if (f.flatNumber !== flatNumber) return f;
          const primary = (partial.email ?? f.email).trim().toLowerCase();
          const rawMembers = partial.memberEmails ?? f.memberEmails ?? [];
          const members = Array.from(
            new Set([...(primary ? [primary] : []), ...rawMembers.map((e) => e.trim().toLowerCase()).filter(Boolean)])
          );
          updated = {
            ...f,
            ...partial,
            email: primary || members[0] || '',
            memberEmails: members
          };
          return updated;
        });
        return { ...prev, flats: nextFlats };
      });
      setOccupiedFlats(computeOccupiedFlatNumbers(nextFlats));
      if (updated) {
        syncDocToFirestore('flats', flatNumber, updated, (msg) => showToast(msg, 'alert')).then((ok) => {
          if (ok) showToast(`Flat ${flatNumber} updated online ✓`, 'success');
        });
        syncOccupiedFlatsList(nextFlats);
      }
    },
    [commit, showToast]
  );

  const bulkImportFlats = useCallback(
    async (incoming: FlatDirectoryItem[]): Promise<number> => {
      if (!incoming.length) return 0;
      const mergedList: FlatDirectoryItem[] = [];
      commit((prev) => {
        const byFlat = new Map<string, FlatDirectoryItem>();
        for (const f of prev.flats) byFlat.set(f.flatNumber, f);
        for (const row of incoming) {
          const prevFlat = byFlat.get(row.flatNumber);
          const members = Array.from(
            new Set([
              ...(row.email ? [row.email.toLowerCase()] : []),
              ...(row.memberEmails || []).map((e) => e.toLowerCase())
            ])
          );
          const finalFlat: FlatDirectoryItem = {
            ...(prevFlat || {}),
            ...row,
            email: row.email.toLowerCase() || members[0] || '',
            memberEmails: members,
            previousResidents: prevFlat?.previousResidents || []
          };
          byFlat.set(row.flatNumber, finalFlat);
          mergedList.push(finalFlat);
        }
        return { ...prev, flats: Array.from(byFlat.values()).sort((a, b) => a.flatNumber.localeCompare(b.flatNumber)) };
      });
      await Promise.all(
        mergedList.map((f) => syncDocToFirestore('flats', f.flatNumber, f, (msg) => showToast(msg, 'alert')))
      );
      setOccupiedFlats((prev) =>
        Array.from(new Set([...prev, ...computeOccupiedFlatNumbers(mergedList)])).sort()
      );
      syncOccupiedFlatsList([...state.flats, ...mergedList]);
      showToast(`Imported ${mergedList.length} flats from spreadsheet!`, 'success');
      return mergedList.length;
    },
    [commit, showToast]
  );

  // Move-out / Vacate flat: permanently archives FULL resident record (family, vehicles, emails, dates, notes)
  // while immediately revoking ALL active logins for that flat!
  const vacateFlat = useCallback(
    (flatNumber: string, moveOutNote?: string) => {
      let updated: FlatDirectoryItem | undefined;
      commit((prev) => ({
        ...prev,
        flats: prev.flats.map((f) => {
          if (f.flatNumber !== flatNumber) return f;
          const record: PastResidentRecord = {
            name: f.ownerName,
            email: f.email,
            memberEmails: f.memberEmails || (f.email ? [f.email] : []),
            phone: f.phone,
            occupancy: f.occupancy === 'Rented' || f.occupancy === 'Tenant' ? 'Rented' : 'Owner',
            membersCount: f.membersCount,
            vehiclesCount: f.vehiclesCount ?? f.vehicles.length,
            vehicles: [...(f.vehicles || [])],
            medicalEmergencyNote: f.medicalEmergencyNote || '',
            emergencyContact: f.emergencyContact || '',
            movedInAt: f.movedInAt,
            movedOutAt: Date.now(),
            moveOutNote: moveOutNote?.trim() || undefined
          };
          updated = {
            ...f,
            ownerName: 'Vacant',
            email: '',
            memberEmails: [],
            phone: '',
            occupancy: 'Vacant',
            membersCount: 0,
            vehiclesCount: 0,
            vehicles: [],
            awayMode: false,
            awayUntil: '',
            medicalEmergencyNote: '',
            emergencyContact: '',
            movedInAt: undefined,
            previousResidents: [record, ...(f.previousResidents || [])]
          };
          return updated;
        })
      }));
      if (updated) {
        syncDocToFirestore('flats', flatNumber, updated, (msg) => showToast(msg, 'alert'));
        const nextFlats = state.flats.map((f) => (f.flatNumber === flatNumber ? updated! : f));
        setOccupiedFlats(computeOccupiedFlatNumbers(nextFlats));
        syncOccupiedFlatsList(nextFlats);
      }
      showToast(`Flat ${flatNumber} vacated & all previous logins revoked`, 'info');
    },
    [commit, showToast]
  );

  // Resident self-requests access to their flat (only after verified email!) -> Admin approves!
  const submitAccessRequest = useCallback(
    (data: Omit<AccessRequest, 'id' | 'status' | 'createdAt'>) => {
      const req: AccessRequest = {
        ...data,
        id: generateId('req'),
        email: data.email.trim().toLowerCase(),
        status: 'pending',
        createdAt: Date.now()
      };
      commit((prev) => ({
        ...prev,
        accessRequests: [req, ...prev.accessRequests.filter((r) => r.email !== req.email)]
      }));
      syncDocToFirestore('accessRequests', req.id, req, (msg) => showToast(msg, 'alert')).then((ok) => {
        if (ok) showToast('Access request sent to Dheeraj Savera Admin!', 'success');
      });
    },
    [commit, showToast]
  );

  const approveAccessRequest = useCallback(
    (requestId: string, mode: 'replace' | 'add_member' = 'replace') => {
      const req = state.accessRequests.find((r) => r.id === requestId);
      if (!req) return;
      const reqEmail = req.email.toLowerCase();
      const tower = req.flatNumber.split('-')[0] || 'A';
      const floor = parseInt(req.flatNumber.split('-')[1]?.[0] || '1', 10) || 1;
      let updatedFlat: FlatDirectoryItem | undefined;

      commit((prev) => {
        const existing = prev.flats.find((f) => f.flatNumber === req.flatNumber);

        if (mode === 'add_member' && existing) {
          // Keep primary owner AND add spouse/family email into memberEmails!
          const nextMembers = Array.from(
            new Set([
              ...(existing.email ? [existing.email.toLowerCase()] : []),
              ...(existing.memberEmails || []).map((e) => e.toLowerCase()),
              reqEmail
            ])
          );
          updatedFlat = {
            ...existing,
            email: existing.email || reqEmail,
            memberEmails: nextMembers
          };
        } else {
          const history: PastResidentRecord[] = existing?.previousResidents || [];
          const archivePrev =
            existing && existing.email && existing.email.toLowerCase() !== reqEmail && existing.occupancy !== 'Vacant'
              ? [
                  {
                    name: existing.ownerName,
                    email: existing.email,
                    memberEmails: existing.memberEmails || [existing.email],
                    phone: existing.phone,
                    occupancy: (existing.occupancy === 'Rented' || existing.occupancy === 'Tenant'
                      ? 'Rented'
                      : 'Owner') as 'Owner' | 'Rented',
                    membersCount: existing.membersCount,
                    vehiclesCount: existing.vehiclesCount ?? existing.vehicles.length,
                    vehicles: [...(existing.vehicles || [])],
                    medicalEmergencyNote: existing.medicalEmergencyNote || '',
                    emergencyContact: existing.emergencyContact || '',
                    movedInAt: existing.movedInAt,
                    movedOutAt: Date.now(),
                    moveOutNote: 'Replaced by new resident approval'
                  },
                  ...history
                ]
              : history;

          updatedFlat = {
            flatNumber: req.flatNumber,
            tower,
            floor,
            ownerName: req.name,
            email: reqEmail,
            memberEmails: [reqEmail],
            phone: req.phone,
            occupancy: req.occupancy,
            membersCount: existing?.membersCount || 2,
            vehiclesCount: existing?.vehiclesCount || 0,
            vehicles: existing?.vehicles || [],
            medicalEmergencyNote: existing?.medicalEmergencyNote || '',
            emergencyContact: existing?.emergencyContact || '',
            previousResidents: archivePrev
          };
        }

        return {
          ...prev,
          flats: [updatedFlat!, ...prev.flats.filter((f) => f.flatNumber !== req.flatNumber)],
          accessRequests: prev.accessRequests.map((r) => (r.id === requestId ? { ...r, status: 'approved' } : r))
        };
      });

      if (updatedFlat) {
        syncDocToFirestore('flats', req.flatNumber, updatedFlat, (msg) => showToast(msg, 'alert'));
        const nextFlats = [updatedFlat, ...state.flats.filter((f) => f.flatNumber !== req.flatNumber)];
        setOccupiedFlats(computeOccupiedFlatNumbers(nextFlats));
        syncOccupiedFlatsList(nextFlats);
      }
      syncDocToFirestore('accessRequests', requestId, { status: 'approved' });
      showToast(
        mode === 'add_member'
          ? `Added ${req.name} as co-resident on Flat ${req.flatNumber}!`
          : `Approved ${req.name} for Flat ${req.flatNumber}!`,
        'success'
      );
    },
    [state.accessRequests, commit, showToast]
  );

  const rejectAccessRequest = useCallback(
    (requestId: string) => {
      commit((prev) => ({
        ...prev,
        accessRequests: prev.accessRequests.map((r) => (r.id === requestId ? { ...r, status: 'rejected' } : r))
      }));
      syncDocToFirestore('accessRequests', requestId, { status: 'rejected' });
      showToast('Access request rejected', 'info');
    },
    [commit, showToast]
  );

  const addGuard = useCallback(
    (data: Omit<GuardProfile, 'id' | 'createdAt' | 'active'>) => {
      const guard: GuardProfile = {
        ...data,
        id: generateId('grd'),
        email: data.email.trim().toLowerCase(),
        active: true,
        createdAt: Date.now()
      };
      commit((prev) => ({ ...prev, guards: [guard, ...prev.guards] }));
      syncDocToFirestore('guards', guard.id, guard);
      showToast(`Guard ${guard.name} added! They can now sign in with ${guard.email}`, 'success');
    },
    [commit, showToast]
  );

  const deleteGuard = useCallback(
    (id: string) => {
      commit((prev) => ({ ...prev, guards: prev.guards.filter((g) => g.id !== id) }));
      deleteDocFromFirestore('guards', id);
      showToast('Guard access revoked', 'info');
    },
    [commit, showToast]
  );

  const addCoAdmin = useCallback(
    (data: Omit<AdminProfile, 'id' | 'createdAt' | 'active' | 'isSuperAdmin'>) => {
      const emailLower = data.email.trim().toLowerCase();
      if (!emailLower.includes('@')) return;
      const admin: AdminProfile = {
        ...data,
        id: emailLower,
        email: emailLower,
        active: true,
        isSuperAdmin: false,
        createdAt: Date.now()
      };
      commit((prev) => ({
        ...prev,
        admins: [admin, ...prev.admins.filter((a) => a.email.toLowerCase() !== emailLower)]
      }));
      syncDocToFirestore('admins', emailLower, admin);
      showToast(`${admin.name} granted Admin access (${emailLower})`, 'success');
    },
    [commit, showToast]
  );

  const deleteCoAdmin = useCallback(
    (email: string) => {
      const emailLower = email.trim().toLowerCase();
      if (APP_CONFIG.superAdminEmails.map((e) => e.toLowerCase()).includes(emailLower)) {
        showToast('Main Super Admin cannot be removed', 'alert');
        return;
      }
      commit((prev) => ({
        ...prev,
        admins: prev.admins.filter((a) => a.email.toLowerCase() !== emailLower)
      }));
      deleteDocFromFirestore('admins', emailLower);
      showToast('Co-Admin access revoked', 'info');
    },
    [commit, showToast]
  );

  const isSuperAdmin =
    !isFirebaseConfigured ||
    Boolean(
      state.currentUser?.email &&
        APP_CONFIG.superAdminEmails.map((e) => e.toLowerCase()).includes(state.currentUser.email.toLowerCase())
    );

  const seedCloudDirectory = useCallback(async () => {
    if (!isFirebaseConfigured) {
      showToast('Connect Firebase first', 'info');
      return;
    }
    try {
      await Promise.all([
        ...state.flats.map((f) => syncDocToFirestore('flats', f.flatNumber, f)),
        ...state.guards.map((g) => syncDocToFirestore('guards', g.id, g)),
        ...state.admins.map((a) => syncDocToFirestore('admins', a.email.toLowerCase(), a)),
        ...state.vendors.map((v) => syncDocToFirestore('vendors', v.id, v)),
        ...state.utilityStatuses.map((u) => syncDocToFirestore('utilityStatuses', u.id, u)),
        syncOccupiedFlatsList(state.flats),
        syncDocToFirestore('meta', 'settings', state.settings)
      ]);
      showToast(`Synced ${state.flats.length} flats, ${state.guards.length} guards & ${state.admins.length} admins!`, 'success');
    } catch {
      showToast('Sync failed — check Firestore rules', 'alert');
    }
  }, [state.flats, state.guards, state.admins, state.settings, showToast]);

  const addVehicleToCurrentUser = useCallback(
    (number: string, type: 'car' | 'bike') => {
      commit((prev) => {
        if (!prev.currentUser) return prev;
        const veh = { id: generateId('veh'), number: number.toUpperCase(), type };
        const updatedUser = { ...prev.currentUser, vehicles: [...(prev.currentUser.vehicles || []), veh] };
        return {
          ...prev,
          currentUser: updatedUser,
          users: prev.users.map((u) => (u.id === updatedUser.id ? updatedUser : u))
        };
      });
      showToast('Vehicle added', 'success');
    },
    [commit, showToast]
  );

  const addFamilyMemberToCurrentUser = useCallback(
    (name: string, relation: string, phone?: string) => {
      commit((prev) => {
        if (!prev.currentUser) return prev;
        const fam = { id: generateId('fam'), name, relation, phone };
        const updatedUser = { ...prev.currentUser, family: [...(prev.currentUser.family || []), fam] };
        return {
          ...prev,
          currentUser: updatedUser,
          users: prev.users.map((u) => (u.id === updatedUser.id ? updatedUser : u))
        };
      });
      showToast('Family member added', 'success');
    },
    [commit, showToast]
  );

  const updateSettings = useCallback(
    (partial: Partial<SocietySettings>) => {
      let nextSettings: SocietySettings | undefined;
      commit((prev) => {
        nextSettings = { ...prev.settings, ...partial };
        return { ...prev, settings: nextSettings };
      });
      if (nextSettings) syncDocToFirestore('meta', 'settings', nextSettings);
      showToast('Settings saved', 'success');
    },
    [commit, showToast]
  );

  const pruneOldVisitorPhotos = useCallback(() => {
    const cutoff = Date.now() - state.settings.photoRetentionDays * 24 * 60 * 60 * 1000;
    let removed = 0;
    commit((prev) => ({
      ...prev,
      visitors: prev.visitors.map((v) => {
        if (v.photoDataUrl && v.createdAt < cutoff) {
          removed += 1;
          return { ...v, photoDataUrl: undefined };
        }
        return v;
      })
    }));
    showToast(
      removed > 0
        ? `Cleared ${removed} old visitor photo(s) to free storage`
        : 'Storage already clean — no expired photos',
      'info'
    );
    return removed;
  }, [state.settings.photoRetentionDays, commit, showToast]);

  const resetDemoData = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setState({ ...INITIAL_STATE, currentUser: state.currentUser });
    try {
      channelRef.current?.postMessage({ type: 'STATE_SYNC', state: INITIAL_STATE });
    } catch {}
    showToast('Demo data reset', 'info');
  }, [state.currentUser, showToast]);

  return (
    <StoreContext.Provider
      value={{
        state,
        authLoading,
        emailUnverified,
        unauthorizedEmail,
        occupiedFlats,
        checkVerificationNow,
        loginAsRole,
        loginAsUser,
        registerResident,
        logout,
        createVisitorEntry,
        updateVisitorStatus,
        verifyPasscodeCheckIn,
        toggleDailyHelpPresence,
        addDailyHelp,
        toggleAssignDailyHelpFlat,
        addNotice,
        deleteNotice,
        addPoll,
        votePoll,
        addComplaint,
        updateComplaint,
        addBooking,
        cancelBooking,
        createBillForAllFlats,
        submitBillPaymentProof,
        verifyBillPayment,
        addExpense,
        deleteExpense,
        logParcel,
        markParcelCollected,
        addVendor,
        deleteVendor,
        reportWrongParking,
        resolveParkingAlert,
        updateChildExitPolicy,
        updateAwayMode,
        updateUtilityStatus,
        addCommunityPost,
        togglePostMeToo,
        addPostComment,
        togglePostResolved,
        deleteCommunityPost,
        toggleFlatPosting,
        addCarpool,
        toggleJoinCarpool,
        deleteCarpool,
        triggerSOS,
        triggerSilentDuress,
        updateSOSStatus,
        addFlat,
        updateFlat,
        bulkImportFlats,
        vacateFlat,
        submitAccessRequest,
        approveAccessRequest,
        rejectAccessRequest,
        addGuard,
        deleteGuard,
        addCoAdmin,
        deleteCoAdmin,
        isSuperAdmin,
        seedCloudDirectory,
        addVehicleToCurrentUser,
        addFamilyMemberToCurrentUser,
        updateSettings,
        pruneOldVisitorPhotos,
        resetDemoData,
        toast,
        showToast
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export function useAppStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useAppStore must be used inside AppStoreProvider');
  return ctx;
}
