import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, FolderTree, Plus, Trash2, X } from 'lucide-react';
import { Division, SubSection } from '../types';

interface DivisionModalProps {
  isOpen: boolean;
  editingDivision: Division | null;
  nextDivisionNum: string;
  assignedStaffCount: number;
  sectionStaffCounts?: Record<string, number>;
  onClose: () => void;
  onSave: (name: string, sections: SubSection[], editId?: string) => void;
  onDelete: (divisionId: string) => void;
}

export function DivisionModal({
  isOpen,
  editingDivision,
  nextDivisionNum,
  assignedStaffCount,
  sectionStaffCounts = {},
  onClose,
  onSave,
  onDelete,
}: DivisionModalProps) {
  const [name, setName] = useState('');
  const [sections, setSections] = useState<SubSection[]>([]);
  const [newSectionName, setNewSectionName] = useState('');
  const [error, setError] = useState('');
  const [sectionError, setSectionError] = useState('');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const sectionInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setName(editingDivision ? editingDivision.name : '');
      setSections(
        editingDivision?.sections ? editingDivision.sections.map((s) => ({ ...s })) : []
      );
      setNewSectionName('');
      setError('');
      setSectionError('');
      setConfirmingDelete(false);
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
        if (editingDivision) {
          inputRef.current?.select();
        }
      }, 40);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, editingDivision]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const displayNum = (editingDivision ? editingDivision.num : nextDivisionNum).padStart(2, '0');

  const handleAddSection = () => {
    const trimmed = newSectionName.trim();
    if (!trimmed) {
      setSectionError('กรุณากรอกชื่อฝ่ายที่ต้องการเพิ่ม');
      sectionInputRef.current?.focus();
      return;
    }
    const newSec: SubSection = {
      id: `sec_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: trimmed,
    };
    setSections((prev) => [...prev, newSec]);
    setNewSectionName('');
    setSectionError('');
    sectionInputRef.current?.focus();
  };

  const handleRenameSection = (secId: string, nextName: string) => {
    setSections((prev) => prev.map((s) => (s.id === secId ? { ...s, name: nextName } : s)));
  };

  const handleRemoveSection = (secId: string) => {
    setSections((prev) => prev.filter((s) => s.id !== secId));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('กรุณากรอกชื่อกลุ่มงานหรือฝ่าย');
      inputRef.current?.focus();
      return;
    }

    // Also include any pending text typed in the "add section" input if user forgot to click "เพิ่มฝ่าย"
    const cleanedSections = sections
      .map((s) => ({ id: s.id, name: s.name.trim() }))
      .filter((s) => s.name.length > 0);
    const pendingSecName = newSectionName.trim();
    if (pendingSecName) {
      cleanedSections.push({
        id: `sec_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name: pendingSecName,
      });
    }

    onSave(trimmed, cleanedSections, editingDivision?.id);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="division-modal-title"
        className="w-full max-w-lg max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-blue-600 text-white font-heading text-xs font-bold tabular-nums flex items-center justify-center shrink-0">
              {displayNum}
            </span>
            <h2
              id="division-modal-title"
              className="font-heading text-lg font-semibold text-slate-900"
            >
              {editingDivision ? 'แก้ไขกลุ่มงานและฝ่ายย่อย' : 'เพิ่มกลุ่มงานในสังกัด'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto subtle-scrollbar">
          <div>
            <label
              htmlFor="division-name-input"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              ชื่อกลุ่มงานหลัก <span className="text-red-600">*</span>
            </label>
            <input
              ref={inputRef}
              id="division-name-input"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder="เช่น กลุ่มงานพิจารณาอนุญาตการทำงานของคนต่างด้าว 1"
              className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
            {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
          </div>

          {/* Sub-sections (ฝ่ายย่อยภายใต้กลุ่มงาน) */}
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-sm font-medium text-slate-800">
                  <FolderTree className="w-4 h-4 text-indigo-600 shrink-0" aria-hidden="true" />
                  <span>ฝ่ายย่อยภายใต้กลุ่มงานนี้</span>
                  <span className="text-xs font-normal text-slate-400">(ไม่บังคับ)</span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  หากกลุ่มงานนี้มีฝ่ายย่อย สามารถเพิ่มชื่อฝ่ายเพื่อแยกจัดสรรรายชื่อและหัวหน้าฝ่ายได้
                </p>
              </div>
              {sections.length > 0 && (
                <span className="text-xs font-heading font-semibold text-indigo-700 tabular-nums whitespace-nowrap shrink-0">
                  {sections.length} ฝ่าย
                </span>
              )}
            </div>

            {sections.length > 0 && (
              <div className="space-y-2">
                {sections.map((sec, idx) => {
                  const memberCount = sectionStaffCounts[sec.id] || 0;
                  return (
                    <div key={sec.id} className="flex items-center gap-2">
                      <span className="text-xs text-slate-400 tabular-nums w-5 text-right shrink-0">
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        value={sec.name}
                        onChange={(e) => handleRenameSection(sec.id, e.target.value)}
                        aria-label={`ชื่อฝ่ายที่ ${idx + 1}`}
                        placeholder="ชื่อฝ่าย"
                        className="flex-1 min-w-0 px-3 py-2 border border-slate-200 rounded-xl text-sm text-slate-900 bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                      />
                      {memberCount > 0 && (
                        <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                          {memberCount} คน
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveSection(sec.id)}
                        title={
                          memberCount > 0
                            ? `ลบฝ่าย "${sec.name}" (รายชื่อ ${memberCount} คนจะยังคงอยู่ในกลุ่มงานหลัก)`
                            : `ลบฝ่าย "${sec.name}"`
                        }
                        aria-label={`ลบฝ่าย ${sec.name}`}
                        className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex items-center gap-2">
              <input
                ref={sectionInputRef}
                type="text"
                value={newSectionName}
                onChange={(e) => {
                  setNewSectionName(e.target.value);
                  if (sectionError) setSectionError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSection();
                  }
                }}
                placeholder="พิมพ์ชื่อฝ่าย เช่น ฝ่ายธุรการ, ฝ่ายการเงินและบัญชี..."
                className="flex-1 min-w-0 px-3.5 py-2 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={handleAddSection}
                className="inline-flex items-center gap-1 font-heading px-3.5 py-2 rounded-xl text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/80 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>เพิ่มฝ่าย</span>
              </button>
            </div>
            {sectionError && <p className="text-xs text-red-600">{sectionError}</p>}
          </div>

          {editingDivision && confirmingDelete && (
            <div className="p-3.5 rounded-xl bg-red-50/80 border border-red-200 space-y-2.5">
              <div className="flex items-start gap-2 text-xs text-red-800 leading-relaxed">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  ยืนยันการลบ <strong>"{editingDivision.name}"</strong> หรือไม่?
                  {assignedStaffCount > 0
                    ? ` รายชื่อเจ้าหน้าที่ในสังกัดจำนวน ${assignedStaffCount} คน จะถูกย้ายกลับไปที่รายชื่อรอจัดสรรอัตโนมัติ`
                    : ' กลุ่มงานนี้ยังไม่มีรายชื่อเจ้าหน้าที่ในสังกัด'}
                </span>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="font-heading px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  ยกเลิกการลบ
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(editingDivision.id)}
                  className="font-heading px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-red-600 hover:bg-red-700 transition-colors whitespace-nowrap shrink-0"
                >
                  ยืนยันลบกลุ่มงาน
                </button>
              </div>
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-between gap-2.5">
            <div>
              {editingDivision && !confirmingDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="inline-flex items-center gap-1.5 font-heading px-3 py-2 rounded-xl text-xs font-medium text-red-600 hover:bg-red-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>ลบกลุ่มงานนี้</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="font-heading px-4 py-2.5 rounded-xl text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="font-heading px-5 py-2.5 rounded-xl text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                {editingDivision ? 'บันทึกการแก้ไข' : 'เพิ่มกลุ่มงาน'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
