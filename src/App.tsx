/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  CloudUpload,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  LayoutGrid,
  Loader2,
  Moon,
  Plus,
  RefreshCw,
  Redo2,
  RotateCcw,
  Search,
  Sun,
  Table2,
  Trash2,
  Undo2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { AppsScriptModal } from './components/AppsScriptModal';
import { BoardView } from './components/BoardView';
import { BulkImportModal } from './components/BulkImportModal';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { DashboardView } from './components/DashboardView';
import { DivisionModal } from './components/DivisionModal';
import { ReportView } from './components/ReportView';
import { StaffModal } from './components/StaffModal';
import { TableView } from './components/TableView';
import { ToastContainer } from './components/ToastContainer';
import { WorkLocationModal } from './components/WorkLocationModal';
import {
  ACTIVITY_STORAGE_KEY,
  DIVISIONS,
  DIVISIONS_STORAGE_KEY,
  formatDivisionOptionLabel,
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
import {
  ActivityEntry,
  ActivityKind,
  Division,
  LeadershipRole,
  StaffMember,
  ToastAction,
  ToastMessage,
  ViewMode,
  WorkspaceSnapshot,
} from './types';

const HISTORY_LIMIT = 60;
const ACTIVITY_LIMIT = 100;

type Theme = 'light' | 'dark';

function loadTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark';
  } catch {
    // ignore
  }
  return 'light';
}

