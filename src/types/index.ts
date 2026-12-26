export type UserRole = 'resident' | 'guard' | 'admin';

export interface Vehicle {
  id: string;
  number: string;
  type: 'car' | 'bike';
  stickerNo?: string;
}

export interface FamilyMember {
  id: string;
  name: string;
  relation: string;
  phone?: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  tower?: string;
  flatNumber?: string; // e.g. "A-402"
  gateName?: string; // for guard
  avatarInitials: string;
  avatarColor: string;
  vehicles?: Vehicle[];
  family?: FamilyMember[];
}

export type VisitorType = 'guest' | 'delivery' | 'cab' | 'service';
export type VisitorStatus = 'pre_approved' | 'pending' | 'approved' | 'denied' | 'checked_in' | 'checked_out';

export interface VisitorEntry {
  id: string;
  name: string;
  phone: string;
  type: VisitorType;
  company?: string; // e.g. "Swiggy", "Amazon", "Uber", "Urban Company"
  purpose?: string;
  flatNumber: string;
  tower: string;
  vehicleNumber?: string;
  passcode: string; // 6-digit code
  status: VisitorStatus;
  photoDataUrl?: string; // compressed JPEG (<50KB) or empty
  requestedByGuard?: string;
  createdAt: number;
  updatedAt: number;
  checkInAt?: number;
  checkOutAt?: number;
  expectedUntil?: number;
  note?: string;
}

export type HelpRole = 'Maid' | 'Cook' | 'Driver' | 'Milkman' | 'Gardener' | 'Electrician';

export interface DailyHelp {
  id: string;
  name: string;
  role: HelpRole;
  phone: string;
  passcode: string;
  avatarColor: string;
  isInside: boolean;
  lastEntryAt?: number;
  lastExitAt?: number;
  assignedFlats: string[];
  rating: number;
  attendanceDaysThisMonth: number;
  verified: boolean;
}

export type NoticePriority = 'normal' | 'important' | 'urgent';

export interface Notice {
  id: string;
  title: string;
  body: string;
  category: 'General' | 'Maintenance' | 'Event' | 'Security' | 'Water & Power';
  priority: NoticePriority;
  authorName: string;
  createdAt: number;
  pinned?: boolean;
  attachmentDataUrl?: string; // compressed image or small PDF (<=700 KB) stored free in Firestore
  attachmentType?: 'image' | 'pdf';
  attachmentName?: string;
  attachmentLink?: string; // optional Google Drive / external PDF link for large files
}

export interface PollOption {
  id: string;
  text: string;
  votes: string[]; // array of userIds
}

export interface Poll {
  id: string;
  question: string;
  options: PollOption[];
  createdBy: string;
  createdAt: number;
  closesAt: number;
}

export type ComplaintStatus = 'open' | 'in_progress' | 'resolved';
export type ComplaintCategory = 'Plumbing' | 'Electrical' | 'Security' | 'Cleanliness' | 'Lift' | 'Parking' | 'Other';

export interface Complaint {
  id: string;
  title: string;
  description: string;
  category: ComplaintCategory;
  flatNumber: string;
  residentName: string;
  status: ComplaintStatus;
  adminReply?: string;
  createdAt: number;
  updatedAt: number;
}

export interface AmenityBooking {
  id: string;
  amenity: 'Clubhouse Hall' | 'Badminton Court' | 'Swimming Pool' | 'Gym Session' | 'Terrace Lounge';
  date: string; // YYYY-MM-DD
  slot: string; // e.g. "06:00 PM - 08:00 PM"
  flatNumber: string;
  residentName: string;
  status: 'confirmed' | 'cancelled';
  createdAt: number;
}

export type BillStatus = 'due' | 'verification_pending' | 'paid' | 'rejected';

export interface MaintenanceBill {
  id: string;
  flatNumber: string;
  monthLabel: string; // e.g. "December 2026"
  amount: number;
  dueDate: string;
  breakdown: { label: string; amount: number }[];
  status: BillStatus;
  utrNumber?: string;
  receiptDataUrl?: string;
  paidAt?: number;
  verifiedBy?: string;
  rejectReason?: string;
}

export interface SOSAlert {
  id: string;
  flatNumber: string;
  residentName: string;
  phone: string;
  type: 'Medical' | 'Security' | 'Fire' | 'Lift Stuck' | 'Silent Duress';
  silent?: boolean;
  message: string;
  status: 'active' | 'acknowledged' | 'resolved';
  createdAt: number;
  acknowledgedBy?: string;
}

export interface AdminProfile {
  id: string; // email (lowercase) used as doc ID for fast Firestore rules lookup
  name: string;
  email: string;
  phone: string;
  designation: string; // e.g. "Chairman", "Treasurer", "Committee Member"
  isSuperAdmin?: boolean;
  active: boolean;
  createdAt: number;
}

export interface PastResidentRecord {
  name: string;
  email: string;
  memberEmails?: string[];
  phone: string;
  occupancy: 'Owner' | 'Rented';
  membersCount?: number;
  vehiclesCount?: number;
  vehicles?: string[];
  medicalEmergencyNote?: string;
  emergencyContact?: string;
  movedInAt?: number;
  movedOutAt: number;
  moveOutNote?: string;
}

