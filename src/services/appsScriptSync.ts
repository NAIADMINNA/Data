import { DIVISIONS } from '../constants/divisions';
import { Division, LeadershipRole, StaffMember } from '../types';

export const APPS_SCRIPT_URL_STORAGE_KEY = 'doe_google_sheets_webapp_url_v1';

/**
 * สามารถวางลิงก์ Google Apps Script Web App (/exec) ไว้ตรงนี้โดยตรง
 * หรือกำหนดผ่าน Environment Variable: VITE_GOOGLE_SHEETS_WEBAPP_URL
 * เพื่อให้ทุกเครื่องที่เปิดเว็บเชื่อมต่อ Google Sheet เดียวกันทันทีโดยไม่ต้องตั้งค่าใหม่และไม่ต้องล็อกอิน
 */
export const DEFAULT_APPS_SCRIPT_URL: string = (
  import.meta.env.VITE_GOOGLE_SHEETS_WEBAPP_URL || ''
).trim();

export interface SheetConnectionInfo {
  webAppUrl: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  supportsSections: boolean;
}

export interface LoadedAppsScriptData {
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  empty: boolean;
  supportsSections: boolean;
  divisions: Division[];
  staff: StaffMember[];
}

export interface SavedAppsScriptResult {
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  supportsSections: boolean;
  staffCount: number;
  divisionCount: number;
  updatedAt: string;
}

export function isValidWebAppUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'script.google.com' &&
      parsed.pathname.includes('/macros/') &&
      parsed.pathname.endsWith('/exec')
    );
  } catch {
    return false;
  }
}

export function getConfiguredWebAppUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = (params.get('sheetUrl') || '').trim();
    if (isValidWebAppUrl(fromUrl)) {
      localStorage.setItem(APPS_SCRIPT_URL_STORAGE_KEY, fromUrl);
      return fromUrl;
    }
    const stored = (localStorage.getItem(APPS_SCRIPT_URL_STORAGE_KEY) || '').trim();
    if (isValidWebAppUrl(stored)) {
      return stored;
    }
  } catch {
    // Ignore storage access errors in restricted browsers
  }
  return isValidWebAppUrl(DEFAULT_APPS_SCRIPT_URL) ? DEFAULT_APPS_SCRIPT_URL : '';
}

export function saveConfiguredWebAppUrl(url: string | null): void {
  try {
    if (url && isValidWebAppUrl(url)) {
      localStorage.setItem(APPS_SCRIPT_URL_STORAGE_KEY, url.trim());
    } else {
      localStorage.removeItem(APPS_SCRIPT_URL_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function parseLeadershipRole(val: unknown, divisionId: string): LeadershipRole {
  if (divisionId === 'unassigned') return '';
  if (val === 'หัวหน้ากลุ่ม' || val === 'หัวหน้าฝ่าย') return val;
  return '';
}

function normalizeSections(rawSections: unknown): Array<{ id: string; name: string }> {
  if (!Array.isArray(rawSections)) return [];
  const seen = new Set<string>();
  const result: Array<{ id: string; name: string }> = [];
  for (const item of rawSections) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    result.push({ id, name });
  }
  return result;
}

function normalizeDivisions(rawDivisions: unknown): Division[] {
  const pool = DIVISIONS[0];
  if (!Array.isArray(rawDivisions) || rawDivisions.length === 0) {
    return DIVISIONS;
  }

  const seen = new Set<string>(['unassigned']);
  const regular: Division[] = [];

  for (const item of rawDivisions) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    if (!id || !name || id === 'unassigned' || seen.has(id)) continue;
    seen.add(id);
    const sections = normalizeSections(obj.sections);
    regular.push({
      id,
      num: String(regular.length + 1),
      name,
      ...(sections.length > 0 ? { sections } : {}),
    });
  }

  return regular.length > 0 ? [pool, ...regular] : DIVISIONS;
}

function normalizeStaff(rawStaff: unknown, divisions: Division[]): StaffMember[] {
  if (!Array.isArray(rawStaff)) return [];
  const divMap = new Map(divisions.map((d) => [d.id, d]));
  const usedIds = new Set<string>();
  const result: StaffMember[] = [];

  rawStaff.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const obj = item as Record<string, unknown>;
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    if (!name) return;

    const rawDivId = typeof obj.divisionId === 'string' ? obj.divisionId.trim() : 'unassigned';
    const targetDiv = divMap.get(rawDivId);
    const divisionId = targetDiv ? targetDiv.id : 'unassigned';
    const rawSectionId = typeof obj.sectionId === 'string' ? obj.sectionId.trim() : '';
    const validSection =
      divisionId !== 'unassigned' &&
      rawSectionId &&
      Boolean(targetDiv?.sections?.some((sec) => sec.id === rawSectionId));
    const sectionId = validSection ? rawSectionId : '';

    const rawWorkLoc = typeof obj.workLocation === 'string' ? obj.workLocation.trim() : '';
    const workLocation =
      divisionId === 'unassigned' || rawWorkLoc === 'ปฏิบัติงานตามสังกัด' ? '' : rawWorkLoc;

    let id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `gs_${idx + 1}`;
    while (usedIds.has(id)) {
      id = `${id}_${idx}`;
    }
    usedIds.add(id);

    result.push({
      id,
      name,
      role: typeof obj.role === 'string' ? obj.role.trim() : '',
      staffType: typeof obj.staffType === 'string' ? obj.staffType.trim() : '',
      divisionId,
      sectionId,
      leadershipRole: parseLeadershipRole(obj.leadershipRole, divisionId),
      workLocation,
    });
  });

  return result;
}

