import { Division, LeadershipRole, StaffMember } from '../types';
export { INITIAL_STAFF } from '../data/initialStaff';

export const STORAGE_KEY = 'doe_staff_division_assignment_v1';
export const DIVISIONS_STORAGE_KEY = 'doe_staff_divisions_v1';
export const ACTIVITY_STORAGE_KEY = 'doe_staff_activity_v1';
export const THEME_STORAGE_KEY = 'doe_staff_theme_v1';

export const DIVISIONS: Division[] = [
  { id: 'unassigned', num: '-', name: 'รายชื่อรอจัดสรร (ยังไม่ระบุกลุ่มงาน)', isPool: true },
  { id: 'div_1', num: '1', name: 'ผู้เชี่ยวชาญเฉพาะด้านการจัดระบบแรงงานต่างด้าว' },
  { id: 'div_2', num: '2', name: 'ฝ่ายบริหารทั่วไป' },
  { id: 'div_3', num: '3', name: 'กลุ่มงานพิจารณาอนุญาตการทำงานของคนต่างด้าว 1' },
  { id: 'div_4', num: '4', name: 'กลุ่มงานพิจารณาอนุญาตการทำงานของคนต่างด้าว 2' },
  { id: 'div_5', num: '5', name: 'กลุ่มงานพัฒนาระบบควบคุมการทำงานของคนต่างด้าว' },
  { id: 'div_6', num: '6', name: 'กลุ่มงานจัดระบบการอนุญาตการทำงานของคนต่างด้าวเพื่อส่งเสริมการลงทุน' },
  { id: 'div_7', num: '7', name: 'กลุ่มงานพิจารณาอุทธรณ์การทำงานของคนต่างด้าว' },
  { id: 'div_8', num: '8', name: 'กลุ่มงานกองทุนเพื่อการบริหารจัดการการทำงานของคนต่างด้าว' },
];

export const STAFF_TYPE_OPTIONS = [
  'ข้าราชการ',
  'พนักงานราชการ',
  'พนักงานกองทุน',
  'ลูกจ้างประจำ',
  'ลูกจ้างชั่วคราว',
  'จ้างเหมาบริการ',
];

export const LEADERSHIP_ROLE_OPTIONS: Array<{ value: LeadershipRole; label: string }> = [
  { value: '', label: 'เจ้าหน้าที่ทั่วไป' },
  { value: 'หัวหน้ากลุ่ม', label: 'หัวหน้ากลุ่ม' },
  { value: 'หัวหน้าฝ่าย', label: 'หัวหน้าฝ่าย' },
];

export const WORK_LOCATION_SUGGESTIONS = [
  'ช่วยปฏิบัติงานกลุ่มงานอื่น',
  'ปฏิบัติงานสำนักงานส่วนกลาง',
];

export function getLeadershipRank(leadershipRole?: LeadershipRole): number {
  if (leadershipRole === 'หัวหน้ากลุ่ม') return 0;
  if (leadershipRole === 'หัวหน้าฝ่าย') return 1;
  return 2;
}

const STAFF_TYPE_SORT_ORDER: Record<string, number> = {
  ข้าราชการ: 0,
  พนักงานราชการ: 1,
  พนักงานกองทุน: 2,
  ลูกจ้างประจำ: 3,
  ลูกจ้างชั่วคราว: 4,
  จ้างเหมาบริการ: 5,
};

export function getStaffTypeRank(staffType?: string): number {
  const key = (staffType || '').trim();
  if (key in STAFF_TYPE_SORT_ORDER) {
    return STAFF_TYPE_SORT_ORDER[key];
  }
  return 99;
}

/**
 * ลำดับระดับตำแหน่งข้าราชการพลเรือน (ก.พ.) จากระดับสูงลงล่าง:
 * บริหาร/อำนวยการ -> วิชาการ (ทรงคุณวุฒิ -> เชี่ยวชาญ -> ชำนาญการพิเศษ -> ชำนาญการ -> ปฏิบัติการ)
 * -> ทั่วไป (ทักษะพิเศษ -> อาวุโส -> ชำนาญงาน -> ปฏิบัติงาน)
 */
export function getCivilServantRoleRank(role?: string): number {
  const text = (role || '').trim();
  if (!text) return 99;
  if (text.includes('บริหารระดับสูง') || text.includes('อธิบดี') || text.includes('รองอธิบดี')) return 0;
  if (text.includes('อำนวยการสูง') || text.includes('ผู้อำนวยการกอง') || text.includes('ผู้อำนวยการสำนัก')) return 1;
  if (text.includes('อำนวยการต้น') || text.includes('ผู้อำนวยการ')) return 2;
  if (text.includes('ทรงคุณวุฒิ')) return 3;
  if (text.includes('เชี่ยวชาญ')) return 4;
  if (text.includes('ชำนาญการพิเศษ')) return 5;
  if (text.includes('ชำนาญการ')) return 6;
  if (text.includes('ปฏิบัติการ')) return 7;
  if (text.includes('ทักษะพิเศษ')) return 8;
  if (text.includes('อาวุโส')) return 9;
  if (text.includes('ชำนาญงาน')) return 10;
  if (text.includes('ปฏิบัติงาน')) return 11;
  return 50;
}

