import { DIVISIONS } from '../constants/divisions';
import { Division, LeadershipRole, StaffMember } from '../types';

export const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
export const CONNECTED_SHEET_STORAGE_KEY = 'doe_connected_google_sheet_id_v1';

export const STAFF_SHEET_TITLE = 'รายชื่อเจ้าหน้าที่';
export const DIVISIONS_SHEET_TITLE = 'กลุ่มงาน';

export const STAFF_HEADERS = [
  'รหัส',
  'ชื่อ-สกุล',
  'ตำแหน่ง',
  'ประเภท',
  'บทบาทในกลุ่มงาน',
  'รหัสกลุ่มงาน',
  'ชื่อกลุ่มงาน',
  'สถานที่ปฏิบัติงานจริง',
];

export const DIVISIONS_HEADERS = ['รหัสกลุ่มงาน', 'ลำดับ', 'ชื่อกลุ่มงาน'];

export interface SpreadsheetMeta {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheetTitles: string[];
}

export interface LoadedSheetWorkspace {
  meta: SpreadsheetMeta;
  divisions: Division[];
  staff: StaffMember[];
  hasAppTabs: boolean;
  sourceTabTitle: string;
}

export interface WorkspaceChangeSummary {
  addedStaff: number;
  removedStaff: number;
  movedStaff: number;
  editedStaff: number;
  addedDivisions: number;
  removedDivisions: number;
  renamedDivisions: number;
  totalChanges: number;
  hasChanges: boolean;
}

export class SheetsApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'SheetsApiError';
    this.status = status;
  }
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) return urlMatch[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return null;
}

export function getSavedSpreadsheetId(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('sheet');
    if (fromUrl) {
      const parsed = extractSpreadsheetId(fromUrl);
      if (parsed) return parsed;
    }
    const stored = localStorage.getItem(CONNECTED_SHEET_STORAGE_KEY);
    return stored ? extractSpreadsheetId(stored) : null;
  } catch {
    return null;
  }
}