function buildFetchFailureMessage(actionLabel: string): string {
  return `เชื่อมต่อไม่สำเร็จขณะ${actionLabel} (Failed to fetch) — กรุณาตรวจสอบใน Apps Script: 1) หน้า Deploy ต้องเลือก "ผู้ที่มีสิทธิ์เข้าถึง" เป็น "ทุกคน (Anyone)" เท่านั้น (ห้ามเลือก "ทุกคนที่มีบัญชี Google") 2) ลิงก์ต้องลงท้ายด้วย /exec และ 3) หากแก้โค้ดแล้วต้องกด Deploy > Manage deployments > แก้ไขเลือก "เวอร์ชันใหม่"`;
}

export async function loadFromAppsScript(webAppUrl: string): Promise<LoadedAppsScriptData> {
  const separator = webAppUrl.includes('?') ? '&' : '?';
  const url = `${webAppUrl.trim()}${separator}action=load&_t=${Date.now()}`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      credentials: 'omit',
    });
  } catch {
    throw new Error(buildFetchFailureMessage('ดึงข้อมูลจาก Google Sheet'));
  }

  if (!res.ok) {
    throw new Error(`ไม่สามารถติดต่อ Google Sheet ได้ (รหัส ${res.status})`);
  }

  let data: Record<string, unknown>;
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    throw new Error(
      'ลิงก์ตอบกลับไม่ใช่ข้อมูล JSON กรุณาตรวจสอบว่าตั้งค่าสิทธิ์ Deploy เป็น "ทุกคน (Anyone)" และคัดลอกลิงก์ที่ลงท้ายด้วย /exec'
    );
  }

  if (data.ok !== true) {
    throw new Error(
      typeof data.error === 'string' ? data.error : 'ไม่สามารถอ่านข้อมูลจาก Google Sheet ได้'
    );
  }

  const divisions = normalizeDivisions(data.divisions);
  const staff = normalizeStaff(data.staff, divisions);
  const supportsSections =
    data.supportsSections === true || Number(data.schemaVersion) >= 2;

  return {
    spreadsheetTitle:
      typeof data.spreadsheetTitle === 'string' && data.spreadsheetTitle.trim()
        ? data.spreadsheetTitle.trim()
        : 'Google Sheet ที่เชื่อมต่อ',
    spreadsheetUrl: typeof data.spreadsheetUrl === 'string' ? data.spreadsheetUrl : '',
    empty: Boolean(data.empty),
    supportsSections,
    divisions,
    staff,
  };
}

