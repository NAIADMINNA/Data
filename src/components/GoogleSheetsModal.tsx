import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  Loader2,
  LogOut,
  Plus,
  X,
} from 'lucide-react';
import { INITIAL_STAFF } from '../constants/divisions';
import { extractSpreadsheetId, SpreadsheetMeta } from '../services/googleSheets';

interface GoogleSheetsModalProps {
  mode: 'onboarding' | 'modal';
  isOpen: boolean;
  userEmail: string;
  connectedMeta: SpreadsheetMeta | null;
  isLoading: boolean;
  errorMessage: string | null;
  onClose?: () => void;
  onConnectExisting: (spreadsheetId: string) => void;
  onRequestCreateNew: (title: string, includeInitialRoster: boolean) => void;
  onSignOut: () => void;
}

export function GoogleSheetsModal({
  mode,
  isOpen,
  userEmail,
  connectedMeta,
  isLoading,
  errorMessage,
  onClose,
  onConnectExisting,
  onRequestCreateNew,
  onSignOut,
}: GoogleSheetsModalProps) {
  const [sheetInput, setSheetInput] = useState('');
  const [newSheetTitle, setNewSheetTitle] = useState(
    'ระบบจัดสรรรายชื่อเจ้าหน้าที่ตามกลุ่มงาน'
  );
  const [includeInitialRoster, setIncludeInitialRoster] = useState(true);
  const [inputError, setInputError] = useState('');
  const [copiedShareLink, setCopiedShareLink] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setInputError('');
      setCopiedShareLink(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (mode !== 'modal' || !isOpen || !onClose) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mode, isOpen, isLoading, onClose]);

  if (!isOpen) return null;

  const handleConnectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const id = extractSpreadsheetId(sheetInput);
    if (!id) {
      setInputError('กรุณาวางลิงก์ Google Sheet (URL) หรือรหัส Spreadsheet ID ให้ถูกต้อง');
      return;
    }
    setInputError('');
    onConnectExisting(id);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSheetTitle.trim() || 'ระบบจัดสรรรายชื่อเจ้าหน้าที่ตามกลุ่มงาน';
    onRequestCreateNew(trimmed, includeInitialRoster);
  };

  const handleCopyShareLink = async () => {
    if (!connectedMeta) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}?sheet=${encodeURIComponent(
      connectedMeta.spreadsheetId
    )}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShareLink(true);
      window.setTimeout(() => setCopiedShareLink(false), 2200);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  const body = (
    <div className="space-y-6">
      {connectedMeta && (
        <div className="rounded-xl bg-emerald-50/75 border border-emerald-200/85 p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-heading font-semibold text-emerald-700">
                กำลังเชื่อมต่อกับ Google Sheet
              </div>
              <div className="font-heading text-base font-bold text-slate-900 truncate mt-0.5">
                {connectedMeta.title}
              </div>
              <div className="text-xs text-slate-500 mt-0.5 truncate">
                รหัสไฟล์: {connectedMeta.spreadsheetId}
              </div>
            </div>
            <a
              href={connectedMeta.spreadsheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-heading font-medium text-emerald-800 bg-white hover:bg-emerald-100/70 border border-emerald-200 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>เปิดใน Google Sheets</span>
            </a>
          </div>

          <div className="pt-2 border-t border-emerald-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <p className="text-xs text-slate-600 leading-relaxed">
              แชร์ไฟล์ Google Sheet นี้ให้เพื่อนร่วมงาน (สิทธิ์ Editor) แล้วส่งลิงก์เว็บด้านข้างเพื่อเปิดชีตเดียวกันได้ทันที
            </p>
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="inline-flex items-center justify-center gap-1.5 text-xs font-heading font-medium text-blue-700 bg-white hover:bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {copiedShareLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>คัดลอกลิงก์แล้ว</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>คัดลอกลิงก์แชร์ทีมงาน</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-800 leading-relaxed"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Option 1: Create new Google Sheet */}
      <form
        onSubmit={handleCreateSubmit}
        className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5 space-y-3.5"
      >
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
            <Plus className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-heading text-sm font-bold text-slate-900">
              สร้างไฟล์ Google Sheet ใหม่สำหรับระบบนี้
            </h3>
            <p className="text-xs text-slate-500">
              ระบบจะสร้างไฟล์ใน Google Drive ของคุณพร้อมโครงสร้างแท็บรายชื่อและกลุ่มงานอัตโนมัติ
            </p>
          </div>
        </div>

        <div>
          <label
            htmlFor="new-sheet-title"
            className="block text-xs font-heading font-medium text-slate-700 mb-1"
          >
            ชื่อไฟล์ Google Sheet
          </label>
          <input
            id="new-sheet-title"
            type="text"
            value={newSheetTitle}
            onChange={(e) => setNewSheetTitle(e.target.value)}
            disabled={isLoading}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>

        <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={includeInitialRoster}
            onChange={(e) => setIncludeInitialRoster(e.target.checked)}
            disabled={isLoading}
            className="mt-0.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
          />
          <span>
            นำเข้ารายชื่อตั้งต้น <strong className="font-semibold">{INITIAL_STAFF.length} คน</strong>{' '}
            และกลุ่มงานมาตรฐาน 8 กลุ่มลงในไฟล์ใหม่นี้ทันที
          </span>
        </label>

        <button
          type="submit"
          disabled={isLoading}
          className="inline-flex items-center gap-2 font-heading bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium px-4 py-2.5 rounded-xl transition-colors"
        >
          {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
          <span>สร้างไฟล์ Google Sheet ใหม่</span>
        </button>
      </form>

      {/* Option 2: Connect existing Google Sheet */}
      <form
        onSubmit={handleConnectSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3.5"
      >
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
            <Link2 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-heading text-sm font-bold text-slate-900">
              เชื่อมต่อไฟล์ Google Sheet ที่มีอยู่แล้ว
            </h3>
            <p className="text-xs text-slate-500">
              วางลิงก์ (URL) ของไฟล์ Google Sheet ที่คุณหรือทีมงานแชร์ไว้เพื่อดึงข้อมูลมาใช้งานทันที
            </p>
          </div>
        </div>

        <div>
          <label
            htmlFor="existing-sheet-url"
            className="block text-xs font-heading font-medium text-slate-700 mb-1"
          >
            ลิงก์ Google Sheet หรือ Spreadsheet ID
          </label>
          <input
            id="existing-sheet-url"
            type="text"
            value={sheetInput}
            onChange={(e) => {
              setSheetInput(e.target.value);
              if (inputError) setInputError('');
            }}
            disabled={isLoading}
            placeholder="https://docs.google.com/spreadsheets/d/..."
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
          {inputError && <p className="mt-1 text-xs text-red-600">{inputError}</p>}
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="inline-flex items-center gap-2 font-heading bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-medium px-4 py-2.5 rounded-xl transition-colors"
        >
          {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
          <span>เชื่อมต่อและดึงข้อมูลจากไฟล์นี้</span>
        </button>
      </form>
    </div>
  );

  if (mode === 'onboarding') {
    return (
      <div className="min-h-screen flex flex-col bg-[#f4f6fa] bg-[radial-gradient(ellipse_at_top,_rgba(29,78,216,0.055),_transparent_52%)] text-slate-900">
        <header className="bg-white/92 backdrop-blur-md border-b border-slate-200/80">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <span className="font-heading text-base sm:text-[17px] font-bold tracking-tight text-slate-900 truncate">
              ระบบจัดสรรรายชื่อเจ้าหน้าที่ตามกลุ่มงาน
            </span>
            <div className="flex items-center gap-3 shrink-0">
              <span className="hidden sm:inline text-xs text-slate-500">{userEmail}</span>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 text-xs font-heading font-medium text-slate-600 hover:text-red-700 bg-slate-100 hover:bg-red-50 px-3 py-1.5 rounded-lg transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>ออกจากระบบ</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-4 py-8">
          <div className="w-full max-w-2xl bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_28px_-14px_rgba(15,23,42,0.09)] p-6 sm:p-8 space-y-5">
            <div>
              <h1 className="font-heading text-xl font-bold text-slate-900">
                เลือกไฟล์ Google Sheet สำหรับจัดเก็บข้อมูล
              </h1>
              <p className="text-sm text-slate-500 mt-1">
                เข้าสู่ระบบในนาม <strong className="font-medium text-slate-700">{userEmail}</strong>{' '}
                — เลือกสร้างไฟล์ใหม่หรือเชื่อมไฟล์เดิมเพื่อเริ่มใช้งาน
              </p>
            </div>
            {body}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isLoading && onClose) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheets-settings-title"
        className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 shrink-0">
          <div>
            <h2 id="sheets-settings-title" className="font-heading text-lg font-bold text-slate-900">
              จัดการการเชื่อมต่อ Google Sheets
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">บัญชีที่เชื่อมต่อ: {userEmail}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1 text-xs font-heading font-medium text-slate-600 hover:text-red-700 px-2.5 py-1.5 rounded-lg hover:bg-red-50 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>สลับบัญชี</span>
            </button>
            {onClose && (
              <button
                type="button"
                disabled={isLoading}
                onClick={onClose}
                aria-label="ปิดหน้าต่าง"
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
        <div className="p-6 overflow-y-auto subtle-scrollbar">{body}</div>
      </div>
    </div>
  );
}