export interface AccessRequest {
  id: string;
  flatNumber: string;
  tower: string;
  name: string;
  email: string;
  phone: string;
  occupancy: 'Owner' | 'Rented';
  status: 'pending' | 'approved' | 'rejected';
  createdAt: number;
}

export type ChildExitPolicy = 'ask' | 'allowed' | 'blocked';

export interface ParcelEntry {
  id: string;
  flatNumber: string;
  company: string; // Amazon, Flipkart, Swiggy, Courier, etc.
  count: number;
  note?: string;
  photoDataUrl?: string;
  loggedByGuard: string;
  status: 'at_gate' | 'collected';
  createdAt: number;
  collectedAt?: number;
}

export interface VendorContact {
  id: string;
  name: string;
  category: 'Emergency' | 'Plumber' | 'Electrician' | 'Lift' | 'Security' | 'Housekeeping' | 'Committee' | 'Hospital';
  phone: string;
  note?: string;
}

export interface ParkingAlert {
  id: string;
  vehicleNumber: string;
  flatNumber?: string; // resolved privately via plate index or "Unknown"
  locationNote: string;
  photoDataUrl?: string;
  reportedBy: string;
  status: 'open' | 'resolved';
  createdAt: number;
  resolvedAt?: number;
}

export interface SocietyExpense {
  id: string;
  title: string;
  category: 'Security Salary' | 'Electricity' | 'Lift AMC' | 'Water' | 'Repairs' | 'Housekeeping' | 'Event' | 'Other';
  amount: number;
  date: string; // YYYY-MM-DD
  note?: string;
  addedBy: string;
  createdAt: number;
}

export type UtilityState = 'normal' | 'maintenance' | 'down';

export interface SocietyUtilityStatus {
  id: string; // 'water' | 'power' | 'lift_A' | 'lift_B' | 'lift_C' | 'lift_D' | 'lift_E'
  label: string;
  state: UtilityState;
  note?: string; // e.g. "ETA 4:00 PM"
  updatedAt: number;
}

export interface CarpoolRide {
  id: string;
  postedByName: string;
  flatNumber: string;
  from: string;
  to: string;
  whenText: string; // e.g. "Tomorrow 8:30 AM"
  seatsTotal: number;
  seatsTakenByFlats: string[];
  note?: string; // e.g. "Own car • ₹80 fuel split"
  createdAt: number;
}

export interface FlatDirectoryItem {
  flatNumber: string;
  tower: string;
  floor: number;
  ownerName: string;
  phone: string;
  email: string; // primary login email
  memberEmails?: string[]; // ALL authorized login emails (husband, wife, adult family members)
  occupancy: 'Owner' | 'Rented' | 'Tenant' | 'Vacant';
  membersCount: number;
  vehiclesCount?: number;
  vehicles: string[];
  childExitPolicy?: ChildExitPolicy;
  awayMode?: boolean;
  awayUntil?: string; // YYYY-MM-DD
  postingDisabled?: boolean; // Admin can mute a flat from spamming the Society Feed
  postingDisabledReason?: string;
  medicalEmergencyNote?: string; // e.g. "Senior citizen — cardiac care"
  emergencyContact?: string; // e.g. "Dr. Rao / Son +91..."
  movedInAt?: number;
  previousResidents?: PastResidentRecord[];
}

export interface SocietySettings {
  societyName: string;
  upiId: string;
  upiName: string;
  photoRetentionDays: number;
  autoApproveKnownHelp: boolean;
  soundAlertsEnabled: boolean;
  towerFlatsPerFloor?: Record<string, number>;
}

export interface GuardProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  gateName: string;
  active: boolean;
  createdAt: number;
}

export type PostCategory =
  | 'Water / Plumbing'
  | 'Power / Lift'
  | 'Whose Car?'
  | 'Lost & Found'
  | 'Safety / Alert'
  | 'General';

export interface PostComment {
  id: string;
  authorName: string;
  flatNumber: string;
  isAdmin?: boolean;
  text: string;
  createdAt: number;
}

export interface CommunityPost {
  id: string;
  category: PostCategory;
  body: string;
  photoDataUrl?: string; // compressed client-side (<90 KB)
  authorName: string;
  authorFlat: string;
  authorEmail: string;
  meTooFlats: string[]; // neighbours tapping "Same issue / Helpful"
  comments: PostComment[];
  resolved?: boolean;
  createdAt: number;
}

export interface AppState {
  currentUser: UserProfile | null;
  visitors: VisitorEntry[];
  dailyHelp: DailyHelp[];
  notices: Notice[];
  polls: Poll[];
  complaints: Complaint[];
  bookings: AmenityBooking[];
  bills: MaintenanceBill[];
  expenses: SocietyExpense[];
  parcels: ParcelEntry[];
  vendors: VendorContact[];
  parkingAlerts: ParkingAlert[];
  carpools: CarpoolRide[];
  communityPosts: CommunityPost[];
  utilityStatuses: SocietyUtilityStatus[];
  sosAlerts: SOSAlert[];
  flats: FlatDirectoryItem[];
  guards: GuardProfile[];
  admins: AdminProfile[];
  accessRequests: AccessRequest[];
  settings: SocietySettings;
  users: UserProfile[];
}
