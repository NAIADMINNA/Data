/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  CloudUpload,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { BoardView } from './components/BoardView';
import { BulkImportModal } from './components/BulkImportModal';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { DivisionModal } from './components/DivisionModal';
import { GoogleSheetsModal } from './components/GoogleSheetsModal';
import {
  PendingSheetMutation,
  SheetSyncConfirmModal,
} from './components/SheetSyncConfirmModal';
import { SignedOutLanding } from './components/SignedOutLanding';
import { StaffModal } from './components/StaffModal';
import { TableView } from './components/TableView';
import { ToastContainer } from './components/ToastContainer';
import { WorkLocationModal } from './components/WorkLocationModal';
import {
  DIVISIONS,
  formatDivisionOptionLabel,
  INITIAL_STAFF,
} from './constants/divisions';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './services/googleAuth';
import {
  computeChangeSummary,
  createWorkspaceSpreadsheet,
  getSavedSpreadsheetId,
  loadWorkspaceFromSheet,
  saveSpreadsheetId,
  saveWorkspaceToSheet,
  SheetsApiError,
  SpreadsheetMeta,
} from './services/googleSheets';
import { Division, LeadershipRole, StaffMember, ToastMessage, ViewMode } from './types';

function WorkspaceLoadingSkeleton() {
  return (
    <div className="min-h-screen flex flex-col bg-[#f4f6fa] text-slate-900">
      <header className="bg-white/92 border-b border-slate-200/80">
        <div className="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="h-5 w-64 bg-slate-200/80 rounded-lg animate-pulse" />
          <div className="h-9 w-36 bg-slate-200/80 rounded-xl animate-pulse" />
        </div>
      </header>
      <main className="flex-1 max-w-[1680px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        <div className="bg-white border border-slate-200/85 rounded-2xl p-5 flex items-center gap-3">
          <Loader2 className="w-5 h-5 text-blue-700 animate-spin shrink-0" />
          <div>
            <div className="font-heading text-sm font-semibold text-slate-800">
              กำลังโหลดข้อมูลล่าสุดจาก Google Sheets...
            </div>
            <div className="text-xs text-slate-500">
              กรุณารอสักครู่ ระบบกำลังดึงรายชื่อเจ้าหน้าที่และกลุ่มงาน
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="bg-white border border-slate-200/80 rounded-2xl p-5 space-y-2.5"
            >
              <div className="h-3 w-24 bg-slate-200/80 rounded animate-pulse" />
              <div className="h-7 w-16 bg-slate-200/80 rounded animate-pulse" />
              <div className="h-3 w-32 bg-slate-100 rounded animate-pulse" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-5 bg-white border border-slate-200/80 rounded-2xl p-5 space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-14 bg-slate-100/90 rounded-xl animate-pulse" />
            ))}
          </div>
          <div className="xl:col-span-7 grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="bg-white border border-slate-200/80 rounded-2xl h-44 animate-pulse"
              />
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}

