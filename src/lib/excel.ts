import * as XLSX from 'xlsx';
import type { FlatDirectoryItem } from '../types';

function pick(row: Record<string, unknown>, keys: string[]): string {
  const lowerMap = new Map<string, unknown>();
  for (const [k, v] of Object.entries(row)) {
    lowerMap.set(k.toLowerCase().trim(), v);
  }
  for (const key of keys) {
    const val = lowerMap.get(key.toLowerCase());
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

function normalizeEmailList(rawPrimary: string, rawExtra: string): { email: string; memberEmails: string[] } {
  const splitEmails = (s: string) =>
    s
      .split(/[,;\n]+/)
      .map((e) => e.trim().toLowerCase())
      .filter((e) => e.includes('@'));

  const list = Array.from(new Set([...splitEmails(rawPrimary), ...splitEmails(rawExtra)]));
  return { email: list[0] || '', memberEmails: list };
}

/**
 * Parse uploaded .xlsx / .xls / .csv spreadsheet into Dheeraj Savera flat records.
 */
export async function parseFlatsSpreadsheet(file: File): Promise<FlatDirectoryItem[]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) throw new Error('Spreadsheet appears to be empty.');

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName], { defval: '' });
  const parsed: FlatDirectoryItem[] = [];

  for (const row of rows) {
    let flatRaw = pick(row, ['Flat', 'Flat No', 'Flat Number', 'flatNumber', 'Unit']).toUpperCase().replace(/\s+/g, '');
    if (!flatRaw) continue;
    // Accept "A101" and normalize to "A-101"
    if (/^[A-E]\d{3}$/.test(flatRaw)) {
      flatRaw = `${flatRaw[0]}-${flatRaw.slice(1)}`;
    }

    const tower = flatRaw.split('-')[0] || 'A';
    const floor = parseInt(flatRaw.split('-')[1]?.[0] || '1', 10) || 1;
    const ownerName = pick(row, ['Owner Name', 'Resident Name', 'Name', 'ownerName']) || `Resident ${flatRaw}`;
    const phone = pick(row, ['Phone', 'Mobile', 'Phone Number', 'Contact']);
    const primaryEmail = pick(row, ['Primary Email', 'Email', 'Login Email', 'Gmail', 'email']);
    const extraEmails = pick(row, ['Member Emails', 'Family Emails', 'Spouse Email', 'Additional Emails', 'All Emails', 'memberEmails']);
    const { email, memberEmails } = normalizeEmailList(primaryEmail, extraEmails);

    const occRaw = pick(row, ['Type', 'Occupancy', 'Status', 'Owner/Rented']).toLowerCase();
    const occupancy: FlatDirectoryItem['occupancy'] = occRaw.includes('vac')
      ? 'Vacant'
      : occRaw.includes('rent') || occRaw.includes('ten')
      ? 'Rented'
      : 'Owner';

    const membersCount = parseInt(pick(row, ['Family Members', 'Members', 'Total Members', 'membersCount']), 10) || (occupancy === 'Vacant' ? 0 : 2);
    const vehiclesRaw = pick(row, ['Vehicle Numbers', 'Vehicles', 'Car/Bike Numbers', 'vehicleNumbers']);
    const vehicles = vehiclesRaw
      .split(/[,;\n]+/)
      .map((v) => v.trim().toUpperCase())
      .filter(Boolean);
    const explicitVehCount = parseInt(pick(row, ['Vehicles Count', 'Total Vehicles', 'vehiclesCount']), 10);
    const vehiclesCount = Number.isFinite(explicitVehCount) && explicitVehCount >= 0 ? explicitVehCount : vehicles.length;

    const medicalEmergencyNote = pick(row, ['Medical Note', 'Medical Emergency', 'Medical', 'medicalEmergencyNote']);
    const emergencyContact = pick(row, ['Emergency Contact', 'Emergency Phone', 'emergencyContact']);

    parsed.push({
      flatNumber: flatRaw,
      tower,
      floor,
      ownerName,
      phone,
      email,
      memberEmails,
      occupancy,
      membersCount,
      vehiclesCount,
      vehicles,
      medicalEmergencyNote,
      emergencyContact
    });
  }

  return parsed;
}

/**
 * Download ready-to-fill Excel template for Dheeraj Savera society records.
 */
export function downloadFlatsSampleTemplate(): void {
  const sampleRows = [
    {
      Flat: 'A-101',
      'Owner Name': 'Rajesh Sharma',
      'Primary Email': 'rajesh.sharma@gmail.com',
      'Member Emails': 'sunita.sharma@gmail.com',
      Phone: '+91 98200 11223',
      Type: 'Owner',
      'Family Members': 4,
      'Vehicles Count': 2,
      'Vehicle Numbers': 'MH 02 AB 1234, MH 02 CD 5678',
      'Medical Note': 'Senior citizen — blood pressure',
      'Emergency Contact': 'Son Rohit +91 98200 99887'
    },
    {
      Flat: 'B-203',
      'Owner Name': 'Neha Kulkarni',
      'Primary Email': 'neha.k@gmail.com',
      'Member Emails': 'amit.k@gmail.com, mom.k@gmail.com',
      Phone: '+91 98201 44556',
      Type: 'Rented',
      'Family Members': 3,
      'Vehicles Count': 1,
      'Vehicle Numbers': 'MH 01 XY 9090',
      'Medical Note': '',
      'Emergency Contact': ''
    }
  ];

  const ws = XLSX.utils.json_to_sheet(sampleRows);
  ws['!cols'] = [
    { wch: 10 }, { wch: 20 }, { wch: 26 }, { wch: 34 }, { wch: 18 },
    { wch: 10 }, { wch: 15 }, { wch: 15 }, { wch: 30 }, { wch: 30 }, { wch: 26 }
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Flats');
  XLSX.writeFile(wb, 'Dheeraj-Savera-Flats-Template.xlsx');
}

/**
 * Export all current flats to an Excel (.xlsx) backup file.
 */
export function exportFlatsToExcel(flats: FlatDirectoryItem[]): void {
  const rows = flats.map((f) => ({
    Flat: f.flatNumber,
    'Owner Name': f.ownerName,
    'Primary Email': f.email,
    'Member Emails': (f.memberEmails || []).filter((e) => e !== f.email).join(', '),
    Phone: f.phone,
    Type: f.occupancy === 'Tenant' ? 'Rented' : f.occupancy,
    'Family Members': f.membersCount,
    'Vehicles Count': f.vehiclesCount ?? f.vehicles.length,
    'Vehicle Numbers': f.vehicles.join(', '),
    'Medical Note': f.medicalEmergencyNote || '',
    'Emergency Contact': f.emergencyContact || ''
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Flats');
  XLSX.writeFile(wb, `Dheeraj-Savera-Flats-Backup-${new Date().toISOString().slice(0, 10)}.xlsx`);
}