export function saveSpreadsheetId(spreadsheetId: string | null): void {
  try {
    if (spreadsheetId) {
      localStorage.setItem(CONNECTED_SHEET_STORAGE_KEY, spreadsheetId);
    } else {
      localStorage.removeItem(CONNECTED_SHEET_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

function quoteSheetTitle(title: string): string {
  const escaped = title.replace(/'/g, "''");
  return `'${escaped}'`;
}

async function sheetsFetch<T>(
  url: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    let apiMessage = `เกิดข้อผิดพลาดจาก Google Sheets (รหัส ${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.error?.message) {
        apiMessage = errBody.error.message;
      }
    } catch {
      // Ignore JSON parse errors on non-JSON responses
    }
    if (res.status === 401) {
      throw new SheetsApiError('สิทธิ์การเข้าถึงหมดอายุ กรุณาเข้าสู่ระบบด้วย Google ใหม่อีกครั้ง', 401);
    }
    if (res.status === 403) {
      throw new SheetsApiError(
        'บัญชี Google นี้ไม่มีสิทธิ์เข้าถึงหรือแก้ไขไฟล์ Google Sheet ดังกล่าว กรุณาตรวจสอบการแชร์ไฟล์',
        403
      );
    }
    if (res.status === 404) {
      throw new SheetsApiError('ไม่พบไฟล์ Google Sheet ที่ระบุ กรุณาตรวจสอบลิงก์หรือรหัสไฟล์อีกครั้ง', 404);
    }
    throw new SheetsApiError(apiMessage, res.status);
  }

  return (await res.json()) as T;
}

export async function fetchSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMeta> {
  interface RawMetaResponse {
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  }

  const data = await sheetsFetch<RawMetaResponse>(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties.title`,
    accessToken
  );

  const sheetTitles = (data.sheets || [])
    .map((s) => s.properties?.title || '')
    .filter(Boolean);

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'สเปรดชีตไม่มีชื่อ',
    spreadsheetUrl:
      data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`,
    sheetTitles,
  };
}

function parseLeadershipRole(val: string, divisionId: string): LeadershipRole {
  if (divisionId === 'unassigned') return '';
  const trimmed = val.trim();
  if (trimmed === 'หัวหน้ากลุ่ม' || trimmed === 'หัวหน้าฝ่าย') return trimmed;
  return '';
}

function parseDivisionsRows(rows: string[][]): Division[] {
  const pool = DIVISIONS[0];
  if (!rows || rows.length <= 1) return DIVISIONS;

  const regular: Division[] = [];
  const seenIds = new Set<string>(['unassigned']);

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i] || [];
    const id = (row[0] || '').trim();
    const name = (row[2] || '').trim();
    if (!id || !name || id === 'unassigned' || seenIds.has(id)) continue;
    seenIds.add(id);
    regular.push({
      id,
      num: String(regular.length + 1),
      name,
    });
  }

  return regular.length > 0 ? [pool, ...regular] : DIVISIONS;
}

function resolveDivisionId(
  rawDivCodeOrId: string,
  rawDivName: string,
  divisions: Division[]
): string {
  const code = rawDivCodeOrId.trim();
  const name = rawDivName.trim();

  if (!code || code === '-' || code === 'unassigned') {
    if (name) {
      const byName = divisions.find((d) => !d.isPool && d.name === name);
      if (byName) return byName.id;
    }
    return 'unassigned';
  }

  const byId = divisions.find((d) => d.id === code);
  if (byId) return byId.id;

  const byNum = divisions.find((d) => !d.isPool && d.num === code);
  if (byNum) return byNum.id;

  if (name) {
    const byName = divisions.find((d) => !d.isPool && d.name === name);
    if (byName) return byName.id;
  }

  return 'unassigned';
}

function parseStaffRows(rows: string[][], divisions: Division[]): StaffMember[] {
  if (!rows || rows.length === 0) return [];

  const firstRow = (rows[0] || []).map((c) => c.trim());
  const isHeaderRow =
    firstRow.some((c) => c.includes('ชื่อ-สกุล') || c.includes('ชื่อ-นามสกุล') || c === 'รหัส');

  const startIndex = isHeaderRow ? 1 : 0;
  const isAppSchema = isHeaderRow && firstRow[0] === 'รหัส';
  const isExportedCsvSchema =
    isHeaderRow && (firstRow[0] === 'ลำดับ' || firstRow[1]?.includes('ชื่อ'));

  const result: StaffMember[] = [];
  const usedIds = new Set<string>();

  for (let i = startIndex; i < rows.length; i++) {
    const row = rows[i] || [];
    if (row.every((c) => !c || !c.trim())) continue;

    let id = '';
    let name = '';
    let role = '';
    let staffType = '';
    let leadershipRaw = '';
    let divIdRaw = '';
    let divNameRaw = '';
    let workLocationRaw = '';

    if (isAppSchema) {
      id = (row[0] || '').trim();
      name = (row[1] || '').trim();
      role = (row[2] || '').trim();
      staffType = (row[3] || '').trim();
      leadershipRaw = (row[4] || '').trim();
      divIdRaw = (row[5] || '').trim();
      divNameRaw = (row[6] || '').trim();
      workLocationRaw = (row[7] || '').trim();
    } else if (isExportedCsvSchema) {
      name = (row[1] || '').trim();
      role = (row[2] || '').trim();
      staffType = (row[3] || '').trim();
      leadershipRaw = (row[4] || '').trim();
      divIdRaw = (row[5] || '').trim();
      divNameRaw = (row[6] || '').trim();
      workLocationRaw = (row[7] || '').trim();
    } else {
      name = (row[0] || '').trim();
      role = (row[1] || '').trim();
      staffType = (row[2] || '').trim();
      leadershipRaw = (row[3] || '').trim();
      divIdRaw = (row[4] || '').trim();
      divNameRaw = (row[5] || '').trim();
      workLocationRaw = (row[6] || '').trim();
    }

    if (!name) continue;

    const divisionId = resolveDivisionId(divIdRaw, divNameRaw, divisions);
    const leadershipRole = parseLeadershipRole(leadershipRaw, divisionId);
    const cleanWorkLoc =
      divisionId === 'unassigned' || workLocationRaw === 'ปฏิบัติงานตามสังกัด'
        ? ''
        : workLocationRaw;

    let finalId = id || `sh_${i}_${Math.random().toString(36).slice(2, 6)}`;
    while (usedIds.has(finalId)) {
      finalId = `${finalId}_${i}`;
    }
    usedIds.add(finalId);

    result.push({
      id: finalId,
      name,
      role,
      staffType,
      divisionId,
      leadershipRole,
      workLocation: cleanWorkLoc,
    });
  }

  return result;
}

export async function loadWorkspaceFromSheet(
  accessToken: string,
  spreadsheetId: string
): Promise<LoadedSheetWorkspace> {
  const meta = await fetchSpreadsheetMetadata(accessToken, spreadsheetId);

  const hasStaffTab = meta.sheetTitles.includes(STAFF_SHEET_TITLE);
  const hasDivisionsTab = meta.sheetTitles.includes(DIVISIONS_SHEET_TITLE);
  const sourceTabTitle = hasStaffTab ? STAFF_SHEET_TITLE : meta.sheetTitles[0] || '';

  const ranges: string[] = [];
  if (hasDivisionsTab) {
    ranges.push(`${quoteSheetTitle(DIVISIONS_SHEET_TITLE)}!A:C`);
  }
  if (sourceTabTitle) {
    ranges.push(`${quoteSheetTitle(sourceTabTitle)}!A:H`);
  }

  if (ranges.length === 0) {
    return {
      meta,
      divisions: DIVISIONS,
      staff: [],
      hasAppTabs: false,
      sourceTabTitle: '',
    };
  }

  interface BatchGetResponse {
    valueRanges?: Array<{ range?: string; values?: string[][] }>;
  }

  const query = ranges.map((r) => `ranges=${encodeURIComponent(r)}`).join('&');
  const batchData = await sheetsFetch<BatchGetResponse>(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchGet?${query}`,
    accessToken
  );

  const valueRanges = batchData.valueRanges || [];
  let divRows: string[][] = [];
  let staffRows: string[][] = [];

  if (hasDivisionsTab) {
    divRows = valueRanges[0]?.values || [];
    staffRows = valueRanges[1]?.values || [];
  } else {
    staffRows = valueRanges[0]?.values || [];
  }

  const divisions = hasDivisionsTab ? parseDivisionsRows(divRows) : DIVISIONS;
  const staff = parseStaffRows(staffRows, divisions);

  return {
    meta,
    divisions,
    staff,
    hasAppTabs: hasStaffTab && hasDivisionsTab,
    sourceTabTitle,
  };
}

function buildDivisionSheetValues(divisions: Division[]): string[][] {
  const regularDivs = divisions.filter((d) => !d.isPool);
  return [
    DIVISIONS_HEADERS,
    ...regularDivs.map((div, idx) => [div.id, String(idx + 1), div.name]),
  ];
}

function buildStaffSheetValues(staff: StaffMember[], divisions: Division[]): string[][] {
  const divMap = new Map<string, Division>();
  divisions.forEach((d) => divMap.set(d.id, d));

  return [
    STAFF_HEADERS,
    ...staff.map((person) => {
      const div = divMap.get(person.divisionId) || divisions[0];
      const isAssigned = person.divisionId !== 'unassigned';
      const workLoc = isAssigned ? (person.workLocation || '').trim() || 'ปฏิบัติงานตามสังกัด' : '';
      return [
        person.id,
        person.name,
        person.role || '',
        person.staffType || '',
        isAssigned ? person.leadershipRole || '' : '',
        person.divisionId,
        div?.name || '',
        workLoc,
      ];
    }),
  ];
}

/**
 * Creates a brand-new Google Sheet with structured tabs for staff and divisions.
 * MUST only be called after explicit user confirmation.
 */
export async function createWorkspaceSpreadsheet(
  accessToken: string,
  title: string,
  divisions: Division[],
  staff: StaffMember[]
): Promise<SpreadsheetMeta> {
  interface CreateResponse {
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  }

  const created = await sheetsFetch<CreateResponse>(SHEETS_API_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: {
        title: title.trim() || 'ระบบจัดสรรรายชื่อเจ้าหน้าที่ตามกลุ่มงาน',
        locale: 'th_TH',
      },
      sheets: [
        {
          properties: {
            title: STAFF_SHEET_TITLE,
            gridProperties: { frozenRowCount: 1 },
          },
        },
        {
          properties: {
            title: DIVISIONS_SHEET_TITLE,
            gridProperties: { frozenRowCount: 1 },
          },
        },
      ],
    }),
  });

  const meta: SpreadsheetMeta = {
    spreadsheetId: created.spreadsheetId,
    title: created.properties?.title || title,
    spreadsheetUrl:
      created.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
    sheetTitles: [STAFF_SHEET_TITLE, DIVISIONS_SHEET_TITLE],
  };

  await writeTabsData(accessToken, meta.spreadsheetId, divisions, staff);
  return meta;
}

