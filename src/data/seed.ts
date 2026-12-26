import { APP_CONFIG, buildFlatNumber } from '../config/app';
import type { AppState, FlatDirectoryItem, UserProfile } from '../types';

const now = Date.now();
const min = 60 * 1000;
const hr = 60 * min;
const day = 24 * hr;

export const DEMO_USERS: UserProfile[] = [
  {
    id: 'usr_resident_1',
    name: 'Priya Sharma',
    email: 'priya.sharma@dheerajsavera.local',
    phone: '+91 98201 22334',
    role: 'resident',
    tower: 'A',
    flatNumber: 'A-402',
    avatarInitials: 'PS',
    avatarColor: '#0F766E',
    vehicles: [
      { id: 'v1', number: 'MH 02 MJ 4821', type: 'car', stickerNo: 'DS-104' },
      { id: 'v2', number: 'MH 02 EW 9012', type: 'bike', stickerNo: 'DS-219' }
    ],
    family: [
      { id: 'f1', name: 'Rohan Sharma', relation: 'Spouse', phone: '+91 98201 22335' },
      { id: 'f2', name: 'Aarav Sharma', relation: 'Son' }
    ]
  },
  {
    id: 'usr_guard_1',
    name: 'Ramesh Kumar',
    email: 'maingate@dheerajsavera.local',
    phone: '+91 98200 00112',
    role: 'guard',
    gateName: 'Main Gate #1',
    avatarInitials: 'RK',
    avatarColor: '#1E293B'
  },
  {
    id: 'usr_admin_1',
    name: 'Vikram Mehta',
    email: 'secretary@dheerajsavera.local',
    phone: '+91 99201 44556',
    role: 'admin',
    tower: 'B',
    flatNumber: 'B-101',
    avatarInitials: 'VM',
    avatarColor: '#0369A1'
  }
];

const SAMPLE_OWNERS: Record<string, { name: string; phone: string; occupancy: 'Owner' | 'Tenant' | 'Vacant'; vehicles?: string[] }> = {
  'A-101': { name: 'Anil Kapoor', phone: '+91 98200 11001', occupancy: 'Owner', vehicles: ['MH 02 NA 1102'] },
  'A-402': { name: 'Priya Sharma', phone: '+91 98201 22334', occupancy: 'Owner', vehicles: ['MH 02 MJ 4821', 'MH 02 EW 9012'] },
  'B-101': { name: 'Vikram Mehta', phone: '+91 99201 44556', occupancy: 'Owner', vehicles: ['MH 02 HQ 7781'] },
  'B-503': { name: 'Sneha Nair', phone: '+91 97692 66789', occupancy: 'Tenant', vehicles: ['MH 01 LK 3320'] },
  'C-202': { name: 'Rajesh Verma', phone: '+91 98331 55432', occupancy: 'Owner', vehicles: ['MH 03 MD 9087'] },
  'D-604': { name: 'Divya Krishnan', phone: '+91 99870 33119', occupancy: 'Owner', vehicles: ['MH 02 QP 4421'] },
  'E-701': { name: 'Sandeep Kulkarni', phone: '+91 98212 90811', occupancy: 'Owner', vehicles: ['MH 02 RS 7701'] },
  'E-302': { name: 'Neha Deshmukh', phone: '+91 97021 31200', occupancy: 'Tenant' }
};

function generateInitialFlats(): FlatDirectoryItem[] {
  const list: FlatDirectoryItem[] = [];
  for (const tower of APP_CONFIG.towers) {
    for (let floor = 1; floor <= APP_CONFIG.floorsPerTower; floor++) {
      for (let unit = 1; unit <= APP_CONFIG.flatsPerFloor; unit++) {
        const flatNumber = buildFlatNumber(tower, floor, unit);
        const sample = SAMPLE_OWNERS[flatNumber];
        if (sample) {
          list.push({
            flatNumber,
            tower,
            floor,
            ownerName: sample.name,
            phone: sample.phone,
            email: `${sample.name.toLowerCase().replace(/\s+/g, '.')}@dheerajsavera.local`,
            occupancy: sample.occupancy,
            membersCount: 3,
            vehicles: sample.vehicles || []
          });
        } else {
          list.push({
            flatNumber,
            tower,
            floor,
            ownerName: `Resident ${flatNumber}`,
            phone: '+91 98200 00000',
            email: `${flatNumber.toLowerCase()}@dheerajsavera.local`,
            occupancy: 'Owner',
            membersCount: 2,
            vehicles: []
          });
        }
      }
    }
  }
  return list;
}