export async function saveToAppsScript(
  webAppUrl: string,
  divisions: Division[],
  staff: StaffMember[]
): Promise<SavedAppsScriptResult> {
  // Use text/plain and credentials: omit to avoid CORS preflight and multi-account redirects
  let res: Response;
  try {
    res = await fetch(webAppUrl.trim(), {
      method: 'POST',
      redirect: 'follow',
      credentials: 'omit',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'save',
        divisions: divisions.filter((d) => !d.isPool),
        staff,
      }),
    });
  } catch {
    throw new Error(buildFetchFailureMessage('บันทึกข้อมูลลง Google Sheet'));
  }

  if (!res.ok) {
    throw new Error(`บันทึกข้อมูลลง Google Sheet ไม่สำเร็จ (รหัส ${res.status})`);
  }

  let data: Record<string, unknown>;
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    throw new Error(
      'ไม่สามารถยืนยันการบันทึกได้ กรุณาตรวจสอบว่า Deploy เป็นเว็บแอปโดยให้สิทธิ์เข้าถึงแบบ "ทุกคน (Anyone)"'
    );
  }

  if (data.ok !== true) {
    throw new Error(
      typeof data.error === 'string' ? data.error : 'เกิดข้อผิดพลาดขณะบันทึกลง Google Sheet'
    );
  }

  const supportsSections =
    data.supportsSections === true || Number(data.schemaVersion) >= 2;

  return {
    spreadsheetTitle:
      typeof data.spreadsheetTitle === 'string' && data.spreadsheetTitle.trim()
        ? data.spreadsheetTitle.trim()
        : 'Google Sheet ที่เชื่อมต่อ',
    spreadsheetUrl: typeof data.spreadsheetUrl === 'string' ? data.spreadsheetUrl : '',
    supportsSections,
    staffCount: typeof data.staffCount === 'number' ? data.staffCount : staff.length,
    divisionCount:
      typeof data.divisionCount === 'number'
        ? data.divisionCount
        : divisions.filter((d) => !d.isPool).length,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
  };
}