export function compareAssignedStaff(a: StaffMember, b: StaffMember): number {
  const leaderDiff = getLeadershipRank(a.leadershipRole) - getLeadershipRank(b.leadershipRole);
  if (leaderDiff !== 0) return leaderDiff;

  const typeA = (a.staffType || '').trim();
  const typeB = (b.staffType || '').trim();
  const typeDiff = getStaffTypeRank(typeA) - getStaffTypeRank(typeB);
  if (typeDiff !== 0) return typeDiff;

  if (typeA === 'ข้าราชการ' && typeB === 'ข้าราชการ') {
    const roleRankDiff = getCivilServantRoleRank(a.role) - getCivilServantRoleRank(b.role);
    if (roleRankDiff !== 0) return roleRankDiff;
    const roleNameDiff = (a.role || '').trim().localeCompare((b.role || '').trim(), 'th');
    if (roleNameDiff !== 0) return roleNameDiff;
  }

  return 0;
}

export function sortAssignedStaff(list: StaffMember[]): StaffMember[] {
  return list
    .map((member, index) => ({ member, index }))
    .sort((a, b) => compareAssignedStaff(a.member, b.member) || a.index - b.index)
    .map((entry) => entry.member);
}

export function formatDivisionOptionLabel(div: Division, shortPool = false): string {
  if (div.isPool) {
    return shortPool ? 'รอจัดสรร' : div.name;
  }
  return `${div.num}) ${div.name}`;
}

export const SECTION_VALUE_DELIMITER = '::';

export function encodeAssignmentTarget(divisionId: string, sectionId = ''): string {
  if (!sectionId || divisionId === 'unassigned') return divisionId;
  return `${divisionId}${SECTION_VALUE_DELIMITER}${sectionId}`;
}

export function decodeAssignmentTarget(value: string): {
  divisionId: string;
  sectionId: string;
} {
  const idx = value.indexOf(SECTION_VALUE_DELIMITER);
  if (idx === -1) {
    return { divisionId: value, sectionId: '' };
  }
  const divisionId = value.slice(0, idx);
  const sectionId = value.slice(idx + SECTION_VALUE_DELIMITER.length);
  return {
    divisionId,
    sectionId: divisionId === 'unassigned' ? '' : sectionId,
  };
}

const THAI_PREFIXES = [
  'ว่าที่ร้อยเอกหญิง',
  'ว่าที่ร้อยเอก',
  'ว่าที่ร้อยโทหญิง',
  'ว่าที่ร้อยโท',
  'ว่าที่ร้อยตรีหญิง',
  'ว่าที่ร้อยตรี',
  'ว่าที่ ร.ต.หญิง',
  'ว่าที่ ร.ต.',
  'นางสาว',
  'น.ส.',
  'นาย',
  'นาง',
  'ดร.',
  'ผศ.',
  'รศ.',
  'ศ.',
  'ม.ร.ว.',
  'ม.ล.',
];

export function getThaiInitial(fullName: string): string {
  let cleaned = (fullName || '').trim();
  for (const prefix of THAI_PREFIXES) {
    if (cleaned.startsWith(prefix)) {
      cleaned = cleaned.slice(prefix.length).trim();
      break;
    }
  }
  // Skip leading Thai front vowels (เ แ โ ใ ไ) to show the core initial consonant
  const withoutLeadingVowel = cleaned.replace(/^[เแโใไ]+/, '');
  const target = withoutLeadingVowel || cleaned;
  return target.charAt(0).toUpperCase() || '?';
}


/** สีประจำประเภทบุคลากร ใช้ร่วมกันในแดชบอร์ดและรายงาน */
export const STAFF_TYPE_COLORS: Record<string, string> = {
  ข้าราชการ: '#2563eb',
  พนักงานราชการ: '#0d9488',
  พนักงานกองทุน: '#7c3aed',
  ลูกจ้างประจำ: '#d97706',
  ลูกจ้างชั่วคราว: '#db2777',
  จ้างเหมาบริการ: '#64748b',
};
export const STAFF_TYPE_FALLBACK_COLOR = '#94a3b8';

export function getStaffTypeColor(staffType?: string): string {
  const key = (staffType || '').trim();
  return STAFF_TYPE_COLORS[key] || STAFF_TYPE_FALLBACK_COLOR;
}

/** วันที่แบบไทย พ.ศ. เช่น 17 ธันวาคม 2569 */
export function formatThaiDate(date: Date = new Date()): string {
  return date.toLocaleDateString('th-TH-u-ca-buddhist', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function formatThaiTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
}

/** บอกเวลาแบบสั้น เช่น "เมื่อสักครู่", "5 นาทีที่แล้ว" */
export function formatRelativeThai(ts: number, now: number = Date.now()): string {
  const diff = Math.max(0, Math.round((now - ts) / 1000));
  if (diff < 45) return 'เมื่อสักครู่';
  if (diff < 3600) return `${Math.round(diff / 60)} นาทีที่แล้ว`;
  if (diff < 86400) return `${Math.round(diff / 3600)} ชั่วโมงที่แล้ว`;
  return `${Math.round(diff / 86400)} วันที่แล้ว`;
}