async function ensureAppTabsExist(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMeta> {
  const meta = await fetchSpreadsheetMetadata(accessToken, spreadsheetId);
  const requests: Array<Record<string, unknown>> = [];

  if (!meta.sheetTitles.includes(STAFF_SHEET_TITLE)) {
    requests.push({
      addSheet: {
        properties: {
          title: STAFF_SHEET_TITLE,
          gridProperties: { frozenRowCount: 1 },
        },
      },
    });
  }

  if (!meta.sheetTitles.includes(DIVISIONS_SHEET_TITLE)) {
    requests.push({
      addSheet: {
        properties: {
          title: DIVISIONS_SHEET_TITLE,
          gridProperties: { frozenRowCount: 1 },
        },
      },
    });
  }

  if (requests.length > 0) {
    await sheetsFetch(
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({ requests }),
      }
    );
    return fetchSpreadsheetMetadata(accessToken, spreadsheetId);
  }

  return meta;
}

async function writeTabsData(
  accessToken: string,
  spreadsheetId: string,
  divisions: Division[],
  staff: StaffMember[]
): Promise<void> {
  const staffRange = `${quoteSheetTitle(STAFF_SHEET_TITLE)}!A:H`;
  const divRange = `${quoteSheetTitle(DIVISIONS_SHEET_TITLE)}!A:C`;

  await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        ranges: [staffRange, divRange],
      }),
    }
  );

  await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: [
          {
            range: `${quoteSheetTitle(STAFF_SHEET_TITLE)}!A1`,
            values: buildStaffSheetValues(staff, divisions),
          },
          {
            range: `${quoteSheetTitle(DIVISIONS_SHEET_TITLE)}!A1`,
            values: buildDivisionSheetValues(divisions),
          },
        ],
      }),
    }
  );
}

