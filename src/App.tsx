/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  Kanban,
  Moon,
  Sun,
  Table2,
  FileText,
  CheckCircle2,
  CloudUpload,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Hourglass,
  Loader2,
  MapPin,
  Network,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { AppsScriptModal } from './components/AppsScriptModal';
import { BoardView } from './components/BoardView';
import { BulkImportModal } from './components/BulkImportModal';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { DashboardView } from './components/DashboardView';
import { FlowchartView } from './components/FlowchartView';
import { DivisionModal } from './components/DivisionModal';
import { ReportView } from './components/ReportView';
import { StaffModal } from './components/StaffModal';
import { TableView } from './components/TableView';
import { ToastContainer } from './components/ToastContainer';
import { WorkLocationModal } from './components/WorkLocationModal';
import {
  DIVISIONS,
  DIVISIONS_STORAGE_KEY,
  formatDivisionOptionLabel,
  formatThaiDate,
  INITIAL_STAFF,
  STORAGE_KEY,
  THEME_STORAGE_KEY,
} from './constants/divisions';
import {
  getConfiguredWebAppUrl,
  loadFromAppsScript,
  saveConfiguredWebAppUrl,
  saveToAppsScript,
  SheetConnectionInfo,
} from './services/appsScriptSync';
import { Division, LeadershipRole, StaffMember, SubSection, ToastMessage, ViewMode } from './types';

function parseStoredSections(raw: unknown): SubSection[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: SubSection[] = [];
  for (const item of raw) {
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

function loadLocalDivisions(): Division[] {
  try {
    const raw = localStorage.getItem(DIVISIONS_STORAGE_KEY);
    if (!raw) return DIVISIONS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const validRegular = parsed
        .filter(
          (item): item is Record<string, unknown> =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof (item as Record<string, unknown>).id === 'string' &&
            typeof (item as Record<string, unknown>).name === 'string' &&
            (item as Record<string, unknown>).id !== 'unassigned' &&
            !(item as Record<string, unknown>).isPool
        )
        .map((item, idx) => {
          const sections = parseStoredSections(item.sections);
          return {
            id: item.id as string,
            num: String(idx + 1),
            name: (item.name as string).trim() || `กลุ่มงานที่ ${idx + 1}`,
            ...(sections.length > 0 ? { sections } : {}),
          };
        });
      return [DIVISIONS[0], ...validRegular];
    }
    return DIVISIONS;
  } catch {
    return DIVISIONS;
  }
}

function parseLeadershipRole(val: unknown, divisionId: string): LeadershipRole {
  if (divisionId === 'unassigned') return '';
  if (val === 'หัวหน้ากลุ่ม' || val === 'หัวหน้าฝ่าย') return val;
  return '';
}

const LEGACY_SAMPLE_IDS = new Set(['s1', 's2', 's3', 's4']);
const LEGACY_SAMPLE_NAMES = new Set([
  'นายสมชาย สายชล',
  'นางสาวกานดา พัฒนา',
  'นายธนกฤต วงศ์สวัสดิ์',
  'นางสาวพิมพ์ชนก ศรีสุข',
]);

function loadLocalStaff(divisions: Division[]): StaffMember[] {
  const divMap = new Map(divisions.map((d) => [d.id, d]));
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STAFF;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const normalized = parsed
        .filter(
          (item): item is Record<string, unknown> =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof (item as Record<string, unknown>).id === 'string' &&
            typeof (item as Record<string, unknown>).name === 'string' &&
            typeof (item as Record<string, unknown>).divisionId === 'string'
        )
        .map((item) => {
          const rawDivId = item.divisionId as string;
          const targetDiv = divMap.get(rawDivId);
          const safeDivId = targetDiv ? targetDiv.id : 'unassigned';
          const rawSecId = typeof item.sectionId === 'string' ? item.sectionId.trim() : '';
          const safeSecId =
            safeDivId !== 'unassigned' &&
            rawSecId &&
            targetDiv?.sections?.some((sec) => sec.id === rawSecId)
              ? rawSecId
              : '';
          return {
            id: item.id as string,
            name: item.name as string,
            role: typeof item.role === 'string' ? item.role : '',
            staffType: typeof item.staffType === 'string' ? item.staffType : '',
            divisionId: safeDivId,
            sectionId: safeSecId,
            leadershipRole: parseLeadershipRole(item.leadershipRole, safeDivId),
            workLocation:
              safeDivId !== 'unassigned' && typeof item.workLocation === 'string'
                ? item.workLocation.trim()
                : '',
          };
        });

      const isOnlyLegacySample =
        normalized.length > 0 &&
        normalized.length <= LEGACY_SAMPLE_IDS.size &&
        normalized.every(
          (item) => LEGACY_SAMPLE_IDS.has(item.id) && LEGACY_SAMPLE_NAMES.has(item.name)
        );
      const isUntouchedPreviousSeed =
        normalized.length > 0 &&
        normalized.every(
          (item) =>
            /^init_\d+$/.test(item.id) &&
            item.divisionId === 'unassigned' &&
            !item.leadershipRole &&
            !item.workLocation
        );
      if (isOnlyLegacySample || isUntouchedPreviousSeed) {
        return INITIAL_STAFF;
      }

      return normalized;
    }
    return INITIAL_STAFF;
  } catch {
    return INITIAL_STAFF;
  }
}

const VIEWS = [
  { mode: ViewMode.DASHBOARD, label: 'ภาพรวม', icon: BarChart3 },
  { mode: ViewMode.BOARD, label: 'บอร์ดจัดสรร', icon: Kanban },
  { mode: ViewMode.TABLE, label: 'ตารางรวม', icon: Table2 },
  { mode: ViewMode.FLOWCHART, label: 'แผนผัง', icon: Network },
  { mode: ViewMode.REPORT, label: 'รายงาน', icon: FileText },
];

function loadDarkMode(): boolean {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved) return saved === 'dark';
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

type SyncState = 'idle' | 'loading' | 'saving' | 'saved' | 'error';

