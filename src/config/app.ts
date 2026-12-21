// Rebrand your entire app & society from this single file.
export const APP_CONFIG = {
  appName: 'GateFlow',
  tagline: 'Smart Society Security',
  societyId: 'dheeraj-savera',
  societyName: 'Dheeraj Savera',
  city: 'Mumbai',
  // Super Admin email(s) — only these accounts can access Admin Dashboard & add residents/guards
  superAdminEmails: ['dheerajsavera.chs@gmail.com'] as string[],
  towers: ['A', 'B', 'C', 'D', 'E'] as const,
  floorsPerTower: 7,
  flatsPerFloor: 4, // default fallback
  // B and D confirmed at 4 flats/floor; A, C, E defaulted to 4 and editable anytime in Admin → Settings
  towerFlatsPerFloor: {
    A: 4,
    B: 4,
    C: 4,
    D: 4,
    E: 4
  } as Record<string, number>,
  totalFlats: 140,
  defaultUpiId: 'dheerajsavera@okaxis',
  defaultUpiName: 'Dheeraj Savera CHS',
  securityDeskPhone: '+91 98200 00112',
  emergencyPhone: '112',
  // Auto-prune visitor photos older than N days to stay within free cloud storage forever
  defaultPhotoRetentionDays: 14,
  // Continuous ring repeat interval (ms) while a visitor awaits approval
  ringIntervalMs: 2600,
  // Background notification reminder repeat interval (ms)
  bgReminderIntervalMs: 15000
};

export function buildFlatNumber(tower: string, floor: number, unit: number): string {
  return `${tower}-${floor}${String(unit).padStart(2, '0')}`;
}

export function getAllTowerFloors(): number[] {
  return Array.from({ length: APP_CONFIG.floorsPerTower }, (_, i) => i + 1);
}

export function getUnitsForFloor(tower?: string, map?: Record<string, number>): number[] {
  const count = (tower && map?.[tower]) || (tower && APP_CONFIG.towerFlatsPerFloor[tower]) || APP_CONFIG.flatsPerFloor;
  return Array.from({ length: Math.max(1, count) }, (_, i) => i + 1);
}
