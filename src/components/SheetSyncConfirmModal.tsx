import React, { useEffect } from 'react';
import { AlertTriangle, FileSpreadsheet, Loader2, X } from 'lucide-react';
import {
  DIVISIONS_SHEET_TITLE,
  STAFF_SHEET_TITLE,
  WorkspaceChangeSummary,
} from '../services/googleSheets';

export interface PendingCreateSheetAction {
  kind: 'create';
  title: string;
  includeInitialRoster: boolean;
  staffCount: number;
  divisionCount: number;
}

export interface PendingSaveSheetAction {
  kind: 'save';
  spreadsheetTitle: string;
  hasAppTabs: boolean;
  staffCount: number;
  divisionCount: number;
  summary: WorkspaceChangeSummary;
}

export type PendingSheetMutation = PendingCreateSheetAction | PendingSaveSheetAction;

interface SheetSyncConfirmModalProps {
  action: PendingSheetMutation | null;
  isSubmitting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function SheetSyncConfirmModal({
  action,
  isSubmitting,
  onCancel,
  onConfirm,
}: SheetSyncConfirmModalProps) {
  useEffect(() => {
    if (!action || isSubmitting) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [action, isSubmitting, onCancel]);

  if (!action) return null;

  const isCreate = action.kind === 'create';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-confirm-title"
        className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-700 shrink-0">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <h2 id="sheet-confirm-title" className="font-heading text-base font-bold text-slate-900">
              {isCreate
                ? 'ยืนยันสร้างไฟล์ Google Sheet ใหม่'
                : 'ยืนยันบันทึกข้อมูลลง Google Sheets'}
            </h2>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            aria-label="ปิดหน้าต่าง"
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg transition-colors disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-sm text-slate-700">
          {isCreate ? (
            <>
              <p className="leading-relaxed">
                ระบบจะสร้างสเปรดชีตใหม่ในบัญชี Google ของคุณชื่อ{' '}
                <strong className="font-semibold text-slate-900">"{action.title}"</strong>{' '}
                พร้อมสร้างแท็บ{' '}
                <strong className="font-semibold text-slate-900">{STAFF_SHEET_TITLE}</strong> และ{' '}
                <strong className="font-semibold text-slate-900">{DIVISIONS_SHEET_TITLE}</strong>
              </p>
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 space-y-1.5 text-xs text-slate-600">
                <div>
                  • รายชื่อเจ้าหน้าที่ที่จะเขียนลงชีต:{' '}
                  <strong className="text-slate-900 tabular-nums">{action.staffCount} คน</strong>
                  {action.includeInitialRoster ? ' (ชุดรายชื่อตั้งต้น 172 คน)' : ' (เริ่มจากชีตว่าง)'}
                </div>
                <div>
                  • กลุ่มงานในสังกัด:{' '}
                  <strong className="text-slate-900 tabular-nums">
                    {action.divisionCount} กลุ่มงาน
                  </strong>
                </div>
              </div>
            </>
          ) : (
            <>
              <p className="leading-relaxed">
                ระบบจะอัปเดตข้อมูลล่าสุดไปยังสเปรดชีต{' '}
                <strong className="font-semibold text-slate-900">
                  "{action.spreadsheetTitle}"
                </strong>{' '}
                ในแท็บ{' '}
                <strong className="font-semibold text-slate-900">{STAFF_SHEET_TITLE}</strong> และ{' '}
                <strong className="font-semibold text-slate-900">{DIVISIONS_SHEET_TITLE}</strong>
              </p>

              {!action.hasAppTabs && (
                <div className="flex items-start gap-2.5 rounded-xl bg-amber-50 border border-amber-200/80 px-3.5 py-2.5 text-xs text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    ไฟล์นี้ยังไม่มีแท็บ "{STAFF_SHEET_TITLE}" และ "{DIVISIONS_SHEET_TITLE}"
                    ระบบจะสร้างแท็บทั้งสองเพิ่มให้โดยไม่ลบแท็บเดิมของคุณ
                  </span>
                </div>
              )}

              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 space-y-2 text-xs">
                <div className="font-heading font-semibold text-slate-800">
                  สรุปรายการที่จะบันทึก (รวมทั้งหมด {action.staffCount} รายชื่อ /{' '}
                  {action.divisionCount} กลุ่มงาน)
                </div>
                {action.summary.hasChanges ? (
                  <ul className="space-y-1 text-slate-600 tabular-nums">
                    {action.summary.addedStaff > 0 && (
                      <li>• เพิ่มรายชื่อใหม่: {action.summary.addedStaff} คน</li>
                    )}
                    {action.summary.removedStaff > 0 && (
                      <li className="text-red-700 font-medium">
                        • ลบรายชื่อออก: {action.summary.removedStaff} คน
                      </li>
                    )}
                    {action.summary.movedStaff > 0 && (
                      <li>• ย้าย / จัดสรรกลุ่มงาน: {action.summary.movedStaff} คน</li>
                    )}
                    {action.summary.editedStaff > 0 && (
                      <li>
                        • แก้ไขข้อมูล / บทบาทหัวหน้า / สถานที่ปฏิบัติงาน:{' '}
                        {action.summary.editedStaff} คน
                      </li>
                    )}
                    {action.summary.addedDivisions > 0 && (
                      <li>• เพิ่มกลุ่มงานใหม่: {action.summary.addedDivisions} กลุ่มงาน</li>
                    )}
                    {action.summary.renamedDivisions > 0 && (
                      <li>• แก้ไขชื่อกลุ่มงาน: {action.summary.renamedDivisions} กลุ่มงาน</li>
                    )}
                    {action.summary.removedDivisions > 0 && (
                      <li className="text-red-700 font-medium">
                        • ลบกลุ่มงาน: {action.summary.removedDivisions} กลุ่มงาน
                      </li>
                    )}
                  </ul>
                ) : (
                  <p className="text-slate-500">
                    เขียนทับข้อมูลปัจจุบันลงแท็บ "{STAFF_SHEET_TITLE}" และ "{DIVISIONS_SHEET_TITLE}"
                    ให้ตรงกันทั้งหมด
                  </p>
                )}
              </div>
            </>
          )}

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onCancel}
              className="font-heading px-4 py-2.5 rounded-xl text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors disabled:opacity-50"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onConfirm}
              className="inline-flex items-center gap-2 font-heading px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 transition-colors disabled:opacity-60"
            >
              {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {isSubmitting
                  ? 'กำลังบันทึก...'
                  : isCreate
                  ? 'ยืนยันสร้าง Google Sheet'
                  : 'ยืนยันบันทึกลง Google Sheets'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