export default function App() {
  const [divisionsList, setDivisionsList] = useState<Division[]>(loadLocalDivisions);
  const [staffList, setStaffList] = useState<StaffMember[]>(() => {
    const initialDivs = loadLocalDivisions();
    return loadLocalStaff(initialDivs);
  });
  const [currentView, setCurrentView] = useState<ViewMode>(ViewMode.BOARD);
  const [searchQuery, setSearchQuery] = useState('');
  const [isDark, setIsDark] = useState(loadDarkMode);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  const toggleTheme = () => {
    setIsDark(!isDark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'light' : 'dark');
    } catch {
      // ignore storage errors
    }
  };
  const [filterDivision, setFilterDivision] = useState('ALL');

  // Google Sheets (Apps Script, no-login) connection state
  const [sheetConnection, setSheetConnection] = useState<SheetConnectionInfo | null>(null);
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [isSheetModalOpen, setIsSheetModalOpen] = useState(false);

  // Track user mutations to trigger debounced auto-save to Google Sheets
  const [editRevision, setEditRevision] = useState(0);
  const [syncedRevision, setSyncedRevision] = useState(0);
  const saveSeqRef = useRef(0);
  const latestDataRef = useRef({ divisions: divisionsList, staff: staffList });

  // Modal states
  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [defaultModalDivisionId, setDefaultModalDivisionId] = useState('unassigned');
  const [defaultModalSectionId, setDefaultModalSectionId] = useState('');
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [staffToDelete, setStaffToDelete] = useState<StaffMember | null>(null);
  const [isClearAllModalOpen, setIsClearAllModalOpen] = useState(false);
  const [isDivisionModalOpen, setIsDivisionModalOpen] = useState(false);
  const [editingDivision, setEditingDivision] = useState<Division | null>(null);
  const [workLocationStaff, setWorkLocationStaff] = useState<StaffMember | null>(null);

  // Toast notifications
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    latestDataRef.current = { divisions: divisionsList, staff: staffList };
  }, [divisionsList, staffList]);

  // Keep local backup cache in browser storage
  useEffect(() => {
    try {
      localStorage.setItem(DIVISIONS_STORAGE_KEY, JSON.stringify(divisionsList));
    } catch {
      // Ignore storage quota errors
    }
  }, [divisionsList]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(staffList));
    } catch {
      // Ignore storage quota errors
    }
  }, [staffList]);

  const pushToast = useCallback((title: string, variant: ToastMessage['variant'] = 'success') => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, title, variant }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2400);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const markUserEdited = useCallback(() => {
    setEditRevision((rev) => rev + 1);
  }, []);

  const formatTimeNow = () =>
    new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });

  const connectAndLoadSheet = useCallback(
    async (webAppUrl: string, showToast = false) => {
      setSyncState('loading');
      setSyncError(null);
      try {
        const loaded = await loadFromAppsScript(webAppUrl);
        let title = loaded.spreadsheetTitle;
        let url = loaded.spreadsheetUrl;
        let supportsSections = loaded.supportsSections;

        if (loaded.empty) {
          // Brand-new empty Google Sheet: automatically initialize with current workspace data
          const { divisions, staff } = latestDataRef.current;
          const saved = await saveToAppsScript(webAppUrl, divisions, staff);
          title = saved.spreadsheetTitle || title;
          url = saved.spreadsheetUrl || url;
          supportsSections = saved.supportsSections;
        } else {
          setDivisionsList(loaded.divisions);
          setStaffList(loaded.staff);
        }

        saveConfiguredWebAppUrl(webAppUrl);
        setSheetConnection({
          webAppUrl,
          spreadsheetTitle: title,
          spreadsheetUrl: url,
          supportsSections,
        });
        setSyncedRevision((prev) => Math.max(prev, editRevision));
        setEditRevision(0);
        setSyncedRevision(0);
        setLastSyncedAt(formatTimeNow());
        setSyncState('saved');
        setIsSheetModalOpen(false);

        if (showToast) {
          pushToast(
            loaded.empty
              ? `เชื่อมต่อ "${title}" และส่งรายชื่อเริ่มต้นลงชีตเรียบร้อยแล้ว`
              : `ดึงข้อมูลล่าสุดจาก "${title}" สำเร็จ (${loaded.staff.length} รายชื่อ)`,
            'success'
          );
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อ Google Sheet ได้';
        setSyncError(message);
        setSyncState('error');
        if (showToast) {
          pushToast(message, 'danger');
        }
      }
    },
    [editRevision, pushToast]
  );

  // Auto-connect on initial page load if Web App URL is configured (env / URL param / saved)
  const didInitRef = useRef(false);
  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;
    const configuredUrl = getConfiguredWebAppUrl();
    if (configuredUrl) {
      void connectAndLoadSheet(configuredUrl, false);
    }
  }, [connectAndLoadSheet]);

  const performSaveToSheet = useCallback(
    async (targetRevision: number, showSuccessToast = false) => {
      if (!sheetConnection) return;
      const seq = ++saveSeqRef.current;
      setSyncState('saving');
      setSyncError(null);
      try {
        const { divisions, staff } = latestDataRef.current;
        const result = await saveToAppsScript(sheetConnection.webAppUrl, divisions, staff);
        if (seq !== saveSeqRef.current) return;
        setSheetConnection((prev) =>
          prev
            ? {
                ...prev,
                spreadsheetTitle: result.spreadsheetTitle || prev.spreadsheetTitle,
                spreadsheetUrl: result.spreadsheetUrl || prev.spreadsheetUrl,
                supportsSections: result.supportsSections,
              }
            : prev
        );
        setSyncedRevision(targetRevision);
        setLastSyncedAt(formatTimeNow());
        setSyncState('saved');
        const hasSectionsNow = divisions.some((d) => (d.sections?.length || 0) > 0);
        if (hasSectionsNow && !result.supportsSections) {
          pushToast(
            'สคริปต์ Google Sheet ยังเป็นเวอร์ชันเดิม จึงยังไม่บันทึกชื่อฝ่ายย่อย กรุณากด "อัปเดตโค้ดสคริปต์"',
            'danger'
          );
        } else if (showSuccessToast) {
          pushToast('บันทึกลง Google Sheet เรียบร้อยแล้ว', 'success');
        }
      } catch (err) {
        if (seq !== saveSeqRef.current) return;
        const message =
          err instanceof Error ? err.message : 'บันทึกข้อมูลลง Google Sheet ไม่สำเร็จ';
        setSyncError(message);
        setSyncState('error');
        pushToast(message, 'danger');
      }
    },
    [sheetConnection, pushToast]
  );

  // Debounced auto-save whenever user modifies staff or divisions while connected
  useEffect(() => {
    if (!sheetConnection) return;
    if (editRevision === 0 || editRevision <= syncedRevision) return;
    const timer = window.setTimeout(() => {
      void performSaveToSheet(editRevision, false);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [sheetConnection, editRevision, syncedRevision, performSaveToSheet]);

  const hasPendingSync = Boolean(sheetConnection && editRevision > syncedRevision);
  const hasAnySections = useMemo(
    () => divisionsList.some((d) => (d.sections?.length || 0) > 0),
    [divisionsList]
  );
  const needsScriptUpgrade = Boolean(sheetConnection && !sheetConnection.supportsSections);

  // Warn only if a cloud save is still in flight when closing the tab
  useEffect(() => {
    if (!sheetConnection || (!hasPendingSync && syncState !== 'saving')) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [sheetConnection, hasPendingSync, syncState]);

  const handleDisconnectSheet = () => {
    saveConfiguredWebAppUrl(null);
    setSheetConnection(null);
    setSyncState('idle');
    setSyncError(null);
    setLastSyncedAt(null);
    setEditRevision(0);
    setSyncedRevision(0);
    setIsSheetModalOpen(false);
    pushToast('ตัดการเชื่อมต่อ Google Sheet แล้ว', 'info');
  };

  const handleManualRefresh = async () => {
    if (!sheetConnection) {
      setIsSheetModalOpen(true);
      return;
    }
    await connectAndLoadSheet(sheetConnection.webAppUrl, true);
  };

  const handleManualSaveNow = async () => {
    if (!sheetConnection) {
      setIsSheetModalOpen(true);
      return;
    }
    await performSaveToSheet(editRevision, true);
  };

  const sectionNameLookup = useMemo(() => {
    const map = new Map<string, string>();
    divisionsList.forEach((d) => {
      (d.sections || []).forEach((sec) => {
        map.set(`${d.id}::${sec.id}`, sec.name);
      });
    });
    return map;
  }, [divisionsList]);

  const filteredStaff = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    return staffList.filter((person) => {
      const workLoc = (person.workLocation || '').trim();
      const secName = person.sectionId
        ? sectionNameLookup.get(`${person.divisionId}::${person.sectionId}`) || ''
        : '';
      const matchSearch =
        !keyword ||
        person.name.toLowerCase().includes(keyword) ||
        (person.role || '').toLowerCase().includes(keyword) ||
        (person.staffType || '').toLowerCase().includes(keyword) ||
        (person.leadershipRole || '').toLowerCase().includes(keyword) ||
        secName.toLowerCase().includes(keyword) ||
        workLoc.toLowerCase().includes(keyword) ||
        (Boolean(workLoc) && 'ปฏิบัติงานที่อื่น'.includes(keyword));
      const matchDiv = filterDivision === 'ALL' || person.divisionId === filterDivision;
      return matchSearch && matchDiv;
    });
  }, [staffList, searchQuery, filterDivision, sectionNameLookup]);

  const visibleDivisions = useMemo(() => {
    return filterDivision === 'ALL'
      ? divisionsList
      : divisionsList.filter((d) => d.id === filterDivision);
  }, [divisionsList, filterDivision]);

  const divisionCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    staffList.forEach((s) => {
      counts[s.divisionId] = (counts[s.divisionId] || 0) + 1;
    });
    return counts;
  }, [staffList]);

  const editingDivisionSectionCounts = useMemo(() => {
    if (!editingDivision) return {};
    const counts: Record<string, number> = {};
    staffList.forEach((s) => {
      if (s.divisionId === editingDivision.id && s.sectionId) {
        counts[s.sectionId] = (counts[s.sectionId] || 0) + 1;
      }
    });
    return counts;
  }, [editingDivision, staffList]);

  const recentWorkLocations = useMemo(() => {
    const set = new Set<string>();
    staffList.forEach((s) => {
      const loc = (s.workLocation || '').trim();
      if (loc) set.add(loc);
    });
    return Array.from(set);
  }, [staffList]);

  const unassignedCount = divisionCounts['unassigned'] || 0;
  const assignedCount = staffList.length - unassignedCount;
  const regularDivisionCount = useMemo(
    () => divisionsList.filter((d) => !d.isPool).length,
    [divisionsList]
  );
  const assignmentPercent =
    staffList.length > 0 ? Math.round((assignedCount / staffList.length) * 100) : 0;
  const offsiteCount = useMemo(
    () =>
      staffList.filter(
        (s) => s.divisionId !== 'unassigned' && Boolean((s.workLocation || '').trim())
      ).length,
    [staffList]
  );
  const nextDivisionNum = String(regularDivisionCount + 1);

  const handleOpenAddModal = (divisionId = 'unassigned', sectionId = '') => {
    setEditingStaff(null);
    setDefaultModalDivisionId(divisionId);
    setDefaultModalSectionId(divisionId === 'unassigned' ? '' : sectionId);
    setIsStaffModalOpen(true);
  };

  const handleOpenEditModal = (staff: StaffMember) => {
    setEditingStaff(staff);
    setDefaultModalDivisionId(staff.divisionId);
    setDefaultModalSectionId(staff.sectionId || '');
    setIsStaffModalOpen(true);
  };

  const handleSaveStaff = (
    payload: {
      name: string;
      role: string;
      staffType: string;
      divisionId: string;
      sectionId: string;
      leadershipRole: LeadershipRole;
      workLocation: string;
    },
    editId?: string
  ) => {
    const cleanPayload = {
      ...payload,
      sectionId: payload.divisionId === 'unassigned' ? '' : payload.sectionId || '',
      leadershipRole: (payload.divisionId === 'unassigned'
        ? ''
        : payload.leadershipRole) as LeadershipRole,
      workLocation: payload.divisionId === 'unassigned' ? '' : payload.workLocation.trim(),
    };
    if (editId) {
      setStaffList((prev) =>
        prev.map((item) => (item.id === editId ? { ...item, ...cleanPayload } : item))
      );
      pushToast(`บันทึกข้อมูล "${payload.name}" เรียบร้อยแล้ว`, 'success');
    } else {
      const newMember: StaffMember = {
        id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ...cleanPayload,
      };
      setStaffList((prev) => [...prev, newMember]);
      pushToast(`เพิ่มรายชื่อ "${payload.name}" เรียบร้อยแล้ว`, 'success');
    }
    markUserEdited();
    setIsStaffModalOpen(false);
    setEditingStaff(null);
  };

  const handleOpenAddDivision = () => {
    setEditingDivision(null);
    setIsDivisionModalOpen(true);
  };

  const handleOpenEditDivision = (division: Division) => {
    if (division.isPool) return;
    setEditingDivision(division);
    setIsDivisionModalOpen(true);
  };

  const handleSaveDivision = (name: string, sections: SubSection[], editId?: string) => {
    const cleanSections = sections
      .map((s) => ({ id: s.id, name: s.name.trim() }))
      .filter((s) => s.name.length > 0);
    if (editId) {
      const validSecIds = new Set(cleanSections.map((s) => s.id));
      setDivisionsList((prev) =>
        prev.map((div) =>
          div.id === editId
            ? {
                ...div,
                name,
                sections: cleanSections.length > 0 ? cleanSections : undefined,
              }
            : div
        )
      );
      setStaffList((prev) =>
        prev.map((s) =>
          s.divisionId === editId && s.sectionId && !validSecIds.has(s.sectionId)
            ? { ...s, sectionId: '' }
            : s
        )
      );
      pushToast(`บันทึกกลุ่มงาน "${name}" เรียบร้อยแล้ว`, 'success');
    } else {
      setDivisionsList((prev) => {
        const regularCount = prev.filter((d) => !d.isPool).length;
        const newDiv: Division = {
          id: `div_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          num: String(regularCount + 1),
          name,
          ...(cleanSections.length > 0 ? { sections: cleanSections } : {}),
        };
        return [...prev, newDiv];
      });
      pushToast(`เพิ่มกลุ่มงาน "${name}" เรียบร้อยแล้ว`, 'success');
    }
    markUserEdited();
    setIsDivisionModalOpen(false);
    setEditingDivision(null);
  };

  const handleDeleteDivision = (divisionId: string) => {
    const targetDiv = divisionsList.find((d) => d.id === divisionId);
    if (!targetDiv || targetDiv.isPool) return;

    setDivisionsList((prev) => {
      const pool = prev.find((d) => d.isPool) || DIVISIONS[0];
      const remainingRegular = prev
        .filter((d) => !d.isPool && d.id !== divisionId)
        .map((d, idx) => ({ ...d, num: String(idx + 1) }));
      return [pool, ...remainingRegular];
    });

    setStaffList((prev) =>
      prev.map((s) =>
        s.divisionId === divisionId
          ? { ...s, divisionId: 'unassigned', sectionId: '', leadershipRole: '', workLocation: '' }
          : s
      )
    );

    if (filterDivision === divisionId) {
      setFilterDivision('ALL');
    }

    markUserEdited();
    setIsDivisionModalOpen(false);
    setEditingDivision(null);
    pushToast(`ลบกลุ่มงาน "${targetDiv.name}" แล้ว`, 'danger');
  };

  const handleBulkImport = (
    entries: Array<{ name: string; role: string; staffType: string }>,
    divisionId: string
  ) => {
    const timestamp = Date.now();
    const added: StaffMember[] = entries.map((entry, idx) => ({
      id: `st_${timestamp}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      name: entry.name,
      role: entry.role,
      staffType: entry.staffType,
      divisionId,
      sectionId: '',
      leadershipRole: '',
      workLocation: '',
    }));
    setStaffList((prev) => [...prev, ...added]);
    markUserEdited();
    setIsBulkModalOpen(false);
    pushToast(`นำเข้าสำเร็จ ${added.length} รายชื่อ`, 'success');
  };

  const handleMoveStaff = (staffId: string, targetDivisionId: string, targetSectionId = '') => {
    const person = staffList.find((s) => s.id === staffId);
    const cleanSectionId = targetDivisionId === 'unassigned' ? '' : targetSectionId || '';
    if (
      !person ||
      (person.divisionId === targetDivisionId && (person.sectionId || '') === cleanSectionId)
    ) {
      return;
    }

    setStaffList((prev) =>
      prev.map((s) =>
        s.id === staffId
          ? {
              ...s,
              divisionId: targetDivisionId,
              sectionId: cleanSectionId,
              leadershipRole: targetDivisionId === 'unassigned' ? '' : s.leadershipRole || '',
              workLocation: targetDivisionId === 'unassigned' ? '' : s.workLocation || '',
            }
          : s
      )
    );
    markUserEdited();

    const targetDiv = divisionsList.find((d) => d.id === targetDivisionId);
    if (targetDiv) {
      const targetSec = cleanSectionId
        ? targetDiv.sections?.find((sec) => sec.id === cleanSectionId)
        : undefined;
      const targetLabel = targetDiv.isPool
        ? 'รายการรอจัดสรร'
        : targetSec
          ? `กลุ่มงานที่ ${targetDiv.num} (${targetSec.name})`
          : `กลุ่มงานที่ ${targetDiv.num}`;
      pushToast(`ย้าย "${person.name}" ไปยัง ${targetLabel} แล้ว`, 'success');
    }
  };

  const handleUpdateLeadershipRole = (staffId: string, leadershipRole: LeadershipRole) => {
    const person = staffList.find((s) => s.id === staffId);
    if (!person || (person.leadershipRole || '') === leadershipRole) return;

    setStaffList((prev) =>
      prev.map((s) => (s.id === staffId ? { ...s, leadershipRole } : s))
    );
    markUserEdited();

    if (leadershipRole) {
      pushToast(`ระบุให้ "${person.name}" เป็น${leadershipRole}แล้ว`, 'success');
    } else {
      pushToast(`ปรับบทบาทของ "${person.name}" เป็นเจ้าหน้าที่ทั่วไปแล้ว`, 'info');
    }
  };

  const handleSaveWorkLocation = (staffId: string, workLocation: string) => {
    const person = staffList.find((s) => s.id === staffId);
    const cleaned = workLocation.trim();
    setStaffList((prev) =>
      prev.map((s) => (s.id === staffId ? { ...s, workLocation: cleaned } : s))
    );
    markUserEdited();
    setWorkLocationStaff(null);
    if (person) {
      if (cleaned) {
        pushToast(`บันทึกสถานที่ปฏิบัติงานจริงของ "${person.name}" แล้ว`, 'success');
      } else {
        pushToast(`ปรับสถานะ "${person.name}" เป็นปฏิบัติงานตามสังกัดแล้ว`, 'info');
      }
    }
  };

  const handleConfirmDelete = (staffId: string) => {
    const target = staffList.find((s) => s.id === staffId);
    setStaffList((prev) => prev.filter((s) => s.id !== staffId));
    markUserEdited();
    setStaffToDelete(null);
    if (target) {
      pushToast(`ลบรายชื่อ "${target.name}" ออกจากระบบแล้ว`, 'danger');
    }
  };

  const handleConfirmClearAll = () => {
    setStaffList([]);
    markUserEdited();
    setIsClearAllModalOpen(false);
    pushToast('ล้างรายชื่อทั้งหมดเรียบร้อยแล้ว', 'danger');
  };

  const handleExportCSV = (subset: StaffMember[] = staffList, suffix = '') => {
    const headers = [
      'ลำดับ',
      'ชื่อ-สกุล',
      'ตำแหน่ง',
      'ประเภท',
      'บทบาทในกลุ่มงาน',
      'รหัสกลุ่มงาน',
      'ชื่อกลุ่มงาน',
      'ฝ่ายย่อย',
      'สถานที่ปฏิบัติงานจริง',
    ];
    const rows = subset.map((s, i) => {
      const div = divisionsList.find((d) => d.id === s.divisionId) || divisionsList[0];
      const secName =
        s.divisionId !== 'unassigned' && s.sectionId
          ? div.sections?.find((sec) => sec.id === s.sectionId)?.name || ''
          : '';
      const leaderLabel = s.divisionId === 'unassigned' ? '' : s.leadershipRole || '';
      const workLocLabel =
        s.divisionId === 'unassigned'
          ? ''
          : (s.workLocation || '').trim() || 'ปฏิบัติงานตามสังกัด';
      return [
        i + 1,
        `"${(s.name || '').replace(/"/g, '""')}"`,
        `"${(s.role || '').replace(/"/g, '""')}"`,
        `"${(s.staffType || '').replace(/"/g, '""')}"`,
        `"${leaderLabel.replace(/"/g, '""')}"`,
        div.num,
        `"${div.name.replace(/"/g, '""')}"`,
        `"${secName.replace(/"/g, '""')}"`,
        `"${workLocLabel.replace(/"/g, '""')}"`,
      ].join(',');
    });
    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `รายชื่อเจ้าหน้าที่ตามกลุ่มงาน${suffix ? `_${suffix}` : ''}_${new Date().toLocaleDateString('sv-SE')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    pushToast('ส่งออกไฟล์ Excel (CSV) เรียบร้อยแล้ว', 'info');
  };

  const hasActiveFilter = searchQuery.trim().length > 0 || filterDivision !== 'ALL';

  const resetFilters = () => {
    setSearchQuery('');
    setFilterDivision('ALL');
  };

  return (
    <div className="min-h-screen flex flex-col bg-app app-glow text-slate-900">
      {/* Top Bar */}
      <header className="no-print sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200 relative">
        <div className="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              resetFilters();
              setCurrentView(ViewMode.DASHBOARD);
            }}
            className="flex items-center gap-3 min-w-0 group"
          >
            <span className="brand-mark transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3">
              <Users className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block font-heading text-[15px] font-bold text-slate-900 group-hover:text-blue-700 transition-colors truncate">
                จัดสรรเจ้าหน้าที่
              </span>
              <span className="hidden sm:block text-[11px] text-slate-500 truncate">
                ตามกลุ่มงาน · บริหารอัตรากำลัง
              </span>
            </span>
          </a>

          <nav aria-label="เมนูหลัก" className="hidden lg:flex items-center gap-1 rounded-xl bg-slate-100 p-1 shrink-0">
            {VIEWS.map(({ mode, label, icon: Icon }) => (
              <button
                key={mode}
                type="button"
                aria-current={currentView === mode ? 'page' : undefined}
                onClick={() => setCurrentView(mode)}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-1.5 font-heading text-sm transition-all whitespace-nowrap ${
                  currentView === mode
                    ? 'bg-white text-blue-700 font-semibold shadow-[0_2px_8px_-2px_rgba(37,99,235,0.35)] ring-1 ring-blue-200/70'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
                {mode === ViewMode.BOARD && unassignedCount > 0 && (
                  <span className="nav-badge" title={`รอจัดสรร ${unassignedCount} คน`}>
                    {unassignedCount}
                  </span>
                )}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-1 shrink-0">
            {[
              { label: 'นำเข้าหลายรายชื่อ', icon: Upload, onClick: () => setIsBulkModalOpen(true), desktopOnly: true },
              { label: 'ส่งออก CSV', icon: Download, onClick: () => handleExportCSV(), desktopOnly: true },
              { label: 'ตั้งค่า Google Sheet', icon: FileSpreadsheet, onClick: () => setIsSheetModalOpen(true) },
              { label: isDark ? 'เปลี่ยนเป็นโหมดสว่าง' : 'เปลี่ยนเป็นโหมดมืด', icon: isDark ? Sun : Moon, onClick: toggleTheme },
            ].map(({ label, icon: Icon, onClick, desktopOnly }: { label: string; icon: typeof Upload; onClick: () => void; desktopOnly?: boolean }) => (
              <button
                key={label}
                type="button"
                onClick={onClick}
                aria-label={label}
                title={label}
                className={`${desktopOnly ? 'hidden sm:inline-flex' : 'inline-flex'} p-2.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600`}
              >
                <Icon className="w-[18px] h-[18px]" />
              </button>
            ))}
            <button
              type="button"
              onClick={() =>
                handleOpenAddModal(filterDivision !== 'ALL' ? filterDivision : 'unassigned')
              }
              aria-label="เพิ่มเจ้าหน้าที่"
              className="ml-1 inline-flex items-center gap-1.5 font-heading bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium px-3 sm:px-4 py-2 rounded-xl transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">เพิ่มเจ้าหน้าที่</span>
            </button>
          </div>
        </div>
        <span className="header-line" aria-hidden="true" />
      </header>

      {/* แถบเมนูล่างสำหรับมือถือ */}
      <nav aria-label="เมนูหลัก" className="no-print lg:hidden fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 bg-white border-t border-slate-200 pb-[env(safe-area-inset-bottom)]">
        {VIEWS.map(({ mode, label, icon: Icon }) => (
          <button
            key={mode}
            type="button"
            aria-current={currentView === mode ? 'page' : undefined}
            onClick={() => setCurrentView(mode)}
            className={`flex flex-col items-center gap-1 py-2 text-xs font-heading ${
              currentView === mode ? 'text-blue-700 font-semibold' : 'text-slate-500'
            }`}
          >
            <Icon className="w-5 h-5" />
            {label}
          </button>
        ))}
      </nav>

      {/* Main Workspace */}
      <main
        id="top"
        className="flex-1 max-w-[1680px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-24 lg:pb-8 space-y-5"
      >
        {/* Google Sheets Sync Strip (No Gmail Login Required) */}
        <section
          aria-label="การเชื่อมต่อฐานข้อมูล Google Sheets"
          className={`no-print rounded-2xl border px-4 py-3 flex flex-col gap-2.5 transition-colors ${
            sheetConnection
              ? syncState === 'error'
                ? 'bg-red-50/85 border-red-200/90'
                : needsScriptUpgrade
                  ? 'bg-white border-amber-300/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)]'
                  : 'bg-white border-slate-200/85 shadow-[0_1px_2px_rgba(15,23,42,0.03)]'
              : 'bg-gradient-to-r from-emerald-50/80 via-white to-white border-dashed border-emerald-300/80'
          }`}
        >
          {sheetConnection ? (
            <>
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
                    <button
                      type="button"
                      onClick={() => setIsSheetModalOpen(true)}
                      className="font-heading text-sm font-semibold text-slate-900 hover:text-blue-700 truncate text-left"
                      title="คลิกเพื่อตั้งค่าหรือคัดลอกลิงก์แชร์ทีมงาน"
                    >
                      {sheetConnection.spreadsheetTitle}
                    </button>
                    {sheetConnection.spreadsheetUrl && (
                      <a
                        href={sheetConnection.spreadsheetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="เปิด Google Sheet"
                        title="เปิด Google Sheet"
                        className="text-slate-400 hover:text-emerald-700 transition-colors shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                    {syncState === 'loading' ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 text-blue-600 animate-spin" />
                        <span>กำลังดึงข้อมูลจาก Google Sheet...</span>
                      </>
                    ) : syncState === 'saving' || hasPendingSync ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 text-emerald-700 animate-spin" />
                        <span className="text-emerald-800 font-medium">
                          กำลังบันทึกอัตโนมัติลง Google Sheet...
                        </span>
                      </>
                    ) : syncState === 'error' ? (
                      <>
                        <AlertCircle className="w-3.5 h-3.5 text-red-600" />
                        <span className="text-red-700 font-medium">
                          {syncError || 'ซิงค์ไม่สำเร็จ'}
                        </span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>
                          บันทึกอัตโนมัติลง Google Sheet แล้ว
                          {lastSyncedAt ? ` (${lastSyncedAt} น.)` : ''}
                        </span>
                      </>
                    )}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleManualSaveNow}
                    disabled={syncState === 'saving' || syncState === 'loading'}
                    title="ส่งข้อมูลกลุ่มงาน ฝ่ายย่อย และรายชื่อทั้งหมดบันทึกลง Google Sheet ทันที"
                    className={`inline-flex items-center gap-1.5 text-xs font-heading font-medium px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50 ${
                      syncState === 'error' || hasPendingSync
                        ? 'text-white bg-emerald-700 hover:bg-emerald-800 shadow-xs'
                        : 'text-emerald-800 bg-emerald-50/85 hover:bg-emerald-100/90 border border-emerald-200/90'
                    }`}
                  >
                    {syncState === 'saving' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CloudUpload className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {syncState === 'saving'
                        ? 'กำลังบันทึก...'
                        : syncState === 'error' || hasPendingSync
                          ? 'บันทึกตอนนี้'
                          : 'บันทึกลง Sheet'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleManualRefresh}
                    disabled={syncState === 'loading' || syncState === 'saving'}
                    className="inline-flex items-center gap-1.5 text-xs font-heading font-medium text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200/90 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${syncState === 'loading' ? 'animate-spin' : ''}`}
                    />
                    <span>ดึงข้อมูลล่าสุด</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsSheetModalOpen(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-heading font-medium text-slate-700 hover:text-blue-700 bg-white hover:bg-blue-50/60 border border-slate-200/90 px-3 py-1.5 rounded-lg transition-colors"
                  >
                    <span>ตั้งค่า / แชร์ลิงก์</span>
                  </button>
                </div>
              </div>

              {needsScriptUpgrade && (
                <div className="rounded-xl bg-amber-50/90 border border-amber-200/90 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-start gap-2 text-xs text-amber-950 leading-relaxed min-w-0">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      {hasAnySections ? (
                        <>
                          <strong className="font-heading font-semibold">
                            สคริปต์ใน Google Sheet ยังเป็นเวอร์ชันเดิม
                          </strong>{' '}
                          — ชื่อฝ่ายย่อยที่เพิ่มไว้จะยังไม่ถูกบันทึกลงชีตจนกว่าจะวางโค้ด Apps Script
                          เวอร์ชันใหม่ทับของเดิมแล้ว Deploy เป็นเวอร์ชันใหม่ (จากนั้นกดปุ่ม
                          &ldquo;บันทึกลง Sheet&rdquo;)
                        </>
                      ) : (
                        <>
                          <strong className="font-heading font-semibold">
                            สคริปต์ Google Sheet ยังเป็นเวอร์ชันเดิม
                          </strong>{' '}
                          — หากต้องการเพิ่มและบันทึก &ldquo;ฝ่ายย่อย&rdquo; ภายใต้กลุ่มงาน
                          กรุณาอัปเดตโค้ด Apps Script เป็นเวอร์ชันล่าสุด (ใช้ไฟล์ชีตเดิมได้ทันที)
                        </>
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsSheetModalOpen(true)}
                    className="inline-flex items-center justify-center gap-1.5 text-xs font-heading font-semibold text-amber-950 bg-amber-200/80 hover:bg-amber-300/85 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>อัปเดตโค้ดสคริปต์</span>
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-2.5 text-xs sm:text-sm text-slate-700">
                <span className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                </span>
                <span>
                  <strong className="font-heading font-semibold text-slate-900">
                    พร้อมเชื่อมต่อ Google Sheet แบบไม่ต้องล็อกอิน Gmail
                  </strong>{' '}
                  — เชื่อมต่อครั้งเดียวเพื่อบันทึกอัตโนมัติและเปิดใช้งานร่วมกันได้ทุกเครื่องโดยข้อมูลไม่หาย
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsSheetModalOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 font-heading text-xs sm:text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>ตั้งค่าเชื่อมต่อ Google Sheet</span>
              </button>
            </div>
          )}
        </section>

        {(currentView === ViewMode.BOARD || currentView === ViewMode.TABLE) && (
        <>
        {/* Hero: ภาพรวมการจัดสรร */}
        <section aria-label="ภาพรวมการจัดสรรอัตรากำลัง" className="hero animate-rise-in">
          <div className="px-5 sm:px-7 py-6 grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] xl:items-center">
            <div className="min-w-0">
              <div className="hero-eyebrow text-xs font-heading font-medium">
                {formatThaiDate()}
              </div>
              <h1 className="mt-1 font-heading text-2xl sm:text-[28px] font-bold leading-tight tracking-tight">
                {unassignedCount > 0 ? 'จัดสรรเจ้าหน้าที่เข้ากลุ่มงาน' : 'จัดสรรครบทุกรายชื่อแล้ว'}
              </h1>
              <p className="hero-muted mt-1.5 text-sm leading-relaxed">
                {unassignedCount > 0
                  ? `เหลือรอจัดสรรอีก ${unassignedCount} คน · ลากรายชื่อไปวางในกลุ่มงาน หรือกดเลือกกลุ่มงานจากแถวได้เลย`
                  : 'ทุกคนมีสังกัดแล้ว · ตรวจสอบภาพรวมหรือออกรายงานได้ที่เมนูด้านบน'}
              </p>

              <div className="mt-4 max-w-xl">
                <div className="flex items-baseline justify-between gap-3 text-xs hero-muted tabular-nums">
                  <span>ความคืบหน้าการจัดสรร</span>
                  <span className="font-heading text-lg font-bold" style={{ color: '#ffffff' }}>
                    {assignmentPercent}%
                  </span>
                </div>
                <div
                  className="hero-track mt-1.5"
                  role="progressbar"
                  aria-valuenow={assignmentPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="ความคืบหน้าการจัดสรร"
                >
                  <div className="hero-fill" style={{ width: `${Math.max(assignmentPercent, 2)}%` }} />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenAddModal(filterDivision !== 'ALL' ? filterDivision : 'unassigned')}
                  className="hero-btn hero-btn-solid"
                >
                  <Plus className="w-4 h-4" />
                  เพิ่มเจ้าหน้าที่
                </button>
                <button type="button" onClick={() => setIsBulkModalOpen(true)} className="hero-btn hero-btn-ghost">
                  <Upload className="w-4 h-4" />
                  นำเข้าหลายรายชื่อ
                </button>
                <button type="button" onClick={() => setCurrentView(ViewMode.REPORT)} className="hero-btn hero-btn-ghost">
                  <FileText className="w-4 h-4" />
                  ดูรายงาน
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'อัตรากำลังทั้งหมด', value: staffList.length, note: `${regularDivisionCount} กลุ่มงานในสังกัด`, icon: Users },
                { label: 'จัดสรรแล้ว', value: assignedCount, note: `${assignmentPercent}% ของทั้งหมด`, icon: UserCheck },
                { label: 'รอจัดสรร', value: unassignedCount, note: unassignedCount > 0 ? 'ยังไม่มีสังกัด' : 'ครบทุกรายชื่อ', icon: Hourglass },
                { label: 'ปฏิบัติงานที่อื่น', value: offsiteCount, note: offsiteCount > 0 ? 'สังกัดกลุ่มแต่ทำงานนอกพื้นที่' : 'ตามสังกัดครบทุกคน', icon: MapPin },
              ].map(({ label, value, note, icon: Icon }) => (
                <div key={label} className="hero-chip px-4 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="hero-muted text-xs font-heading font-medium">{label}</span>
                    <Icon className="w-4 h-4 opacity-80" aria-hidden="true" />
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                    <span className="font-heading text-3xl font-bold tracking-tight">{value}</span>
                    <span className="hero-muted text-xs">คน</span>
                  </div>
                  <div className="hero-muted mt-0.5 text-[11.5px] truncate">{note}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Unified Command & Filter Bar */}
        <div className="bg-white border border-slate-200/85 rounded-2xl px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col xl:flex-row xl:items-center justify-between gap-3.5">
          {/* Left: Search & Division Filter */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
            <div className="relative w-full sm:w-80">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อ-สกุล ตำแหน่ง ประเภท หรือสถานที่ปฏิบัติงาน..."
                aria-label="ค้นหาชื่อ-สกุล ตำแหน่ง ประเภท หรือสถานที่ปฏิบัติงาน"
                className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200/90 bg-slate-50/75 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 text-sm text-slate-900 placeholder:text-slate-400 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="ล้างคำค้นหา"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              value={filterDivision}
              onChange={(e) => setFilterDivision(e.target.value)}
              aria-label="กรองตามกลุ่มงาน"
              className="w-full sm:w-80 px-3.5 py-2 rounded-xl border border-slate-200/90 bg-slate-50/75 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 text-sm text-slate-800 transition-colors"
            >
              <option value="ALL">แสดงทุกกลุ่มงาน ({staffList.length} คน)</option>
              {divisionsList.map((d) => {
                const count = divisionCounts[d.id] || 0;
                return (
                  <option key={d.id} value={d.id}>
                    {formatDivisionOptionLabel(d)} ({count} คน)
                  </option>
                );
              })}
            </select>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-heading font-medium text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100/80 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>ล้างตัวกรอง</span>
              </button>
            )}
          </div>

          {/* Right: Secondary Actions & View Toggle */}
          <div className="flex flex-wrap items-center justify-between xl:justify-end gap-2.5">
            {hasActiveFilter && (
              <span className="text-xs text-slate-500 tabular-nums mr-1">
                พบ <strong className="font-semibold text-slate-900">{filteredStaff.length}</strong>{' '}
                รายการ
              </span>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsBulkModalOpen(true)}
                className="lg:hidden inline-flex items-center gap-1.5 font-heading bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-medium px-3 py-2 rounded-xl border border-slate-200/90 transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5 text-slate-500" />
                <span>นำเข้า</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportCSV()}
                className="lg:hidden inline-flex items-center gap-1.5 font-heading bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-medium px-3 py-2 rounded-xl border border-slate-200/90 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span>CSV</span>
              </button>

              {staffList.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsClearAllModalOpen(true)}
                  title="ล้างรายชื่อทั้งหมดเพื่อเริ่มใหม่"
                  className="inline-flex items-center gap-1 font-heading text-xs font-medium text-slate-500 hover:text-red-600 px-2.5 py-2 rounded-xl hover:bg-red-50/80 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>ล้างข้อมูล</span>
                </button>
              )}

            </div>
          </div>
        </div>

        </>
        )}

        {/* Active View Content */}
        {currentView === ViewMode.DASHBOARD ? (
          <DashboardView
            divisions={divisionsList}
            staff={staffList}
            onOpenDivision={(divId) => {
              setSearchQuery('');
              setFilterDivision(divId);
              setCurrentView(ViewMode.BOARD);
              window.scrollTo({ top: 0 });
            }}
            onOpenPending={() => {
              resetFilters();
              setCurrentView(ViewMode.BOARD);
              window.scrollTo({ top: 0 });
            }}
            onOpenReport={() => {
              setCurrentView(ViewMode.REPORT);
              window.scrollTo({ top: 0 });
            }}
            onOpenStaff={handleOpenEditModal}
          />
        ) : currentView === ViewMode.FLOWCHART ? (
          <FlowchartView
            divisions={divisionsList}
            staff={staffList}
            onOpenDivision={(divId) => {
              setSearchQuery('');
              setFilterDivision(divId);
              setCurrentView(ViewMode.BOARD);
              window.scrollTo({ top: 0 });
            }}
            onOpenPending={() => {
              resetFilters();
              setCurrentView(ViewMode.BOARD);
              window.scrollTo({ top: 0 });
            }}
            onOpenStaff={handleOpenEditModal}
            onNotify={pushToast}
          />
        ) : currentView === ViewMode.REPORT ? (
          <ReportView divisions={divisionsList} staff={staffList} onExportCsv={handleExportCSV} />
        ) : currentView === ViewMode.BOARD ? (
          <BoardView
            divisions={visibleDivisions}
            allDivisions={divisionsList}
            filteredStaff={filteredStaff}
            totalStaffCount={staffList.length}
            onMoveStaff={handleMoveStaff}
            onUpdateLeadershipRole={handleUpdateLeadershipRole}
            onEditWorkLocation={(staff) => setWorkLocationStaff(staff)}
            onEditStaff={handleOpenEditModal}
            onDeleteStaff={(staff) => setStaffToDelete(staff)}
            onAddInDivision={(divId, secId) => handleOpenAddModal(divId, secId)}
            onAddDivision={handleOpenAddDivision}
            onEditDivision={handleOpenEditDivision}
          />
        ) : (
          <TableView
            divisions={divisionsList}
            filteredStaff={filteredStaff}
            hasActiveFilter={hasActiveFilter}
            onMoveStaff={handleMoveStaff}
            onUpdateLeadershipRole={handleUpdateLeadershipRole}
            onEditWorkLocation={(staff) => setWorkLocationStaff(staff)}
            onEditStaff={handleOpenEditModal}
            onDeleteStaff={(staff) => setStaffToDelete(staff)}
            onResetFilters={resetFilters}
            onAddStaff={() => handleOpenAddModal('unassigned')}
          />
        )}
      </main>

      {/* Modals & Toasts */}
      <AppsScriptModal
        isOpen={isSheetModalOpen}
        connection={sheetConnection}
        isBusy={syncState === 'loading' || syncState === 'saving'}
        needsScriptUpgrade={needsScriptUpgrade}
        errorMessage={syncError}
        onClose={() => setIsSheetModalOpen(false)}
        onConnect={(url) => void connectAndLoadSheet(url, true)}
        onSaveNow={() => void handleManualSaveNow()}
        onDisconnect={handleDisconnectSheet}
      />

      <StaffModal
        isOpen={isStaffModalOpen}
        divisions={divisionsList}
        recentLocations={recentWorkLocations}
        editingStaff={editingStaff}
        defaultDivisionId={defaultModalDivisionId}
        defaultSectionId={defaultModalSectionId}
        onClose={() => {
          setIsStaffModalOpen(false);
          setEditingStaff(null);
        }}
        onSave={handleSaveStaff}
      />

      <WorkLocationModal
        staff={workLocationStaff}
        divisions={divisionsList}
        recentLocations={recentWorkLocations}
        onClose={() => setWorkLocationStaff(null)}
        onSave={handleSaveWorkLocation}
      />

      <DivisionModal
        isOpen={isDivisionModalOpen}
        editingDivision={editingDivision}
        nextDivisionNum={nextDivisionNum}
        assignedStaffCount={editingDivision ? divisionCounts[editingDivision.id] || 0 : 0}
        sectionStaffCounts={editingDivisionSectionCounts}
        onClose={() => {
          setIsDivisionModalOpen(false);
          setEditingDivision(null);
        }}
        onSave={handleSaveDivision}
        onDelete={handleDeleteDivision}
      />

      <BulkImportModal
        isOpen={isBulkModalOpen}
        divisions={divisionsList}
        onClose={() => setIsBulkModalOpen(false)}
        onImport={handleBulkImport}
      />

      <ConfirmDeleteModal
        staffToDelete={staffToDelete}
        isClearAllOpen={isClearAllModalOpen}
        totalCount={staffList.length}
        onClose={() => {
          setStaffToDelete(null);
          setIsClearAllModalOpen(false);
        }}
        onConfirm={handleConfirmDelete}
        onConfirmClearAll={handleConfirmClearAll}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