export const INITIAL_STATE: AppState = {
  currentUser: null,
  users: DEMO_USERS,
  settings: {
    societyName: APP_CONFIG.societyName,
    upiId: APP_CONFIG.defaultUpiId,
    upiName: APP_CONFIG.defaultUpiName,
    photoRetentionDays: APP_CONFIG.defaultPhotoRetentionDays,
    autoApproveKnownHelp: true,
    soundAlertsEnabled: true,
    towerFlatsPerFloor: { ...APP_CONFIG.towerFlatsPerFloor }
  },
  guards: [
    {
      id: 'grd_1',
      name: 'Ramesh Kumar',
      email: 'maingate@dheerajsavera.local',
      phone: '+91 98200 00112',
      gateName: 'Main Gate #1',
      active: true,
      createdAt: now - 30 * day
    }
  ],
  admins: [
    {
      id: 'dheerajsavera.chs@gmail.com',
      name: 'Main Society Admin',
      email: 'dheerajsavera.chs@gmail.com',
      phone: '+91 98200 00112',
      designation: 'Super Admin',
      isSuperAdmin: true,
      active: true,
      createdAt: now - 30 * day
    }
  ],
  accessRequests: [],
  flats: generateInitialFlats().map((f) => ({
    ...f,
    memberEmails: f.email ? [f.email.toLowerCase()] : []
  })),
  visitors: [
    {
      id: 'vis_pending_1',
      name: 'Arjun Patel',
      phone: '+91 98765 43210',
      type: 'delivery',
      company: 'Amazon',
      purpose: 'Package Delivery',
      flatNumber: 'A-402',
      tower: 'A',
      vehicleNumber: 'MH 02 JK 2219',
      passcode: '492817',
      status: 'pending',
      requestedByGuard: 'Ramesh Kumar',
      createdAt: now - 1 * min,
      updatedAt: now - 1 * min,
      note: '2 parcels waiting at Main Gate'
    },
    {
      id: 'vis_pre_1',
      name: 'Karan Malhotra',
      phone: '+91 98201 77889',
      type: 'guest',
      purpose: 'Family Dinner',
      flatNumber: 'A-402',
      tower: 'A',
      passcode: '735190',
      status: 'pre_approved',
      createdAt: now - 2 * hr,
      updatedAt: now - 2 * hr,
      expectedUntil: now + 8 * hr
    },
    {
      id: 'vis_in_1',
      name: 'Suresh Gowda',
      phone: '+91 97310 22990',
      type: 'service',
      company: 'Urban Company',
      purpose: 'AC Servicing',
      flatNumber: 'B-503',
      tower: 'B',
      passcode: '618204',
      status: 'checked_in',
      requestedByGuard: 'Ramesh Kumar',
      createdAt: now - 45 * min,
      updatedAt: now - 40 * min,
      checkInAt: now - 40 * min
    },
    {
      id: 'vis_out_1',
      name: 'Ravi Shankar',
      phone: '+91 99021 11456',
      type: 'cab',
      company: 'Uber',
      purpose: 'Drop-off',
      flatNumber: 'A-402',
      tower: 'A',
      vehicleNumber: 'MH 01 AG 6543',
      passcode: '309482',
      status: 'checked_out',
      requestedByGuard: 'Ramesh Kumar',
      createdAt: now - 5 * hr,
      updatedAt: now - 4.7 * hr,
      checkInAt: now - 5 * hr,
      checkOutAt: now - 4.7 * hr
    },
    {
      id: 'vis_out_2',
      name: 'Manoj Tiwari',
      phone: '+91 96112 88001',
      type: 'delivery',
      company: 'Swiggy',
      purpose: 'Food Order',
      flatNumber: 'E-701',
      tower: 'E',
      passcode: '842516',
      status: 'checked_out',
      requestedByGuard: 'Ramesh Kumar',
      createdAt: now - 3 * hr,
      updatedAt: now - 2.8 * hr,
      checkInAt: now - 3 * hr,
      checkOutAt: now - 2.8 * hr
    }
  ],
  dailyHelp: [
    {
      id: 'dh_1',
      name: 'Lakshmi Devi',
      role: 'Maid',
      phone: '+91 98205 10203',
      passcode: '112233',
      avatarColor: '#0F766E',
      isInside: true,
      lastEntryAt: now - 1.5 * hr,
      assignedFlats: ['A-402', 'A-101', 'B-503'],
      rating: 4.8,
      attendanceDaysThisMonth: 19,
      verified: true
    },
    {
      id: 'dh_2',
      name: 'Meena Kumari',
      role: 'Cook',
      phone: '+91 98205 40506',
      passcode: '223344',
      avatarColor: '#D97706',
      isInside: false,
      lastEntryAt: now - 10 * hr,
      lastExitAt: now - 8.5 * hr,
      assignedFlats: ['A-402', 'B-101', 'D-604'],
      rating: 4.9,
      attendanceDaysThisMonth: 20,
      verified: true
    },
    {
      id: 'dh_3',
      name: 'Santosh Yadav',
      role: 'Driver',
      phone: '+91 98205 70809',
      passcode: '334455',
      avatarColor: '#2563EB',
      isInside: true,
      lastEntryAt: now - 3 * hr,
      assignedFlats: ['A-402', 'C-202', 'E-701'],
      rating: 4.6,
      attendanceDaysThisMonth: 17,
      verified: true
    },
    {
      id: 'dh_4',
      name: 'Gopal Rao',
      role: 'Milkman',
      phone: '+91 98205 99887',
      passcode: '445566',
      avatarColor: '#059669',
      isInside: false,
      lastEntryAt: now - 15 * hr,
      lastExitAt: now - 14.5 * hr,
      assignedFlats: ['A-101', 'A-402', 'B-101', 'C-202', 'D-604', 'E-701'],
      rating: 4.7,
      attendanceDaysThisMonth: 21,
      verified: true
    }
  ],
  notices: [
    {
      id: 'not_1',
      title: 'Water Tank Cleaning — Towers A to E',
      body: 'Overhead tank cleaning is scheduled on Wednesday. Towers A–C: 10 AM–12:30 PM; Towers D–E: 1:00 PM–3:30 PM. Please store water in advance.',
      category: 'Water & Power',
      priority: 'urgent',
      authorName: 'Vikram Mehta (Secretary)',
      createdAt: now - 4 * hr,
      pinned: true
    },
    {
      id: 'not_2',
      title: 'Dheeraj Savera New Year Gathering',
      body: 'Join neighbours at the Central Courtyard on 31 Dec from 7:30 PM onwards. Live music, kids activities & snacks.',
      category: 'Event',
      priority: 'important',
      authorName: 'Cultural Committee',
      createdAt: now - 1 * day
    },
    {
      id: 'not_3',
      title: 'Mandatory Parking Stickers (Towers A–E)',
      body: 'All 7-floor wing residents without the new Dheeraj Savera GateFlow sticker are requested to collect one from the Society Office.',
      category: 'Security',
      priority: 'normal',
      authorName: 'Security Desk',
      createdAt: now - 3 * day
    }
  ],
  polls: [
    {
      id: 'poll_1',
      question: 'Should Dheeraj Savera install EV fast-chargers near Tower C & E?',
      options: [
        { id: 'opt_1', text: 'Yes — 2 shared chargers', votes: ['usr_admin_1', 'flat_a101', 'flat_b503'] },
        { id: 'opt_2', text: 'Yes — individual metered', votes: ['flat_e701'] },
        { id: 'opt_3', text: 'Not needed yet', votes: [] }
      ],
      createdBy: 'Vikram Mehta',
      createdAt: now - 2 * day,
      closesAt: now + 5 * day
    }
  ],
  complaints: [
    {
      id: 'cmp_1',
      title: 'Corridor sensor light flickering on 4th floor (Tower A)',
      description: 'The motion-sensor LED near the A-402 lift lobby keeps blinking every few seconds at night.',
      category: 'Electrical',
      flatNumber: 'A-402',
      residentName: 'Priya Sharma',
      status: 'in_progress',
      adminReply: 'Electrician scheduled for tomorrow 11 AM.',
      createdAt: now - 1 * day,
      updatedAt: now - 6 * hr
    },
    {
      id: 'cmp_2',
      title: 'Tower E lift intercom button loose',
      description: 'Emergency intercom bell button on 7th floor lobby needs tightening.',
      category: 'Lift',
      flatNumber: 'E-701',
      residentName: 'Sandeep Kulkarni',
      status: 'open',
      createdAt: now - 18 * hr,
      updatedAt: now - 18 * hr
    }
  ],
  bookings: [
    {
      id: 'bk_1',
      amenity: 'Badminton Court',
      date: new Date(now + day).toISOString().slice(0, 10),
      slot: '06:00 PM - 07:00 PM',
      flatNumber: 'A-402',
      residentName: 'Priya Sharma',
      status: 'confirmed',
      createdAt: now - 8 * hr
    }
  ],
  bills: [
    {
      id: 'bill_dec_a402',
      flatNumber: 'A-402',
      monthLabel: 'December 2026',
      amount: 3500,
      dueDate: '2026-12-31',
      breakdown: [
        { label: 'Common Area Maintenance', amount: 2600 },
        { label: 'Water & STP Charges', amount: 600 },
        { label: 'Sinking Fund', amount: 300 }
      ],
      status: 'due'
    },
    {
      id: 'bill_nov_a402',
      flatNumber: 'A-402',
      monthLabel: 'November 2026',
      amount: 3500,
      dueDate: '2026-11-30',
      breakdown: [
        { label: 'Common Area Maintenance', amount: 2600 },
        { label: 'Water & STP Charges', amount: 600 },
        { label: 'Sinking Fund', amount: 300 }
      ],
      status: 'paid',
      utrNumber: 'UPI633198442019',
      paidAt: now - 25 * day,
      verifiedBy: 'Vikram Mehta'
    },
    {
      id: 'bill_dec_b503',
      flatNumber: 'B-503',
      monthLabel: 'December 2026',
      amount: 3500,
      dueDate: '2026-12-31',
      breakdown: [
        { label: 'Common Area Maintenance', amount: 2600 },
        { label: 'Water & STP Charges', amount: 600 },
        { label: 'Sinking Fund', amount: 300 }
      ],
      status: 'verification_pending',
      utrNumber: 'UPI635501928374',
      paidAt: now - 3 * hr
    }
  ],
  expenses: [
    {
      id: 'exp_1',
      title: 'Security Guard Agency (Nov)',
      category: 'Security Salary',
      amount: 42000,
      date: '2026-12-02',
      addedBy: 'Main Admin',
      createdAt: now - 18 * day
    },
    {
      id: 'exp_2',
      title: 'Common Area Electricity Bill',
      category: 'Electricity',
      amount: 18500,
      date: '2026-12-08',
      addedBy: 'Main Admin',
      createdAt: now - 12 * day
    },
    {
      id: 'exp_3',
      title: 'Tower B & D Lift Quarterly AMC',
      category: 'Lift AMC',
      amount: 12000,
      date: '2026-12-14',
      addedBy: 'Main Admin',
      createdAt: now - 6 * day
    }
  ],
  parcels: [
    {
      id: 'prc_1',
      flatNumber: 'A-402',
      company: 'Amazon',
      count: 2,
      note: 'Left at Main Gate shelf #3',
      loggedByGuard: 'Ramesh Kumar',
      status: 'at_gate',
      createdAt: now - 40 * min
    }
  ],
  vendors: [
    { id: 'vnd_1', name: 'Police / Ambulance / Fire', category: 'Emergency', phone: '112', note: '24x7 National Helpline' },
    { id: 'vnd_2', name: 'Main Gate Security Desk', category: 'Security', phone: '+91 98200 00112', note: '24x7 Intercom' },
    { id: 'vnd_3', name: 'Shankar Plumbing Works', category: 'Plumber', phone: '+91 98204 55110', note: '9 AM – 8 PM' },
    { id: 'vnd_4', name: 'Deepak Electricals', category: 'Electrician', phone: '+91 98204 66220', note: '9 AM – 9 PM' },
    { id: 'vnd_5', name: 'Apex Lift Service (AMC)', category: 'Lift', phone: '+91 98200 77889', note: '24x7 Lift Emergency' },
    { id: 'vnd_6', name: 'Nearest Multispeciality Hospital', category: 'Hospital', phone: '+91 22 2600 1234', note: 'Emergency Ward' }
  ],
  parkingAlerts: [],
  communityPosts: [
    {
      id: 'post_demo_1',
      category: 'Water / Plumbing',
      body: 'Low water pressure in Tower B 5th floor bathroom since morning. Anyone else facing this?',
      authorName: 'Sneha Nair',
      authorFlat: 'B-503',
      authorEmail: 'sneha.nair@dheerajsavera.local',
      meTooFlats: ['B-101'],
      comments: [
        {
          id: 'cmt_1',
          authorName: 'Main Admin',
          flatNumber: 'ADMIN',
          isAdmin: true,
          text: 'Plumber is checking the Tower B overhead valve right now — will update shortly.',
          createdAt: now - 35 * min
        }
      ],
      resolved: false,
      createdAt: now - 1 * hr
    }
  ],
  carpools: [
    {
      id: 'cp_1',
      postedByName: 'Priya Sharma',
      flatNumber: 'A-402',
      from: 'Dheeraj Savera',
      to: 'Andheri East (Metro / MIDC)',
      whenText: 'Tomorrow • 8:30 AM',
      seatsTotal: 3,
      seatsTakenByFlats: ['B-503'],
      note: 'Own car • AC • Free for neighbours',
      createdAt: now - 3 * hr
    }
  ],
  utilityStatuses: [
    { id: 'water', label: 'Water', state: 'normal', updatedAt: now },
    { id: 'power', label: 'Power', state: 'normal', updatedAt: now },
    { id: 'lift_A', label: 'Lift A', state: 'normal', updatedAt: now },
    { id: 'lift_B', label: 'Lift B', state: 'normal', updatedAt: now },
    { id: 'lift_C', label: 'Lift C', state: 'normal', updatedAt: now },
    { id: 'lift_D', label: 'Lift D', state: 'normal', updatedAt: now },
    { id: 'lift_E', label: 'Lift E', state: 'normal', updatedAt: now }
  ],
  sosAlerts: []
};