export default function App() {
  // Authentication state (gated behind Firebase Google Sign-In)
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Google Sheets state
  const [connectedMeta, setConnectedMeta] = useState<SpreadsheetMeta | null>(null);
  const [hasAppTabs, setHasAppTabs] = useState(true);
  const [isLoadingSheet, setIsLoadingSheet] = useState(false);
  const [isSavingSheet, setIsSavingSheet] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [isSheetsModalOpen, setIsSheetsModalOpen] = useState(false);
  const [pendingMutation, setPendingMutation] = useState<PendingSheetMutation | null>(null);
  const [isConfirmReloadOpen, setIsConfirmReloadOpen] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  // Saved snapshot from Google Sheets (for accurate change summary)
  const [savedDivisions, setSavedDivisions] = useState<Division[]>(DIVISIONS);
  const [savedStaff, setSavedStaff] = useState<StaffMember[]>([]);

  // Active workspace data
  const [divisionsList, setDivisionsList] = useState<Division[]>(DIVISIONS);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [currentView, setCurrentView] = useState<ViewMode>(ViewMode.BOARD);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDivision, setFilterDivision] = useState('ALL');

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

  const pushToast = useCallback((title: string, variant: ToastMessage['variant'] = 'success') => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, title, variant }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleApiError = useCallback(
    (err: unknown, fallbackMessage: string) => {
      if (err instanceof SheetsApiError && err.status === 401) {
        clearAccessToken();
        setToken(null);
        setNeedsAuth(true);
        setAuthNotice('เซสชันการเชื่อมต่อ Google Sheets หมดอายุ กรุณาเข้าสู่ระบบด้วย Google ใหม่อีกครั้ง');
        return;
      }
      const message = err instanceof Error ? err.message : fallbackMessage;
      setSheetError(message);
      pushToast(message, 'danger');
    },
    [pushToast]
  );

  const loadFromSpreadsheet = useCallback(
    async (accessToken: string, spreadsheetId: string, showSuccessToast = false) => {
      setIsLoadingSheet(true);
      setSheetError(null);
      try {
        const loaded = await loadWorkspaceFromSheet(accessToken, spreadsheetId);
        setConnectedMeta(loaded.meta);
        setHasAppTabs(loaded.hasAppTabs);
        setDivisionsList(loaded.divisions);
        setStaffList(loaded.staff);
        setSavedDivisions(loaded.divisions);
        setSavedStaff(loaded.staff);
        saveSpreadsheetId(loaded.meta.spreadsheetId);
        setIsSheetsModalOpen(false);
        setLastSyncedAt(
          new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })
        );
        if (showSuccessToast) {
          pushToast(
            `เชื่อมต่อ "${loaded.meta.title}" สำเร็จ (${loaded.staff.length} รายชื่อ)`,
            'success'
          );
        }
      } catch (err) {
        handleApiError(err, 'ไม่สามารถโหลดข้อมูลจาก Google Sheets ได้');
      } finally {
        setIsLoadingSheet(false);
      }
    },
    [handleApiError, pushToast]
  );

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  // Automatically load previously connected or URL-shared spreadsheet once authenticated
  useEffect(() => {
    if (needsAuth || !token || connectedMeta) return;
    const savedId = getSavedSpreadsheetId();
    if (savedId) {
      void loadFromSpreadsheet(token, savedId, false);
    }
  }, [needsAuth, token, connectedMeta, loadFromSpreadsheet]);

  const changeSummary = useMemo(
    () => computeChangeSummary(savedDivisions, savedStaff, divisionsList, staffList),
    [savedDivisions, savedStaff, divisionsList, staffList]
  );

  // Warn user before leaving page with unsaved edits
  useEffect(() => {
    if (!connectedMeta || !changeSummary.hasChanges) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [connectedMeta, changeSummary.hasChanges]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setToken(result.accessToken);
      setUser(result.user);
      setNeedsAuth(false);
      setSheetError(null);
      const savedId = getSavedSpreadsheetId();
      if (savedId) {
        await loadFromSpreadsheet(result.accessToken, savedId, false);
      }
    } catch (err) {
      console.error('Google sign-in failed:', err);
      setAuthNotice(
        'ไม่สามารถเข้าสู่ระบบด้วย Google ได้ หรือหน้าต่างป๊อปอัปถูกปิด กรุณาอนุญาตป๊อปอัปและลองใหม่อีกครั้ง'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    setUser(null);
    setToken(null);
    setNeedsAuth(true);
    setConnectedMeta(null);
    setStaffList([]);
    setSavedStaff([]);
    setDivisionsList(DIVISIONS);
    setSavedDivisions(DIVISIONS);
    setIsSheetsModalOpen(false);
    setPendingMutation(null);
    setSheetError(null);
  };

  const handleConnectExistingSheet = async (spreadsheetId: string) => {
    const activeToken = getAccessToken() || token;
    if (!activeToken) {
      setNeedsAuth(true);
      return;
    }
    await loadFromSpreadsheet(activeToken, spreadsheetId, true);
  };

  const handleRequestCreateNewSheet = (title: string, includeInitialRoster: boolean) => {
    setPendingMutation({
      kind: 'create',
      title,
      includeInitialRoster,
      staffCount: includeInitialRoster ? INITIAL_STAFF.length : 0,
      divisionCount: DIVISIONS.filter((d) => !d.isPool).length,
    });
  };

  const handleRequestSaveToSheet = () => {
    if (!connectedMeta) {
      setIsSheetsModalOpen(true);
      return;
    }
    setPendingMutation({
      kind: 'save',
      spreadsheetTitle: connectedMeta.title,
      hasAppTabs,
      staffCount: staffList.length,
      divisionCount: divisionsList.filter((d) => !d.isPool).length,
      summary: changeSummary,
    });
  };

  const handleConfirmSheetMutation = async () => {
    if (!pendingMutation) return;
    const activeToken = getAccessToken() || token;
    if (!activeToken) {
      setPendingMutation(null);
      setNeedsAuth(true);
      return;
    }

    setIsSavingSheet(true);
    setSheetError(null);
    try {
      if (pendingMutation.kind === 'create') {
        const seedDivisions = DIVISIONS;
        const seedStaff = pendingMutation.includeInitialRoster ? INITIAL_STAFF : [];
        const createdMeta = await createWorkspaceSpreadsheet(
          activeToken,
          pendingMutation.title,
          seedDivisions,
          seedStaff
        );
        setConnectedMeta(createdMeta);
        setHasAppTabs(true);
        setDivisionsList(seedDivisions);
        setStaffList(seedStaff);
        setSavedDivisions(seedDivisions);
        setSavedStaff(seedStaff);
        saveSpreadsheetId(createdMeta.spreadsheetId);
        setIsSheetsModalOpen(false);
        setPendingMutation(null);
        setLastSyncedAt(
          new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })
        );
        pushToast(`สร้างไฟล์ "${createdMeta.title}" บน Google Sheets เรียบร้อยแล้ว`, 'success');
      } else if (connectedMeta) {
        const updatedMeta = await saveWorkspaceToSheet(
          activeToken,
          connectedMeta.spreadsheetId,
          divisionsList,
          staffList
        );
        setConnectedMeta(updatedMeta);
        setHasAppTabs(true);
        setSavedDivisions(divisionsList);
        setSavedStaff(staffList);
        setPendingMutation(null);
        setLastSyncedAt(
          new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })
        );
        pushToast('บันทึกข้อมูลลง Google Sheets เรียบร้อยแล้ว', 'success');
      }
    } catch (err) {
      setPendingMutation(null);
      handleApiError(err, 'ไม่สามารถบันทึกข้อมูลลง Google Sheets ได้');
    } finally {
      setIsSavingSheet(false);
    }
  };

  const handleRefreshFromSheet = async () => {
    if (!connectedMeta) return;
    if (changeSummary.hasChanges) {
      setIsConfirmReloadOpen(true);
      return;
    }
    const activeToken = getAccessToken() || token;
    if (!activeToken) {
      setNeedsAuth(true);
      return;
    }
    await loadFromSpreadsheet(activeToken, connectedMeta.spreadsheetId, true);
  };

  const handleConfirmReloadFromSheet = async () => {
    setIsConfirmReloadOpen(false);
    if (!connectedMeta) return;
    const activeToken = getAccessToken() || token;
    if (!activeToken) {
      setNeedsAuth(true);
      return;
    }
    await loadFromSpreadsheet(activeToken, connectedMeta.spreadsheetId, true);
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
      setStaffList((prev) =>
        prev.map((item) => (item.id === editId ? { ...item, ...cleanPayload } : item))
      );
      pushToast(`แก้ไขข้อมูล "${payload.name}" แล้ว (อย่าลืมกดบันทึกลงชีต)`, 'success');
    } else {
      const newMember: StaffMember = {
        id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ...cleanPayload,
      };
      setStaffList((prev) => [...prev, newMember]);
      pushToast(`เพิ่มรายชื่อ "${payload.name}" แล้ว (อย่าลืมกดบันทึกลงชีต)`, 'success');
    }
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
      setDivisionsList((prev) =>
        prev.map((div) => (div.id === editId ? { ...div, name } : div))
      );
      pushToast(`แก้ไขชื่อกลุ่มงานเป็น "${name}" แล้ว`, 'success');
    } else {
      setDivisionsList((prev) => {
        const regularCount = prev.filter((d) => !d.isPool).length;
        const newDiv: Division = {
          id: `div_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          num: String(regularCount + 1),
          name,
        };
        return [...prev, newDiv];
      });
      pushToast(`เพิ่มกลุ่มงาน "${name}" แล้ว`, 'success');
    }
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
          ? { ...s, divisionId: 'unassigned', leadershipRole: '', workLocation: '' }
          : s
      )
    );

    if (filterDivision === divisionId) {
      setFilterDivision('ALL');
    }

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
      leadershipRole: '',
      workLocation: '',
    }));
    setStaffList((prev) => [...prev, ...added]);
    setIsBulkModalOpen(false);
    pushToast(`นำเข้าสำเร็จ ${added.length} รายชื่อ (กดบันทึกลง Google Sheets เพื่อเก็บถาวร)`, 'success');
  };

  const handleMoveStaff = (staffId: string, targetDivisionId: string) => {
    const person = staffList.find((s) => s.id === staffId);
    if (!person || person.divisionId === targetDivisionId) return;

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

    const targetDiv = divisionsList.find((d) => d.id === targetDivisionId);
    if (targetDiv) {
      const targetLabel = targetDiv.isPool ? 'รายการรอจัดสรร' : `กลุ่มงานที่ ${targetDiv.num}`;
      pushToast(`ย้าย "${person.name}" ไปยัง ${targetLabel} แล้ว`, 'success');
    }
  };

  const handleUpdateLeadershipRole = (staffId: string, leadershipRole: LeadershipRole) => {
    const person = staffList.find((s) => s.id === staffId);
    if (!person || (person.leadershipRole || '') === leadershipRole) return;

    setStaffList((prev) =>
      prev.map((s) => (s.id === staffId ? { ...s, leadershipRole } : s))
    );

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
    setStaffToDelete(null);
    if (target) {
      pushToast(`ลบรายชื่อ "${target.name}" แล้ว (กดบันทึกลงชีตเพื่อยืนยัน)`, 'danger');
    }
  };

  const handleConfirmClearAll = () => {
    setStaffList([]);
    setIsClearAllModalOpen(false);
    pushToast('ล้างรายชื่อทั้งหมดแล้ว (กดบันทึกลงชีตเพื่ออัปเดตใน Google Sheets)', 'danger');
  };

  const handleExportCSV = () => {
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
    const rows = staffList.map((s, i) => {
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
    link.download = `รายชื่อเจ้าหน้าที่ตามกลุ่มงาน_${new Date().toISOString().slice(0, 10)}.csv`;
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

  // Gate 1: Auth check spinner
  if (isCheckingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f4f6fa] text-slate-700">
        <div className="flex items-center gap-3 bg-white border border-slate-200 rounded-2xl px-6 py-4 shadow-xs">
          <Loader2 className="w-5 h-5 text-blue-700 animate-spin" />
          <span className="font-heading text-sm font-medium">กำลังตรวจสอบการเข้าสู่ระบบ...</span>
        </div>
      </div>
    );
  }

  // Gate 2: Signed-out landing (no mocked/seeded dashboard behind auth)
  if (needsAuth) {
    return (
      <SignedOutLanding
        onSignIn={handleLogin}
        isSigningIn={isLoggingIn}
        notice={authNotice}
      />
    );
  }

  // Gate 3: Initial loading of connected spreadsheet
  if (isLoadingSheet && !connectedMeta) {
    return <WorkspaceLoadingSkeleton />;
  }

  // Gate 4: Signed in, but no Google Sheet connected yet
  if (!connectedMeta) {
    return (
      <>
        <GoogleSheetsModal
          mode="onboarding"
          isOpen
          userEmail={user?.email || 'บัญชี Google'}
          connectedMeta={null}
          isLoading={isLoadingSheet || isSavingSheet}
          errorMessage={sheetError}
          onConnectExisting={handleConnectExistingSheet}
          onRequestCreateNew={handleRequestCreateNewSheet}
          onSignOut={handleSignOut}
        />
        <SheetSyncConfirmModal
          action={pendingMutation}
          isSubmitting={isSavingSheet}
          onCancel={() => setPendingMutation(null)}
          onConfirm={handleConfirmSheetMutation}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f6fa] bg-[radial-gradient(ellipse_at_top,_rgba(29,78,216,0.055),_transparent_52%)] text-slate-900">
      {/* Top Bar (Strict 3-Zone Contract) */}
      <header className="sticky top-0 z-30 bg-white/92 backdrop-blur-md border-b border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              resetFilters();
              setCurrentView(ViewMode.BOARD);
            }}
            className="font-heading text-base sm:text-[17px] font-bold tracking-tight text-slate-900 hover:text-blue-800 transition-colors whitespace-nowrap shrink-0 truncate"
          >
            ระบบจัดสรรรายชื่อเจ้าหน้าที่ตามกลุ่มงาน
          </a>

          <nav
            aria-label="เมนูหลัก"
            className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600 h-full"
          >
            <button
              type="button"
              onClick={() => setCurrentView(ViewMode.BOARD)}
              className={`h-full inline-flex items-center border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                currentView === ViewMode.BOARD
                  ? 'border-blue-700 text-blue-700 font-semibold'
                  : 'border-transparent hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              บอร์ดจัดสรร
            </button>
            <button
              type="button"
              onClick={() => setCurrentView(ViewMode.TABLE)}
              className={`h-full inline-flex items-center border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                currentView === ViewMode.TABLE
                  ? 'border-blue-700 text-blue-700 font-semibold'
                  : 'border-transparent hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              ตารางรวม
            </button>
            <button
              type="button"
              onClick={() => setIsBulkModalOpen(true)}
              className="h-full inline-flex items-center border-b-2 border-transparent hover:text-slate-900 hover:border-slate-300 transition-colors whitespace-nowrap shrink-0"
            >
              นำเข้าหลายรายชื่อ
            </button>
            <button
              type="button"
              onClick={handleExportCSV}
              className="h-full inline-flex items-center border-b-2 border-transparent hover:text-slate-900 hover:border-slate-300 transition-colors whitespace-nowrap shrink-0"
            >
              ส่งออก CSV
            </button>
            <button
              type="button"
              onClick={() => setIsSheetsModalOpen(true)}
              className="h-full inline-flex items-center gap-1.5 border-b-2 border-transparent hover:text-emerald-700 hover:border-emerald-300 transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              <span>Google Sheets</span>
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRequestSaveToSheet}
              disabled={isSavingSheet || isLoadingSheet}
              className={`inline-flex items-center gap-1.5 font-heading text-sm font-medium px-3.5 py-2 rounded-xl transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 ${
                changeSummary.hasChanges || !hasAppTabs
                  ? 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-[0_1px_2px_rgba(4,120,87,0.3)]'
                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/80'
              }`}
            >
              {isSavingSheet ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CloudUpload className="w-4 h-4" />
              )}
              <span>
                {changeSummary.hasChanges
                  ? `บันทึกลงชีต (${changeSummary.totalChanges})`
                  : 'บันทึกลงชีต'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleOpenAddModal(filterDivision !== 'ALL' ? filterDivision : 'unassigned')
              }
              className="inline-flex items-center gap-1.5 font-heading bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium px-3.5 py-2 rounded-xl shadow-[0_1px_2px_rgba(29,78,216,0.28)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">เพิ่มเจ้าหน้าที่</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main id="top" className="flex-1 max-w-[1680px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-5">
        {/* Google Sheets Connection & Sync Strip */}
        <section
          aria-label="การเชื่อมต่อ Google Sheets"
          className={`rounded-2xl border px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition-colors ${
            changeSummary.hasChanges || !hasAppTabs
              ? 'bg-amber-50/85 border-amber-200/90'
              : 'bg-white border-slate-200/85 shadow-[0_1px_2px_rgba(15,23,42,0.03)]'
          }`}
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
              <button
                type="button"
                onClick={() => setIsSheetsModalOpen(true)}
                className="font-heading text-sm font-semibold text-slate-900 hover:text-blue-700 truncate text-left"
                title="คลิกเพื่อเปลี่ยนไฟล์หรือคัดลอกลิงก์แชร์ทีมงาน"
              >
                {connectedMeta.title}
              </button>
              <a
                href={connectedMeta.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="เปิดไฟล์ใน Google Sheets"
                title="เปิดไฟล์ใน Google Sheets"
                className="text-slate-400 hover:text-emerald-700 transition-colors shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <span className="text-xs text-slate-500">
              {changeSummary.hasChanges ? (
                <strong className="font-medium text-amber-800">
                  มีการแก้ไขที่ยังไม่บันทึกลง Google Sheets ({changeSummary.totalChanges} รายการ)
                </strong>
              ) : !hasAppTabs ? (
                <strong className="font-medium text-amber-800">
                  กด "บันทึกลงชีต" เพื่อสร้างแท็บจัดเก็บข้อมูลมาตรฐานในไฟล์นี้
                </strong>
              ) : lastSyncedAt ? (
                `ซิงค์ล่าสุดเวลา ${lastSyncedAt} น. (${user?.email || ''})`
              ) : (
                `เชื่อมต่อในนาม ${user?.email || ''}`
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRefreshFromSheet}
              disabled={isLoadingSheet || isSavingSheet}
              className="inline-flex items-center gap-1.5 text-xs font-heading font-medium text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200/90 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingSheet ? 'animate-spin' : ''}`} />
              <span>ดึงข้อมูลล่าสุดจากชีต</span>
            </button>
            <button
              type="button"
              onClick={() => setIsSheetsModalOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-heading font-medium text-slate-700 hover:text-blue-700 bg-white hover:bg-blue-50/60 border border-slate-200/90 px-3 py-1.5 rounded-lg transition-colors"
            >
              <span>เปลี่ยนไฟล์ / แชร์ลิงก์</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1 text-xs font-heading font-medium text-slate-500 hover:text-red-700 px-2.5 py-1.5 rounded-lg hover:bg-red-50/80 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>ออกจากระบบ</span>
            </button>
          </div>
        </section>

        {sheetError && (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{sheetError}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleRefreshFromSheet}
                className="text-xs font-heading font-medium bg-white hover:bg-red-100/60 text-red-800 border border-red-200 px-3 py-1.5 rounded-lg"
              >
                ลองใหม่
              </button>
              <button
                type="button"
                onClick={() => setSheetError(null)}
                aria-label="ปิดข้อความแจ้งเตือน"
                className="p-1 text-red-500 hover:text-red-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Executive Overview Strip */}
        <section
          aria-label="ภาพรวมการจัดสรรอัตรากำลัง"
          className="bg-white border border-slate-200/85 rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-12px_rgba(15,23,42,0.07)] overflow-hidden"
        >
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/75">
            <div className="px-5 py-3.5">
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

            <div className="px-5 py-3.5">
              <div className="text-xs font-heading font-medium text-slate-500">
                จัดสรรเข้ากลุ่มงานแล้ว
              </div>
              <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                <span className="font-heading text-2xl font-bold tracking-tight text-blue-700">
                  {assignedCount}
                </span>
                <span className="text-xs text-slate-500">คน</span>
              </div>
              <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                คิดเป็น {assignmentPercent}% ของทั้งหมด
              </div>
            </div>

            <div className="px-5 py-3.5">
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

            <div className="px-5 py-3.5">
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
                onClick={handleExportCSV}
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

              <div
                role="group"
                aria-label="สลับมุมมองการแสดงผล"
                className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200/70 shrink-0"
              >
                <button
                  type="button"
                  onClick={() => setCurrentView(ViewMode.BOARD)}
                  className={`font-heading px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    currentView === ViewMode.BOARD
                      ? 'bg-white text-blue-700 shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  บอร์ด
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentView(ViewMode.TABLE)}
                  className={`font-heading px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    currentView === ViewMode.TABLE
                      ? 'bg-white text-blue-700 shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  ตาราง
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Active View Content */}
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
      <GoogleSheetsModal
        mode="modal"
        isOpen={isSheetsModalOpen}
        userEmail={user?.email || 'บัญชี Google'}
        connectedMeta={connectedMeta}
        isLoading={isLoadingSheet || isSavingSheet}
        errorMessage={sheetError}
        onClose={() => setIsSheetsModalOpen(false)}
        onConnectExisting={handleConnectExistingSheet}
        onRequestCreateNew={handleRequestCreateNewSheet}
        onSignOut={handleSignOut}
      />

      <SheetSyncConfirmModal
        action={pendingMutation}
        isSubmitting={isSavingSheet}
        onCancel={() => setPendingMutation(null)}
        onConfirm={handleConfirmSheetMutation}
      />

      {isConfirmReloadOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIsConfirmReloadOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-reload-title"
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl p-6 space-y-4"
          >
            <h2 id="confirm-reload-title" className="font-heading text-base font-bold text-slate-900">
              ยืนยันดึงข้อมูลล่าสุดจาก Google Sheets
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              คุณมีการแก้ไขที่ยังไม่บันทึกจำนวน{' '}
              <strong className="font-semibold text-slate-900">
                {changeSummary.totalChanges} รายการ
              </strong>{' '}
              หากดึงข้อมูลล่าสุดจาก Google Sheets ตอนนี้ การแก้ไขที่ยังไม่บันทึกจะถูกยกเลิก
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setIsConfirmReloadOpen(false)}
                className="font-heading px-4 py-2 rounded-xl text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleConfirmReloadFromSheet}
                className="font-heading px-4 py-2 rounded-xl text-sm font-medium text-white bg-blue-700 hover:bg-blue-800"
              >
                ดึงข้อมูลล่าสุด
              </button>
            </div>
          </div>
        </div>
      )}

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