function loadActivity(): ActivityEntry[] {
  try {
    const raw = localStorage.getItem(ACTIVITY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (e): e is ActivityEntry =>
          Boolean(e) &&
          typeof e.id === 'string' &&
          typeof e.ts === 'number' &&
          typeof e.text === 'string' &&
          typeof e.kind === 'string'
      )
      .slice(0, ACTIVITY_LIMIT);
  } catch {
    return [];
  }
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
        .map((item, idx) => ({
          id: item.id as string,
          num: String(idx + 1),
          name: (item.name as string).trim() || `กลุ่มงานที่ ${idx + 1}`,
        }));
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

function loadLocalStaff(validDivisionIds: Set<string>): StaffMember[] {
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
          const safeDivId = validDivisionIds.has(rawDivId) ? rawDivId : 'unassigned';
          return {
            id: item.id as string,
            name: item.name as string,
            role: typeof item.role === 'string' ? item.role : '',
            staffType: typeof item.staffType === 'string' ? item.staffType : '',
            divisionId: safeDivId,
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

const VIEW_TABS: Array<{ mode: ViewMode; label: string; short: string; icon: typeof LayoutGrid }> = [
  { mode: ViewMode.BOARD, label: 'บอร์ดจัดสรร', short: 'บอร์ด', icon: LayoutGrid },
  { mode: ViewMode.TABLE, label: 'ตารางรวม', short: 'ตาราง', icon: Table2 },
  { mode: ViewMode.DASHBOARD, label: 'แดชบอร์ด', short: 'ภาพรวม', icon: BarChart3 },
  { mode: ViewMode.REPORT, label: 'รายงาน / พิมพ์', short: 'รายงาน', icon: FileText },
];

const ICON_BTN_BASE =
  'items-center justify-center w-9 h-9 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500';

const ICON_BTN = `inline-flex ${ICON_BTN_BASE}`;

type SyncState = 'idle' | 'loading' | 'saving' | 'saved' | 'error';

export default function App() {
  const [divisionsList, setDivisionsList] = useState<Division[]>(loadLocalDivisions);
  const [staffList, setStaffList] = useState<StaffMember[]>(() => {
    const initialDivs = loadLocalDivisions();
    return loadLocalStaff(new Set(initialDivs.map((d) => d.id)));
  });
  const [currentView, setCurrentView] = useState<ViewMode>(ViewMode.BOARD);
  const [searchQuery, setSearchQuery] = useState('');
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
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [staffToDelete, setStaffToDelete] = useState<StaffMember | null>(null);
  const [isClearAllModalOpen, setIsClearAllModalOpen] = useState(false);
  const [isDivisionModalOpen, setIsDivisionModalOpen] = useState(false);
  const [editingDivision, setEditingDivision] = useState<Division | null>(null);
  const [workLocationStaff, setWorkLocationStaff] = useState<StaffMember | null>(null);

  // Toast notifications
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Theme (light / dark)
  const [theme, setTheme] = useState<Theme>(loadTheme);

  // Undo / redo history + activity log
  const pastRef = useRef<WorkspaceSnapshot[]>([]);
  const futureRef = useRef<WorkspaceSnapshot[]>([]);
  const [historyCounts, setHistoryCounts] = useState({ undo: 0, redo: 0 });
  const [activity, setActivity] = useState<ActivityEntry[]>(loadActivity);
  const undoRef = useRef<() => void>(() => {});
  const redoRef = useRef<() => void>(() => {});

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

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(ACTIVITY_STORAGE_KEY, JSON.stringify(activity));
    } catch {
      // ignore
    }
  }, [activity]);

  const pushToast = useCallback(
    (title: string, variant: ToastMessage['variant'] = 'success', action?: ToastAction) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, title, variant, action }]);
      window.setTimeout(
        () => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        },
        action ? 6000 : 2400
      );
    },
    []
  );

  const syncHistoryCounts = useCallback(() => {
    setHistoryCounts({ undo: pastRef.current.length, redo: futureRef.current.length });
  }, []);

  /** เก็บสถานะก่อนแก้ไข (สำหรับ Undo) และบันทึกลงประวัติการเปลี่ยนแปลง */
  const recordChange = useCallback(
    (label: string, kind: ActivityKind): WorkspaceSnapshot => {
      const { divisions, staff } = latestDataRef.current;
      const snap: WorkspaceSnapshot = { divisions, staff, label };
      pastRef.current = [...pastRef.current.slice(-(HISTORY_LIMIT - 1)), snap];
      futureRef.current = [];
      setActivity((prev) =>
        [
          { id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, ts: Date.now(), kind, text: label },
          ...prev,
        ].slice(0, ACTIVITY_LIMIT)
      );
      syncHistoryCounts();
      return snap;
    },
    [syncHistoryCounts]
  );

  const clearHistory = useCallback(() => {
    pastRef.current = [];
    futureRef.current = [];
    syncHistoryCounts();
  }, [syncHistoryCounts]);

  /** ปุ่ม "เลิกทำ" บน toast: ใช้ได้เฉพาะเมื่อยังเป็นการเปลี่ยนแปลงล่าสุดอยู่ */
  const makeUndoAction = useCallback(
    (snap: WorkspaceSnapshot): ToastAction => ({
      label: 'เลิกทำ',
      onClick: () => {
        if (pastRef.current[pastRef.current.length - 1] === snap) {
          undoRef.current();
        } else {
          pushToast('มีการเปลี่ยนแปลงใหม่แล้ว ใช้ Ctrl+Z เพื่อย้อนทีละขั้น', 'info');
        }
      },
    }),
    [pushToast]
  );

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

        if (loaded.empty) {
          // Brand-new empty Google Sheet: automatically initialize with current workspace data
          const { divisions, staff } = latestDataRef.current;
          const saved = await saveToAppsScript(webAppUrl, divisions, staff);
          title = saved.spreadsheetTitle || title;
          url = saved.spreadsheetUrl || url;
        } else {
          setDivisionsList(loaded.divisions);
          setStaffList(loaded.staff);
          latestDataRef.current = { divisions: loaded.divisions, staff: loaded.staff };
          clearHistory();
        }

        saveConfiguredWebAppUrl(webAppUrl);
        setSheetConnection({
          webAppUrl,
          spreadsheetTitle: title,
          spreadsheetUrl: url,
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
    [editRevision, pushToast, clearHistory]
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
              }
            : prev
        );
        setSyncedRevision(targetRevision);
        setLastSyncedAt(formatTimeNow());
        setSyncState('saved');
        if (showSuccessToast) {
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

  const filteredStaff = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    return staffList.filter((person) => {
      const workLoc = (person.workLocation || '').trim();
      const matchSearch =
        !keyword ||
        person.name.toLowerCase().includes(keyword) ||
        (person.role || '').toLowerCase().includes(keyword) ||
        (person.staffType || '').toLowerCase().includes(keyword) ||
        (person.leadershipRole || '').toLowerCase().includes(keyword) ||
        workLoc.toLowerCase().includes(keyword) ||
        (Boolean(workLoc) && 'ปฏิบัติงานที่อื่น'.includes(keyword));
      const matchDiv = filterDivision === 'ALL' || person.divisionId === filterDivision;
      return matchSearch && matchDiv;
    });
  }, [staffList, searchQuery, filterDivision]);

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

  const handleOpenAddModal = (divisionId = 'unassigned') => {
    setEditingStaff(null);
    setDefaultModalDivisionId(divisionId);
    setIsStaffModalOpen(true);
  };

  const handleOpenEditModal = (staff: StaffMember) => {
    setEditingStaff(staff);
    setDefaultModalDivisionId(staff.divisionId);
    setIsStaffModalOpen(true);
  };

  const handleSaveStaff = (
    payload: {
      name: string;
      role: string;
      staffType: string;
      divisionId: string;
      leadershipRole: LeadershipRole;
      workLocation: string;
    },
    editId?: string
  ) => {
    const cleanPayload = {
      ...payload,
      leadershipRole: (payload.divisionId === 'unassigned'
        ? ''
        : payload.leadershipRole) as LeadershipRole,
      workLocation: payload.divisionId === 'unassigned' ? '' : payload.workLocation.trim(),
    };
    if (editId) {
      const snap = recordChange(`แก้ไขข้อมูล "${payload.name}"`, 'edit');
      setStaffList((prev) =>
        prev.map((item) => (item.id === editId ? { ...item, ...cleanPayload } : item))
      );
      pushToast(`บันทึกข้อมูล "${payload.name}" เรียบร้อยแล้ว`, 'success', makeUndoAction(snap));
    } else {
      const snap = recordChange(`เพิ่มรายชื่อ "${payload.name}"`, 'add');
      const newMember: StaffMember = {
        id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ...cleanPayload,
      };
      setStaffList((prev) => [...prev, newMember]);
      pushToast(`เพิ่มรายชื่อ "${payload.name}" เรียบร้อยแล้ว`, 'success', makeUndoAction(snap));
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

  const handleSaveDivision = (name: string, editId?: string) => {
    if (editId) {
      const snap = recordChange(`แก้ไขชื่อกลุ่มงานเป็น "${name}"`, 'division');
      setDivisionsList((prev) =>
        prev.map((div) => (div.id === editId ? { ...div, name } : div))
      );
      pushToast(`แก้ไขชื่อเป็น "${name}" เรียบร้อยแล้ว`, 'success', makeUndoAction(snap));
    } else {
      const snap = recordChange(`เพิ่มกลุ่มงาน "${name}"`, 'division');
      setDivisionsList((prev) => {
        const regularCount = prev.filter((d) => !d.isPool).length;
        const newDiv: Division = {
          id: `div_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          num: String(regularCount + 1),
          name,
        };
        return [...prev, newDiv];
      });
      pushToast(`เพิ่มกลุ่มงาน "${name}" เรียบร้อยแล้ว`, 'success', makeUndoAction(snap));
    }
    markUserEdited();
    setIsDivisionModalOpen(false);
    setEditingDivision(null);
  };

  const handleDeleteDivision = (divisionId: string) => {
    const targetDiv = divisionsList.find((d) => d.id === divisionId);
    if (!targetDiv || targetDiv.isPool) return;

    const snap = recordChange(`ลบกลุ่มงาน "${targetDiv.name}"`, 'division');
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
          ? { ...s, divisionId: 'unassigned', leadershipRole: '', workLocation: '' }
          : s
      )
    );

    if (filterDivision === divisionId) {
      setFilterDivision('ALL');
    }

    markUserEdited();
    setIsDivisionModalOpen(false);
    setEditingDivision(null);
    pushToast(`ลบกลุ่มงาน "${targetDiv.name}" แล้ว`, 'danger', makeUndoAction(snap));
  };

  const handleBulkImport = (
    entries: Array<{ name: string; role: string; staffType: string }>,
    divisionId: string
  ) => {
    const timestamp = Date.now();
    const snap = recordChange(`นำเข้า ${entries.length} รายชื่อ`, 'import');
    const added: StaffMember[] = entries.map((entry, idx) => ({
      id: `st_${timestamp}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      name: entry.name,
      role: entry.role,
      staffType: entry.staffType,
      divisionId,
      leadershipRole: '',
      workLocation: '',
    }));
    setStaffList((prev) => [...prev, ...added]);
    markUserEdited();
    setIsBulkModalOpen(false);
    pushToast(`นำเข้าสำเร็จ ${added.length} รายชื่อ`, 'success', makeUndoAction(snap));
  };

  const handleMoveStaff = (staffId: string, targetDivisionId: string) => {
    const person = staffList.find((s) => s.id === staffId);
    if (!person || person.divisionId === targetDivisionId) return;

    const targetForLog = divisionsList.find((d) => d.id === targetDivisionId);
    const snap = recordChange(
      `ย้าย "${person.name}" ไป${
        targetForLog?.isPool ? 'รายการรอจัดสรร' : `กลุ่มงานที่ ${targetForLog?.num ?? ''}`
      }`,
      'move'
    );
    setStaffList((prev) =>
      prev.map((s) =>
        s.id === staffId
          ? {
              ...s,
              divisionId: targetDivisionId,
              leadershipRole: targetDivisionId === 'unassigned' ? '' : s.leadershipRole || '',
              workLocation: targetDivisionId === 'unassigned' ? '' : s.workLocation || '',
            }
          : s
      )
    );
    markUserEdited();

    const targetDiv = divisionsList.find((d) => d.id === targetDivisionId);
    if (targetDiv) {
      const targetLabel = targetDiv.isPool ? 'รายการรอจัดสรร' : `กลุ่มงานที่ ${targetDiv.num}`;
      pushToast(`ย้าย "${person.name}" ไปยัง ${targetLabel} แล้ว`, 'success', makeUndoAction(snap));
    }
  };

  const handleUpdateLeadershipRole = (staffId: string, leadershipRole: LeadershipRole) => {
    const person = staffList.find((s) => s.id === staffId);
    if (!person || (person.leadershipRole || '') === leadershipRole) return;

    const snap = recordChange(
      leadershipRole
        ? `ระบุให้ "${person.name}" เป็น${leadershipRole}`
        : `ปรับบทบาทของ "${person.name}" เป็นเจ้าหน้าที่ทั่วไป`,
      'role'
    );
    setStaffList((prev) =>
      prev.map((s) => (s.id === staffId ? { ...s, leadershipRole } : s))
    );
    markUserEdited();

    if (leadershipRole) {
      pushToast(`ระบุให้ "${person.name}" เป็น${leadershipRole}แล้ว`, 'success', makeUndoAction(snap));
    } else {
      pushToast(`ปรับบทบาทของ "${person.name}" เป็นเจ้าหน้าที่ทั่วไปแล้ว`, 'info', makeUndoAction(snap));
    }
  };

  const handleSaveWorkLocation = (staffId: string, workLocation: string) => {
    const person = staffList.find((s) => s.id === staffId);
    const cleaned = workLocation.trim();
    const snap = person
      ? recordChange(
          cleaned
            ? `บันทึกสถานที่ปฏิบัติงานจริงของ "${person.name}"`
            : `ปรับ "${person.name}" เป็นปฏิบัติงานตามสังกัด`,
          'place'
        )
      : null;
    setStaffList((prev) =>
      prev.map((s) => (s.id === staffId ? { ...s, workLocation: cleaned } : s))
    );
    markUserEdited();
    setWorkLocationStaff(null);
    if (person && snap) {
      if (cleaned) {
        pushToast(`บันทึกสถานที่ปฏิบัติงานจริงของ "${person.name}" แล้ว`, 'success', makeUndoAction(snap));
      } else {
        pushToast(`ปรับสถานะ "${person.name}" เป็นปฏิบัติงานตามสังกัดแล้ว`, 'info', makeUndoAction(snap));
      }
    }
  };

  const handleConfirmDelete = (staffId: string) => {
    const target = staffList.find((s) => s.id === staffId);
    const snap = target ? recordChange(`ลบรายชื่อ "${target.name}"`, 'delete') : null;
    setStaffList((prev) => prev.filter((s) => s.id !== staffId));
    markUserEdited();
    setStaffToDelete(null);
    if (target && snap) {
      pushToast(`ลบรายชื่อ "${target.name}" ออกจากระบบแล้ว`, 'danger', makeUndoAction(snap));
    }
  };

  const handleConfirmClearAll = () => {
    const snap = recordChange(`ล้างรายชื่อทั้งหมด (${staffList.length} คน)`, 'delete');
    setStaffList([]);
    markUserEdited();
    setIsClearAllModalOpen(false);
    pushToast('ล้างรายชื่อทั้งหมดเรียบร้อยแล้ว', 'danger', makeUndoAction(snap));
  };

  const applySnapshot = (snap: { divisions: Division[]; staff: StaffMember[] }) => {
    setDivisionsList(snap.divisions);
    setStaffList(snap.staff);
    latestDataRef.current = { divisions: snap.divisions, staff: snap.staff };
    markUserEdited();
    if (!snap.divisions.some((d) => d.id === filterDivision)) setFilterDivision('ALL');
  };

  const handleUndo = () => {
    const snap = pastRef.current[pastRef.current.length - 1];
    if (!snap) return;
    const current = latestDataRef.current;
    pastRef.current = pastRef.current.slice(0, -1);
    futureRef.current = [
      ...futureRef.current,
      { divisions: current.divisions, staff: current.staff, label: snap.label },
    ];
    applySnapshot(snap);
    syncHistoryCounts();
    setActivity((prev) =>
      [
        { id: `act_${Date.now()}_u`, ts: Date.now(), kind: 'edit' as ActivityKind, text: `ย้อนกลับ: ${snap.label}` },
        ...prev,
      ].slice(0, ACTIVITY_LIMIT)
    );
    pushToast(`ย้อนกลับ: ${snap.label}`, 'info', {
      label: 'ทำซ้ำ',
      onClick: () => redoRef.current(),
    });
  };

  const handleRedo = () => {
    const snap = futureRef.current[futureRef.current.length - 1];
    if (!snap) return;
    const current = latestDataRef.current;
    futureRef.current = futureRef.current.slice(0, -1);
    pastRef.current = [
      ...pastRef.current,
      { divisions: current.divisions, staff: current.staff, label: snap.label },
    ];
    applySnapshot(snap);
    syncHistoryCounts();
    setActivity((prev) =>
      [
        { id: `act_${Date.now()}_r`, ts: Date.now(), kind: 'edit' as ActivityKind, text: `ทำซ้ำ: ${snap.label}` },
        ...prev,
      ].slice(0, ACTIVITY_LIMIT)
    );
    pushToast(`ทำซ้ำ: ${snap.label}`, 'info', {
      label: 'ย้อนกลับ',
      onClick: () => undoRef.current(),
    });
  };

  undoRef.current = handleUndo;
  redoRef.current = handleRedo;

  const anyModalOpen =
    isStaffModalOpen ||
    isBulkModalOpen ||
    isSheetModalOpen ||
    isClearAllModalOpen ||
    isDivisionModalOpen ||
    Boolean(staffToDelete) ||
    Boolean(workLocationStaff);

  // คีย์ลัด: Ctrl/⌘+Z ย้อนกลับ · Ctrl/⌘+Shift+Z หรือ Ctrl+Y ทำซ้ำ
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || anyModalOpen) return;
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undoRef.current();
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault();
        redoRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [anyModalOpen]);

  // ถ้ากลุ่มงานที่กรองอยู่หายไป (เช่น หลัง Undo) ให้กลับไปแสดงทั้งหมด
  useEffect(() => {
    if (filterDivision !== 'ALL' && !divisionsList.some((d) => d.id === filterDivision)) {
      setFilterDivision('ALL');
    }
  }, [divisionsList, filterDivision]);

  const handleExportCSV = (subset?: StaffMember[], suffix = '') => {
    const source = Array.isArray(subset) ? subset : staffList;
    const headers = [
      'ลำดับ',
      'ชื่อ-สกุล',
      'ตำแหน่ง',
      'ประเภท',
      'บทบาทในกลุ่มงาน',
      'รหัสกลุ่มงาน',
      'ชื่อกลุ่มงาน',
      'สถานที่ปฏิบัติงานจริง',
    ];
    const rows = source.map((s, i) => {
      const div = divisionsList.find((d) => d.id === s.divisionId) || divisionsList[0];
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
        `"${workLocLabel.replace(/"/g, '""')}"`,
      ].join(',');
    });
    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `รายชื่อเจ้าหน้าที่ตามกลุ่มงาน${suffix ? `_${suffix}` : ''}_${new Date().toISOString().slice(0, 10)}.csv`;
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

  const showFilters = currentView === ViewMode.BOARD || currentView === ViewMode.TABLE;

  return (
    <div className="min-h-screen flex flex-col bg-app app-glow text-slate-900">
      {/* Top Bar */}
      <header className="no-print sticky top-0 z-30 bg-white/85 backdrop-blur-xl border-b border-slate-200/70 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              resetFilters();
              setCurrentView(ViewMode.BOARD);
            }}
            className="group flex items-center gap-3 min-w-0 shrink"
          >
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-blue-800 text-white flex items-center justify-center shadow-[0_4px_12px_-3px_rgba(29,78,216,0.5)] shrink-0 group-hover:scale-105 transition-transform">
              <Users className="w-[18px] h-[18px]" aria-hidden="true" />
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block font-heading text-[14px] sm:text-[16px] font-bold tracking-tight text-slate-900 group-hover:text-blue-800 transition-colors truncate">
                ระบบจัดสรรรายชื่อเจ้าหน้าที่ตามกลุ่มงาน
              </span>
              <span className="hidden sm:block text-[11px] text-slate-500 tabular-nums">
                อัตรากำลัง {staffList.length} คน · {regularDivisionCount} กลุ่มงาน
              </span>
            </span>
          </a>

          <nav
            aria-label="เมนูหลัก"
            className="hidden lg:inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100/80 border border-slate-200/70"
          >
            {VIEW_TABS.map(({ mode, label, icon: Icon }) => (
              <button
                key={mode}
                type="button"
                onClick={() => setCurrentView(mode)}
                aria-current={currentView === mode ? 'page' : undefined}
                className={`inline-flex items-center gap-1.5 font-heading px-3.5 py-1.5 rounded-lg text-[13px] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  currentView === mode
                    ? 'bg-white text-blue-700 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.12)]'
                    : 'text-slate-600 hover:text-slate-900 font-medium'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                {label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleUndo}
              disabled={historyCounts.undo === 0}
              title="ย้อนกลับ (Ctrl+Z)"
              aria-label="ย้อนกลับการเปลี่ยนแปลงล่าสุด"
              className={ICON_BTN}
            >
              <Undo2 className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={historyCounts.redo === 0}
              title="ทำซ้ำ (Ctrl+Shift+Z)"
              aria-label="ทำซ้ำการเปลี่ยนแปลงที่ย้อนกลับ"
              className={ICON_BTN}
            >
              <Redo2 className="w-[18px] h-[18px]" />
            </button>

            <span className="hidden lg:block w-px h-5 bg-slate-200 mx-1" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setIsBulkModalOpen(true)}
              title="นำเข้าหลายรายชื่อ"
              aria-label="นำเข้าหลายรายชื่อ"
              className={`${ICON_BTN_BASE} hidden lg:inline-flex`}
            >
              <Upload className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => handleExportCSV()}
              title="ส่งออก CSV"
              aria-label="ส่งออก CSV"
              className={`${ICON_BTN_BASE} hidden lg:inline-flex`}
            >
              <Download className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => setIsSheetModalOpen(true)}
              title="เชื่อมต่อ Google Sheet"
              aria-label="เชื่อมต่อ Google Sheet"
              className={`${ICON_BTN_BASE} hidden lg:inline-flex relative`}
            >
              <FileSpreadsheet className="w-[18px] h-[18px] text-emerald-700" />
              {sheetConnection && (
                <span
                  aria-hidden="true"
                  className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ring-2 ring-white ${
                    syncState === 'error' ? 'bg-red-500' : 'bg-emerald-500'
                  }`}
                />
              )}
            </button>
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              title={theme === 'dark' ? 'สลับเป็นโหมดสว่าง' : 'สลับเป็นโหมดมืด'}
              aria-label={theme === 'dark' ? 'สลับเป็นโหมดสว่าง' : 'สลับเป็นโหมดมืด'}
              className={ICON_BTN}
            >
              {theme === 'dark' ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>

            <button
              type="button"
              onClick={() =>
                handleOpenAddModal(filterDivision !== 'ALL' ? filterDivision : 'unassigned')
              }
              className="ml-1 inline-flex items-center gap-1.5 font-heading bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium px-3 sm:px-4 py-2 rounded-xl shadow-[0_1px_2px_rgba(29,78,216,0.28)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">เพิ่มเจ้าหน้าที่</span>
              <span className="sm:hidden">เพิ่ม</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main
        id="top"
        className="flex-1 max-w-[1680px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-5"
      >
        {/* Google Sheets Sync Strip (No Gmail Login Required) */}
        <section
          aria-label="การเชื่อมต่อฐานข้อมูล Google Sheets"
          className={`no-print rounded-2xl border px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition-colors ${
            sheetConnection
              ? syncState === 'error'
                ? 'bg-red-50/85 border-red-200/90'
                : 'bg-white border-slate-200/85 shadow-[0_1px_2px_rgba(15,23,42,0.03)]'
              : 'bg-emerald-50/60 border-emerald-200/80'
          }`}
        >
          {sheetConnection ? (
            <>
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
                {(syncState === 'error' || hasPendingSync) && (
                  <button
                    type="button"
                    onClick={handleManualSaveNow}
                    disabled={syncState === 'saving' || syncState === 'loading'}
                    className="inline-flex items-center gap-1.5 text-xs font-heading font-medium text-white bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                  >
                    <CloudUpload className="w-3.5 h-3.5" />
                    <span>บันทึกตอนนี้</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleManualRefresh}
                  disabled={syncState === 'loading' || syncState === 'saving'}
                  className="inline-flex items-center gap-1.5 text-xs font-heading font-medium text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200/90 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncState === 'loading' ? 'animate-spin' : ''}`} />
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
            </>
          ) : (
            <>
              <div className="flex items-start sm:items-center gap-2.5 text-xs sm:text-sm text-slate-700">
                <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5 sm:mt-0" />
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
            </>
          )}
        </section>

        {/* Executive Overview Strip */}
        {showFilters && (
        <section
          aria-label="ภาพรวมการจัดสรรอัตรากำลัง"
          className="no-print animate-rise-in bg-white border border-slate-200/85 rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-12px_rgba(15,23,42,0.07)] overflow-hidden"
        >
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/75">
            <div className="px-5 py-3.5 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-heading font-medium text-slate-500">
                  อัตรากำลังทั้งหมด
                </div>
                <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                  <span className="font-heading text-2xl font-bold tracking-tight text-slate-900">
                    {staffList.length}
                  </span>
                  <span className="text-xs text-slate-500">คน</span>
                </div>
                <div className="mt-0.5 text-xs text-slate-400 tabular-nums">
                  รองรับ {regularDivisionCount} กลุ่มงานในสังกัด
                </div>
              </div>
              <span className="hidden sm:flex w-9 h-9 rounded-xl bg-slate-100 text-slate-600 items-center justify-center shrink-0">
                <Users className="w-[18px] h-[18px]" aria-hidden="true" />
              </span>
            </div>

            <div className="px-5 py-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-heading font-medium text-slate-500">
                    จัดสรรเข้ากลุ่มงานแล้ว
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                    <span className="font-heading text-2xl font-bold tracking-tight text-blue-700">
                      {assignedCount}
                    </span>
                    <span className="text-xs text-slate-500">คน</span>
                  </div>
                </div>
                <span className="hidden sm:flex w-9 h-9 rounded-xl bg-blue-50 text-blue-700 items-center justify-center shrink-0">
                  <CheckCircle2 className="w-[18px] h-[18px]" aria-hidden="true" />
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <div
                  className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden"
                  role="progressbar"
                  aria-valuenow={assignmentPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="ความคืบหน้าการจัดสรร"
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-400 to-blue-700 transition-[width] duration-700 ease-out"
                    style={{ width: `${assignmentPercent}%` }}
                  />
                </div>
                <span className="text-xs text-slate-500 tabular-nums w-9 text-right">
                  {assignmentPercent}%
                </span>
              </div>
            </div>

            <div className="px-5 py-3.5 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-heading font-medium text-slate-500">
                  รอจัดสรรกลุ่มงาน
                </div>
                <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                  <span
                    className={`font-heading text-2xl font-bold tracking-tight ${
                      unassignedCount > 0 ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {unassignedCount}
                  </span>
                  <span className="text-xs text-slate-500">คน</span>
                </div>
                <div className="mt-0.5 text-xs text-slate-400">
                  {unassignedCount > 0
                    ? 'เลือกหรือลากวางเข้ากลุ่มงานทางขวา'
                    : 'จัดสรรครบทุกรายชื่อแล้ว'}
                </div>
              </div>
              <span
                className={`hidden sm:flex w-9 h-9 rounded-xl items-center justify-center shrink-0 ${
                  unassignedCount > 0 ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                <AlertCircle className="w-[18px] h-[18px]" aria-hidden="true" />
              </span>
            </div>

            <div className="px-5 py-3.5 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-heading font-medium text-slate-500">
                  ปฏิบัติงานที่อื่น
                </div>
                <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                  <span
                    className={`font-heading text-2xl font-bold tracking-tight ${
                      offsiteCount > 0 ? 'text-amber-700' : 'text-slate-700'
                    }`}
                  >
                    {offsiteCount}
                  </span>
                  <span className="text-xs text-slate-500">คน</span>
                </div>
                <div className="mt-0.5 text-xs text-slate-400">
                  {offsiteCount > 0
                    ? 'สังกัดกลุ่มแล้วแต่ปฏิบัติงานนอกพื้นที่'
                    : 'ปฏิบัติงานตามสังกัดครบทุกคน'}
                </div>
              </div>
              <span className="hidden sm:flex w-9 h-9 rounded-xl bg-amber-50 text-amber-700 items-center justify-center shrink-0">
                <RotateCcw className="w-[18px] h-[18px] -scale-x-100" aria-hidden="true" />
              </span>
            </div>
          </div>
        </section>
        )}

        {/* Unified Command & Filter Bar */}
        <div className={`no-print bg-white border border-slate-200/85 rounded-2xl px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col xl:flex-row xl:items-center justify-between gap-3.5 ${showFilters ? '' : 'lg:hidden'}`}>
          {/* Left: Search & Division Filter */}
          {showFilters ? (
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
          ) : (
            <p className="text-sm text-slate-500 flex-1">
              {currentView === ViewMode.DASHBOARD
                ? 'สรุปภาพรวมอัตรากำลังและความครบถ้วนของการจัดสรร จากข้อมูลทั้งหมดในระบบ'
                : 'จัดทำบัญชีรายชื่อรูปแบบเอกสาร A4 สำหรับพิมพ์หรือบันทึกเป็น PDF'}
            </p>
          )}

          {/* Right: Secondary Actions & View Toggle */}
          <div className="flex flex-wrap items-center justify-between xl:justify-end gap-2.5">
            {showFilters && hasActiveFilter && (
              <span className="text-xs text-slate-500 tabular-nums mr-1">
                พบ <strong className="font-semibold text-slate-900">{filteredStaff.length}</strong>{' '}
                รายการ
              </span>
            )}

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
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

              {showFilters && staffList.length > 0 && (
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

              <div
                role="group"
                aria-label="สลับมุมมองการแสดงผล"
                className="lg:hidden flex w-full sm:w-auto rounded-xl bg-slate-100 p-1 border border-slate-200/70"
              >
                {VIEW_TABS.map(({ mode, short }) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setCurrentView(mode)}
                    className={`font-heading flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      currentView === mode
                        ? 'bg-white text-blue-700 shadow-xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {short}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Active View Content */}
        <div key={currentView} className="animate-rise-in">
          {currentView === ViewMode.BOARD ? (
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
              onAddInDivision={(divId) => handleOpenAddModal(divId)}
              onAddDivision={handleOpenAddDivision}
              onEditDivision={handleOpenEditDivision}
            />
          ) : currentView === ViewMode.TABLE ? (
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
          ) : currentView === ViewMode.DASHBOARD ? (
            <DashboardView
              divisions={divisionsList}
              staff={staffList}
              activity={activity}
              onOpenDivision={(divId) => {
                setSearchQuery('');
                setFilterDivision(divId);
                setCurrentView(ViewMode.BOARD);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onOpenPending={() => {
                resetFilters();
                setCurrentView(ViewMode.BOARD);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onOpenReport={() => setCurrentView(ViewMode.REPORT)}
            />
          ) : (
            <ReportView
              divisions={divisionsList}
              staff={staffList}
              onExportCsv={(subset, suffix) => handleExportCSV(subset, suffix)}
            />
          )}
        </div>
      </main>

      {/* Modals & Toasts */}
      <AppsScriptModal
        isOpen={isSheetModalOpen}
        connection={sheetConnection}
        isBusy={syncState === 'loading' || syncState === 'saving'}
        errorMessage={syncError}
        onClose={() => setIsSheetModalOpen(false)}
        onConnect={(url) => void connectAndLoadSheet(url, true)}
        onDisconnect={handleDisconnectSheet}
      />

      <StaffModal
        isOpen={isStaffModalOpen}
        divisions={divisionsList}
        recentLocations={recentWorkLocations}
        editingStaff={editingStaff}
        defaultDivisionId={defaultModalDivisionId}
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