export const APPS_SCRIPT_TEMPLATE = `const STAFF_SHEET_NAME = 'รายชื่อเจ้าหน้าที่';
const DIVISIONS_SHEET_NAME = 'กลุ่มงาน';

const STAFF_HEADERS = [
  'รหัส',
  'ชื่อ-สกุล',
  'ตำแหน่ง',
  'ประเภท',
  'บทบาทในกลุ่มงาน',
  'รหัสกลุ่มงาน',
  'ชื่อกลุ่มงาน',
  'สถานที่ปฏิบัติงานจริง',
  'รหัสฝ่าย',
  'ชื่อฝ่าย',
];

const DIVISIONS_HEADERS = [
  'รหัสกลุ่มงาน',
  'ลำดับ',
  'ชื่อกลุ่มงาน',
  'ฝ่ายย่อย (JSON)',
  'รายชื่อฝ่ายย่อย',
];
const SCHEMA_VERSION = 2;

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function getOrCreateSheet(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#e8f0fe');
  }
  return sheet;
}

function doGet() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const staffSheet = ss.getSheetByName(STAFF_SHEET_NAME);
    const divSheet = ss.getSheetByName(DIVISIONS_SHEET_NAME);

    if (!staffSheet && !divSheet) {
      return jsonResponse({
        ok: true,
        empty: true,
        schemaVersion: SCHEMA_VERSION,
        supportsSections: true,
        spreadsheetTitle: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        divisions: [],
        staff: [],
      });
    }

    const divisions = [];
    if (divSheet && divSheet.getLastRow() > 1) {
      const divCols = Math.min(Math.max(divSheet.getLastColumn(), 3), 4);
      const divRows = divSheet.getRange(2, 1, divSheet.getLastRow() - 1, divCols).getDisplayValues();
      divRows.forEach(function (row, idx) {
        const id = String(row[0] || '').trim();
        const name = String(row[2] || '').trim();
        if (id && name && id !== 'unassigned') {
          let sections = [];
          if (row[3]) {
            try {
              const parsed = JSON.parse(String(row[3]));
              if (Array.isArray(parsed)) sections = parsed;
            } catch (_) {}
          }
          divisions.push({ id: id, num: String(idx + 1), name: name, sections: sections });
        }
      });
    }

    const staff = [];
    if (staffSheet && staffSheet.getLastRow() > 1) {
      const staffCols = Math.min(Math.max(staffSheet.getLastColumn(), 8), 10);
      const staffRows = staffSheet.getRange(2, 1, staffSheet.getLastRow() - 1, staffCols).getDisplayValues();
      staffRows.forEach(function (row, idx) {
        const name = String(row[1] || '').trim();
        if (!name) return;
        const divisionId = String(row[5] || '').trim() || 'unassigned';
        const rawWorkLoc = String(row[7] || '').trim();
        const sectionId = divisionId === 'unassigned' ? '' : String(row[8] || '').trim();
        staff.push({
          id: String(row[0] || '').trim() || ('gs_' + (idx + 1)),
          name: name,
          role: String(row[2] || '').trim(),
          staffType: String(row[3] || '').trim(),
          leadershipRole: divisionId === 'unassigned' ? '' : String(row[4] || '').trim(),
          divisionId: divisionId,
          sectionId: sectionId,
          workLocation:
            divisionId === 'unassigned' || rawWorkLoc === 'ปฏิบัติงานตามสังกัด' ? '' : rawWorkLoc,
        });
      });
    }

    const isEmpty = staff.length === 0 && divisions.length === 0;
    return jsonResponse({
      ok: true,
      empty: isEmpty,
      schemaVersion: SCHEMA_VERSION,
      supportsSections: true,
      spreadsheetTitle: ss.getName(),
      spreadsheetUrl: ss.getUrl(),
      divisions: divisions,
      staff: staff,
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    const divisions = Array.isArray(body.divisions) ? body.divisions : [];
    const staff = Array.isArray(body.staff) ? body.staff : [];

    const divMap = {};
    const sectionMap = {};
    const divRows = [DIVISIONS_HEADERS];
    divisions.forEach(function (d, idx) {
      if (!d || !d.id || !d.name || d.id === 'unassigned') return;
      divMap[d.id] = d.name;
      const secs = Array.isArray(d.sections) ? d.sections : [];
      const secNames = [];
      secs.forEach(function (sec) {
        if (sec && sec.id && sec.name) {
          sectionMap[d.id + '::' + sec.id] = sec.name;
          secNames.push(String(sec.name));
        }
      });
      divRows.push([
        String(d.id),
        String(idx + 1),
        String(d.name),
        secs.length > 0 ? JSON.stringify(secs) : '',
        secNames.join(', '),
      ]);
    });

    const staffRows = [STAFF_HEADERS];
    staff.forEach(function (s, idx) {
      if (!s || !s.name) return;
      const divId = s.divisionId || 'unassigned';
      const isAssigned = divId !== 'unassigned';
      const divName = isAssigned
        ? (divMap[divId] || '')
        : 'รายชื่อรอจัดสรร (ยังไม่ระบุกลุ่มงาน)';
      const workLoc = isAssigned
        ? (String(s.workLocation || '').trim() || 'ปฏิบัติงานตามสังกัด')
        : '';
      const secId = isAssigned ? String(s.sectionId || '').trim() : '';
      const secName = secId ? (sectionMap[divId + '::' + secId] || '') : '';
      staffRows.push([
        String(s.id || ('gs_' + (idx + 1))),
        String(s.name || ''),
        String(s.role || ''),
        String(s.staffType || ''),
        isAssigned ? String(s.leadershipRole || '') : '',
        String(divId),
        String(divName),
        String(workLoc),
        String(secId),
        String(secName),
      ]);
    });

    const divSheet = getOrCreateSheet(ss, DIVISIONS_SHEET_NAME, DIVISIONS_HEADERS);
    divSheet.clearContents();
    const divRange = divSheet.getRange(1, 1, divRows.length, DIVISIONS_HEADERS.length);
    divRange.setNumberFormat('@');
    divRange.setValues(divRows);
    divSheet.setFrozenRows(1);
    divSheet.getRange(1, 1, 1, DIVISIONS_HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#e8f0fe');

    const staffSheet = getOrCreateSheet(ss, STAFF_SHEET_NAME, STAFF_HEADERS);
    staffSheet.clearContents();
    const staffRange = staffSheet.getRange(1, 1, staffRows.length, STAFF_HEADERS.length);
    staffRange.setNumberFormat('@');
    staffRange.setValues(staffRows);
    staffSheet.setFrozenRows(1);
    staffSheet.getRange(1, 1, 1, STAFF_HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#e8f0fe');

    SpreadsheetApp.flush();

    return jsonResponse({
      ok: true,
      schemaVersion: SCHEMA_VERSION,
      supportsSections: true,
      spreadsheetTitle: ss.getName(),
      spreadsheetUrl: ss.getUrl(),
      staffCount: staffRows.length - 1,
      divisionCount: divRows.length - 1,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  } finally {
    try {
      lock.releaseLock();
    } catch (_) {}
  }
}
`;
