import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Code2,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  Loader2,
  Unlink,
  X,
} from 'lucide-react';
import {
  APPS_SCRIPT_TEMPLATE,
  isValidWebAppUrl,
  SheetConnectionInfo,
} from '../services/appsScriptSync';

interface AppsScriptModalProps {
  isOpen: boolean;
  connection: SheetConnectionInfo | null;
  isBusy: boolean;
  needsScriptUpgrade?: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onConnect: (webAppUrl: string) => void;
  onSaveNow?: () => void;
  onDisconnect: () => void;
}

export function AppsScriptModal({
  isOpen,
  connection,
  isBusy,
  needsScriptUpgrade = false,
  errorMessage,
  onClose,
  onConnect,
  onSaveNow,
  onDisconnect,
}: AppsScriptModalProps) {
  const [urlInput, setUrlInput] = useState('');
  const [inputError, setInputError] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [showGuide, setShowGuide] = useState(!connection || needsScriptUpgrade);

  useEffect(() => {
    if (isOpen) {
      setUrlInput(connection?.webAppUrl || '');
      setInputError('');
      setCopiedCode(false);
      setCopiedShareLink(false);
      setShowGuide(!connection || needsScriptUpgrade);
    }
  }, [isOpen, connection, needsScriptUpgrade]);

  useEffect(() => {
    if (!isOpen || isBusy) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isBusy, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = urlInput.trim();
    if (!isValidWebAppUrl(cleaned)) {
      setInputError(
        'กรุณาวางลิงก์ Google Apps Script Web App ที่ขึ้นต้นด้วย https://script.google.com/macros/s/... และลงท้ายด้วย /exec'
      );
      return;
    }
    setInputError('');
    onConnect(cleaned);
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_TEMPLATE);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2400);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleCopyShareLink = async () => {
    if (!connection) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}?sheetUrl=${encodeURIComponent(
      connection.webAppUrl
    )}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShareLink(true);
      window.setTimeout(() => setCopiedShareLink(false), 2400);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isBusy) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="apps-script-modal-title"
        className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-700 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="apps-script-modal-title"
                className="font-heading text-base font-bold text-slate-900"
              >
                เชื่อมต่อ Google Sheets (ไม่ต้องล็อกอิน Gmail)
              </h2>
              <p className="text-xs text-slate-500">
                เปิดใช้งานจากเครื่องไหนก็ได้ ข้อมูลจะบันทึกและดึงจาก Google Sheet เดียวกันอัตโนมัติ
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg transition-colors disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto subtle-scrollbar space-y-5">
          {connection && (
            <div className="rounded-xl bg-emerald-50/75 border border-emerald-200/85 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-heading font-semibold text-emerald-700">
                    เชื่อมต่อสำเร็จแล้ว — บันทึกอัตโนมัติลง Google Sheet
                  </div>
                  <div className="font-heading text-base font-bold text-slate-900 truncate mt-0.5">
                    {connection.spreadsheetTitle}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {onSaveNow && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={onSaveNow}
                      className="inline-flex items-center gap-1.5 text-xs font-heading font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CloudUpload className="w-3.5 h-3.5" />
                      )}
                      <span>บันทึกลง Sheet ตอนนี้</span>
                    </button>
                  )}
                  {connection.spreadsheetUrl && (
                    <a
                      href={connection.spreadsheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-heading font-medium text-emerald-800 bg-white hover:bg-emerald-100/70 border border-emerald-200 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>เปิด Google Sheet</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={onDisconnect}
                    className="inline-flex items-center gap-1 text-xs font-heading font-medium text-slate-600 hover:text-red-700 bg-white hover:bg-red-50 border border-slate-200 px-2.5 py-1.5 rounded-lg transition-colors"
                  >
                    <Unlink className="w-3.5 h-3.5" />
                    <span>ตัดการเชื่อมต่อ</span>
                  </button>
                </div>
              </div>

              <div className="pt-2.5 border-t border-emerald-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <p className="text-xs text-slate-600 leading-relaxed">
                  ส่งลิงก์ด้านข้างให้เครื่องอื่นเปิดใช้งานร่วมกันได้ทันที โดยไม่ต้องล็อกอิน Gmail และไม่ต้องวางลิงก์ซ้ำ
                </p>
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="inline-flex items-center justify-center gap-1.5 text-xs font-heading font-medium text-blue-700 bg-white hover:bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  {copiedShareLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>คัดลอกลิงก์แชร์แล้ว</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>คัดลอกลิงก์แชร์เครื่องอื่น</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {connection && needsScriptUpgrade && (
            <div
              role="alert"
              className="rounded-xl bg-amber-50/90 border border-amber-300/90 p-4 space-y-2.5 text-xs text-amber-950"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1.5 min-w-0">
                  <div className="font-heading text-sm font-bold text-amber-900">
                    ตรวจพบว่าโค้ด Apps Script ใน Google Sheet ยังเป็นเวอร์ชันเดิม (ยังไม่รองรับ "ฝ่ายย่อย")
                  </div>
                  <p className="leading-relaxed text-amber-900/90">
                    จึงทำให้ชื่อฝ่ายที่เพิ่มใหม่ยังไม่ถูกบันทึกลงในชีต — กรุณาอัปเดตโค้ดใน Google Sheet เดิมเพียง 3 ขั้นตอน (ใช้ลิงก์เดิมได้ทันที ไม่ต้องสร้างชีตใหม่):
                  </p>
                  <ol className="list-decimal list-inside space-y-1 leading-relaxed text-amber-950">
                    <li>
                      เปิด Google Sheet เดิม แล้วไปที่{' '}
                      <strong>ส่วนขยาย (Extensions) &gt; Apps Script</strong>
                    </li>
                    <li>
                      กดปุ่ม <strong>"คัดลอกโค้ด Apps Script"</strong> ด้านล่างไปวางทับโค้ดเก่าทั้งหมด แล้วกดบันทึก (Ctrl+S)
                    </li>
                    <li>
                      กด <strong>ทำให้ใช้งานได้ (Deploy) &gt; จัดการการทำให้ใช้งานได้ (Manage deployments)</strong>{' '}
                      → กดไอคอนรูปดินสอ → ช่องเวอร์ชันเลือก{' '}
                      <strong>"เวอร์ชันใหม่ (New version)"</strong> → กด <strong>ทำให้ใช้งานได้</strong>{' '}
                      แล้วกลับมากดปุ่ม <strong>"บันทึกลง Sheet ตอนนี้"</strong> ด้านบน
                    </li>
                  </ol>
                </div>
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

          {/* Web App URL Form */}
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label
                htmlFor="apps-script-url"
                className="block text-sm font-heading font-semibold text-slate-800 mb-1.5"
              >
                วางลิงก์ Google Apps Script Web App (/exec)
              </label>
              <input
                id="apps-script-url"
                type="url"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  if (inputError) setInputError('');
                }}
                disabled={isBusy}
                placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
              {inputError && <p className="mt-1.5 text-xs text-red-600">{inputError}</p>}
              <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
                หากเป็น Google Sheet เปล่า ระบบจะนำเข้ารายชื่อปัจจุบันลงชีตให้อัตโนมัติเมื่อเชื่อมต่อครั้งแรก
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex items-center gap-2 font-heading bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-medium px-5 py-2.5 rounded-xl transition-colors"
              >
                {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
                <span>{isBusy ? 'กำลังเชื่อมต่อ...' : 'เชื่อมต่อและซิงค์ข้อมูล'}</span>
              </button>
              {isValidWebAppUrl(urlInput) && (
                <a
                  href={urlInput.trim()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-heading px-3.5 py-2.5 rounded-xl text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100/80 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>ทดสอบเปิดลิงก์</span>
                </a>
              )}
              <button
                type="button"
                onClick={onClose}
                disabled={isBusy}
                className="font-heading px-4 py-2.5 rounded-xl text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
              >
                ปิด
              </button>
            </div>
          </form>

          {/* Setup Guide & Copyable Apps Script Code */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowGuide((prev) => !prev)}
              className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-slate-100/70 transition-colors"
            >
              <div className="flex items-center gap-2">
                <Code2 className="w-4 h-4 text-blue-700 shrink-0" />
                <span className="font-heading text-sm font-semibold text-slate-800">
                  วิธีสร้างลิงก์จาก Google Sheet (ทำครั้งเดียว 4 ขั้นตอน)
                </span>
              </div>
              {showGuide ? (
                <ChevronUp className="w-4 h-4 text-slate-500" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-500" />
              )}
            </button>

            {showGuide && (
              <div className="px-4 pb-4 pt-1 space-y-3.5 border-t border-slate-200/80">
                <ol className="text-xs text-slate-700 space-y-2 list-decimal list-inside leading-relaxed pt-2">
                  <li>
                    สร้างไฟล์ <strong>Google Sheets เปล่า</strong> 1 ไฟล์ในบัญชี Google ของคุณ แล้วไปที่เมนู{' '}
                    <strong className="text-slate-900">ส่วนขยาย (Extensions) &gt; Apps Script</strong>
                  </li>
                  <li>
                    ลบโค้ดเดิมในหน้าต่างแก้ไขออกทั้งหมด แล้วกดปุ่ม{' '}
                    <strong className="text-slate-900">"คัดลอกโค้ด Apps Script"</strong> ด้านล่างนำไปวางแทน แล้วกดบันทึก (Ctrl+S)
                  </li>
                  <li>
                    กดปุ่ม <strong className="text-slate-900">ทำให้ใช้งานได้ (Deploy) &gt; การทำให้ใช้งานได้รายการใหม่ (New deployment)</strong>{' '}
                    เลือกประเภทเป็น <strong>เว็บแอป (Web app)</strong>
                    <div className="mt-1 ml-4 text-slate-600">
                      • ดำเนินการในฐานะ: <strong>ฉัน (Me)</strong>
                      <br />• ผู้ที่มีสิทธิ์เข้าถึง:{' '}
                      <strong className="text-amber-800">
                        ทุกคน (Anyone) เท่านั้น — ห้ามเลือก "ทุกคนที่มีบัญชี Google"
                      </strong>
                    </div>
                  </li>
                  <li>
                    กดอนุญาตสิทธิ์ให้สคริปต์ (ครั้งแรกครั้งเดียว) แล้วคัดลอก <strong>URL เว็บแอป</strong> ที่ลงท้ายด้วย{' '}
                    <code className="px-1 py-0.5 bg-white border border-slate-200 rounded">/exec</code> มาวางในช่องด้านบน
                  </li>
                </ol>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-heading font-semibold text-slate-700">
                      โค้ดสำหรับวางใน Apps Script (Code.gs)
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="inline-flex items-center gap-1.5 text-xs font-heading font-medium text-blue-700 bg-white hover:bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-lg transition-colors"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>คัดลอกโค้ดแล้ว</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>คัดลอกโค้ด Apps Script</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="max-h-48 overflow-auto subtle-scrollbar rounded-xl bg-slate-900 text-slate-100 p-3.5 text-[11px] leading-relaxed font-mono">
                    <code>{APPS_SCRIPT_TEMPLATE}</code>
                  </pre>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