/**
 * Overwrites the app's two tabs in the connected Google Sheet with the latest workspace state.
 * MUST only be called after explicit user confirmation.
 */
export async function saveWorkspaceToSheet(
  accessToken: string,
  spreadsheetId: string,
  divisions: Division[],
  staff: StaffMember[]
): Promise<SpreadsheetMeta> {
  const meta = await ensureAppTabsExist(accessToken, spreadsheetId);
  await writeTabsData(accessToken, spreadsheetId, divisions, staff);
  return meta;
}

export function computeChangeSummary(
  savedDivisions: Division[],
  savedStaff: StaffMember[],
  currentDivisions: Division[],
  currentStaff: StaffMember[]
): WorkspaceChangeSummary {
  const savedStaffMap = new Map(savedStaff.map((s) => [s.id, s]));
  const currentStaffMap = new Map(currentStaff.map((s) => [s.id, s]));

  let addedStaff = 0;
  let removedStaff = 0;
  let movedStaff = 0;
  let editedStaff = 0;

  currentStaff.forEach((cur) => {
    const prev = savedStaffMap.get(cur.id);
    if (!prev) {
      addedStaff += 1;
      return;
    }
    const moved = prev.divisionId !== cur.divisionId;
    const edited =
      prev.name !== cur.name ||
      (prev.role || '') !== (cur.role || '') ||
      (prev.staffType || '') !== (cur.staffType || '') ||
      (prev.leadershipRole || '') !== (cur.leadershipRole || '') ||
      (prev.workLocation || '') !== (cur.workLocation || '');
    if (moved) movedStaff += 1;
    if (edited) editedStaff += 1;
  });

  savedStaff.forEach((prev) => {
    if (!currentStaffMap.has(prev.id)) {
      removedStaff += 1;
    }
  });

  const savedDivs = savedDivisions.filter((d) => !d.isPool);
  const currentDivs = currentDivisions.filter((d) => !d.isPool);
  const savedDivMap = new Map(savedDivs.map((d) => [d.id, d]));
  const currentDivMap = new Map(currentDivs.map((d) => [d.id, d]));

  let addedDivisions = 0;
  let removedDivisions = 0;
  let renamedDivisions = 0;

  currentDivs.forEach((cur) => {
    const prev = savedDivMap.get(cur.id);
    if (!prev) {
      addedDivisions += 1;
    } else if (prev.name !== cur.name) {
      renamedDivisions += 1;
    }
  });

  savedDivs.forEach((prev) => {
    if (!currentDivMap.has(prev.id)) {
      removedDivisions += 1;
    }
  });

  const totalChanges =
    addedStaff +
    removedStaff +
    movedStaff +
    editedStaff +
    addedDivisions +
    removedDivisions +
    renamedDivisions;

  return {
    addedStaff,
    removedStaff,
    movedStaff,
    editedStaff,
    addedDivisions,
    removedDivisions,
    renamedDivisions,
    totalChanges,
    hasChanges: totalChanges > 0,
  };
}
